import { spawn } from "node:child_process";
import { redactCommand, redactText } from "./auth.js";
import { pathRedactions } from "./redactions.js";
import type { ResolvedLocalYdbProfile } from "./validation.js";
import { invalidViewerUrl, viewerBaseUrl } from "./viewer-transport.js";

export interface CommandSpec {
  command: string;
  args?: string[];
  stdin?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  allowFailure?: boolean;
  description?: string;
  redactions?: string[];
}

export interface CommandResult {
  command: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  ok: boolean;
  timedOut: boolean;
}

export type CommandOutputStream = "stdout" | "stderr";
/** Receives raw process output for in-process observation; do not persist or return chunks without redaction. */
export type CommandOutputObserver = (stream: CommandOutputStream, chunk: string) => void;

export interface CommandExecutor {
  run(
    profile: ResolvedLocalYdbProfile,
    spec: CommandSpec,
    outputObserver?: CommandOutputObserver
  ): Promise<CommandResult>;
  display(profile: ResolvedLocalYdbProfile, spec: CommandSpec): string;
}

export function shellQuote(value: string): string {
  if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(value)) {
    return value;
  }
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function commandToShell(spec: CommandSpec): string {
  return [spec.command, ...(spec.args ?? [])].map(shellQuote).join(" ");
}

export function bash(script: string, options: Omit<CommandSpec, "command" | "args"> = {}): CommandSpec {
  return {
    ...options,
    command: "bash",
    args: ["-lc", script]
  };
}

export class ShellCommandExecutor implements CommandExecutor {
  display(profile: ResolvedLocalYdbProfile, spec: CommandSpec): string {
    const redactions = collectRedactions(profile, spec);
    const displaySpec = redactCommandSpec(spec, redactions);
    if (profile.mode === "ssh") {
      const args = sshArgs(profile, commandToShell(displaySpec));
      return redactCommand(["ssh", ...args].map(shellQuote).join(" "), redactions);
    }
    return redactCommand(commandToShell(displaySpec), redactions);
  }

  run(
    profile: ResolvedLocalYdbProfile,
    spec: CommandSpec,
    outputObserver?: CommandOutputObserver
  ): Promise<CommandResult> {
    spec.signal?.throwIfAborted();
    const redactions = collectRedactions(profile, spec);
    const timeoutMs = spec.timeoutMs ?? 30_000;
    const command = profile.mode === "ssh" ? "ssh" : spec.command;
    const args = profile.mode === "ssh" ? sshArgs(profile, commandToShell(spec)) : spec.args ?? [];
    const displayCommand = this.display(profile, spec);

    return new Promise((resolve, reject) => {
      const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      let timedOut = false;
      let aborted = false;
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        spec.signal?.removeEventListener("abort", onAbort);
      };
      const settle = (action: () => void) => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        action();
      };
      const onAbort = () => {
        aborted = true;
        child.kill("SIGTERM");
      };
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill("SIGTERM");
      }, timeoutMs);
      spec.signal?.addEventListener("abort", onAbort, { once: true });
      if (spec.signal?.aborted) {
        onAbort();
      }

      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        stdout += chunk;
        notifyOutputObserver(outputObserver, "stdout", chunk);
      });
      child.stderr.on("data", (chunk: string) => {
        stderr += chunk;
        notifyOutputObserver(outputObserver, "stderr", chunk);
      });
      child.once("error", (error) => {
        settle(() => reject(
          aborted
            ? spec.signal?.reason ?? new Error("Command execution was aborted")
            : error,
        ));
      });
      child.once("close", (exitCode) => {
        const result: CommandResult = {
          command: displayCommand,
          exitCode,
          stdout: redactText(stdout, redactions),
          stderr: redactText(stderr, redactions),
          ok: exitCode === 0,
          timedOut
        };
        settle(() => {
          if (aborted) {
            reject(spec.signal?.reason ?? new Error("Command execution was aborted"));
          } else {
            resolve(result);
          }
        });
      });
      if (spec.stdin) {
        child.stdin.end(spec.stdin);
      } else {
        child.stdin.end();
      }
    });
  }
}

function notifyOutputObserver(
  outputObserver: CommandOutputObserver | undefined,
  stream: CommandOutputStream,
  chunk: string
): void {
  try {
    outputObserver?.(stream, chunk);
  } catch {
    // Output observation is best-effort and must not change command execution.
  }
}

