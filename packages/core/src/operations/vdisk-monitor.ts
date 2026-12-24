import { z } from "zod";
import { bash, shellQuote, type CommandSpec } from "../api-client.js";
import type { CompactVDiskResponse } from "./compaction.js";
import type { ToolkitContext } from "./types.js";

type Target = CompactVDiskResponse["target"];

function monitorBase(ctx: ToolkitContext): URL {
  const base = new URL(ctx.profile.monitoringBaseUrl);
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error("Use a trusted HTTP(S) monitoring base URL without credentials, query or fragment.");
  }
  return base;
}

const dockerId = z.string().regex(/^[a-f0-9]{64}$/);
const loopback = z.tuple([z.object({ HostIp: z.literal("127.0.0.1"), HostPort: z.string().regex(/^[1-9]\d{0,4}$/) })]);
const published = z.object({ id: dockerId, bindings: loopback });
const privateContainer = z.object({
  id: dockerId, running: z.literal(true), bindings: z.null(), requested: loopback.nullable(),
  mode: z.string(),
  networks: z.record(z.string(), z.object({
    NetworkID: dockerId, EndpointID: dockerId, IPAddress: z.ipv4(),
    IPAMConfig: z.object({ IPv4Address: z.ipv4() }),
  })),
});

interface MonitorContainer {
  id: string;
  base: URL;
  attachment?: string;
}

function resolveMonitor(ctx: ToolkitContext, raw: unknown): MonitorContainer {
  const local = published.safeParse(raw);
  if (local.success) {
    const { id, bindings } = local.data;
    return { id, base: new URL(`http://127.0.0.1:${bindings[0].HostPort}`) };
  }

  // Never discover a new credential destination. Only accept the profile's exact static address.
  const { id, mode, networks } = privateContainer.parse(raw);
  const entries = Object.entries(networks);
  if (entries.length !== 1 || mode !== ctx.profile.network || entries[0][0] !== mode) throw new Error();
  const { IPAddress, IPAMConfig, NetworkID, EndpointID } = entries[0][1];
  const [a, b] = IPAddress.split(".").map(Number);
  const isPrivate = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  const base = new URL(`http://${IPAddress}:8765`);
  if (!isPrivate || IPAddress !== IPAMConfig.IPv4Address || monitorBase(ctx).href !== base.href) throw new Error();
  return { id, base, attachment: `${NetworkID}:${EndpointID}` };
}

export async function inspectVDiskContainer(ctx: ToolkitContext, signal?: AbortSignal): Promise<MonitorContainer> {
  const format = '{"id":{{json .Id}},"bindings":{{json (index .NetworkSettings.Ports "8765/tcp")}},' +
    '"requested":{{with .HostConfig.PortBindings}}{{json (index . "8765/tcp")}}{{else}}null{{end}},' +
    '"running":{{json .State.Running}},"mode":{{json .HostConfig.NetworkMode}},"networks":{{json .NetworkSettings.Networks}}}';
  try {
    const result = await ctx.client.run(ctx.client.docker(
      ["inspect", "--type", "container", "--format", format, "--", ctx.profile.staticContainer],
      { description: "Inspect static container monitoring binding", signal },
    ));
    if (result.ok && !result.timedOut) {
      return resolveMonitor(ctx, JSON.parse(result.stdout));
    }
  } catch {
    // Do not surface Docker or SSH diagnostics.
  }
  throw new Error("Cannot verify the static container's loopback binding or private monitoring address for VDisk compaction.");
}

function actorPath(target: Target): string {
  const pad = (id: number) => String(id).padStart(9, "0");
  return `/node/${target.nodeId}/actors/vdisks/vdisk${pad(target.pdiskId)}_${pad(target.vslotId)}?type=dbmainpage&dbname=LogoBlobs`;
}

// This endpoint mutates on GET. Disable curlrc, retries, globbing, proxies and redirects.
// Keep credentials on the selected host, off the command line and out of tool results.
function monitoringSpec(ctx: ToolkitContext, path: string, submit = false, base = monitorBase(ctx)): CommandSpec {
  const { rootPasswordFile, rootUser } = ctx.profile;
  const url = base.href.replace(/\/$/, "") + path;
  const script = [
    "set -euo pipefail",
    "umask 077",
    "fetch() { curl -q --globoff --noproxy '*' --retry 0 --max-time 12 --max-filesize 8388608 -fsS \"$@\"; }",
  ];
  if (rootPasswordFile) {
    script.push(
      "cookie=$(mktemp)",
      "trap 'rm -f -- \"$cookie\"' EXIT",
      `pass=$(cat -- ${shellQuote(rootPasswordFile)})`,
      "pass=${pass%$'\\r'}",
      "[[ -n $pass && ! $pass =~ [[:cntrl:]] ]]",
      String.raw`escaped=$(printf '%s' "$pass" | sed 's/\\/\\\\/g; s/"/\\"/g')`,
      `code=$(printf '{"user":%s,"password":"%s"}' ${shellQuote(JSON.stringify(rootUser))} "$escaped" | fetch -c "$cookie" -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' --data-binary @- ${shellQuote(base.origin + "/login")})`,
      '[[ $code == 200 ]]',
    );
  }
  const format = submit ? "-o /dev/null -w '%{http_code}\\n%{redirect_url}'" : "-w '\\n%{http_code}'";
  script.push(`fetch ${rootPasswordFile ? '-b "$cookie" ' : ""}${format} ${shellQuote(url)}`);
  return bash(script.join("\n"), {
    description: submit ? "Submit FULL LogoBlobs compaction" : "Inspect VDisk monitoring",
    timeoutMs: 30_000,
    allowFailure: true,
  });
}

