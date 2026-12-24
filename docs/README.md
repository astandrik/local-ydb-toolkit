# Documentation source

[Mintlify](https://local-ydb-toolkit.mintlify.app/) and
[Docs7](https://astandrik-local-ydb-toolkit.docs7.io/) build the public
documentation from this directory using the same `docs.json`.

Deployment settings:

- repository: `astandrik/local-ydb-toolkit`
- deployment branch: `main`
- documentation path: `/docs` in Mintlify and `docs` in Docs7

Use the reviewed CLI version without adding it to the repository dependency graph:

```bash
npx --yes mint@4.2.804 validate --telemetry false
npx --yes mint@4.2.804 broken-links --telemetry false
npx --yes mint@4.2.804 a11y --telemetry false
npx --yes mint@4.2.804 dev --no-open
```

Review upstream release notes, package metadata, and the resulting validation
output before changing the pin. The initial `4.2.804` install reports deprecated
transitive packages, including `inflight`, `glob@7`, `prebuild-install@7`, and
`puppeteer@24.3.1`; none are added to this repository's manifests or lockfile.

See [MCP boundaries](reference/mcp-boundaries.mdx) for the public Mintlify
MCP endpoint and Docs7 search. The separate `https://mcp.mintlify.com` OAuth
server can edit documentation and create pull requests. Scope it to the
Mintlify deployment and review every resulting diff before merge.

Changing the GitHub App repository scope, deployment branch, monorepo path,
custom domain, or OAuth connection is an external control-plane action. Inspect
the exact target and retain the disconnect or revoke path before changing it.
