# Verification Reference

## Tenant and Node State

For monitoring-only access, skip the CLI calls. With permission to run the
YDB CLI and database admin check, start with these individual operations.
Neither requires a viewer session.

```json
{ "tool": "local_ydb_database_status", "arguments": { "profile": "<profile>" } }
{ "tool": "local_ydb_healthcheck", "arguments": { "profile": "<profile>" } }
```

`local_ydb_healthcheck` wraps YDB's built-in `monitoring healthcheck --format json` self-check. Treat `selfCheckResult=GOOD` as the main database-level green signal; for other results, route by issue type before trying ad hoc shell diagnostics.

For an isolated development stack, use a read-only HTTP client on the
selected host. Verify its loopback port first. Send only these anonymous
requests with a ten-second timeout, no cookies and no redirects.

| Request on the local viewer | Check in the JSON response |
|---|---|
| `GET /viewer/json/tenants?database=/local` | Expected tenant path and state |
| `GET /viewer/json/nodelist?database=%2Flocal%2Fexample&enums=true&type=any` | Expected node and IC port for that tenant |

Require HTTP 200 and valid JSON matching the selected profile. Keep the payload
local and report only the checks. A hardened viewer should reject anonymous
requests with HTTP 401. Use the authenticated checks below for that deployment.

Authenticated capabilities and node-list checks for hardened hosts:

Use the manual procedure below with real credentials. The MCP node check,
GraphShard check and aggregate status report can follow viewer redirects
with a session cookie. A different port on the same host is a different
origin. Verify the scheme, host, port, path prefix and database against the
selected profile before substituting the monitoring URL and database below.
Use a private password file owned by the operator. Stop on missing access.
Never print the login body, enable HTTP debug logging or save the cookie jar.

```bash
python3 - <<'PY'
import http.cookiejar
import json
import os
import re
import stat
import sys
import urllib.parse
import urllib.request

monitoring_base_url = "<verified-monitoring-base-url>"
password_file = "/path/to/root.password"
database = "/local/example"

class ViewerRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        if req.get_method() != "GET" or (target.scheme, target.netloc) != (origin.scheme, origin.netloc):
            return None
        if not re.fullmatch(r"/node/[0-9]+/viewer/json/(capabilities|nodelist)", target.path):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)

try:
    base_url = monitoring_base_url.rstrip("/")
    origin = urllib.parse.urlsplit(base_url)
    if (not origin.hostname or origin.username is not None or origin.query or origin.fragment
            or origin.port == 0 or origin.netloc.endswith(":")):
        raise ValueError("Invalid monitoring origin")
    if origin.scheme != "https" and not (
        origin.scheme == "http" and origin.hostname in ("127.0.0.1", "::1") and origin.port
    ):
        raise ValueError("Remote monitoring requires HTTPS")
    fd = os.open(password_file, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, encoding="utf-8") as source:
        info = os.fstat(source.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid() or stat.S_IMODE(info.st_mode) not in (0o400, 0o600):
            raise ValueError("Expected an owner-only credential file")
        password = source.read().rstrip("\n")
    if not password:
        raise ValueError("Empty password file")
    cookies = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), ViewerRedirects(), urllib.request.HTTPCookieProcessor(cookies)
    )
    with opener.open(
        urllib.request.Request(
            urllib.parse.urljoin(base_url, "/login"),
            data=json.dumps({"user": "root", "password": password}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        ),
        timeout=10,
    ) as response:
        if response.status != 200 or not list(cookies):
            raise ValueError("Login did not establish a session")

    query = urllib.parse.urlencode({"database": database})
    with opener.open(base_url + "/viewer/json/capabilities?" + query, timeout=10) as response:
        capabilities = json.load(response)
    with opener.open(
        base_url + "/viewer/json/nodelist?" + query + "&enums=true&type=any", timeout=10
    ) as response:
        nodes = json.load(response)
    summary = {
        "graphShardExists": capabilities.get("Settings", {}).get("Database", {}).get("GraphShardExists"),
        "count": len(nodes),
        "nodes": [
            {"id": node.get("Id"), "address": node.get("Address"), "port": node.get("Port")}
            for node in nodes
        ],
    }
except (OSError, ValueError, TypeError, AttributeError):
    sys.exit("Authenticated viewer verification failed. Check credentials, endpoint and response format.")

print(json.dumps(summary, separators=(",", ":")))
PY
```

Resolve `/login` from the monitoring origin and keep the configured prefix on viewer
requests. The login field is `user`. Only same-origin redirects to the two node
read endpoints are allowed. A login redirect or missing session is a failure.

For dynamic-node additions, use the exact container name from the selected profile. Inspect only the necessary log lines locally and redact sensitive fields before sharing.

```bash
docker ps -a --filter name=ydb-dyn \
  --format 'table {{.Names}}\t{{.Status}}\t{{.Image}}'

docker logs --tail 80 ydb-dyn-example
```

Treat a node as healthy only after all of these are true:

