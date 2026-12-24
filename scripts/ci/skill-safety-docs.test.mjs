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

test("whoami examples discard identity data and keep TLS and redirect checks enabled", () => {
  const curl = commands(ref("verification")).filter((line) => line.startsWith("curl "));
  const status = curl.filter((line) => line.includes("/viewer/json/whoami"));
  assert.equal(status.length, 2);
  assert.equal(status.filter((line) => line.includes("https://")).length, 1);
  for (const line of status) {
    assert.match(line, /^curl --disable /);
    assert.match(line, /--output \/dev\/null /);
    assert.match(line, /--write-out .*%\{http_code\}/);
    assert.doesNotMatch(line, /--user|--cookie|--header/);
  }
  for (const line of curl) {
    assert.doesNotMatch(line, / --(?:insecure|location|location-trusted)\b| -[a-zA-Z]*[kL]/);
    assert.match(line, /--max-time \d+/);
  }
  assert.doesNotMatch(ref("verification"), /action=change_backend|docker restart /);
});

test("Docker examples pin one image and never elevate the operator or remove the active stack", () => {
  const all = ["auth-hardening", "storage-migration", "topology", "verification"].flatMap((name) => commands(ref(name)));
  const runs = all.filter((line) => line.startsWith("docker run "));
  assert.ok(runs.length >= 2);
  const images = new Set();
  for (const line of runs) {
    assert.match(line, / --pull=never /);
    const image = line.match(/ ghcr\.io\/ydb-platform\/local-ydb@sha256:[a-f0-9]{64}(?= |$)/);
    assert.ok(image, "image must have an immutable digest");
    images.add(image[0]);
  }
  assert.equal(images.size, 1);
  assert.doesNotMatch(all.join("\n"), /\bsudo\b|docker rm -f|docker inspect .*docker-inspect-before/);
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
