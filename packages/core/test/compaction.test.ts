import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  commandToShell, compactVDisk, ConfigSchema, createContext, ShellCommandExecutor,
  type CommandResult, type CommandSpec, type ResolvedLocalYdbProfile,
} from "../src/index.js";

const groupId = 2147483661;
const pool = "/local/demo:hdd";
const pdiskGuid = "11122233344455566677";
const base = "http://127.0.0.1:8765";
const actor = "/node/1/actors/vdisks/vdisk000000002_000001010?type=dbmainpage&dbname=LogoBlobs";
const idle = "<div>Database Full Compaction</div><table><tr><td>State</td><td><span>No compaction</span></td></tr>" +
  "<tr><td>Commit Wait Queue</td><td>0</td></tr><tr><td>Requests in progress</td><td>0</td></tr></table>" +
  '<a href="?type=dbmainpage&dbname=LogoBlobs&action=compact">Run Full Compaction</a>';

class Fixture extends ShellCommandExecutor {
  calls: string[] = [];
  health = "GOOD";
  containerId = "a".repeat(64);
  directInstance?: string;
  networkInfo?: Record<string, unknown>;
  onActorRead?: () => void;
  inspectDelay?: Promise<unknown>;
  rows = {
    ds_groups: { Generation: 3, BoxId: "1", StoragePoolId: "2", AllocatedSize: 5000000000,
      ErasureSpecies: "none", OperatingStatus: "FULL", ExpectedStatus: "FULL" },
    ds_storage_pools: { Name: pool },
    ds_vslots: { NodeId: 1, PDiskId: 2, VSlotId: 1010, GroupGeneration: 3, Status: "READY" },
    ds_pdisks: { Status: "ACTIVE", DecommitStatus: "DECOMMIT_NONE", Guid: pdiskGuid, AvailableSize: 12000000000 },
  };
  disk = {
    VDiskId: { GroupID: groupId, GroupGeneration: 3 }, NodeId: 1, PDiskId: 2, VDiskSlotId: 1010,
    StoragePoolName: pool, Guid: pdiskGuid, InstanceGuid: "12345678901234567890", DiskSpace: "Green", Replicated: true,
    VDiskState: "OK", DonorMode: false,
  };
  page = idle;
  duplicate = false;
  ack = "303\n" + base + actor;
  timedOut = false;
  get requests() { return this.calls.filter(s => s.includes("action=compact")); }

  override async run(profile: ResolvedLocalYdbProfile, spec: CommandSpec): Promise<CommandResult> {
    const command = commandToShell(spec);
    this.calls.push(command);
    const submit = command.includes("&action=compact");
    let stdout: string;
    if (command.includes("docker inspect")) {
      await this.inspectDelay;
      stdout = JSON.stringify({
        id: this.containerId, bindings: [{ HostIp: "127.0.0.1", HostPort: String(profile.ports.monitoring) }],
        ...this.networkInfo,
      });
    } else if (command.includes("healthcheck")) stdout = JSON.stringify({ self_check_result: this.health });
    else if (command.includes("counters=vdisks")) stdout = JSON.stringify({ sensors: [
      { labels: { sensor: "Other", group: 7 }, hist: { buckets: [] } },
      { labels: { sensor: "SpaceInHugeChunksCouldBeFreedViaCompaction", group: "10" }, value: 42 },
      { labels: { sensor: "SpaceInHugeChunksCouldBeFreedViaCompaction", group: String(groupId),
        pdisk: "000000002", storagePool: pool }, value: 1200 },
    ] }) + "\n200";
    else if (command.includes("vdiskinfo?")) {
      const direct = command.includes(`http://127.0.0.1:${profile.ports.monitoring}/viewer/`);
      const disk = direct && this.directInstance ? { ...this.disk, InstanceGuid: this.directInstance } : this.disk;
      stdout = JSON.stringify({ VDiskStateInfo: [disk] }) + "\n200";
    } else if (command.includes(actor)) {
      if (!submit) this.onActorRead?.();
      stdout = submit ? this.ack : this.page + "\n200";
    } else {
      const row = Object.entries(this.rows).find(([name]) => command.includes(name));
      if (!row) throw Error("Unexpected command");
      stdout = JSON.stringify(row[1]) + "\n";
      if (row[0] === "ds_vslots" && this.duplicate) stdout += stdout;
    }
    return { command: this.display(profile, spec), ok: true, timedOut: submit && this.timedOut,
      exitCode: 0, stdout, stderr: "private diagnostic" };
  }
}

