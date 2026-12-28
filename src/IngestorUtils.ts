/* Copyright (c) 2024 Seneca contributors, MIT License */

import Path from 'path'
import Crypto from 'crypto'

// Kinds that the handlers for docx and xlsx also read: templates, and files
// with macros.
const HANDLED_AS = new Map([
  ['docm', 'docx'],
  ['dotx', 'docx'],
  ['dotm', 'docx'],
  ['xlsm', 'xlsx'],
  ['xltx', 'xlsx'],
  ['xltm', 'xlsx'],
])

// The kind of a file, from its content. The extension of its name decides
// only when the content does not: for text, and for cfb, the container that
// .doc, .xls, .ppt and .msg files share.
export async function detectKind(
  filename: string,
  content: Buffer,
): Promise<string> {
  const { fileTypeFromBuffer } = require('file-type')
  const detected: string | undefined = (await fileTypeFromBuffer(content))?.ext

  if (detected && 'cfb' !== detected) {
    return HANDLED_AS.get(detected) || detected
  }

  const ext = Path.extname(filename).slice(1).toLowerCase()
  return ext || detected || 'unknown'
}

export function hashContent(content: Buffer): string {
  return Crypto.createHash('sha256').update(content).digest('hex')
}

export async function findOrCreateDoc(
  seneca: any,
  filename: string,
  content: Buffer,
  kind: string,
): Promise<{ doc: any; alreadyDone: boolean }> {
  const hash = hashContent(content)
  const existing = await seneca.entity('ingest/doc').list$({ filename, hash })

  if (existing.length > 0 && 'done' === existing[0].status) {
    return { doc: existing[0], alreadyDone: true }
  }

  const doc =
    existing.length > 0
      ? existing[0]
      : await seneca
          .entity('ingest/doc')
          .make$()
          .data$({ filename, hash, kind, status: 'processing' })
          .save$()

  return { doc, alreadyDone: false }
}

export async function saveIfNotExists(
  seneca: any,
  entityType: string,
  query: Record<string, any>,
  data: Record<string, any>,
): Promise<void> {
  const existing = await seneca.entity(entityType).list$(query)
  if (existing.length === 0) {
    await seneca.entity(entityType).make$().data$(data).save$()
  }
}
