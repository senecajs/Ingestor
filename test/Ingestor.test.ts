/* Copyright © 2024 Seneca Project Contributors, MIT License. */

import * as path from 'path'
import * as fs from 'fs'
import * as os from 'os'
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import Seneca from 'seneca'
import type {} from '@seneca/entity'
import S3Store from '@seneca/s3-store'

import Ingestor from '../src/Ingestor'
import IngestorDoc from '../src/IngestorDoc'
import { officeFile, ASF_LOOP, CFB } from './files'

// npm test runs this file compiled, from dist-test/test. The fixture files
// stay in data/bucket.
const BUCKET_FOLDER = path.join(__dirname, '../../data/bucket')
const FILES_PREFIX = 'files'

function makeSeneca(folder = BUCKET_FOLDER) {
  return Seneca({ legacy: false })
    .test()
    .use('@seneca/entity')
    .use(S3Store, {
      map: { '-/ingest/file': '*' },
      folder: FILES_PREFIX,
      shared: { Bucket: 'ingestor-local-bucket' },
      s3: { Region: 'us-east-1' },
      local: {
        active: true,
        folder,
      },
      ent: {
        '-/ingest/file': { bin: 'content' },
      },
    })
    .use(Ingestor, {
      bucket: {
        folder,
        prefix: FILES_PREFIX,
      },
    })
}

