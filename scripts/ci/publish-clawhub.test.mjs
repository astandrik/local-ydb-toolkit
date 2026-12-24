import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { publishSkill } from "./publish-clawhub.mjs";

const env = {
  GITHUB_REPOSITORY: "astandrik/local-ydb-toolkit",
  GITHUB_REF: "refs/heads/main",
  GITHUB_SHA: "a".repeat(40),
  DRY_RUN: "false",
};
const version = "1.0.4";
const fingerprint = "b".repeat(64);

function fixture({ status = "would-publish", stages = ["published"], decision = "pass" } = {}) {
  const calls = [];
  const plan = {
    ok: true, slug: "local-ydb", version, fingerprint, status,
    latestVersion: status === "unchanged" ? version : "1.0.3",
  };
  const current = {
    ok: decision === "pass", decision, slug: plan.slug, publisherHandle: "astandrik",
    version, artifact: { sourceFingerprint: fingerprint },
  };
  const run = (...args) => {
    calls.push(args);
    if (args[0] === "whoami") return "astandrik";
    if (args[1] === "publish") {
      return JSON.stringify(args.includes("--dry-run") ? plan : { ...plan, status: "pending-publication" });
    }
    assert.deepEqual(args, ["skill", "publication", "@astandrik/local-ydb", "--version", version, "--json"]);
    return JSON.stringify({ publication: { stage: stages.shift(), version } });
  };
  const options = { env, run, latest: async () => current, wait: async () => {} };
  const uploads = () => calls.filter((args) => args[1] === "publish" && !args.includes("--dry-run"));
  return { options, calls, uploads, plan, current };
}

test("only main changes to the skill can trigger automatic publication", async () => {
  const workflow = await readFile(new URL("../../.github/workflows/publish-clawhub.yml", import.meta.url), "utf8");
  assert.match(workflow, /push:\n    branches: \[main\]\n    paths:\n      - "skills\/local-ydb\/\*\*"/);
  assert.match(workflow, /environment: clawhub/);
  assert.match(workflow, /persist-credentials: false/);
  assert.doesNotMatch(workflow, /pull_request|secrets: inherit|id-token: write/);
  for (const change of [{ GITHUB_REF: "refs/tags/main" }, { GITHUB_REPOSITORY: "other/fork" }, { DRY_RUN: "" }]) {
    const { options, calls } = fixture();
    await assert.rejects(publishSkill({ ...options, env: { ...env, ...change } }), /main branch/);
    assert.deepEqual(calls, []);
  }
});

test("dry runs, the wrong publisher and unknown releases cannot upload", async () => {
  const { options, uploads, plan } = fixture();
  await publishSkill({ ...options, env: { ...env, DRY_RUN: "true" } });
  await assert.rejects(publishSkill({ ...options, run: () => "someone-else" }), /publisher/);
  plan.latestVersion = null;
  await assert.rejects(publishSkill(options), /existing local-ydb/);
  assert.equal(uploads().length, 0);
});

test("matching content checks the live fingerprint without republishing", async () => {
  const { options, uploads, current, plan } = fixture({ status: "unchanged", stages: ["published", "published"] });
  await publishSkill(options);
  current.artifact.sourceFingerprint = "c".repeat(64);
  await assert.rejects(publishSkill(options), /Public latest/);
  plan.latestVersion = "1.0.5";
  await assert.rejects(publishSkill(options), /rollback/);
  assert.equal(uploads().length, 0);
});

test("publishes only the local-ydb folder once and waits for the scanned version", async () => {
  const { options, uploads, calls } = fixture({ stages: ["pending_checks", "finalizing", "published"] });
  await publishSkill(options);
  assert.equal(uploads().length, 1);
  assert.deepEqual(uploads()[0], [
    "skill", "publish", "skills/local-ydb", "--json",
    "--owner", "astandrik", "--slug", "local-ydb", "--name", "Local YDB Toolkit",
    "--source-repo", env.GITHUB_REPOSITORY, "--source-path", "skills/local-ydb",
    "--source-commit", env.GITHUB_SHA, "--source-ref", env.GITHUB_REF,
  ]);
  assert.equal(calls.filter((args) => args[1] === "publication").length, 3);
});

test("surfaces review warnings and stops on a blocked publication", async (t) => {
  const warning = t.mock.method(console, "warn", () => {});
  await publishSkill(fixture({ decision: "fail" }).options);
  assert.match(warning.mock.calls[0].arguments[0], /::warning::.*security-audit/);
  const { options, uploads } = fixture({ stages: ["blocked"] });
  await assert.rejects(publishSkill(options), /blocked/);
  assert.equal(uploads().length, 1);
});

test("waits for the previous latest tag to expire without a second upload", async () => {
  const { options, uploads, current, plan } = fixture({ stages: ["published", "published"] });
  let reads = 0;
  await publishSkill({
    ...options,
    latest: async () => ++reads === 1 ? { ...current, version: plan.latestVersion } : current,
  });
  assert.equal(reads, 2);
  assert.equal(uploads().length, 1);
});
