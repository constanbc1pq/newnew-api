// Minimal, single-sheet OOXML. Inline strings never become formulas or links.
export type Cell = string | number | undefined
const encoder = new TextEncoder()
const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg = 'http://schemas.openxmlformats.org/package/2006'
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
const types = `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/></Types>`
const workbook = `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="RIVER" sheetId="1" r:id="rId1"/></sheets></workbook>`
function link(type: string, target: string) {
  return `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`
}
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
  return c
})
// ZIP stored entries: keep worksheet chunks separate instead of concatenating
// the whole report into one string or allocating another copy of its bytes.
function archive(files: Record<string, Uint8Array<ArrayBuffer>[]>) {
  const data: BlobPart[] = [],
    directory: BlobPart[] = []
  let offset = 0,
    size = 0
  for (const [path, parts] of Object.entries(files)) {
    const name = encoder.encode(path)
    let crc = 0xffffffff,
      length = 0
    for (const part of parts) {
      length += part.length
      for (const byte of part) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255]
    }
    const header = new DataView(new ArrayBuffer(30))
    header.setUint32(0, 0x04034b50, true)
    header.setUint16(4, 20, true)
    header.setUint16(12, 33, true)
    header.setUint32(14, ~crc, true)
    header.setUint32(18, length, true)
    header.setUint32(22, length, true)
    header.setUint16(26, name.length, true)
    data.push(header.buffer, name, ...parts)
    const record = new DataView(new ArrayBuffer(46))
    record.setUint32(0, 0x02014b50, true)
    record.setUint16(4, 20, true)
    new Uint8Array(record.buffer).set(new Uint8Array(header.buffer, 4), 6)
    record.setUint32(42, offset, true)
    directory.push(record.buffer, name)
    size += 46 + name.length
    offset += 30 + name.length + length
    if (offset > 0xffffffff) {
      throw new RangeError('Workbook exceeds ZIP size limit')
    }
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  const count = Object.keys(files).length
  end.setUint16(8, count, true)
  end.setUint16(10, count, true)
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  return new Blob([...data, ...directory, end.buffer], {
    type: `${mime}.sheet`,
  })
}
function xmlCell(value: Cell) {
  if (value === undefined || value === '') return '<c/>'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new RangeError('Invalid numeric cell')
    return `<c><v>${value}</v></c>`
  }
  const safe = value
    .replaceAll(/_x[0-9a-f]{4}_/gi, (v) => `_x005F_${v.slice(1)}`)
    .replaceAll(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
  return `<c t="inlineStr"><is><t xml:space="preserve">${safe}</t></is></c>`
}
function csvCell(value: Cell) {
  let v = String(value ?? '')
  if (typeof value === 'string' && /^[\s]*[+\-=@]/.test(v)) v = `'${v}`
  return `"${v.replaceAll('"', '""')}"`
}
export function spreadsheet(excel: boolean, headers: Cell[]) {
  const parts: Uint8Array<ArrayBuffer>[] = []
  let count = 0
  if (excel) {
    parts.push(
      encoder.encode(
        `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="40" customWidth="1"/><col min="2" max="64" width="22" customWidth="1"/></cols><sheetData>`
      )
    )
  } else parts.push(encoder.encode('\uFEFF'))
  function append(rows: Cell[][]) {
    count += rows.length
    if (excel && count > 1048576) {
      throw new RangeError('Worksheet row limit exceeded')
    }
    parts.push(
      encoder.encode(
        rows
          .map((row) =>
            excel
              ? `<row>${row.map(xmlCell).join('')}</row>`
              : `${row.map(csvCell).join(',')}\r\n`
          )
          .join('')
      )
    )
  }
  append([headers])
  return {
    append,
    file() {
      if (!excel) return new Blob(parts, { type: 'text/csv;charset=utf-8' })
      let last = ''
      for (let n = headers.length; n > 0; n = Math.floor((n - 1) / 26)) {
        last = String.fromCharCode(65 + ((n - 1) % 26)) + last
      }
      return archive({
        '[Content_Types].xml': [encoder.encode(types)],
        '_rels/.rels': [
          encoder.encode(link('officeDocument', 'xl/workbook.xml')),
        ],
        'xl/workbook.xml': [encoder.encode(workbook)],
        'xl/_rels/workbook.xml.rels': [
          encoder.encode(link('worksheet', 'worksheets/sheet1.xml')),
        ],
        'xl/worksheets/sheet1.xml': [
          ...parts,
          encoder.encode(
            `</sheetData><autoFilter ref="A1:${last}${count}"/></worksheet>`
          ),
        ],
      })
    },
  }
}
export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
