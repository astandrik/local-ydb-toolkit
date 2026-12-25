# Changelog

## [0.21.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.21.0...mcp-server-v0.21.1) (2026-12-25)


### Bug Fixes

* constrain YDB viewer redirects and harden skill verification ([#208](https://github.com/astandrik/local-ydb-toolkit/issues/208)) ([1161226](https://github.com/astandrik/local-ydb-toolkit/commit/1161226d9a2d85f8d5d310153855a3fdc9f51678))
* **core:** reject viewer port zero before any command ([#211](https://github.com/astandrik/local-ydb-toolkit/issues/211)) ([9c55780](https://github.com/astandrik/local-ydb-toolkit/commit/9c557802bcc00bfcea65ea2a4fb6b4b5e03951a8))
* **core:** verify YDB sessions and preflight node changes ([#210](https://github.com/astandrik/local-ydb-toolkit/issues/210)) ([191b68e](https://github.com/astandrik/local-ydb-toolkit/commit/191b68ee531a469ea6e0f10200a70cede0522155))

## [0.21.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.20.0...mcp-server-v0.21.0) (2026-12-24)


### Features

* **mcp-server:** support VDisk compaction over SSH on private Docker networks ([#202](https://github.com/astandrik/local-ydb-toolkit/issues/202)) ([d709903](https://github.com/astandrik/local-ydb-toolkit/commit/d7099038a149dfcf302534f32d518f92d178753e))

## [0.20.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.19.1...mcp-server-v0.20.0) (2026-12-23)


### Features

* **mcp-server:** add plan-first VDisk LogoBlobs compaction ([#199](https://github.com/astandrik/local-ydb-toolkit/issues/199)) ([c7c34b2](https://github.com/astandrik/local-ydb-toolkit/commit/c7c34b2944460674440c2df25eebb911db65b03a))

## [0.19.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.19.0...mcp-server-v0.19.1) (2026-11-12)


### Dependencies

* **deps:** bump @modelcontextprotocol/sdk from 1.31.0 to 1.32.0 ([#183](https://github.com/astandrik/local-ydb-toolkit/issues/183)) ([d9f7e6e](https://github.com/astandrik/local-ydb-toolkit/commit/d9f7e6e2096f3fc95f394db0af25abf115205443))
* **deps:** bump zod from 3.25.76 to 4.6.7 ([#189](https://github.com/astandrik/local-ydb-toolkit/issues/189)) ([ce239f4](https://github.com/astandrik/local-ydb-toolkit/commit/ce239f40da266eac48286bef20fa3092bf6e2238))

## [0.19.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.18.2...mcp-server-v0.19.0) (2026-10-07)


### Features

* **mcp:** add CLI version and help flags ([#179](https://github.com/astandrik/local-ydb-toolkit/issues/179)) ([189d0f9](https://github.com/astandrik/local-ydb-toolkit/commit/189d0f96893da52d282757d1e49a336f54f02c16))

## [0.18.2](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.18.1...mcp-server-v0.18.2) (2026-08-26)


### Bug Fixes

* **core:** harden explicit config loading ([#155](https://github.com/astandrik/local-ydb-toolkit/issues/155)) ([3d3ae58](https://github.com/astandrik/local-ydb-toolkit/commit/3d3ae58b4a71d3904f6ce855d7bd875296a1ce9c))
* **core:** support legacy healthcheck options ([#160](https://github.com/astandrik/local-ydb-toolkit/issues/160)) ([dc22df0](https://github.com/astandrik/local-ydb-toolkit/commit/dc22df04496c426f948f8dc3ae9045a31e9e31f5))

## [0.18.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.18.0...mcp-server-v0.18.1) (2026-08-22)


### Bug Fixes

* **core:** bind dynamic starts to static image ID ([d0a1d2e](https://github.com/astandrik/local-ydb-toolkit/commit/d0a1d2e95af3fe1657faff04de3c4922f2a5df96))
* **core:** guard partial node starts against image drift ([4281720](https://github.com/astandrik/local-ydb-toolkit/commit/4281720b8b48f16e614e7971fa7b597150ca328a))
* **core:** preserve running-node idempotency ([35936dc](https://github.com/astandrik/local-ydb-toolkit/commit/35936dcefc2e326737c859ba78ff4cf67f2f53a2))
* **core:** use named stable YDB image by default ([7a5e4ef](https://github.com/astandrik/local-ydb-toolkit/commit/7a5e4ef3b5736bd4bb318aee54ef0f90cc6fe20a)), ([08e5ab3](https://github.com/astandrik/local-ydb-toolkit/commit/08e5ab396e76c14f6d6a915fc3d69853ab346d1a))

## [0.18.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.17.0...mcp-server-v0.18.0) (2026-08-21)


### Features

* **mcp-server:** report Docker image pull progress ([53fb058](https://github.com/astandrik/local-ydb-toolkit/commit/53fb0580375aa643880c90fd056fc6aff45c661c))
* **mcp-server:** report image pull progress ([66eae05](https://github.com/astandrik/local-ydb-toolkit/commit/66eae055728c2eb232b4b9d5ac3bd35193d5b286))


### Bug Fixes

* **core:** refresh image pull activity timestamp ([d841830](https://github.com/astandrik/local-ydb-toolkit/commit/d841830f5786a47866563111f8aeb02aaa4af382))

## [0.17.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.16.1...mcp-server-v0.17.0) (2026-08-20)


### Features

* **mcp-server:** adopt high-level prompt registration ([a8f53f3](https://github.com/astandrik/local-ydb-toolkit/commit/a8f53f31b4ede0ea13ca0ace56688951ffbe85f2))
* **mcp-server:** adopt high-level prompt registration ([19a0b92](https://github.com/astandrik/local-ydb-toolkit/commit/19a0b92942be16b522429838b01b396c726eeac4))


### Bug Fixes

* **mcp-server:** narrow application factory contract ([eb01c74](https://github.com/astandrik/local-ydb-toolkit/commit/eb01c7418f8093431c57ec4553b4f1cf1ea79637))

## [0.16.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.16.0...mcp-server-v0.16.1) (2026-08-20)


### Bug Fixes

* **mcp-server:** publish security policy ([26276e8](https://github.com/astandrik/local-ydb-toolkit/commit/26276e89cc5b42eeca5dd799fd15f2a9ee392fb9))
* **mcp-server:** publish security policy ([1e48a73](https://github.com/astandrik/local-ydb-toolkit/commit/1e48a73971bf07ca9c6e5036842dada89c8c4e91))

## [0.16.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.15.4...mcp-server-v0.16.0) (2026-08-15)


### Features

* add declarative dynamic node topology ([9bdd83e](https://github.com/astandrik/local-ydb-toolkit/commit/9bdd83edc72dcf7c1d88e565e3231e07e198638a))
* make tenant dynamic-node count declarative ([99797e8](https://github.com/astandrik/local-ydb-toolkit/commit/99797e8195e4318994d0e6297ecd5e604816fb21))


### Bug Fixes

* address declarative topology review feedback ([0e77b9e](https://github.com/astandrik/local-ydb-toolkit/commit/0e77b9eaf22634414ada1220b053675984f25f26))
* harden dynamic node reconciliation ([1313ac3](https://github.com/astandrik/local-ydb-toolkit/commit/1313ac365139243bfd368bba17676642ca034bfa))
* preflight static compatibility before restart ([b32eb4a](https://github.com/astandrik/local-ydb-toolkit/commit/b32eb4a8c1f409e5fccb8fbcb79f6260d02a2739))
* reconcile configured dynamic node topology ([fa5f9d3](https://github.com/astandrik/local-ydb-toolkit/commit/fa5f9d3f5041c8c312a48e9bac1b522a4aac8979))

## [0.15.4](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.15.3...mcp-server-v0.15.4) (2026-08-12)


### Bug Fixes

* **core:** normalize Docker Hub registry aliases ([4a2dae6](https://github.com/astandrik/local-ydb-toolkit/commit/4a2dae6e357ac48d04b6ca4499b23a356d8c9c18))
* restrict registry version discovery requests ([57cccd8](https://github.com/astandrik/local-ydb-toolkit/commit/57cccd81556c3aba4f0c479b6c058c3330c5d187))
* restrict registry version discovery requests ([d17174c](https://github.com/astandrik/local-ydb-toolkit/commit/d17174cccac7b43ee69ec548094c776a061ee56d))

## [0.15.3](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.15.2...mcp-server-v0.15.3) (2026-08-12)


### Bug Fixes

* **ci:** harden recovery artifact validation ([8a08e16](https://github.com/astandrik/local-ydb-toolkit/commit/8a08e16bb6f62ef5f2f85ac3415d37c8866f1742))
* **ci:** restrict release recovery tags ([bb6a612](https://github.com/astandrik/local-ydb-toolkit/commit/bb6a6125de78703d459ab7596f41aa8e89285e4a))

## [0.15.2](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.15.1...mcp-server-v0.15.2) (2026-08-05)


### Bug Fixes

* Docker-internal YDB SDK tunnels over SSH ([cf5e1af](https://github.com/astandrik/local-ydb-toolkit/commit/cf5e1af9ee227e8861201db2122d7a7c581d6876))
* support Docker-internal YDB SDK tunnels ([a5891ed](https://github.com/astandrik/local-ydb-toolkit/commit/a5891ed38a251ca31e5503c7332f52aaa30dc656)), closes [#120](https://github.com/astandrik/local-ydb-toolkit/issues/120)

## [0.15.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.15.0...mcp-server-v0.15.1) (2026-08-05)


### Bug Fixes

* harden Docker lifecycle diagnostics ([#119](https://github.com/astandrik/local-ydb-toolkit/issues/119)) ([6a573a5](https://github.com/astandrik/local-ydb-toolkit/commit/6a573a5584cdc31f0a76209a3acbfd3c9baf5b4e))

## [0.15.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.14.1...mcp-server-v0.15.0) (2026-08-03)


### Features

* add managed local_ydb_sql Query Service tool ([#115](https://github.com/astandrik/local-ydb-toolkit/issues/115)) ([a387e9a](https://github.com/astandrik/local-ydb-toolkit/commit/a387e9a55a28f3a4babc63337b36958864e6d916))

## [0.14.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.14.0...mcp-server-v0.14.1) (2026-07-13)


### Bug Fixes

* **mcp:** improve Registry discovery metadata ([#104](https://github.com/astandrik/local-ydb-toolkit/issues/104)) ([c1add3c](https://github.com/astandrik/local-ydb-toolkit/commit/c1add3c996ebe928754436fe8a341db0da138409))

## [0.14.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.13.1...mcp-server-v0.14.0) (2026-06-13)


### Features

* Expand backup restore MCP tools ([#96](https://github.com/astandrik/local-ydb-toolkit/issues/96)) ([d88ea42](https://github.com/astandrik/local-ydb-toolkit/commit/d88ea42775359ff01dff3d37c8ebcefc8a8666e5))

## [0.13.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.13.0...mcp-server-v0.13.1) (2026-06-10)


### Bug Fixes

* **core:** retry tenant metadata checks ([1e35eaf](https://github.com/astandrik/local-ydb-toolkit/commit/1e35eaf9aa694ba905466117d7ccc35554185c22))

## [0.13.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.12.3...mcp-server-v0.13.0) (2026-05-28)


### Features

* Add YDB healthcheck diagnostics ([#89](https://github.com/astandrik/local-ydb-toolkit/issues/89)) ([5267cfa](https://github.com/astandrik/local-ydb-toolkit/commit/5267cfafddbbb169a10267ab3f69f574a4ee7a90))

## [0.12.3](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.12.2...mcp-server-v0.12.3) (2026-05-28)


### Bug Fixes

* **core:** confirm tenant nodes via tenantinfo ([91df2af](https://github.com/astandrik/local-ydb-toolkit/commit/91df2af5e1762b1f47678ac64e21214d3500add9))

## [0.12.2](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.12.1...mcp-server-v0.12.2) (2026-05-28)


### Bug Fixes

* **core:** fail nodes check for empty nodelist ([85ecbb1](https://github.com/astandrik/local-ydb-toolkit/commit/85ecbb198ae0e645ce04abee133bc489fb1695aa))

## [0.12.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.12.0...mcp-server-v0.12.1) (2026-05-28)


### Bug Fixes

* **schema:** clarify notNull primary key constraint ([a3d5de6](https://github.com/astandrik/local-ydb-toolkit/commit/a3d5de68db1225aa1fe2708d3eed662f533f7eaf))

## [0.12.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.11.0...mcp-server-v0.12.0) (2026-05-28)


### Features

* **mcp-server:** add structured YDB schema generator ([b0c6e93](https://github.com/astandrik/local-ydb-toolkit/commit/b0c6e9350edf7a85f6af2bc4d5e85db0792346f6))

## [0.11.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.10.0...mcp-server-v0.11.0) (2026-05-27)


### Features

* add local YDB schema apply tool ([#80](https://github.com/astandrik/local-ydb-toolkit/issues/80)) ([b40132f](https://github.com/astandrik/local-ydb-toolkit/commit/b40132f7cbd47b783ceca4b78b77efcba231b964))

## [0.10.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.9.7...mcp-server-v0.10.0) (2026-05-20)


### Features

* toon mcp content format ([#65](https://github.com/astandrik/local-ydb-toolkit/issues/65)) ([9a3f021](https://github.com/astandrik/local-ydb-toolkit/commit/9a3f0210cc9c942465189d0b06cc3381013a00ed))

## [0.9.7](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.9.6...mcp-server-v0.9.7) (2026-05-19)


### Bug Fixes

* **mcp-server:** clarify tool behavior descriptions ([#63](https://github.com/astandrik/local-ydb-toolkit/issues/63)) ([871dfb8](https://github.com/astandrik/local-ydb-toolkit/commit/871dfb86102be23e4355081e151517917ff82c3d))

## [0.9.6](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.9.5...mcp-server-v0.9.6) (2026-05-19)


### Bug Fixes

* **mcp-server:** align tool descriptions with behavior ([5d8edc7](https://github.com/astandrik/local-ydb-toolkit/commit/5d8edc74e1ae88d81c4c2640b02c79f3b3018f92))
* **mcp-server:** publish improved MCP tool metadata ([6495012](https://github.com/astandrik/local-ydb-toolkit/commit/649501245c08733c0c4dedd81b9506fc7a14a55f))

## [0.9.5](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.9.4...mcp-server-v0.9.5) (2026-05-19)


### Bug Fixes

* mcp scheme flags and redaction ([#59](https://github.com/astandrik/local-ydb-toolkit/issues/59)) ([1067f5d](https://github.com/astandrik/local-ydb-toolkit/commit/1067f5da812a3d78499342b6954010ecd968f925))

## [0.9.4](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.9.3...mcp-server-v0.9.4) (2026-05-18)


### Bug Fixes

* **local-ydb:** fix root password rotation ([#57](https://github.com/astandrik/local-ydb-toolkit/issues/57)) ([f9425eb](https://github.com/astandrik/local-ydb-toolkit/commit/f9425eb4295daf31b958efe9e43cfff685f3e1e5))

## [0.9.3](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.9.2...mcp-server-v0.9.3) (2026-05-18)


### Bug Fixes

* **core:** address post-merge review followups ([#56](https://github.com/astandrik/local-ydb-toolkit/issues/56)) ([9aeed9e](https://github.com/astandrik/local-ydb-toolkit/commit/9aeed9ef8d0edbf56fff298525a60703b0efaa3b))
* **core:** harden local-ydb lifecycle readiness ([#54](https://github.com/astandrik/local-ydb-toolkit/issues/54)) ([aa32992](https://github.com/astandrik/local-ydb-toolkit/commit/aa3299288c7d54094acf88db4c8768eeacac892f))

## [0.9.2](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.9.1...mcp-server-v0.9.2) (2026-05-18)


### Bug Fixes

* local-ydb upstream layout handling ([#52](https://github.com/astandrik/local-ydb-toolkit/issues/52)) ([27e4a92](https://github.com/astandrik/local-ydb-toolkit/commit/27e4a925df89239b72d65b4b3fb58eef1909ba64))

## [0.9.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.9.0...mcp-server-v0.9.1) (2026-05-17)


### Bug Fixes

* better storage prompts ([#50](https://github.com/astandrik/local-ydb-toolkit/issues/50)) ([47dca59](https://github.com/astandrik/local-ydb-toolkit/commit/47dca591842fbd8b404c77d91f39360b34a0f754))

## [0.9.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.8.0...mcp-server-v0.9.0) (2026-05-17)


### Features

* add MCP prompts ([#49](https://github.com/astandrik/local-ydb-toolkit/issues/49)) ([6976bdc](https://github.com/astandrik/local-ydb-toolkit/commit/6976bdc263448f7479ae7aef594d8eea629f92e7))


### Bug Fixes

* rm docs ([4482bfe](https://github.com/astandrik/local-ydb-toolkit/commit/4482bfed15d76c535ea267ecded7986e9a0f69d4))

## [0.8.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.7.2...mcp-server-v0.8.0) (2026-05-16)


### Features

* add MCP Registry publication metadata ([#46](https://github.com/astandrik/local-ydb-toolkit/issues/46)) ([521d4d0](https://github.com/astandrik/local-ydb-toolkit/commit/521d4d0e94ed22ed4bd1a8a448cd360ee19c421b))


### Bug Fixes

* repair release-please root paths ([44589fa](https://github.com/astandrik/local-ydb-toolkit/commit/44589fa8e789515035502a3608687e4f9e4c1a6d))

## [0.7.2](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.7.1...mcp-server-v0.7.2) (2026-05-09)


### Bug Fixes

* **core:** publish local-ydb grpc ports ([#41](https://github.com/astandrik/local-ydb-toolkit/issues/41)) ([769abee](https://github.com/astandrik/local-ydb-toolkit/commit/769abee640d2aca68c0f294d1c843ac80685d974))

## [0.7.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.7.0...mcp-server-v0.7.1) (2026-05-09)


### Bug Fixes

* **deps:** require patched MCP SDK ([#39](https://github.com/astandrik/local-ydb-toolkit/issues/39)) ([083c496](https://github.com/astandrik/local-ydb-toolkit/commit/083c49689358c8fe26e52afdf9356eeb896afc36))

## [0.7.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.6.0...mcp-server-v0.7.0) (2026-04-28)


### Features

* root database bootstrap tool ([#34](https://github.com/astandrik/local-ydb-toolkit/issues/34)) ([d371d4e](https://github.com/astandrik/local-ydb-toolkit/commit/d371d4e4c0e20f53c3552a095a7f396325330c1a))

## [0.6.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.5.0...mcp-server-v0.6.0) (2026-04-28)


### Features

* add local YDB permissions MCP tool ([#31](https://github.com/astandrik/local-ydb-toolkit/issues/31)) ([89ce072](https://github.com/astandrik/local-ydb-toolkit/commit/89ce07257241edd6ae399fd38137b890005efed7))

## [0.5.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.4.0...mcp-server-v0.5.0) (2026-04-27)


### Features

* Add scheme inspection MCP tool ([#25](https://github.com/astandrik/local-ydb-toolkit/issues/25)) ([988c281](https://github.com/astandrik/local-ydb-toolkit/commit/988c281052c7e33596bd2f23aecb37a9658be4ac))

## [0.4.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.3.2...mcp-server-v0.4.0) (2026-04-27)


### Features

* deploy and upgrade various versions ([#15](https://github.com/astandrik/local-ydb-toolkit/issues/15)) ([ee750b1](https://github.com/astandrik/local-ydb-toolkit/commit/ee750b15dc192e0b32f801c84077b845d0cdc1f7))

## [0.3.2](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.3.1...mcp-server-v0.3.2) (2026-04-26)


### Bug Fixes

* retry transient tenant status errors ([15c471d](https://github.com/astandrik/local-ydb-toolkit/commit/15c471d4dfbe4096617faaf3b174f1d81296b29d))
* retry transient tenant status errors ([19545ad](https://github.com/astandrik/local-ydb-toolkit/commit/19545ad1e2702620da54c90d19d543cea601df0c))

## [0.3.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.3.0...mcp-server-v0.3.1) (2026-04-26)


### Bug Fixes

* include core changes in mcp releases ([f7c7f12](https://github.com/astandrik/local-ydb-toolkit/commit/f7c7f12d07b2565a62b7212cc9233c3a737205b1))
* include core changes in mcp releases ([98d4a8a](https://github.com/astandrik/local-ydb-toolkit/commit/98d4a8a9b4730653f66cdaa2105ae479aa4ec415))
* tolerate ydb terminal status exits ([e99d709](https://github.com/astandrik/local-ydb-toolkit/commit/e99d709d88c79d623abedd7ee2537cdf2237249a))
* tolerate ydb terminal status exits ([e99d709](https://github.com/astandrik/local-ydb-toolkit/commit/e99d709d88c79d623abedd7ee2537cdf2237249a))
* tolerate ydb terminal status exits ([4162f2d](https://github.com/astandrik/local-ydb-toolkit/commit/4162f2d7a61f4a59e04f904a9c5b5901fc47faf3))

## [0.3.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.2.2...mcp-server-v0.3.0) (2026-04-26)


### Features

* add local-ydb tool index to MCP instructions ([a6adcba](https://github.com/astandrik/local-ydb-toolkit/commit/a6adcbaf1f3635b30c9860f0c986da93c83cbc96))

## [0.2.2](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.2.1...mcp-server-v0.2.2) (2026-04-26)


### Bug Fixes

* improve local-ydb MCP scenario handling ([1eed3f1](https://github.com/astandrik/local-ydb-toolkit/commit/1eed3f1023bd509f20db3d930cabcb86d60ce4ad))
* improve local-ydb MCP scenario handling ([53e11a2](https://github.com/astandrik/local-ydb-toolkit/commit/53e11a2c56fe1579ca50e9a1e3839af53316ef44))

## [0.2.1](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.2.0...mcp-server-v0.2.1) (2026-04-26)


### Bug Fixes

* make npm MCP bin executable ([7c8cf83](https://github.com/astandrik/local-ydb-toolkit/commit/7c8cf8356ecbbfdba850be880a164debae59caef))
* make npm MCP bin executable ([7c8cf83](https://github.com/astandrik/local-ydb-toolkit/commit/7c8cf8356ecbbfdba850be880a164debae59caef))
* make npm MCP bin executable ([c202ce2](https://github.com/astandrik/local-ydb-toolkit/commit/c202ce287bf4055f4a714b909b52fff4bad994d9))

## [0.2.0](https://github.com/astandrik/local-ydb-toolkit/compare/mcp-server-v0.1.0...mcp-server-v0.2.0) (2026-04-26)


### Features

* add AGENTS.md ([1e92460](https://github.com/astandrik/local-ydb-toolkit/commit/1e92460ffb91d94c0ba729da8e3f089624771851))
* auth ([947dbea](https://github.com/astandrik/local-ydb-toolkit/commit/947dbea7c8a74ad28fc157da24378aaebaca4f72))
* mcp wip ([67cd224](https://github.com/astandrik/local-ydb-toolkit/commit/67cd224750baa166c9e88e7923177a67392cb7ed))
* tools and scenarios ([34ba2c4](https://github.com/astandrik/local-ydb-toolkit/commit/34ba2c41203e8825bf382fe28f4929494c924d17))


### Bug Fixes

* check prerequisites ([ca24fbc](https://github.com/astandrik/local-ydb-toolkit/commit/ca24fbc53fe8720cbe6f99234e6a40794987476e))
