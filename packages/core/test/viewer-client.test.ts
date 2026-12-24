import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type RequestListener, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfigSchema, LocalYdbApiClient, resolveProfile } from "../src/index.js";

const servers: Server[] = [];
const directories: string[] = [];
const resource = "/viewer/json/nodelist?database=%2Flocal%2Fexample&enums=true&type=any";
const forwarded = "/node/4" + resource;
const session = "ydb_session_id=synthetic-session";

async function listen(handler: RequestListener): Promise<string> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test listener");
  return `http://127.0.0.1:${address.port}`;
}

afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  for (const dir of directories.splice(0)) await rm(dir, { recursive: true, force: true });
});

async function client(base: string, password = "fixture-password") {
  const dir = await mkdtemp(join(tmpdir(), "viewer-client-"));
  directories.push(dir);
  const rootPasswordFile = join(dir, "private password");
  await writeFile(rootPasswordFile, password + "\n", { mode: 0o600 });
  const profile = resolveProfile(ConfigSchema.parse({
    profiles: { default: { monitoringBaseUrl: base, rootPasswordFile } }
  }));
  return new LocalYdbApiClient(profile);
}

describe("viewer JSON requests", () => {
  it.each(["nodelist", "tenantinfo", "capabilities", "tabletinfo"])(
    "keeps the session and query on the selected origin for %s", async (endpoint) => {
      const password = 'Пример "quote" and \\slash 🐝';
      const path = resource.replace("nodelist", endpoint);
      const requests: string[] = [];
      const base = await listen(async (req, res) => {
        requests.push(`${req.method} ${req.url}`);
        if (req.url === "/login") {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk);
          if (Buffer.concat(chunks).toString() !== JSON.stringify({ user: "root", password })) return res.writeHead(401).end();
          return res.writeHead(200, { "Set-Cookie": session + "; Path=/; HttpOnly; Secure" }).end();
        }
        if (req.headers.cookie !== session) return res.writeHead(401).end();
        if (req.url === "/proxy/ydb" + path) return res.writeHead(307, { Location: "/node/4" + path }).end("ignored");
        res.end('{"checked":true}');
      });
      const viewer = await client(base + "/proxy/ydb/", password);
      expect(await viewer.viewerGet(path, true)).toEqual({ status: "ok", data: { checked: true } });
      expect(requests).toEqual(["POST /login", "GET /proxy/ydb" + path, "GET /node/4" + path]);
    }
  );

  it.each([
    ["proxy only", "proxy_session=fixture; Path=/"],
    ["empty YDB session", "ydb_session_id=; Path=/"],
    ["quoted whitespace", 'ydb_session_id="   "; Path=/'],
    ["cookie for another path", session + "; Path=/other"],
    ["expired session", session + "; Path=/; Max-Age=0"],
  ])("rejects a 200 login with %s before the viewer request", async (_label, value) => {
    const calls: string[] = [];
    const base = await listen((req, res) => {
      calls.push(req.url ?? "");
      if (req.url === "/login") res.setHeader("Set-Cookie", value + "; HttpOnly; Secure");
      res.end("{}");
    });
    const result = await (await client(base)).viewerGet(resource, true);
    expect(result.status).toBe("error");
    expect(calls).toEqual(["/login"]);
    expect(JSON.stringify(result)).not.toContain("synthetic-session");
  });

  it.each([
    ["overlapping valid sessions", "ydb_session_id=second; Path=/viewer", false],
    ["overlapping empty session", "ydb_session_id=; Path=/viewer", false],
    ["disjoint sessions", "ydb_session_id=other; Path=/other", true],
    ["additional proxy cookie", "proxy_session=fixture; Path=/", true],
  ] as const)("checks the number of applicable YDB cookies with %s", async (_label, extra, allowed) => {
    const calls: string[] = [];
    const base = await listen((req, res) => {
      calls.push(req.url ?? "");
      if (req.url === "/login") {
        res.setHeader("Set-Cookie", [session + "; Path=/; HttpOnly; Secure", extra + "; HttpOnly; Secure"]);
      } else if (!req.headers.cookie?.split("; ").includes(session)) {
        return res.writeHead(401).end();
      }
      res.end("{}");
    });
    const viewer = await client(base);
    expect((await viewer.viewerGet(resource, true)).status).toBe(allowed ? "ok" : "error");
    expect(calls).toEqual(allowed ? ["/login", resource] : ["/login"]);
  });

  it("does not follow a node redirect outside the YDB session path", async () => {
    const calls: string[] = [];
    const base = await listen((req, res) => {
      calls.push(req.url ?? "");
      if (req.url === "/login") {
        return res.writeHead(200, { "Set-Cookie": session + "; Path=/viewer; HttpOnly; Secure" }).end();
      }
      if (req.url === resource && req.headers.cookie === session) return res.writeHead(307, { Location: forwarded }).end();
      res.end("{}");
    });
    expect((await (await client(base)).viewerGet(resource, true)).status).toBe("error");
    expect(calls).toEqual(["/login", resource]);
  });

  it.each([
    ["port", "foreign"], ["login", "foreign"], ["changed endpoint", forwarded.replace("nodelist", "tenantinfo")],
    ["lost query", forwarded.split("?")[0]], ["changed tenant", forwarded.replace("example", "other")],
    ["added filter", forwarded + "&database=other"], ["second hop", forwarded],
    ["missing session", ""], ["bad JSON", ""], ["error body", ""], ["other status", ""],
  ])("rejects %s without leaking the response or forwarding credentials", async (scenario, location) => {
    const requests: string[] = [];
    const otherRequests: string[] = [];
    const foreign = await listen((req, res) => {
      otherRequests.push(req.url ?? "");
      res.end("{}");
    });
    const base = await listen((req, res) => {
      requests.push(req.url ?? "");
      if (req.url === "/login") {
        if (scenario === "login") {
          return res.writeHead(307, { Location: foreign + forwarded, "Set-Cookie": session + "; Path=/; HttpOnly; Secure" }).end();
        }
        if (scenario === "missing session") return res.end();
        return res.writeHead(200, { "Set-Cookie": session + "; Path=/; HttpOnly; Secure" }).end();
      }
      if (scenario === "bad JSON") return res.end("synthetic-session");
      if (scenario === "error body") return res.writeHead(403).end("synthetic-session");
      if (scenario === "other status") return res.writeHead(302, { Location: forwarded }).end("{}");
      if (req.url === resource) {
        return res.writeHead(307, { Location: location === "foreign" ? foreign + forwarded : location }).end();
      }
      if (scenario === "second hop" && req.url === forwarded) {
        return res.writeHead(307, { Location: "/node/5" + resource }).end();
      }
      res.end("{}");
    });
    const result = await (await client(base)).viewerGet(resource, true);
    expect(otherRequests).toEqual([]);
    const expected = ["/login"];
    if (!["login", "missing session"].includes(scenario)) expected.push(resource);
    if (scenario === "second hop") expected.push(forwarded);
    expect(requests).toEqual(expected);
    expect(result.status).toBe("error");
    expect(JSON.stringify(result)).not.toMatch(/synthetic-session|private password|fixture-password/);
  });

  it.each([
    ["http://monitoring.example.invalid:8765", false],
    ["http://10.0.0.8:8765", false],
    ["http://localhost:8765", false],
    ["http://127.0.0.1:8765", true],
    ["http://[::1]:8765", true],
    ["https://monitoring.example.invalid:8443", true],
  ] as const)("checks the login transport before executing a command for %s", async (base, allowed) => {
    const viewer = await client(base);
    const run = vi.spyOn(viewer, "run").mockResolvedValue({
      ok: true, command: "", stdout: "[]", stderr: "", exitCode: 0, timedOut: false,
    });
    expect((await viewer.viewerGet(resource, true)).status).toBe(allowed ? "ok" : "error");
    expect(run).toHaveBeenCalledTimes(allowed ? 1 : 0);
    expect((await viewer.viewerGet(resource, false)).status).toBe("ok");
  });

  it("rejects malformed UTF-8 before login", async () => {
    const calls: string[] = [];
    const base = await listen((req, res) => {
      calls.push(req.url ?? "");
      res.writeHead(401).end();
    });
    const viewer = await client(base);
    const file = viewer.profile.rootPasswordFile;
    if (!file) throw new Error("Missing test credential");
    await writeFile(file, Buffer.from([0xc3, 0x28]));
    expect((await viewer.viewerGet(resource, true)).status).toBe("error");
    expect(calls).toEqual([]);
  });

  it.each([200, 307])("bounds chunked HTTP %i bodies even without curl's size check", async (code) => {
    const calls: string[] = [];
    const base = await listen((req, res) => {
      calls.push(req.url ?? "");
      if (req.url !== resource) return res.end("{}");
      res.writeHead(code, { "Transfer-Encoding": "chunked", Location: forwarded });
      const chunk = Buffer.alloc(64 * 1024, " ");
      for (let i = 0; i < 129; i++) res.write(chunk);
      res.end("{}");
    });
    const viewer = await client(base);
    const execute = viewer.run.bind(viewer);
    // Older curl releases ignore --max-filesize for unknown-length bodies.
    vi.spyOn(viewer, "run").mockImplementation((spec) => execute({
      ...spec,
      args: spec.args?.map((arg) => arg.replace("--max-filesize 8388608", "")),
    }));
    expect((await viewer.viewerGet(resource)).status).toBe("error");
    expect(calls).toEqual([resource]);
  });

  it("checks anonymous forwarding without starting a session", async () => {
    const calls: string[] = [];
    const base = await listen((req, res) => {
      calls.push(req.url ?? "");
      if (req.url === resource) return res.writeHead(307, { Location: forwarded }).end();
      res.end("[]");
    });
    const viewer = await client(base);
    expect(await viewer.viewerGet(resource)).toEqual({ status: "ok", data: [] });
    expect(calls).toEqual([resource, forwarded]);
  });

  it("only sends the requested anonymous status check and never follows a redirect", async () => {
    const calls: string[] = [];
    const base = await listen((req, res) => {
      calls.push(req.url ?? "");
      res.writeHead(307, { Location: forwarded }).end("synthetic-session");
    });
    const viewer = await client(base + "/prefix/");
    expect(await viewer.viewerStatus("/viewer/json/whoami")).toBe(307);
    expect(calls).toEqual(["/prefix/viewer/json/whoami"]);
  });

  it("rejects ambiguous monitoring URLs before login or status checks", async () => {
    const calls: string[] = [];
    const base = await listen((req, res) => {
      calls.push(req.url ?? "");
      res.writeHead(401).end();
    });
    for (const invalid of [base + "?query", base + "#fragment", base.replace("://", "://user@")]) {
      const viewer = await client(invalid);
      expect(await viewer.viewerStatus("/viewer/json/whoami")).toBeNull();
      expect((await viewer.viewerGet(resource, true)).status).toBe("error");
    }
    expect(calls).toEqual([]);
  });
});