function sshArgs(profile: ResolvedLocalYdbProfile, remoteCommand: string): string[] {
  const ssh = profile.ssh;
  if (!ssh) {
    throw new Error("ssh profile settings are required");
  }
  const args = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=10"];
  if (ssh.port) {
    args.push("-p", String(ssh.port));
  }
  if (ssh.identityFile) {
    args.push("-i", ssh.identityFile);
  }
  args.push(ssh.user ? `${ssh.user}@${ssh.host}` : ssh.host, remoteCommand);
  return args;
}

function collectRedactions(profile: ResolvedLocalYdbProfile, spec: CommandSpec): string[] {
  const profilePathRedactions = pathRedactions(
    profile.authConfigPath,
    profile.dynamicNodeAuthTokenFile,
    profile.rootPasswordFile,
    profile.ssh?.identityFile
  );
  return dedupeRedactions([
    ...profilePathRedactions,
    ...(spec.redactions ?? [])
  ]);
}

function dedupeRedactions(values: Array<string | undefined>): string[] {
  const redactions: string[] = [];
  const seen = new Set<string>();
  for (const value of values.filter((value): value is string => Boolean(value))) {
    for (const candidate of [value, shellQuote(value)]) {
      if (!seen.has(candidate)) {
        seen.add(candidate);
        redactions.push(candidate);
      }
    }
  }
  return redactions.sort((left, right) => right.length - left.length);
}

function redactCommandSpec(spec: CommandSpec, redactions: string[]): CommandSpec {
  return {
    ...spec,
    command: redactText(spec.command, redactions),
    args: spec.args?.map((arg) => redactText(arg, redactions))
  };
}

export interface DockerContainerSummary {
  id?: string;
  image?: string;
  names?: string;
  state?: string;
  status?: string;
  ports?: string;
  networks?: string;
}

export function parseDockerPsJsonLines(output: string): DockerContainerSummary[] {
  return output.split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, string>)
    .map((item) => ({
      id: item.ID,
      image: item.Image,
      names: item.Names,
      state: item.State,
      status: item.Status,
      ports: item.Ports,
      networks: item.Networks
    }));
}

export function parseDockerVolumeLines(output: string): string[] {
  return output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export interface BscPlacement {
  groupIds: number[];
  pdiskIds: number[];
  paths: string[];
}

export interface StoragePoolSummary {
  rawBlock: string;
  boxId?: number;
  storagePoolId?: number;
  name?: string;
  kind?: string;
  numGroups?: number;
  itemConfigGeneration?: number;
}

export function parseBscPlacement(output: string): BscPlacement {
  return {
    groupIds: uniqueNumbers(output.matchAll(/\bGroupId:\s*(\d+)/g)),
    pdiskIds: uniqueNumbers(output.matchAll(/\bPDiskId:\s*(\d+)/g)),
    paths: Array.from(output.matchAll(/\bPath:\s*"([^"]+)"/g), (match) => match[1])
  };
}

export function parseReadStoragePools(output: string): StoragePoolSummary[] {
  const pools: StoragePoolSummary[] = [];
  const marker = "StoragePool {";
  let offset = 0;

  while ((offset = output.indexOf(marker, offset)) !== -1) {
    let depth = 0;
    let end = -1;
    for (let index = offset; index < output.length; index += 1) {
      const char = output[index];
      if (char === "{") {
        depth += 1;
      } else if (char === "}") {
        depth -= 1;
        if (depth === 0) {
          end = index + 1;
          break;
        }
      }
    }
    if (end === -1) {
      break;
    }
    const rawBlock = output.slice(offset, end);
    pools.push({
      rawBlock,
      boxId: matchNumber(rawBlock, /\bBoxId:\s*(\d+)/),
      storagePoolId: matchNumber(rawBlock, /\bStoragePoolId:\s*(\d+)/),
      name: matchString(rawBlock, /\bName:\s*"([^"]+)"/),
      kind: matchString(rawBlock, /\bKind:\s*"([^"]+)"/),
      numGroups: matchNumber(rawBlock, /\bNumGroups:\s*(\d+)/),
      itemConfigGeneration: matchNumber(rawBlock, /\bItemConfigGeneration:\s*(\d+)/)
    });
    offset = end;
  }

  return pools;
}

