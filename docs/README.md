# Documentation source

[Mintlify](https://local-ydb-toolkit.mintlify.app/) and
[Docs7](https://astandrik-local-ydb-toolkit.docs7.io/) build the public
documentation from this directory using the same `docs.json`.

## Deployment

- repository: `astandrik/local-ydb-toolkit`
- deployment branch: `main`
- documentation path: `/docs` in Mintlify and `docs` in Docs7

## Local checks

Run these commands from `docs/` with Node.js 24. The pinned Mintlify CLI
requires Node.js 22.20.0 or later. This requirement only applies to the docs CLI.

```bash
npx --yes mint@4.3.205 validate --telemetry false
npx --yes mint@4.3.205 broken-links --telemetry false
npx --yes mint@4.3.205 a11y --telemetry false
npx --yes mint@4.3.205 dev --no-open --telemetry false
```

Review the [Mintlify changelog](https://www.mintlify.com/docs/changelog),
package metadata, and check results before changing the pin. The CLI pulls
in the deprecated `prebuild-install@7.1.3` package. Using `npx` keeps these
dependencies out of the workspace manifests and lockfile.

## MCP access

See [MCP boundaries](reference/mcp-boundaries.mdx) for the public Mintlify
MCP endpoint and Docs7 search. The separate `https://mcp.mintlify.com` OAuth
server can edit documentation and create pull requests. Scope it to the
Mintlify deployment and review every resulting diff before merge.

Changing the GitHub App repository scope, deployment branch, monorepo path,
custom domain, or OAuth connection is an external control-plane action. Inspect
the exact target and retain the disconnect or revoke path before changing it.
