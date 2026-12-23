import { createHash } from "node:crypto";
import { z } from "zod";
import { healthcheck } from "./checks.js";
import { ydbRootCli } from "./commands.js";
import { runMutating } from "./execution.js";
import { acknowledged, compactionSpec, estimateReclaimableBytes, readVDiskState } from "./vdisk-monitor.js";
import type { MutatingOptions, OperationPlan, ToolkitContext } from "./types.js";

export interface CompactVDiskOptions extends MutatingOptions {
  groupId: number;
  planId?: string;
  signal?: AbortSignal;
}

export interface CompactVDiskResponse extends OperationPlan {
  summary: string;
  executed: boolean;
  outcome: "planned" | "busy" | "submitted" | "unknown";
  planId?: string;
  target: {
    groupId: number;
    generation: number;
    nodeId: number;
    pdiskId: number;
    vslotId: number;
    poolName: string;
  };
  groupAllocatedBytes: number;
  pdiskAvailableBytes: number;
  estimatedReclaimableBytes: number | null;
}

const id = z.number().int().positive().max(0xffff_ffff);
const bytes = z.number().int().nonnegative();
const groupSchema = z.object({
  Generation: id, BoxId: id, StoragePoolId: id, AllocatedSize: bytes,
  ErasureSpecies: z.literal("none"), OperatingStatus: z.literal("FULL"), ExpectedStatus: z.literal("FULL"),
});
const slotSchema = z.object({
  NodeId: id, PDiskId: id, VSlotId: id, GroupGeneration: id, Status: z.literal("READY"),
});
const diskSchema = z.object({ Status: z.literal("ACTIVE"), AvailableSize: bytes.positive() });

async function readOne<T>(ctx: ToolkitContext, view: string, fields: string, filter: string, schema: z.ZodType<T>): Promise<T> {
  const sql = `SELECT ${fields} FROM \`.sys/${view}\` WHERE ${filter} LIMIT 2;`;
  const spec = ydbRootCli(ctx.profile, ["sql", "--format", "json-unicode", "-s", sql], `Inspect ${view}`);
  try {
    const result = await ctx.client.run(spec);
    if (result.ok && !result.timedOut) {
      // The CLI emits one JSON object per line. Multiple matches must fail closed.
      const parsed = schema.safeParse(JSON.parse(result.stdout));
      if (parsed.success) return parsed.data;
    }
  } catch {
    // CLI diagnostics can include connection and credential details.
  }
  throw new Error(`Cannot verify a single eligible ${view} row for VDisk compaction.`);
}

async function resolveTarget(ctx: ToolkitContext, groupId: number) {
  const group = await readOne(ctx, "ds_groups",
    "Generation, BoxId, StoragePoolId, ErasureSpecies, OperatingStatus, ExpectedStatus, AllocatedSize",
    `GroupId = ${groupId}u`, groupSchema);
  const poolName = `${ctx.profile.tenantPath}:${ctx.profile.storagePoolKind}`;
  await readOne(ctx, "ds_storage_pools", "Name",
    `BoxId = ${group.BoxId}ul AND StoragePoolId = ${group.StoragePoolId}ul`,
    z.object({ Name: z.literal(poolName) }));
  const slot = await readOne(ctx, "ds_vslots", "NodeId, PDiskId, VSlotId, GroupGeneration, Status",
    `GroupId = ${groupId}u`, slotSchema);
  if (slot.GroupGeneration !== group.Generation) throw new Error("VDisk generation changed during discovery.");
  const disk = await readOne(ctx, "ds_pdisks", "Status, AvailableSize",
    `NodeId = ${slot.NodeId}u AND PDiskId = ${slot.PDiskId}u`, diskSchema);
  const target = {
    groupId, generation: group.Generation, nodeId: slot.NodeId, pdiskId: slot.PDiskId,
    vslotId: slot.VSlotId, poolName,
  };
  return { target, groupAllocatedBytes: group.AllocatedSize, pdiskAvailableBytes: disk.AvailableSize };
}

