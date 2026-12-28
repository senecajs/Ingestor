/* Copyright © 2026 Seneca Project Contributors, MIT License. */

import { crc32 } from 'node:zlib'

// The signature of an ASF media file, then zeros. file-type 14 to 21.3.0
// read a sub-header of size 0 again and again.
export const ASF_LOOP = Buffer.concat(
  [Buffer.from('3026b2758e66cf11a6d9', 'hex')],
  200,
)

// The signature of the container of .doc, .xls and .ppt files.
export const CFB = Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex')], 512)

// A zip file without compression.
function zip(files: Record<string, string>): Buffer {
  const parts: Buffer[] = []
  const index: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const body = Buffer.from(text)
    const fields = Buffer.alloc(26)
    fields.writeUInt16LE(20, 0)
    fields.writeUInt32LE(crc32(body), 10)
    fields.writeUInt32LE(body.length, 14)
    fields.writeUInt32LE(body.length, 18)
    fields.writeUInt16LE(name.length, 22)
    const local = [Buffer.from('PK\x03\x04'), fields, Buffer.from(name), body]
    parts.push(...local)

    const place = Buffer.alloc(14)
    place.writeUInt32LE(offset, 10)
    index.push(
      Buffer.from('PK\x01\x02'),
      Buffer.from([20, 0]),
      fields,
      place,
      Buffer.from(name),
    )
    offset += Buffer.concat(local).length
  }
  const central = Buffer.concat(index)
  const end = Buffer.alloc(18)
  end.writeUInt16LE(Object.keys(files).length, 4)
  end.writeUInt16LE(Object.keys(files).length, 6)
  end.writeUInt32LE(central.length, 8)
  end.writeUInt32LE(offset, 12)
  return Buffer.concat([...parts, central, Buffer.from('PK\x05\x06'), end])
}

// The smallest Word file with one paragraph. The type of its main part, not
// its name, says whether it is a document or a template, and has macros.
export function officeFile(type: string, text = 'Hello'): Buffer {
  const xml = '<?xml version="1.0" encoding="UTF-8"?>'
  const openxml = 'http://schemas.openxmlformats.org/'
  return zip({
    '[Content_Types].xml':
      `${xml}<Types xmlns="${openxml}package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      `<Override PartName="/word/document.xml" ContentType="${type}"/></Types>`,
    '_rels/.rels':
      `${xml}<Relationships xmlns="${openxml}package/2006/relationships">` +
      `<Relationship Id="r1" Type="${openxml}officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/document.xml':
      `${xml}<w:document xmlns:w="${openxml}wordprocessingml/2006/main">` +
      `<w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
  })
}
