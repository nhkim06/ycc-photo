import { describe, expect, it } from 'vitest'
import { applyPhotoFilter, centerCrop } from '../src/composables/useComposer'
import { insertPngDensity } from '../src/composables/pngDensity'
import { FRAMES, PHOTO_SLOTS } from '../src/configs/frames'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

describe('print composition geometry', () => {
  it('center-crops a landscape photo into a portrait slot without stretching', () => {
    const crop = centerCrop(1920, 1080, 516, 670)
    expect(crop.sy).toBe(0)
    expect(crop.sh).toBe(1080)
    expect(crop.sx).toBeCloseTo((1920 - crop.sw) / 2)
    expect(crop.sw / crop.sh).toBeCloseTo(516 / 670)
  })
  it('center-crops tall input and rejects invalid dimensions', () => {
    const crop = centerCrop(500, 1500, 500, 500)
    expect(crop).toEqual({ sx: 0, sy: 500, sw: 500, sh: 500 })
    expect(() => centerCrop(0, 1, 1, 1)).toThrow()
  })
  it('keeps all four non-overlapping slots inside the 4×6 print', () => {
    expect(PHOTO_SLOTS).toHaveLength(4)
    for (const frame of FRAMES) {
      for (const slot of frame.slots) {
        expect(slot.x).toBeGreaterThanOrEqual(0)
        expect(slot.y).toBeGreaterThanOrEqual(0)
        expect(slot.x + slot.width).toBeLessThanOrEqual(1200)
        expect(slot.y + slot.height).toBeLessThanOrEqual(1800)
      }
    }
  })
  it('ships 1200×1800 PNGs with genuinely transparent photo cutouts', async () => {
    for (const frame of FRAMES) {
      const { data, info } = await sharp(`public${frame.overlay}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      expect([info.width, info.height, info.channels]).toEqual([1200, 1800, 4])
      for (const slot of frame.slots) {
        const pixel = ((slot.y + 10) * info.width + slot.x + 10) * 4
        expect(data[pixel + 3]).toBe(0)
      }
      expect(data[(10 * info.width + 10) * 4 + 3]).toBe(255)
    }
  })
})

describe('photo filters', () => {
  it('converts to grayscale while preserving transparency', () => {
    const pixels = new Uint8ClampedArray([220, 80, 20, 115])
    applyPhotoFilter(pixels, 'mono')
    expect(pixels[0]).toBe(pixels[1])
    expect(pixels[1]).toBe(pixels[2])
    expect(pixels[3]).toBe(115)
  })
  it('leaves original pixels unchanged', () => {
    const pixels = new Uint8ClampedArray([80, 120, 190, 255])
    applyPhotoFilter(pixels, 'original')
    expect([...pixels]).toEqual([80, 120, 190, 255])
  })
})

describe('PNG physical print density', () => {
  it('writes one 300 DPI pHYs chunk and safely replaces prior density', () => {
    const input = new Uint8Array(readFileSync('public/frames/classic-blue.png'))
    const output = insertPngDensity(insertPngDensity(input, 96), 300)
    let offset = 8
    const density: number[] = []
    while (offset < output.length) {
      const view = new DataView(output.buffer, output.byteOffset + offset)
      const length = view.getUint32(0)
      const type = String.fromCharCode(...output.subarray(offset + 4, offset + 8))
      if (type === 'pHYs') {
        density.push(view.getUint32(8))
        expect(view.getUint32(12)).toBe(11811)
        expect(output[offset + 16]).toBe(1)
      }
      offset += 12 + length
    }
    expect(density).toEqual([11811])
  })
  it('rejects non-PNG and truncated PNG inputs', () => {
    expect(() => insertPngDensity(new Uint8Array([1, 2, 3]))).toThrow()
    const input = new Uint8Array(readFileSync('public/frames/classic-blue.png'))
    expect(() => insertPngDensity(input.subarray(0, 20))).toThrow()
  })
})