// Serialize the check/submit window inside this MCP process. Other clients still need coordination.
const inFlight = new Set<string>();

export async function compactVDisk(
  ctx: ToolkitContext,
  options: CompactVDiskOptions,
): Promise<CompactVDiskResponse> {
  const { mode, ssh, staticContainer } = ctx.profile;
  const key = JSON.stringify([mode, ssh?.host, ssh?.port, staticContainer]);
  if (inFlight.has(key)) throw new Error("Another VDisk check or submission is in flight on this target.");
  inFlight.add(key);
  try {
    return await checkAndSubmit(ctx, options);
  } finally {
    inFlight.delete(key);
  }
}

async function checkAndSubmit(
  ctx: ToolkitContext,
  options: CompactVDiskOptions,
): Promise<CompactVDiskResponse> {
  const groupId = id.parse(options.groupId);
  const confirmed = options.confirm === true;
  if (confirmed && !/^[0-9a-f]{64}$/.test(options.planId ?? "")) {
    throw new Error("Provide the reviewed planId with confirm=true.");
  }
  options.signal?.throwIfAborted();
  const health = await healthcheck(ctx, { noCache: true, timeoutMs: 15_000 });
  if (!health.ok || !health.healthy || health.compatibilityFallback) {
    throw new Error("VDisk compaction requires a fresh GOOD healthcheck.");
  }
  options.signal?.throwIfAborted();
  const placement = await resolveTarget(ctx, groupId);
  const { target } = placement;
  const snapshot = { ...placement, estimatedReclaimableBytes: await estimateReclaimableBytes(ctx, target) };
  const { profile } = ctx;
  const monitor = await readVDiskState(ctx, target);
  // Only identity belongs in the plan ID. Byte counters change during normal writes.
  const planId = createHash("sha256").update(JSON.stringify([
    "FULL", "LogoBlobs", profile.name, profile.mode, profile.ssh?.host, profile.ssh?.port,
    profile.staticContainer, profile.monitoringBaseUrl, target, monitor.incarnation,
  ])).digest("hex");
  const plan: OperationPlan = {
    risk: "high",
    plannedCommands: [`Request FULL LogoBlobs compaction on group ${groupId}, generation ${target.generation}, node ${target.nodeId}, PDisk ${target.pdiskId}, slot ${target.vslotId}.`],
    rollback: ["No undo. Stop further submissions on uncertainty or degraded health. Check the original VDisk before taking recovery action."],
    verification: [
      "Recheck without confirmation. Wait for the LogoBlobs queue and in-progress counters to return to zero.",
      "Compare groupAllocatedBytes and pdiskAvailableBytes separately. Check health and application reads.",
    ],
  };
  if (monitor.busy) {
    return { ...snapshot, ...plan, executed: false, outcome: "busy", summary: "LogoBlobs compaction is already pending or running." };
  }
  if (!confirmed) {
    return { ...snapshot, ...plan, planId, executed: false, outcome: "planned",
      summary: "VDisk is idle. Review this plan before supplying its planId and confirm=true." };
  }
  if (options.planId !== planId) throw new Error("VDisk target changed or planId is stale. Review a new plan.");
  options.signal?.throwIfAborted();
  let accepted = false;
  try {
    const response = await runMutating(ctx, {
      summary: "Submit FULL LogoBlobs compaction.",
      risk: plan.risk,
      specs: [{ ...compactionSpec(ctx, target), signal: options.signal }],
      rollback: plan.rollback,
      verification: plan.verification,
    }, { confirm: confirmed });
    const result = response.results?.[0];
    accepted = Boolean(result?.ok && !result.timedOut && acknowledged(ctx, target, result.stdout));
  } catch {
    // Losing the client after dispatch cannot establish that the actor did nothing.
  }
  return {
    ...snapshot, ...plan, planId, executed: true,
    outcome: accepted ? "submitted" : "unknown",
    summary: accepted
      ? "LogoBlobs compaction submitted. Completion and reclaimed space require separate verification."
      : "VDisk request outcome unknown. Do not retry. Inspect the same VDisk and health first.",
  };
}
