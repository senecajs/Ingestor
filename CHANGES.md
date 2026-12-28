# Changes

## 0.1.0 2026-11-21

First release of `@seneca/ingestor`, and first entry of this change log.

* Seneca 4: the peer dependency is `seneca` `^4.0.0` (was `>=3`).
* The entity plugin peer is `@seneca/entity` `^29.0.0` (was
  `seneca-entity` `>=25`).
* Node.js 24 or later (`engines.node` `>=24`).
* The peer dependencies `seneca-promisify` and `@seneca/entity-util` are
  removed. Seneca 4 has promises built in (D4), and the plugin does not use
  `@seneca/entity-util`.
* The package ships its own build: `dist/` held only the build output of the
  OpenSearch store template that this repository started from, so `main`
  (`dist/Ingestor.js`) and `types` were missing.
* `repository.url` names `senecajs/Ingestor`.
* The tests load the entity plugin by its full name (`@seneca/entity`, B14)
  and use `@seneca/s3-store` 3, the Seneca 4 release. They also run against
  an S3 compatible server when `SENECA_TEST_S3_ENDPOINT` is set.
* Tests run on the Node.js test runner (`node:test`) with
  `node:assert/strict` instead of jest 29. They stay in TypeScript:
  `npm test` compiles them with `src/` into `dist-test/` (`tsc -p test`,
  ignored by git) and runs them with a coverage report of `src/`, with no
  threshold. The 18 tests are kept, and the five that had a 30 second
  timeout keep it. `npm test` no longer sets
  `NODE_OPTIONS=--experimental-vm-modules`, which only jest needed. jest,
  `@types/jest`, esbuild, esbuild-jest, `jest.config.js` and the
  `test-watch` script are removed. `test/tsconfig.json`, which only
  type-checked the tests with jest's types, now compiles them. The
  repository has an `.nvmrc` that selects Node.js 24.
* `file-type` 22 (was 14). A small damaged media file could make version 14
  hang for ever, and it could not read Matroska and WebM files. It also
  knows many more kinds. Templates and files with macros still go to the
  handlers for `docx` and `xlsx`, and `.doc`, `.xls` and `.ppt` files still
  get their kind from their extension.
* Known security advisory: `npm audit` reports `xlsx` (high, no fixed
  version on npm). **Do not ingest spreadsheets from people that you do not
  trust.** A crafted one can change the prototype of JavaScript objects, or
  keep the process busy for a long time.
