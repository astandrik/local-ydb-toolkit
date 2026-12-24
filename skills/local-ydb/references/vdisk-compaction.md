# Compacting one local-ydb VDisk

Use this workflow for a request to reclaim obsolete LogoBlobs on a storage group, including after a Hive reassignment. Check that the selected server advertises `local_ydb_compact_vdisk`. If it does not, limit the investigation to read-only checks and report the missing capability.

## Choose the operation

- Hive Reassign Groups changes where future tablet writes go. Old blobs can remain readable on previous groups.
- FULL LogoBlobs compaction can reclaim obsolete blobs. Live historical data, unchanged sizes, and temporary additional space use are all possible.
- A table-level `ALTER TABLE … COMPACT`, VDisk defragmentation and a smaller group count are separate operations. In particular, `local_ydb_reduce_storage_groups` rebuilds the stack. Never substitute it for reclamation.

## Inspect and plan

1. Confirm the profile and tenant. For an installed plugin pass an absolute `configPath` unless the MCP server already has one. Run `local_ydb_healthcheck` and `local_ydb_storage_placement`. Record the group, VDisk placement, group allocation, physical disk free space, and an application read you can repeat.
2. Check the recovery plan and available working space. On a non-replicated deployment verify a usable backup before maintenance. A red per-group percentage alone cannot establish that a physical disk is full or that obsolete blobs exist.
3. Record the selected VDisk’s LSM counter baseline if available. Call `local_ydb_compact_vdisk` with the profile and one numeric `groupId`, without confirmation. The tool reads the root database's storage views and the monitoring pages from the selected local or SSH host. It supports a single READY VDisk in an operational `none` group in `<tenantPath>:<storagePoolKind>`. The tool supports a loopback binding for `8765/tcp` or an unpublished port on a private Docker network. For SSH profiles, the remote Docker host must be able to reach `monitoringBaseUrl`. For an unpublished port, set it to `http://<static-private-ip>:8765` and set `network` to the container's only network. The running container's IPv4 address must match its static RFC 1918 address in Docker IPAM. A public port binding blocks this check. Reconnecting the network invalidates the plan. When using a trusted monitoring proxy, keep the loopback binding and ensure the VDisk instances match. Stop on a failed check, ambiguous placement, PDisk decommissioning, ongoing relocation or insufficient headroom.
4. Review the target and both byte counters. The optional HugeChunk estimate in `estimatedReclaimableBytes` can be `null` when unavailable. It is not a forecast of the exact PDisk delta. Obtain explicit approval for that group. Repeat the same arguments with the returned `planId` and `confirm: true`. A changed mapping or VDisk instance requires a fresh review. The fingerprint identifies a target. One MCP process rejects overlapping calls on the same host and static container. Coordinate other processes separately.

## Observe and verify

- Treat `submitted` as acknowledgement only. The monitoring GET with `action=compact` **changes storage**. Never use that URL for a probe, retry, or preview. A timeout or unexpected response means `unknown`. Do not resubmit automatically.
- Rerun the unconfirmed call for the same group. `busy` covers queued and in-progress requests. Wait for idle, verify identity, and compare `groupAllocatedBytes` and `pdiskAvailableBytes` with the baseline after counters settle. An idle sample alone cannot prove a particular request completed.
- A short run can finish between polls. If you miss the busy state, compare the selected VDisk's cumulative `LsmCompactionBytesRead` and `LsmCompactionBytesWritten` from the node's `/counters/counters=vdisks/json` before and after the request. Match the pool, group, PDisk and VDisk instance. Treat a restart or concurrent maintenance as inconclusive. The `SpaceInHugeChunksCouldBeFreedViaCompaction` estimate can lag even after space is released. Never use an unchanged estimate as a reason to run again.
- Repeat the application read and healthcheck. Report measured changes or an inconclusive outcome. There is no undo for a submitted compaction. Stop on uncertainty or degraded health. Review the next group separately.

## Implementation references

YDB 26.1.1.22 implements the [VDisk monitoring action](https://github.com/ydb-platform/ydb/blob/1b5929795302af7040599fec22c55c59dcaaf792/ydb/core/blobstorage/vdisk/skeleton/skeleton_mon_dbmainpage.cpp#L40-L77) and [queue indicators](https://github.com/ydb-platform/ydb/blob/1b5929795302af7040599fec22c55c59dcaaf792/ydb/core/blobstorage/vdisk/skeleton/skeleton_compactionstate.cpp#L114-L151). The [DSTool implementation](https://github.com/ydb-platform/ydb/blob/1b5929795302af7040599fec22c55c59dcaaf792/ydb/apps/dstool/lib/dstool_cmd_vdisk_compact.py) also supports broader requests that include Blocks and Barriers. This tool targets LogoBlobs only.