describe('Ingestor', () => {
  test('load-plugin', async () => {
    assert.notEqual(Ingestor, undefined)
    assert.notEqual(IngestorDoc, undefined)

    const seneca = makeSeneca()
    await seneca.ready()
    await seneca.close()
  })

  test('cmd-run', { timeout: 30000 }, async () => {
    const seneca = makeSeneca()
    await seneca.ready()

    const result = await seneca.post('role:ingest,cmd:run', {})

    assert.equal(result.ok, true)
    assert.equal(result.count, 3)

    await seneca.close()
  })

  test('process-pdf', { timeout: 30000 }, async () => {
    const seneca = makeSeneca()
    await seneca.ready()

    const result = await seneca.post('role:ingest,process:file', {
      filename: 'sample.pdf',
    })

    assert.equal(result.ok, true)
    assert.notEqual(result.doc_id, undefined)
    assert.ok(result.page_count > 0)

    const docEnt = await seneca.entity('ingest/doc').load$(result.doc_id)
    assert.equal(docEnt.status, 'done')
    assert.equal(docEnt.kind, 'pdf')

    const pages = await seneca
      .entity('ingest/page')
      .list$({ doc_id: result.doc_id })
    assert.ok(pages.length > 0)

    await seneca.close()
  })

  test('idempotent-pdf', { timeout: 30000 }, async () => {
    const seneca = makeSeneca()
    await seneca.ready()

    const r1 = await seneca.post('role:ingest,process:file', {
      filename: 'sample.pdf',
    })
    assert.equal(r1.ok, true)

    const r2 = await seneca.post('role:ingest,process:file', {
      filename: 'sample.pdf',
    })
    assert.equal(r2.ok, true)
    assert.equal(r2.why, 'already-processed')
    assert.equal(r2.doc_id, r1.doc_id)

    const all = await seneca.entity('ingest/doc').list$({ kind: 'pdf' })
    assert.equal(all.filter((e: any) => e.filename === 'sample.pdf').length, 1)

    await seneca.close()
  })

  test('process-xlsx', async () => {
    const seneca = makeSeneca()
    await seneca.ready()

    const result = await seneca.post('role:ingest,process:file', {
      filename: 'sample.xlsx',
    })

    assert.equal(result.ok, true)
    assert.notEqual(result.doc_id, undefined)
    assert.equal(result.sheet_count, 1)

    const docEnt = await seneca.entity('ingest/doc').load$(result.doc_id)
    assert.equal(docEnt.status, 'done')
    assert.equal(docEnt.kind, 'xlsx')

    const sheets = await seneca
      .entity('ingest/sheet')
      .list$({ doc_id: result.doc_id })
    assert.equal(sheets.length, 1)
    assert.equal(sheets[0].sheet_name, 'Employees')
    assert.equal(sheets[0].row_count, 3)

    await seneca.close()
  })

  test('idempotent-xlsx', async () => {
    const seneca = makeSeneca()
    await seneca.ready()

    const r1 = await seneca.post('role:ingest,process:file', {
      filename: 'sample.xlsx',
    })
    assert.equal(r1.ok, true)

    const r2 = await seneca.post('role:ingest,process:file', {
      filename: 'sample.xlsx',
    })
    assert.equal(r2.ok, true)
    assert.equal(r2.why, 'already-processed')
    assert.equal(r2.doc_id, r1.doc_id)

    const sheets = await seneca
      .entity('ingest/sheet')
      .list$({ doc_id: r1.doc_id })
    assert.equal(sheets.length, 1)

    await seneca.close()
  })

  test('process-docx', async () => {
    const seneca = makeSeneca()
    await seneca.ready()

    const result = await seneca.post('role:ingest,process:file', {
      filename: 'sample.docx',
    })

    assert.equal(result.ok, true)
    assert.notEqual(result.doc_id, undefined)
    assert.ok(result.paragraph_count > 0)

    const docEnt = await seneca.entity('ingest/doc').load$(result.doc_id)
    assert.equal(docEnt.status, 'done')
    assert.equal(docEnt.kind, 'docx')

    const paragraphs = await seneca
      .entity('ingest/paragraph')
      .list$({ doc_id: result.doc_id })
    assert.ok(paragraphs.length > 0)

    await seneca.close()
  })

  test('context-routing', { timeout: 30000 }, async () => {
    const seneca = makeSeneca()
    await seneca.ready()

    // Register a context-specific handler — only fires for PDFs from 'invoices'
    seneca.message(
      'role:ingest,process:file,kind:pdf,source:invoices',
      async function (this: any, msg: any) {
        return { ok: true, why: 'invoices-handler', filename: msg.filename }
      },
    )

    const result = await seneca.post('role:ingest,process:file', {
      filename: 'sample.pdf',
      source: 'invoices',
    })

    assert.equal(result.ok, true)
    assert.equal(result.why, 'invoices-handler')

    // Without source — routes to the generic PDF handler instead
    const result2 = await seneca.post('role:ingest,process:file', {
      filename: 'sample.pdf',
    })
    assert.equal(result2.ok, true)
    assert.notEqual(result2.why, 'invoices-handler')

    await seneca.close()
  })

  test('a damaged file does not stop the others', async (t) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ingestor-'))
    t.after(() => fs.rmSync(folder, { recursive: true }))
    const files = path.join(folder, FILES_PREFIX)
    fs.mkdirSync(files)
    fs.writeFileSync(path.join(files, 'a.wma'), ASF_LOOP)
    fs.writeFileSync(path.join(files, 'b.xls'), CFB)
    fs.writeFileSync(path.join(files, 'c.txt'), 'some text')
    fs.writeFileSync(
      path.join(files, 'd.docm'),
      officeFile('application/vnd.ms-word.document.macroEnabled.main+xml'),
    )

    const seneca = makeSeneca(folder)
    await seneca.ready()

    const { ok, count, results } = await seneca.post('role:ingest,cmd:run', {
      bucket_folder: folder,
    })
    assert.equal(ok, true)
    assert.equal(count, 4)

    const byName = Object.fromEntries(results.map((r: any) => [r.filename, r]))
    for (const [filename, kind] of [
      ['a.wma', 'wma'],
      ['b.xls', 'xls'],
      ['c.txt', 'txt'],
    ]) {
      assert.partialDeepStrictEqual(byName[filename], {
        ok: false,
        why: 'unsupported-kind',
        kind,
      })
    }
    assert.partialDeepStrictEqual(byName['d.docm'], {
      ok: true,
      paragraph_count: 1,
    })

    const [paragraph] = await seneca
      .entity('ingest/paragraph')
      .list$({ doc_id: byName['d.docm'].doc_id })
    assert.equal(paragraph.text, 'Hello')

    await seneca.close()
  })

  test('unsupported-kind', async () => {
    const seneca = makeSeneca()
    await seneca.ready()

    const result = await seneca.post('role:ingest,process:file', {
      filename: 'sample.pdf',
      kind: 'unknown-format',
    })

    assert.equal(result.ok, false)
    assert.equal(result.why, 'unsupported-kind')

    await seneca.close()
  })
})