async function request(ctx: ToolkitContext, path: string, base?: URL): Promise<string> {
  const result = await ctx.client.run(monitoringSpec(ctx, path, false, base));
  if (!result.ok || result.timedOut) throw new Error("VDisk monitoring request failed.");
  if (!result.stdout.endsWith("\n200")) throw new Error("Unexpected VDisk monitoring status.");
  return result.stdout.slice(0, -4);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function estimateReclaimableBytes(ctx: ToolkitContext, target: Target): Promise<number | null> {
  try {
    const raw = await request(ctx, `/node/${target.nodeId}/counters/counters=vdisks/json`);
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || !Array.isArray(data.sensors)) return null;
    // The counters endpoint also returns unrelated histograms and non-string labels.
    const sensors: unknown[] = data.sensors;
    const matches = sensors.filter((item): item is Record<string, unknown> => {
      if (!isRecord(item) || !isRecord(item.labels)) return false;
      const { sensor, group, storagePool, pdisk } = item.labels;
      return sensor === "SpaceInHugeChunksCouldBeFreedViaCompaction" &&
        group === String(target.groupId) && storagePool === target.poolName &&
        pdisk === String(target.pdiskId).padStart(9, "0");
    });
    if (matches.length === 1) return z.number().int().nonnegative().parse(matches[0].value);
  } catch {
    // Older builds may omit the estimate. Never turn missing telemetry into a zero.
  }
  return null;
}

const whiteboard = z.object({
  VDiskStateInfo: z.array(z.object({
    VDiskId: z.object({ GroupID: z.number(), GroupGeneration: z.number() }),
    NodeId: z.number(), PDiskId: z.number(), VDiskSlotId: z.number(),
  }).passthrough()),
});

async function readVDiskInstance(ctx: ToolkitContext, target: Target, pdiskGuid: string, base: URL) {
  const raw = await request(ctx, `/viewer/json/vdiskinfo?node_id=${target.nodeId}&enums=true&ui64=false`, base);
  const { VDiskStateInfo } = whiteboard.parse(JSON.parse(raw));
  const matches = VDiskStateInfo.filter(disk => disk.VDiskId.GroupID === target.groupId);
  const disk = matches[0];
  if (matches.length !== 1 || disk.Guid !== pdiskGuid || disk.VDiskId.GroupGeneration !== target.generation ||
      disk.NodeId !== target.nodeId || disk.PDiskId !== target.pdiskId || disk.VDiskSlotId !== target.vslotId ||
      disk.StoragePoolName !== target.poolName || disk.VDiskState !== "OK" || disk.DiskSpace !== "Green" ||
      disk.Replicated !== true || disk.DonorMode || disk.HasUnreadableBlobs ||
      typeof disk.InstanceGuid !== "string" || !/^[1-9][0-9]*$/.test(disk.InstanceGuid)) {
    throw new Error();
  }
  return disk.InstanceGuid;
}

export async function readVDiskState(ctx: ToolkitContext, target: Target, pdiskGuid: string, direct: URL) {
  try {
    const base = monitorBase(ctx);
    const incarnation = await readVDiskInstance(ctx, target, pdiskGuid, direct);
    // Different local-ydb stacks can reuse PDisk GUIDs. A proxy must reach this exact actor.
    if (base.href !== direct.href && await readVDiskInstance(ctx, target, pdiskGuid, base) !== incarnation) {
      throw new Error();
    }

    const page = await request(ctx, actorPath(target));
    const text = page.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const match = /Database Full Compaction State (No compaction|In progress) Commit Wait Queue (\d+) Requests in progress (\d+)/.exec(text);
    if (!match || !page.includes("dbname=LogoBlobs&action=compact")) throw new Error();
    return { incarnation, busy: match[1] !== "No compaction" || match[2] !== "0" || match[3] !== "0" };
  } catch {
    throw new Error("Cannot verify a healthy matching VDisk and its LogoBlobs compaction state.");
  }
}

export function compactionSpec(ctx: ToolkitContext, target: Target): CommandSpec {
  return monitoringSpec(ctx, actorPath(target) + "&action=compact", true);
}

export function acknowledged(ctx: ToolkitContext, target: Target, response: string): boolean {
  try {
    const path = actorPath(target);
    const [status, location] = response.split("\n");
    if (status !== "303" || !location) return false;
    const redirect = new URL(location);
    const expected = new URL(monitorBase(ctx).href.replace(/\/$/, "") + path);
    return redirect.origin === expected.origin && redirect.pathname === expected.pathname &&
      redirect.searchParams.get("type") === "dbmainpage" && redirect.searchParams.get("dbname") === "LogoBlobs" &&
      !redirect.searchParams.has("action");
  } catch {
    return false;
  }
}