function setup() {
  const executor = new Fixture();
  const config = ConfigSchema.parse({
    profiles: { default: { tenantPath: "/local/demo", mode: "ssh", ssh: { host: "example.test", identityFile: "/secret/id" },
      rootPasswordFile: "/secret/credential" } },
  });
  return { ctx: createContext("default", executor, config), executor };
}

function privateSetup() {
  const { ctx, executor } = setup();
  const address = "172.20.2.7";
  const endpoint = {
    NetworkID: "b".repeat(64), EndpointID: "c".repeat(64),
    IPAddress: address, IPAMConfig: { IPv4Address: address },
  };
  const url = "http://" + address + ":8765";
  ctx.profile.monitoringBaseUrl = url;
  executor.ack = "303\n" + url + actor;
  const inspect = {
    running: true, bindings: null, requested: [{ HostIp: "127.0.0.1", HostPort: "8765" }],
    mode: ctx.profile.network, networks: { [ctx.profile.network]: endpoint },
  };
  executor.networkInfo = inspect;
  return { ctx, executor, inspect, endpoint, url };
}

describe("FULL LogoBlobs compaction", () => {
  it("uses the configured Docker address with an unpublished monitor and pins its endpoint", async () => {
    const { ctx, executor, inspect, url } = privateSetup();
    executor.networkInfo = { ...inspect, requested: null };
    const plan = await compactVDisk(ctx, { groupId });
    expect(plan).toMatchObject({ executed: false, outcome: "planned" });
    expect(executor.requests).toHaveLength(0);
    expect(executor.calls.filter(s => s.includes("/viewer/json/vdiskinfo"))).toHaveLength(1);
    expect(executor.calls.some(s => s.includes("http://127.0.0.1:8765"))).toBe(false);
    const result = await compactVDisk(ctx, { groupId, confirm: true, planId: plan.planId });
    expect(result.outcome).toBe("submitted");
    expect(executor.requests).toHaveLength(1);
    expect(executor.requests[0]).toContain(url + actor + "&action=compact");
    expect(JSON.stringify([plan, result])).not.toContain(url);
  });

  it.each([
    { running: false },
    { bindings: [{ HostIp: "0.0.0.0", HostPort: "8765" }] },
    { requested: [{ HostIp: "", HostPort: "8765" }] },
    { mode: "another" },
    { networks: {} },
  ])("rejects unsafe Docker monitoring without a login, case %#", async invalid => {
    const { ctx, executor, inspect } = privateSetup();
    executor.networkInfo = { ...inspect, ...invalid };
    await expect(compactVDisk(ctx, { groupId })).rejects.toThrow(/container/);
    expect(executor.calls).toHaveLength(1);
  });

  it.each([
    (p: ReturnType<typeof privateSetup>) => { p.ctx.profile.monitoringBaseUrl = base; },
    (p: ReturnType<typeof privateSetup>) => { p.ctx.profile.monitoringBaseUrl += "/proxy"; },
    (p: ReturnType<typeof privateSetup>) => { p.ctx.profile.network = "elsewhere"; },
    (p: ReturnType<typeof privateSetup>) => { p.endpoint.IPAMConfig.IPv4Address = "172.20.2.8"; },
    (p: ReturnType<typeof privateSetup>) => { p.inspect.networks.extra = p.endpoint; },
    (p: ReturnType<typeof privateSetup>) => {
      p.endpoint.IPAMConfig.IPv4Address = p.endpoint.IPAddress = "172.32.0.1";
      p.ctx.profile.monitoringBaseUrl = "http://172.32.0.1:8765";
    },
  ])("never sends credentials to an unverified private address, case %#", async change => {
    const p = privateSetup();
    change(p);
    await expect(compactVDisk(p.ctx, { groupId })).rejects.toThrow(/container/);
    expect(p.executor.calls).toHaveLength(1);
  });

  it.each([
    { IPAMConfig: null },
    { NetworkID: undefined },
    { EndpointID: undefined },
  ])("rejects incomplete Docker endpoint metadata before login, case %#", async invalid => {
    const { ctx, executor, inspect, endpoint } = privateSetup();
    executor.networkInfo = { ...inspect, networks: { [ctx.profile.network]: { ...endpoint, ...invalid } } };
    await expect(compactVDisk(ctx, { groupId })).rejects.toThrow(/container/);
    expect(executor.calls).toHaveLength(1);
  });

  it("invalidates a private plan if Docker reconnects the same IP", async () => {
    const { ctx, executor, endpoint } = privateSetup();
    const { planId } = await compactVDisk(ctx, { groupId });
    endpoint.EndpointID = "d".repeat(64);
    await expect(compactVDisk(ctx, { groupId, confirm: true, planId })).rejects.toThrow(/stale/);
    expect(executor.requests).toHaveLength(0);
  });

  it("rechecks the private attachment after reading the actor and before submission", async () => {
    const { ctx, executor, endpoint } = privateSetup();
    const { planId } = await compactVDisk(ctx, { groupId });
    executor.onActorRead = () => { endpoint.NetworkID = "e".repeat(64); };
    await expect(compactVDisk(ctx, { groupId, confirm: true, planId })).rejects.toThrow(/network changed/);
    expect(executor.requests).toHaveLength(0);
  });

  it("binds an idle plan to the reviewed target, rechecks it, and submits only once", async () => {
    const { ctx, executor } = setup();
    const planned = await compactVDisk(ctx, { groupId });
    expect(planned).toMatchObject({
      outcome: "planned", executed: false, risk: "high", groupAllocatedBytes: 5000000000,
      pdiskAvailableBytes: 12000000000, estimatedReclaimableBytes: 1200,
      target: { groupId, generation: 3, nodeId: 1, pdiskId: 2, vslotId: 1010, poolName: pool },
    });
    expect(planned.planId).toMatch(/^[a-f0-9]{64}$/);
    expect(executor.requests).toHaveLength(0);
    executor.rows.ds_groups.AllocatedSize += 1;
    const result = await compactVDisk(ctx, { groupId, planId: planned.planId, confirm: true });
    expect(result).toMatchObject({ executed: true, outcome: "submitted", groupAllocatedBytes: 5000000001 });
    expect(executor.calls.filter(s => s.includes("ds_vslots"))).toHaveLength(2);
    expect(executor.requests).toHaveLength(1);
    expect(executor.requests[0]).toContain(base + actor + "&action=compact");
    expect(executor.requests[0]).not.toMatch(/--location| -L |dbname=(Blocks|Barriers)|defrag/);
    expect(JSON.stringify([planned, result])).not.toMatch(/secret|credential|private diagnostic|action=compact/);
  });

  it.each([
    (e: Fixture) => { e.health = "DEGRADED"; },
    (e: Fixture) => { e.rows.ds_groups.ErasureSpecies = "block-4-2"; },
    (e: Fixture) => { e.rows.ds_storage_pools.Name = "/local/another:hdd"; },
    (e: Fixture) => { e.rows.ds_groups.ExpectedStatus = "DEGRADED"; },
    (e: Fixture) => { e.rows.ds_groups.StoragePoolId = "18446744073709551616"; },
    (e: Fixture) => { e.rows.ds_vslots.GroupGeneration++; },
    (e: Fixture) => { e.rows.ds_vslots.Status = "REPLICATING"; },
    (e: Fixture) => { e.duplicate = true; },
    (e: Fixture) => { e.rows.ds_pdisks.AvailableSize = 0; },
    (e: Fixture) => { e.rows.ds_pdisks.DecommitStatus = "DECOMMIT_IMMINENT"; },
    (e: Fixture) => { e.disk.Guid = "11122233344455566678"; },
    (e: Fixture) => { e.rows.ds_pdisks.Guid = e.disk.Guid = "11122233344455566678"; },
    (e: Fixture) => { e.containerId = "b".repeat(64); },
    (e: Fixture) => { e.disk.DonorMode = true; },
    (e: Fixture) => { e.disk.VDiskSlotId++; },
    (e: Fixture) => { e.disk.InstanceGuid = "12345678901234567891"; },
    (e: Fixture) => { e.page = "<html>please sign in</html>"; },
  ])("blocks unsafe or stale targets, case %#", async change => {
    const { ctx, executor } = setup();
    const { planId } = await compactVDisk(ctx, { groupId });
    change(executor);
    await expect(compactVDisk(ctx, { groupId, confirm: true, planId })).rejects.toThrow();
    expect(executor.requests).toHaveLength(0);
  });

  it("preserves Uint64 identifiers in storage discovery", async () => {
    const { ctx, executor } = setup();
    executor.rows.ds_groups.BoxId = "4294967296";
    executor.rows.ds_groups.StoragePoolId = "18446744073709551615";
    await expect(compactVDisk(ctx, { groupId })).resolves.toMatchObject({ outcome: "planned" });
    expect(executor.calls.find(command => command.includes("ds_storage_pools")))
      .toContain("BoxId = 4294967296ul AND StoragePoolId = 18446744073709551615ul");
  });

  it("rejects a monitoring endpoint with matching coordinates but a different physical disk", async () => {
    const { ctx, executor } = setup();
    executor.disk.Guid = "11122233344455566678";
    await expect(compactVDisk(ctx, { groupId })).rejects.toThrow(/VDisk/);
    expect(executor.calls.some(command => command.includes(actor))).toBe(false);
  });

  it("matches the VDisk instance behind a monitoring proxy even when two stacks share a PDisk GUID", async () => {
    const { ctx, executor } = setup();
    ctx.profile.monitoringBaseUrl = "https://proxy.test/ydb";
    executor.rows.ds_pdisks.Guid = executor.disk.Guid = "1";
    const { planId } = await compactVDisk(ctx, { groupId });
    expect(planId).toBeDefined();
    executor.directInstance = "12345678901234567891";
    await expect(compactVDisk(ctx, { groupId, planId, confirm: true })).rejects.toThrow(/VDisk/);
    expect(executor.requests).toHaveLength(0);
  });

  it("refuses a second request if compaction started after the plan", async () => {
    const { ctx, executor } = setup();
    const { planId } = await compactVDisk(ctx, { groupId });
    executor.page = idle.replace("No compaction", "In progress").replace("<td>0", "<td>1");
    const result = await compactVDisk(ctx, { groupId, confirm: true, planId });
    expect(result).toMatchObject({ executed: false, outcome: "busy" });
    expect(result.planId).toBeUndefined();
    expect(executor.requests).toHaveLength(0);
  });

  it.each(["timeout", "wrong redirect", "html"])("never retries after %s", async mode => {
    const { ctx, executor } = setup();
    const { planId } = await compactVDisk(ctx, { groupId });
    if (mode === "timeout") executor.timedOut = true;
    if (mode === "wrong redirect") executor.ack = "303\nhttps://other.invalid" + actor;
    if (mode === "html") executor.ack = "200\n";
    expect(await compactVDisk(ctx, { groupId, planId, confirm: true }))
      .toMatchObject({ executed: true, outcome: "unknown" });
    expect(executor.requests).toHaveLength(1);
  });

  it("uses the configured login, never follows the action redirect and keeps secrets out of results", async () => {
    const dir = mkdtempSync(join(tmpdir(), "vdisk-test-"));
    const file = join(dir, "password file");
    const password = 'demo "\\ $HOME';
    writeFileSync(file, password + "\n", { mode: 0o600 });
    const requests: string[] = [];
    let logins = 0;
    const server = createServer(async (req, res) => {
      if (req.url === "/login" && req.method === "POST") {
        let body = "";
        for await (const chunk of req) body += chunk;
        if (body !== JSON.stringify({ user: "root", password })) {
          res.writeHead(401).end();
          return;
        }
        logins++;
        res.setHeader("Set-Cookie", "ydb_session_id=synthetic-cookie; Path=/; HttpOnly; Secure");
        res.end();
        return;
      }
      if (req.headers.cookie !== "ydb_session_id=synthetic-cookie" || req.method !== "GET") {
        res.writeHead(401).end();
        return;
      }
      requests.push(req.url ?? "");
      if (req.url?.startsWith("/viewer/json/vdiskinfo?")) {
        res.end(JSON.stringify({ VDiskStateInfo: [new Fixture().disk] }));
      } else if (req.url === actor) {
        res.end(idle);
      } else if (req.url === actor + "&action=compact") {
        res.writeHead(303, { Location: actor }).end();
      } else {
        res.writeHead(404).end();
      }
    });
    try {
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
      });
      const address = server.address();
      if (!address || typeof address === "string") throw Error("No local listener");
      const real = new ShellCommandExecutor();
      const fixture = new Fixture();
      const ctx = createContext(undefined, {
        display: real.display.bind(real),
        run: (profile, spec) => spec.description?.includes("VDisk monitoring") ||
          spec.description?.includes("LogoBlobs compaction")
          ? real.run(profile, spec) : fixture.run(profile, spec),
      }, ConfigSchema.parse({ profiles: { default: {
        tenantPath: "/local/demo", rootPasswordFile: file,
        ports: { monitoring: address.port },
      } } }));
      const plan = await compactVDisk(ctx, { groupId });
      expect(requests).toHaveLength(3);
      expect(plan.estimatedReclaimableBytes).toBeNull();
      const submission = await compactVDisk(ctx, { groupId, confirm: true, planId: plan.planId });
      expect(submission.outcome).toBe("submitted");
      expect(requests).toHaveLength(7);
      expect(requests.at(-1)).toBe(actor + "&action=compact");
      expect(logins).toBe(7);
      expect(JSON.stringify([plan, submission])).not.toMatch(/synthetic-cookie|password file|\$HOME/);
    } finally {
      if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    [{}, { ssh: { host: "unused.test" } }],
    [{ mode: "ssh", ssh: { host: "example.test", user: "ops" } }, { mode: "ssh", ssh: { host: "ops@example.test", port: 22 } }],
    [{}, { staticContainer: "aaaaaaaaaaaa" }],
  ])("serializes checks and submissions for one container across profiles, case %#", async (a, b) => {
    const executor = new Fixture();
    const config = ConfigSchema.parse({ profiles: {
      default: { tenantPath: "/local/demo", ...a }, alias: { tenantPath: "/local/demo", ...b },
    } });
    const first = createContext("default", executor, config);
    const second = createContext("alias", executor, config);
    const planA = await compactVDisk(first, { groupId });
    const planB = await compactVDisk(second, { groupId });
    const submission = compactVDisk(first, { groupId, confirm: true, planId: planA.planId });
    await expect(compactVDisk(second, { groupId, confirm: true, planId: planB.planId })).rejects.toThrow(/in flight/);
    await expect(submission).resolves.toMatchObject({ outcome: "submitted" });
    expect(executor.requests).toHaveLength(1);
    await expect(compactVDisk(second, { groupId })).resolves.toMatchObject({ outcome: "planned" });
  });

  it("rejects an overlapping submission even when its Docker lookup finishes after the first submission", async () => {
    const { ctx, executor } = setup();
    const { planId } = await compactVDisk(ctx, { groupId });
    const first = compactVDisk(ctx, { groupId, confirm: true, planId });
    executor.inspectDelay = first;
    await expect(compactVDisk(ctx, { groupId, confirm: true, planId })).rejects.toThrow(/in flight/);
    await expect(first).resolves.toMatchObject({ outcome: "submitted" });
    expect(executor.requests).toHaveLength(1);
  });

  it("never dispatches after cancellation or an unsuccessful preflight", async () => {
    const { ctx, executor } = setup();
    const { planId } = await compactVDisk(ctx, { groupId });
    executor.health = "DEGRADED";
    await expect(compactVDisk(ctx, { groupId, planId, confirm: true })).rejects.toThrow(/GOOD/);
    executor.health = "GOOD";
    const controller = new AbortController();
    const running = compactVDisk(ctx, { groupId, planId, confirm: true, signal: controller.signal });
    controller.abort();
    await expect(running).rejects.toThrow();
    expect(executor.requests).toHaveLength(0);
  });

  it("does not accept plain confirmation or invalid numeric targets in core", async () => {
    const { ctx, executor } = setup();
    await expect(compactVDisk(ctx, { groupId, confirm: true })).rejects.toThrow(/planId/);
    await expect(compactVDisk(ctx, { groupId: 2 ** 32 })).rejects.toThrow();
    expect(executor.calls).toHaveLength(0);
  });
});
