import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const registry = "https://clawhub.ai";
const owner = "astandrik";
const slug = "local-ydb";
const skill = `@${owner}/${slug}`;
const repository = `${owner}/local-ydb-toolkit`;

function runCli(...args) {
  return execFileSync("clawhub", ["--site", registry, "--registry", registry, "--no-input", ...args], {
    encoding: "utf8",
    timeout: 180_000,
  }).trim();
}

async function readLatest() {
  const url = new URL(`/api/v1/skills/${slug}/verify`, registry);
  url.searchParams.set("ownerHandle", owner);
  url.searchParams.set("tag", "latest");
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`ClawHub verification returned HTTP ${response.status}`);
  return response.json();
}

export async function publishSkill({ env, run = runCli, latest = readLatest, wait = sleep }) {
  const { GITHUB_REPOSITORY, GITHUB_REF, GITHUB_SHA, DRY_RUN } = env;
  if (GITHUB_REPOSITORY !== repository || GITHUB_REF !== "refs/heads/main" ||
      !/^[a-f0-9]{40}$/.test(GITHUB_SHA) || !["true", "false"].includes(DRY_RUN)) {
    throw new Error("Expected the toolkit main branch, commit SHA and explicit dry-run mode");
  }
  if (run("whoami") !== owner) throw new Error("Unexpected ClawHub publisher");

  const args = [
    "skill", "publish", `skills/${slug}`, "--json",
    "--owner", owner, "--slug", slug, "--name", "Local YDB Toolkit",
    "--source-repo", repository, "--source-path", `skills/${slug}`,
    "--source-commit", GITHUB_SHA, "--source-ref", GITHUB_REF,
  ];
  const plan = JSON.parse(run(...args, "--dry-run"));
  if (!plan.ok || plan.slug !== slug || !plan.latestVersion ||
      !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(plan.version) || !/^[a-f0-9]{64}$/.test(plan.fingerprint)) {
    throw new Error("Expected a release plan for the existing local-ydb skill");
  }
  if (plan.status === "unchanged" && plan.version !== plan.latestVersion) {
    throw new Error("The files match an older release. Review the rollback manually.");
  }
  if (!["unchanged", "would-publish"].includes(plan.status)) throw new Error("Unexpected ClawHub plan");
  console.log(`${skill}@${plan.version} — ${plan.status}`);
  if (DRY_RUN === "true") return;

  if (plan.status === "would-publish") {
    // Let ClawHub deduplicate by content. Never force a version or re-upload while checks run.
    const result = JSON.parse(run(...args));
    if (!result.ok || !["submitted", "pending-publication", "published", "unchanged"].includes(result.status) ||
        result.slug !== slug || result.version !== plan.version || result.fingerprint !== plan.fingerprint) {
      throw new Error("ClawHub submission differs from the release plan");
    }
  }

  for (let attempt = 0; attempt < 110; attempt++) {
    if (attempt) await wait(30_000);
    const { publication } = JSON.parse(run("skill", "publication", skill, "--version", plan.version, "--json"));
    if (publication.version !== plan.version) throw new Error("Unexpected publication version");
    if (publication.stage === "published") {
      const current = await latest();
      if (current.publisherHandle !== owner || current.slug !== slug) {
        throw new Error("Unexpected public ClawHub skill");
      }
      // The public API can briefly serve the previous tag after the scan finishes.
      if (plan.status === "would-publish" && current.version === plan.latestVersion) continue;
      if (current.version !== plan.version || current.artifact?.sourceFingerprint !== plan.fingerprint) {
        throw new Error("Public latest does not match the submitted skill");
      }
      console.log(`Verified ${skill}@${plan.version} and its source fingerprint on latest.`);
      if (current.ok !== true || current.decision !== "pass") {
        console.warn(`::warning::ClawHub verification did not pass for ${skill}@${plan.version}. Review ${registry}/${owner}/skills/${slug}/security-audit before installing.`);
      }
      return;
    }
    if (!publication.retrying && !["pending_checks", "ready_to_finalize", "finalizing"].includes(publication.stage)) {
      throw new Error(`ClawHub publication stopped at ${publication.stage}`);
    }
  }
  throw new Error(`Timed out waiting for ${skill}@${plan.version}. Check publication status before retrying.`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await publishSkill({ env: process.env });
}