function uniqueNumbers(matches: IterableIterator<RegExpMatchArray>): number[] {
  return Array.from(new Set(Array.from(matches, (match) => Number(match[1])))).sort((a, b) => a - b);
}

function matchNumber(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  return match ? Number(match[1]) : undefined;
}

function matchString(text: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(text);
  return match?.[1];
}

export class LocalYdbApiClient {
  constructor(
    readonly profile: ResolvedLocalYdbProfile,
    readonly executor: CommandExecutor = new ShellCommandExecutor()
  ) {}

  display(spec: CommandSpec): string {
    return this.executor.display(this.profile, spec);
  }

  run(spec: CommandSpec, outputObserver?: CommandOutputObserver): Promise<CommandResult> {
    return this.executor.run(this.profile, spec, outputObserver);
  }

  docker(args: string[], options: Omit<CommandSpec, "command" | "args"> = {}): CommandSpec {
    return { ...options, command: "docker", args };
  }

  dockerExec(container: string, args: string[], options: Omit<CommandSpec, "command" | "args"> = {}): CommandSpec {
    return this.docker(["exec", container, ...args], options);
  }

  async dockerPs(): Promise<DockerContainerSummary[]> {
    const result = await this.run(this.docker(["ps", "-a", "--format", "{{json .}}"], {
      allowFailure: true,
      description: "List Docker containers"
    }));
    assertDockerCommandSucceeded(result, "List Docker containers");
    if (!result.stdout.trim()) {
      return [];
    }
    return parseDockerPsJsonLines(result.stdout);
  }

  async dockerVolumes(): Promise<string[]> {
    const result = await this.run(this.docker(["volume", "ls", "--format", "{{.Name}}"], {
      allowFailure: true,
      description: "List Docker volumes"
    }));
    assertDockerCommandSucceeded(result, "List Docker volumes");
    return parseDockerVolumeLines(result.stdout);
  }

  async dockerInspect(names: string[]): Promise<unknown[]> {
    if (names.length === 0) {
      return [];
    }
    const result = await this.run(this.docker(["inspect", ...names], {
      allowFailure: true,
      description: "Inspect local-ydb containers"
    }));
    assertDockerCommandSucceeded(result, "Inspect local-ydb containers");
    if (!result.stdout.trim()) {
      return [];
    }
    return JSON.parse(result.stdout) as unknown[];
  }

  async viewerGet(pathAndQuery: string, authenticated = false): Promise<{ status: "ok" | "error"; data?: unknown; error?: string }> {
    const spec = viewerJsonCommand(this.profile, pathAndQuery, authenticated);
    if (!spec) {
      return { status: "error", error: invalidViewerUrl };
    }
    const result = await this.run(spec);
    if (!result.ok || result.timedOut) {
      return { status: "error", error: "YDB viewer request failed. Check the endpoint, credentials and redirect target." };
    }
    try {
      return { status: "ok", data: JSON.parse(result.stdout) };
    } catch {
      return { status: "error", error: "YDB viewer returned invalid JSON." };
    }
  }

  async viewerStatus(pathAndQuery: string): Promise<number | null> {
    const url = viewerUrl(this.profile, pathAndQuery);
    if (!url) return null;
    const result = await this.run(bash(`curl -q --globoff --noproxy '*' --max-time 10 -sS -o /dev/null -w '%{http_code}' ${shellQuote(url.href)}`, {
      allowFailure: true,
      description: "Fetch YDB viewer HTTP status"
    }));
    const code = result.stdout.trim();
    return result.ok && !result.timedOut && /^[1-5][0-9]{2}$/.test(code) ? Number(code) : null;
  }
}

function assertDockerCommandSucceeded(result: CommandResult, operation: string): void {
  if (!result.ok) {
    throw new Error(`${operation} failed.`);
  }
}

