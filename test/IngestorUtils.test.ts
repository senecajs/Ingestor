/* Copyright © 2024 Seneca Project Contributors, MIT License. */

import { describe, test } from 'node:test'
import assert from 'node:assert/strict'

import Seneca from 'seneca'
import type {} from '@seneca/entity'

import {
  hashContent,
  findOrCreateDoc,
  saveIfNotExists,
} from '../src/IngestorUtils'

function makeSeneca() {
  return Seneca({ legacy: false }).test().use('@seneca/entity')
}

describe('IngestorUtils', () => {
  describe('hashContent', () => {
    test('returns a sha256 hex string', () => {
      const buf = Buffer.from('hello')
      const hash = hashContent(buf)
      assert.equal(typeof hash, 'string')
      assert.equal(hash.length, 64)
      assert.match(hash, /^[0-9a-f]+$/)
    })

    test('same content produces same hash', () => {
      const buf = Buffer.from('seneca ingestor')
      assert.equal(hashContent(buf), hashContent(buf))
    })

    test('different content produces different hash', () => {
      assert.notEqual(
        hashContent(Buffer.from('aaa')),
        hashContent(Buffer.from('bbb')),
      )
    })
  })

  describe('findOrCreateDoc', () => {
    test('creates a new doc when none exists', async () => {
      const seneca = makeSeneca()
      await seneca.ready()

      const content = Buffer.from('test content')
      const { doc, alreadyDone } = await findOrCreateDoc(
        seneca,
        'test.pdf',
        content,
        'pdf',
      )

      assert.equal(alreadyDone, false)
      assert.notEqual(doc.id, undefined)
      assert.equal(doc.filename, 'test.pdf')
      assert.equal(doc.kind, 'pdf')
      assert.equal(doc.status, 'processing')

      await seneca.close()
    })

    test('returns alreadyDone when doc exists with status done', async () => {
      const seneca = makeSeneca()
      await seneca.ready()

      const content = Buffer.from('test content')

      const { doc: first } = await findOrCreateDoc(
        seneca,
        'test.pdf',
        content,
        'pdf',
      )
      first.status = 'done'
      await first.save$()

      const { doc: second, alreadyDone } = await findOrCreateDoc(
        seneca,
        'test.pdf',
        content,
        'pdf',
      )

      assert.equal(alreadyDone, true)
      assert.equal(second.id, first.id)

      await seneca.close()
    })

    test('reuses existing doc when status is not done', async () => {
      const seneca = makeSeneca()
      await seneca.ready()

      const content = Buffer.from('test content')

      const { doc: first } = await findOrCreateDoc(
        seneca,
        'test.pdf',
        content,
        'pdf',
      )
      const { doc: second, alreadyDone } = await findOrCreateDoc(
        seneca,
        'test.pdf',
        content,
        'pdf',
      )

      assert.equal(alreadyDone, false)
      assert.equal(second.id, first.id)

      await seneca.close()
    })
  })

  describe('saveIfNotExists', () => {
    test('saves entity when none exists', async () => {
      const seneca = makeSeneca()
      await seneca.ready()

      await saveIfNotExists(
        seneca,
        'ingest/page',
        { doc_id: 'doc1', page_num: 1 },
        {
          doc_id: 'doc1',
          page_num: 1,
          text: 'hello',
        },
      )

      const pages = await seneca
        .entity('ingest/page')
        .list$({ doc_id: 'doc1', page_num: 1 })
      assert.equal(pages.length, 1)
      assert.equal(pages[0].text, 'hello')

      await seneca.close()
    })

    test('does not create duplicate when entity already exists', async () => {
      const seneca = makeSeneca()
      await seneca.ready()

      const query = { doc_id: 'doc2', page_num: 1 }
      const data = { ...query, text: 'hello' }

      await saveIfNotExists(seneca, 'ingest/page', query, data)
      await saveIfNotExists(seneca, 'ingest/page', query, data)

      const pages = await seneca.entity('ingest/page').list$(query)
      assert.equal(pages.length, 1)

      await seneca.close()
    })
  })
})
