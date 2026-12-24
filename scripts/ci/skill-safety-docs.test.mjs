import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../../", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const ref = (name) => read(`skills/local-ydb/references/${name}.md`);
const scenarios = ref("mcp-tool-scenarios");
const rootScenarios = read("MCP_TOOL_TEST_SCENARIOS.md");

function section(text, heading) {
  const marker = `## ${heading}\n`;
  assert.ok(text.includes(marker), heading);
  return text.split(marker)[1].split("\n## ")[0];
}

function commands(markdown) {
  return [...markdown.matchAll(/```bash\n([\s\S]*?)\n```/g)]
    .flatMap(([, block]) => block.replace(/\\\n\s*/g, " ").split("\n"));
}

test("manual viewer checks keep certificate verification and do not change the backend", () => {
  const verification = ref("verification");
  assert.doesNotMatch(verification, /action=change_backend|docker restart /);
  assert.doesNotMatch(verification, /CERT_NONE|check_hostname\s*=\s*False|_create_unverified_context/);
});

test("Docker examples pin one image and never elevate the operator or remove the active stack", () => {
  const all = ["auth-hardening", "storage-migration", "topology", "verification"].flatMap((name) => commands(ref(name)));
  const inspected = all.find((line) => line.startsWith("docker image inspect "))?.split(" ").at(-1);
  assert.match(inspected, /^ghcr\.io\/ydb-platform\/local-ydb@sha256:[a-f0-9]{64}$/);
  const helpers = all.filter((line) => line.startsWith("image="));
  assert.deepEqual(helpers, [`image=${inspected}`, `image=${inspected}`]);
  const runs = all.filter((line) => /^docker (?:container )?run /.test(line));
  assert.equal(runs.length, 4);
  for (const line of runs) {
    const args = line.split(/\s+/);
    assert.deepEqual(args.filter((arg) => arg.startsWith("--pull")), ["--pull=never"]);
    assert.deepEqual(args.filter((arg) => arg.startsWith("--platform")), ["--platform=linux/amd64"]);
    const command = args.indexOf("-c");
    const image = command === -1 ? args.at(-1) : args[command - 1];
    assert.equal(image, args.includes("--rm") ? '"$image"' : inspected);
  }
  assert.doesNotMatch(all.join("\n"), /\bsudo\b|docker rm -f|docker inspect .*docker-inspect-before/);
});

test("the schema rehearsal plans creation and generates cleanup only for the inspected fixture", () => {
  const title = "Scenario 1A: Schema Generate and Apply";
  const calls = (text) => section(text, title).split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
  const steps = calls(scenarios);
  assert.deepEqual(steps, calls(rootScenarios));
  assert.deepEqual(steps.map(({ tool }) => tool), [
    "local_ydb_scheme", "local_ydb_generate_schema", "local_ydb_apply_schema",
    "local_ydb_apply_schema", "local_ydb_scheme", "local_ydb_generate_schema",
  ]);
  const [inventory, create, validate, plan, describe, cleanup] = steps.map((step) => step.arguments);
  assert.equal(inventory.action, "list");
  assert.ok(steps.every((step) => step.arguments.profile === "ghcr261-auth" && !step.arguments.confirm));
  assert.equal(validate.action, "validate");
  assert.equal(plan.action, "apply");
  assert.equal(plan.confirm, false);
  assert.equal(plan.script, validate.script);
  assert.equal(create.statements[0].kind, "createTable");
  const { tableName } = create.statements[0];
  assert.ok(plan.script.startsWith("CREATE TABLE `" + tableName + "` ("));
  assert.equal(describe.action, "describe");
  assert.equal(describe.path, "/local/example/" + tableName);
  assert.deepEqual(cleanup.statements, [{ kind: "dropTable", tableName }]);
  assert.equal(cleanup.validate, true);
});

test("restore examples keep synthetic backups inside distinct authenticated fixtures and plan first", () => {
  const backup = section(scenarios, "Scenario 7: Dump and Restore");
  assert.equal(backup, section(rootScenarios, "Scenario 7: Dump and Restore"));
  const calls = backup.split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
  const select = (tool) => calls.filter((entry) => entry.tool === tool).map((entry) => entry.arguments);
  const dumps = select("local_ydb_dump_tenant");
  const restores = select("local_ydb_restore_tenant");
  assert.equal(dumps.length, 2);
  assert.deepEqual(restores.map((entry) => entry.dumpName), dumps.map((entry) => entry.dumpName));
  assert.equal(new Set(dumps.map((entry) => entry.dumpName)).size, 2);
  for (const entry of [...dumps, ...restores]) assert.equal(entry.confirm, false);
  assert.ok(dumps.every((entry) => entry.profile === "fixture-source"));
  assert.ok(restores.every((entry) => entry.profile === "fixture-target"));
  assert.deepEqual(select("local_ydb_auth_check").map((entry) => entry.profile), ["fixture-source", "fixture-target"]);
  assert.ok(calls.findIndex((entry) => entry.tool === "local_ydb_auth_check") < calls.findIndex((entry) => entry.tool === "local_ydb_dump_tenant"));
  assert.equal(restores.find((entry) => entry.describePaths)?.path, ".");
});

test("manual and bundled maintenance scenarios enforce the same approval boundaries", () => {
  for (const title of ["Global Rules", "Scenario 13A: Compact one VDisk", "Scenario 14: Destroy Stack"]) {
    assert.equal(section(scenarios, title), section(rootScenarios, title));
  }
  assert.doesNotMatch(section(scenarios, "Global Rules"), /unless you are deliberately/);
  assert.doesNotMatch(scenarios, /\\u[dD][89a-fA-F][0-9a-fA-F]{2}/);
});