function viewerUrl(profile: ResolvedLocalYdbProfile, pathAndQuery: string, authenticated = false): URL | undefined {
  const base = viewerBaseUrl(profile, authenticated);
  if (!base || !/^\/viewer\/json\/[a-zA-Z0-9_-]+(?:\?[^#\s\\]*)?$/.test(pathAndQuery)) {
    return undefined;
  }
  return new URL(base.href.replace(/\/+$/, "") + pathAndQuery);
}

function viewerJsonCommand(profile: ResolvedLocalYdbProfile, pathAndQuery: string, authenticated: boolean): CommandSpec | undefined {
  const passwordFile = authenticated ? profile.rootPasswordFile : undefined;
  const url = viewerUrl(profile, pathAndQuery, Boolean(passwordFile));
  if (!url) return undefined;
  const script = [
    "set -euo pipefail",
    "umask 077",
    // Limit files at write time even on curl versions that trust Content-Length.
    "ulimit -c 0 && ulimit -f 8192 || exit 1",
    "dir=$(mktemp -d) || exit 1",
    "trap 'rm -f -- \"$dir/session\" \"$dir/body\"; rmdir -- \"$dir\"' EXIT",
    "fetch() { curl -q --globoff --noproxy '*' --retry 0 --max-time 9 --max-filesize 8388608 -fsS \"$@\"; }",
  ];
  if (passwordFile) {
    // Encode on the selected host. Only the file path, never its contents, crosses SSH.
    const encodeLogin = [
      "raw = STDIN.read(65537).to_s.force_encoding(Encoding::UTF_8)",
      "abort if raw.bytesize > 65536 || !raw.valid_encoding? || raw.chomp.empty?",
      "print JSON.generate(user: ARGV.fetch(0), password: raw.chomp)",
    ].join("; ");
    script.push(
      `payload=$(ruby -rjson -e ${shellQuote(encodeLogin)} -- ${shellQuote(profile.rootUser)} < ${shellQuote(passwordFile)}) || exit 1`,
      `login=$(printf '%s' "$payload" | fetch -c "$dir/session" -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' --data-binary @- ${shellQuote(url.origin + "/login")}) || exit 1`,
      "unset payload",
      "[[ $login == 200 ]] || exit 1",
      // The curl jar can also contain proxy cookies. Require a live YDB session
      // for each path, including the node route after a redirect.
      `origin=${shellQuote(url.origin)}`,
      "has_ydb_session() {",
      '  local path=${1#"$origin"}',
      "  awk -F '\\t' -v path=\"${path%%\\?*}\" -v now=\"$(date +%s)\" '",
      '    $6 == "ydb_session_id" && ($5 == 0 || $5 > now) {',
      '      prefix = $3 (substr($3, length($3)) == "/" ? "" : "/")',
      '      if (path != $3 && index(path, prefix) != 1) next',
      '      matches++',
      '      value = $7',
      '      gsub(/^[[:space:]]*"?|"?[[:space:]]*$/, "", value)',
      '      valid = value ~ /[^[:space:]]/',
      "    } END { exit !(matches == 1 && valid) }' \"$dir/session\"",
      "}",
    );
  }
  // YDB forwards one GET to /node/<id> plus the original URI. Build the only
  // permitted follow-up from the trusted origin and query, never from Location.
  script.push(
    "read_viewer() {",
    ...(passwordFile ? ['  has_ydb_session "$1" || return 1'] : []),
    `  fetch ${passwordFile ? '-b "$dir/session" ' : ""}-o "$dir/body" -w '%{http_code}:%{redirect_url}' "$1"`,
    "}",
    `result=$(read_viewer ${shellQuote(url.href)}) || exit 1`,
    "if [[ $result == 307:* ]]; then",
    `  prefix=${shellQuote(url.origin + "/node/")}`,
    '  location=${result#307:}',
    '  node=${location#"$prefix"}',
    '  node=${node%%/*}',
    '  [[ $node =~ ^[0-9]+$ ]] || exit 1',
    `  expected="$prefix$node"${shellQuote(pathAndQuery.split("?")[0] + url.search)}`,
    '  [[ "$location" == "$expected" ]] || exit 1',
    '  result=$(read_viewer "$expected") || exit 1',
    "fi",
    '[[ "$result" == "200:" ]] || exit 1',
    '[[ $(wc -c < "$dir/body") -le 8388608 ]] || exit 1',
    'cat -- "$dir/body"',
  );
  return bash(script.join("\n"), {
    allowFailure: true,
    description: passwordFile ? "Fetch authenticated YDB viewer JSON" : "Fetch YDB viewer JSON",
    redactions: passwordFile ? [passwordFile] : [],
  });
}
