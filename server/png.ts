import { inflateSync } from 'node:zlib'
import type { VercelRequest } from './http.js'
import { ApiError, MAX_IMAGE_BYTES, PRINT_HEIGHT, PRINT_WIDTH } from './security.js'

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

export function crc32(data: Buffer) {
  let crc = 0xffffffff
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export async function readImageBody(req: VercelRequest, rawRequest?: Request) {
  const contentType = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase()
  if (contentType !== 'image/png') throw new ApiError(415, 'INVALID_IMAGE', 'PNG 이미지만 업로드할 수 있습니다.')
  const length = Number(req.headers['content-length'])
  if (Number.isFinite(length) && length > MAX_IMAGE_BYTES) throw new ApiError(413, 'IMAGE_TOO_LARGE', '이미지는 4MB 이하여야 합니다.')
  if (rawRequest) {
    const reader = rawRequest.body?.getReader()
    if (!reader) throw new ApiError(422, 'INVALID_IMAGE', '이미지 데이터가 없습니다.')
    const parts: Buffer[] = []
    let total = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > MAX_IMAGE_BYTES) {
          await reader.cancel()
          throw new ApiError(413, 'IMAGE_TOO_LARGE', '이미지는 4MB 이하여야 합니다.')
        }
        parts.push(Buffer.from(value))
      }
    } finally { reader.releaseLock() }
    return Buffer.concat(parts)
  }
  // Vercel may supply a Buffer for an unknown MIME type. Otherwise consume its stream.
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > MAX_IMAGE_BYTES) throw new ApiError(413, 'IMAGE_TOO_LARGE', '이미지는 4MB 이하여야 합니다.')
    return req.body as Buffer
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += value.length
    if (size > MAX_IMAGE_BYTES) throw new ApiError(413, 'IMAGE_TOO_LARGE', '이미지는 4MB 이하여야 합니다.')
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

export function validatePrintPng(bytes: Buffer) {
  const invalid = () => new ApiError(422, 'INVALID_IMAGE', '1200×1800px 크기의 올바른 인화용 PNG가 필요합니다.')
  if (bytes.length < 57 || bytes.length > MAX_IMAGE_BYTES || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) throw invalid()
  let offset = 8
  let chunks = 0
  let channels = 0
  let ended = false
  const compressed: Buffer[] = []
  while (offset + 12 <= bytes.length) {
    const size = bytes.readUInt32BE(offset)
    if (size > MAX_IMAGE_BYTES || offset + 12 + size > bytes.length) throw invalid()
    const name = bytes.toString('ascii', offset + 4, offset + 8)
    const data = bytes.subarray(offset + 8, offset + 8 + size)
    const expectedCrc = bytes.readUInt32BE(offset + 8 + size)
    if (crc32(bytes.subarray(offset + 4, offset + 8 + size)) !== expectedCrc) throw invalid()
    if (chunks === 0 && name !== 'IHDR') throw invalid()
    if (name === 'IHDR') {
      if (chunks !== 0 || size !== 13 || data.readUInt32BE(0) !== PRINT_WIDTH || data.readUInt32BE(4) !== PRINT_HEIGHT || data[8] !== 8 || ![2, 6].includes(data[9]!) || data[10] !== 0 || data[11] !== 0 || data[12] !== 0) throw invalid()
      channels = data[9] === 6 ? 4 : 3
    } else if (name === 'IDAT') compressed.push(data)
    else if (name === 'IEND') {
      if (size !== 0 || offset + 12 !== bytes.length) throw invalid()
      ended = true
      break
    } else if (name[0] === name[0]?.toUpperCase()) throw invalid() // reject unknown critical chunks
    offset += size + 12
    chunks++
  }
  if (!ended || !compressed.length || !channels) throw invalid()
  const rowSize = PRINT_WIDTH * channels + 1
  const expectedSize = rowSize * PRINT_HEIGHT
  let raster: Buffer
  try { raster = inflateSync(Buffer.concat(compressed), { maxOutputLength: expectedSize }) } catch { throw invalid() }
  if (raster.length !== expectedSize) throw invalid()
  for (let y = 0; y < PRINT_HEIGHT; y++) if (raster[y * rowSize]! > 4) throw invalid()
  return { width: PRINT_WIDTH, height: PRINT_HEIGHT, bytes: bytes.length }
}
