const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

function crc32(data: Uint8Array): number {
  let value = 0xffffffff
  for (const byte of data) {
    value ^= byte
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0)
  }
  return (value ^ 0xffffffff) >>> 0
}

/** Canvas exports normally identify as 96 DPI. Add physical density for 4 × 6 inch printing. */
export function insertPngDensity(bytes: Uint8Array, dpi = 300): Uint8Array {
  if (!PNG_SIGNATURE.every((value, index) => bytes[index] === value)) throw new Error('올바른 PNG 이미지가 아닙니다.')
  const chunks: Uint8Array[] = [PNG_SIGNATURE]
  const densityChunk = new Uint8Array(21)
  const view = new DataView(densityChunk.buffer)
  view.setUint32(0, 9)
  densityChunk.set([112, 72, 89, 115], 4) // pHYs
  const pixelsPerMetre = Math.round(dpi / 0.0254)
  view.setUint32(8, pixelsPerMetre)
  view.setUint32(12, pixelsPerMetre)
  densityChunk[16] = 1 // physical unit: metre
  view.setUint32(17, crc32(densityChunk.subarray(4, 17)))

  let offset = 8
  let foundHeader = false
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) throw new Error('PNG 데이터가 손상되었습니다.')
    const length = new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0)
    const end = offset + length + 12
    if (end > bytes.length) throw new Error('PNG 데이터가 손상되었습니다.')
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    if (type !== 'pHYs') chunks.push(bytes.subarray(offset, end))
    if (type === 'IHDR') {
      foundHeader = true
      chunks.push(densityChunk)
    }
    offset = end
  }
  if (!foundHeader) throw new Error('PNG 헤더를 찾을 수 없습니다.')
  const output = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0))
  let cursor = 0
  for (const chunk of chunks) { output.set(chunk, cursor); cursor += chunk.length }
  return output
}