- the exact container reports `Running=true` and `Restarting=false`
- two consecutive samples retain the same Docker container ID and `RestartCount`
- logs show `Successfully applied dynamic config from YAML`
- logs show `serve as dynamic node`
- authenticated `nodelist` includes the expected IC port; this port match is not sufficient without the exact-container checks above
- tenant metadata checks still pass

For declarative topology verification, start with `local_ydb_inventory` and require `ok=true`. Build the expected container set from `dynamicContainer`, suffixes `-2..-dynamicNodeCount`, and any explicitly retained one-off suffixes above the count. Compare that exact set and each container's running/stopped state before interpreting restart or rebuild results.

Before restart, require the plan to show a check-only static compatibility command before every lifecycle mutation. The check must cover image reference and ID, network, `/ydb_data` mount, environment including GraphShard, restart policy, disabled healthcheck, and the exact loopback bindings for static gRPC, monitoring, and every configured dynamic gRPC port. For a `dynamicNodeCount` change that makes bindings incompatible, confirmed restart must fail before any container ID or running/stopped state changes; recovery begins only after a successful static preflight. Rebuild immutable bindings with destroy followed by bootstrap.

Require the same check-only static compatibility command before auth hardening copies config or changes any container state. For standalone primary start, require plan-time rejection of a static-container name alias or a collision with static IC port `19001`. Before storage reduction or version upgrade reaches dump or destroy, record each one-off container's exact `--grpc-port`, `--mon-port`, and `--ic-port`; an incomplete inspection must abort with no destructive command.

Do not validate a multi-node topology by node count alone. Reserve the static IC port `19001`, derive the exact expected dynamic IC ports as `dynamicIc + index - 1`, verify every configured container's stable Docker state plus its port in authenticated `nodelist`, and then run the tenant metadata read. For `dynamicNodeCount: 3` with base IC `19002`, the required configured ports are `19002`, `19003`, and `19004`.

For removal, record configured container IDs before a default plan. With no suffix above `dynamicNodeCount`, require a `found 0` error and unchanged IDs. Explicit removal of a configured suffix is a drift fixture, not the default path. For failed restart verification, locate the first failed command/readiness result, then require a later recovery result for every unexpected container that was running at preflight; stopped unexpected containers must have no `docker start`, and no unexpected container may have a `docker rm` command.

### Anonymous viewer access

For monitoring-only access, use the probe below on a Unix host. Replace the
placeholder with the selected profile's verified monitoring base URL. For
HTTP, specify a loopback address and the actual port. Preserve any configured
path prefix. Stop if the target or route is uncertain.

The probe makes one anonymous GET with a ten-second overall deadline. It
prints only the status and succeeds only for HTTP 401. It sends no cookies
or credentials and follows no redirects.
When the operator also authorizes the profile's YDB CLI check, use
`local_ydb_auth_check` and require `viewerWhoamiStatus=401` on a hardened deployment.

```bash
python3 -I - '<verified-monitoring-base-url>' <<'PY'
from contextlib import closing
from http.client import HTTPConnection, HTTPSConnection, HTTPException
from urllib.parse import urlsplit
import re
import signal
import ssl
import sys

ca_file = None
signal.signal(signal.SIGALRM, lambda *_: sys.exit("Viewer check timed out."))
signal.alarm(10)

try:
    base = urlsplit(sys.argv[1])
    port = base.port
    prefix = base.path.rstrip("/")
    if (not base.hostname or base.username is not None or base.query or base.fragment
            or port == 0 or base.netloc.endswith(":")
            or not re.fullmatch(r"(/[A-Za-z0-9._~-]+)*", prefix)
            or any(part in (".", "..") for part in prefix.split("/"))):
        sys.exit("Invalid monitoring URL")
    if base.scheme == "http" and base.hostname in ("127.0.0.1", "::1") and port:
        client = HTTPConnection(base.hostname, port, timeout=10)
    elif base.scheme == "https":
        context = ssl.create_default_context(cafile=ca_file)
        client = HTTPSConnection(base.hostname, port, timeout=10, context=context)
    else:
        sys.exit("Invalid monitoring URL")
    with closing(client):
        client.request("GET", prefix + "/viewer/json/whoami")
        with client.getresponse() as response:
            status = response.status
except (OSError, ValueError, HTTPException):
    sys.exit("Viewer check failed. Verify the endpoint and TLS configuration.")
finally:
    signal.alarm(0)

print(status)
sys.exit(0 if status == 401 else 1)
PY
```

Keep local-only checks on loopback. For a separately approved HTTPS proxy,
verify the hostname, port and prefix against the deployment configuration.
For example, `https://monitoring.example.invalid:8443/proxy/ydb` checks
`/proxy/ydb/viewer/json/whoami` on port 8443. Omit the port only for standard
HTTPS on 443. Use no userinfo, query string or fragment. For a private CA,
set `ca_file` to the approved CA bundle. Stop on connection or certificate
errors. Never disable TLS verification.

Interpretation:

- `401` means the viewer endpoint is reachable and unauthenticated, which is the expected hardened result without a UI session
- `503` from the public domain during maintenance can be just a reverse proxy hitting an upstream while YDB is restarting
- `503` with a stable local `401` points to reverse-proxy/upstream routing rather than YDB auth itself

`admin database ... status` interpretation:

- `NOT_FOUND` or `Unknown tenant` means the tenant still needs to be created
- `PENDING_RESOURCES` can be the expected pre-dynamic state on a fresh `/local/<tenant>` database
- `RUNNING` is the steady-state target after the dynamic node has registered successfully

## Metadata Path

After any storage move, tenant recovery, or replacement-tenant cutover, verify metadata explicitly. Use the intended tenant and an approved test table in place of `/local/example` and `known_table`. Replace `/path/to/root.password` with an existing protected credential file accessible to the CLI; temporary files from earlier examples have already been removed.

```bash
/ydb -e grpc://localhost:2137 -d /local/example \
  --user root \
  --password-file /path/to/root.password \
  scheme ls /local/example

/ydb -e grpc://localhost:2137 -d /local/example \
  --user root \
  --password-file /path/to/root.password \
  scheme describe /local/example/known_table

/ydb -e grpc://localhost:2137 -d /local/example \
  --user root \
  --password-file /path/to/root.password \
  sql -s "SELECT COUNT(*) AS rows FROM known_table;"
```

Treat these as stronger than `admin database ... status` or BSC `FULL`.

## GraphShard

Confirm `GraphShardExists=true` and exactly one GraphShard tablet using the
approved viewer origin. Keep the same credential and redirect restrictions
as in the authenticated example. Read the capability from
`/viewer/json/capabilities` and the tablet ID from `/viewer/json/tabletinfo`
for the same database with `enums=true`. Stop on missing or ambiguous identity.

For a verified numeric tablet ID, read
`/tablets/app?TabletID=<tablet-id>&action=get_settings` on that origin.
Compare `backend` with the expected value. The `metrics_size` field varies as
metrics arrive. A backend change and a node restart are separate mutations.
Never trigger either to test reachability. If the user requests a switch to
Local, verify the build's tablet settings interface, record the old backend
and prepare a rollback. Obtain approval for the specific tablet and restart
before applying any change. Then recheck the backend and node health.

## Graph Data

Match the tenant's dynamic node by its IC port in the verified node list above.
Use only that numeric node ID with the authenticated viewer. Read
`/node/<node-id>/viewer/json/graph` with the metric name in `target`,
Unix seconds in `from` and `until` and a bounded `maxDataPoints`.
For example, query `resources.memory.used_bytes` for the last ten minutes
with at most 1,000 points. Treat the response as JSON only.

The root `/viewer/json/graph` endpoint can return
`GraphShard is not enabled on the database` even when the tenant has a GraphShard.

Field-proven post-auth checks on a stable `26.1.1.6` stack:

- anonymous `GET /viewer/json/whoami` returns `401`
- authenticated `scheme ls /local/<tenant>` succeeds with `root.password`
- authenticated `nodelist` returns the dynamic node and IC port
- authenticated `capabilities` reports `GraphShardExists=true`

## Storage

Compare `local_ydb_storage_placement` with the tenant's `Resources`,
`StorageGroups` and `StorageAllocatedLimit` in the viewer. Use
`local_ydb_storage_leftovers` with explicitly scoped `storageSearchPaths`
to identify candidates. Check the exact volume and the approved PDisk
directory from inventory as the current operator.

```bash
docker volume inspect --format '{{.Name}}' ydb-local-data
docker ps -a --filter volume=ydb-local-data --format 'table {{.Names}}\t{{.Status}}'
du -sk -- /path/to/confirmed-pdisk-directory
```

If access is denied, report an incomplete inventory. Ask the storage owner for
a scoped size or mount check. Do not infer absence from a failed read, scan
unrelated Docker data or remove anything as part of verification.

Document both current and historical pool counts carefully. Old notes can become stale after storage expansion.

## Auth and Exposure

Hardened checks:

- tenant `/local/<tenant>` remains `RUNNING`
- `scheme ls /local/<tenant>` succeeds
- `scheme describe /local/<tenant>/<known-table>` succeeds
- a small `SELECT` from a known table succeeds
- `GraphShardExists` is `true` when GraphShard is required
- one `GraphShard` tablet is visible when GraphShard is required
- GraphShard settings contain `"backend":"Local"` when local metrics storage is expected
- anonymous `viewer/json` returns HTTP `401`
- anonymous YDB CLI/API access fails with `CLIENT_UNAUTHENTICATED`
- direct host access to YDB gRPC is not externally reachable
- public monitoring access goes through HTTPS reverse proxy, not a direct public Docker bind
- public `/viewer/json/whoami` returns `401`, not `503`, once reverse proxy and local viewer are both healthy
- stale YDB Docker volumes are absent only after old storage is intentionally removed

Do not include live IPs, domains, or secret-bearing commands in reusable docs unless the user explicitly asks for private host documentation.