// The same messages against an S3 compatible server, such as the s3mock
// service of the Seneca test harness. Set SENECA_TEST_S3_ENDPOINT to run
// them, for example http://127.0.0.1:19100. The fixture files are written to
// the bucket through the ingest/file entity, under a folder of their own,
// and removed again at the end.
const S3_ENDPOINT = process.env.SENECA_TEST_S3_ENDPOINT
const S3_BUCKET = process.env.SENECA_TEST_S3_BUCKET || 'test-bucket'
const S3_FOLDER =
  'ingestor-test/' +
  Date.now().toString(36) +
  Math.random().toString(36).slice(2)
const FIXTURES = ['sample.pdf', 'sample.xlsx', 'sample.docx']

function makeS3Seneca() {
  return Seneca({ legacy: false })
    .test()
    .use('@seneca/entity')
    .use(S3Store, {
      map: { '-/ingest/file': '*' },
      folder: S3_FOLDER,
      shared: { Bucket: S3_BUCKET },
      s3: {
        endpoint: S3_ENDPOINT,
        forcePathStyle: true,
        region: process.env.SENECA_TEST_S3_REGION || 'us-east-1',
        credentials: {
          accessKeyId: process.env.SENECA_TEST_S3_ACCESS_KEY || 'test',
          secretAccessKey: process.env.SENECA_TEST_S3_SECRET_KEY || 'test',
        },
      },
      ent: {
        '-/ingest/file': { bin: 'content' },
      },
    })
    .use(Ingestor, {
      bucket: {
        folder: BUCKET_FOLDER,
        prefix: FILES_PREFIX,
      },
    })
}

const describeS3 = S3_ENDPOINT ? describe : describe.skip

describeS3('Ingestor-s3 (needs SENECA_TEST_S3_ENDPOINT)', () => {
  test('process-files', { timeout: 30000 }, async () => {
    const seneca = makeS3Seneca()
    await seneca.ready()

    for (const filename of FIXTURES) {
      await seneca
        .entity('ingest/file')
        .make$()
        .data$({
          id$: filename,
          content: fs.readFileSync(
            path.join(BUCKET_FOLDER, FILES_PREFIX, filename),
          ),
        })
        .save$()
    }

    const pdf = await seneca.post('role:ingest,process:file', {
      filename: 'sample.pdf',
    })
    assert.equal(pdf.ok, true)
    assert.ok(pdf.page_count > 0)

    const xlsx = await seneca.post('role:ingest,process:file', {
      filename: 'sample.xlsx',
    })
    assert.equal(xlsx.ok, true)
    assert.equal(xlsx.sheet_count, 1)

    const sheets = await seneca
      .entity('ingest/sheet')
      .list$({ doc_id: xlsx.doc_id })
    assert.equal(sheets[0].sheet_name, 'Employees')
    assert.equal(sheets[0].row_count, 3)

    const docx = await seneca.post('role:ingest,process:file', {
      filename: 'sample.docx',
    })
    assert.equal(docx.ok, true)
    assert.equal(docx.paragraph_count, 3)

    const again = await seneca.post('role:ingest,process:file', {
      filename: 'sample.pdf',
    })
    assert.partialDeepStrictEqual(again, { ok: true, why: 'already-processed' })

    const missing = await seneca.post('role:ingest,process:file', {
      filename: 'missing.pdf',
    })
    assert.deepEqual(missing, {
      ok: false,
      why: 'file-not-found',
      filename: 'missing.pdf',
    })

    for (const filename of FIXTURES) {
      await seneca.entity('ingest/file').remove$(filename)
    }

    await seneca.close()
  })
})
