![Seneca](http://senecajs.org/files/assets/seneca-logo.png)

> A [Seneca.js][] file ingestion plugin.

# @seneca/ingestor

| ![Voxgig](https://www.voxgig.com/res/img/vgt01r.png) | This open source module is sponsored and supported by [Voxgig](https://www.voxgig.com). |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------- |

## Description

`@seneca/ingestor` is a Seneca plugin that reads binary files from an S3 bucket (or a local folder in development), detects their type, and writes structured entities for downstream processing.

It uses Seneca's pattern matching to route each file to a type-specific handler based on the detected file kind (e.g. `kind:pdf`).

Currently supported file types:

- **PDF** — writes one `ingest/doc` entity and one `ingest/page` entity per page
- **XLSX** — writes one `ingest/doc` entity and one `ingest/sheet` entity per sheet. Also reads `.xlsm`, `.xltx` and `.xltm` files
- **DOCX** — writes one `ingest/doc` entity and one `ingest/paragraph` entity per paragraph. Also reads `.docm`, `.dotx` and `.dotm` files

## Install

```sh
npm install seneca@^4 @seneca/entity @seneca/ingestor
```

The plugin needs Seneca 4, `@seneca/entity` 29 or later, and Node.js 24 or
later.

You also need a store plugin for the `ingest/file` entity (the raw S3 file).
[`@seneca/s3-store`](https://github.com/senecajs/seneca-s3-store) 3 or later
works with S3, and in local mode with a local folder for development:

```sh
npm install @seneca/s3-store @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
```

## Quick Start

```js
const Seneca = require('seneca')
const S3Store = require('@seneca/s3-store')
const Ingestor = require('@seneca/ingestor')

const seneca = Seneca({ legacy: false })
  .use('@seneca/entity')
  .use(S3Store, {
    map: { '-/ingest/file': '*' },
    folder: 'files',
    shared: { Bucket: 'my-bucket' },
    s3: { Region: 'us-east-1' },
    local: {
      active: true, // use local folder instead of real S3
      folder: '/path/to/local/bucket',
    },
    ent: {
      '-/ingest/file': { bin: 'content' }, // read file content as binary
    },
  })
  .use(Ingestor, {
    bucket: {
      folder: '/path/to/local/bucket',
      prefix: 'files',
    },
  })

await seneca.ready()

// Run the ingestor — reads all files from the bucket and processes each one
const result = await seneca.post('role:ingest,cmd:run', {})
console.log(result)
// { ok: true, count: 2, results: [...] }
```

## Messages

| Pattern                             | Description                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------- |
| `role:ingest,cmd:run`               | Lists all files in the bucket and dispatches `process:file` for each one      |
| `role:ingest,process:file`          | Reads a file from S3, detects its type, and routes to a kind-specific handler |
| `role:ingest,process:file,kind:pdf`  | Parses a PDF and writes `ingest/doc` + `ingest/page` entities                  |
| `role:ingest,process:file,kind:xlsx` | Parses an XLSX workbook and writes `ingest/doc` + `ingest/sheet` entities      |
| `role:ingest,process:file,kind:docx` | Parses a Word document and writes `ingest/doc` + `ingest/paragraph` entities   |

## Entities

| Entity        | Store      | Description                                                      |
| ------------- | ---------- | ---------------------------------------------------------------- |
| `ingest/file` | s3-store   | Raw binary file read from S3. Configured by the host app.        |
| `ingest/doc`  | host store | One per processed file — metadata (filename, hash, kind, status) |
| `ingest/page`  | host store | One per PDF page, linked to `ingest/doc` via `doc_id`             |
| `ingest/sheet`     | host store | One per XLSX sheet, linked to `ingest/doc` via `doc_id`       |
| `ingest/paragraph` | host store | One per DOCX paragraph, linked to `ingest/doc` via `doc_id`   |

`ingest/doc` and its sub-entities are stored in whatever store the host app configures. By default Seneca uses its in-memory store.

## Local Development

Generate sample fixture files and run the tests:

```sh
node scripts/generate-fixtures.js
npm test
```

The tests run on the Node.js test runner (`node:test`) with
`node:assert/strict`, on Node.js 24 or later (`.nvmrc` selects 24). They
are TypeScript. `npm test` compiles them with `src/` into `dist-test/`
with `tsc -p test`, runs them and prints a coverage report of `src/`. Run
the tests whose names match a pattern with
`TEST_PATTERN='idempotent' npm run test-some`.

The tests use `@seneca/s3-store` in local mode. To run them against an S3
compatible server as well, such as [S3Mock](https://github.com/adobe/S3Mock),
set `SENECA_TEST_S3_ENDPOINT` (for example `http://127.0.0.1:19100`). The
bucket is `test-bucket` unless `SENECA_TEST_S3_BUCKET` names another one, and
`SENECA_TEST_S3_REGION`, `SENECA_TEST_S3_ACCESS_KEY` and
`SENECA_TEST_S3_SECRET_KEY` override the region and the test credentials.

## Options

```js
{
  debug: false,
  bucket: {
    folder: './data/bucket',  // absolute path to the local bucket root
    prefix: 'files',          // sub-folder within the bucket where files live
  }
}
```

## License

Copyright (c) 2024 Seneca contributors.
Licensed under [MIT][].

[MIT]: ./LICENSE
[Seneca.js]: https://www.npmjs.com/package/seneca
