import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { crc32, validatePrintPng } from '../server/png'

function chunk(name: string, data: Buffer) {
  const header = Buffer.alloc(4)
  header.writeUInt32BE(data.length)
  const payload = Buffer.concat([Buffer.from(name), data])
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(payload))
  return Buffer.concat([header, payload, checksum])
}

function png(width = 1200, height = 1800, invalidFilter = false) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const raster = Buffer.alloc((width * 4 + 1) * height)
  if (invalidFilter) raster[0] = 8
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raster)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

describe('print PNG upload validation', () => {
  it('decodes and accepts a real 1200x1800 RGBA PNG', () => {
    expect(validatePrintPng(png())).toMatchObject({ width: 1200, height: 1800 })
  })
  it('rejects a valid PNG with the wrong print dimensions', () => {
    expect(() => validatePrintPng(png(800, 1200))).toThrow()
  })
  it('rejects truncated, corrupt, disguised and invalid-filter images', () => {
    const valid = png()
    expect(() => validatePrintPng(valid.subarray(0, valid.length - 1))).toThrow()
    const corrupt = Buffer.from(valid)
    corrupt[45] = corrupt[45]! ^ 0xff
    expect(() => validatePrintPng(corrupt)).toThrow()
    expect(() => validatePrintPng(Buffer.from('<svg>not a PNG</svg>'))).toThrow()
    expect(() => validatePrintPng(png(1200, 1800, true))).toThrow()
  })
  it('rejects appended data after the final image chunk', () => {
    expect(() => validatePrintPng(Buffer.concat([png(), Buffer.from('untrusted payload')]))).toThrow()
  })
})
