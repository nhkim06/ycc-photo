import { BOOTH_CONFIG } from '../configs/booth'
import type { FrameDefinition } from '../configs/frames'
import { insertPngDensity } from './pngDensity'

export type PhotoFilter = 'original' | 'mono' | 'vintage'

export function centerCrop(sourceWidth: number, sourceHeight: number, targetWidth: number, targetHeight: number) {
  if ([sourceWidth, sourceHeight, targetWidth, targetHeight].some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new Error('사진 크기를 확인할 수 없습니다.')
  }
  const ratio = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight)
  const sw = targetWidth / ratio
  const sh = targetHeight / ratio
  return { sx: (sourceWidth - sw) / 2, sy: (sourceHeight - sh) / 2, sw, sh }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('사진 또는 프레임을 불러오지 못했습니다. 다시 시도해 주세요.'))
    image.src = src
  })
}

/** Pixel processing gives identical filters in browsers that lack CanvasRenderingContext2D.filter. */
export function applyPhotoFilter(pixels: Uint8ClampedArray, filter: PhotoFilter): void {
  if (filter === 'original') return
  for (let index = 0; index < pixels.length; index += 4) {
    const r = pixels[index]!, g = pixels[index + 1]!, b = pixels[index + 2]!
    if (filter === 'mono') {
      const gray = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)
      pixels[index] = pixels[index + 1] = pixels[index + 2] = gray
    } else {
      // Warm, slightly faded print; preserve the original alpha channel.
      pixels[index] = (r * 0.393 + g * 0.769 + b * 0.189) * 0.82 + 18
      pixels[index + 1] = (r * 0.349 + g * 0.686 + b * 0.168) * 0.82 + 12
      pixels[index + 2] = (r * 0.272 + g * 0.534 + b * 0.131) * 0.86 + 14
    }
  }
}

/** The returned Blob is used unchanged for preview, local download and the final upload. */
export async function composePhoto(options: {
  photos: string[]
  frame: FrameDefinition
  filter: PhotoFilter
}): Promise<Blob> {
  const { photos, frame, filter } = options
  if (photos.length !== 4 || frame.slots.length !== 4) throw new Error('사진을 정확히 4장 선택해 주세요.')
  const [overlay, ...images] = await Promise.all([loadImage(frame.overlay), ...photos.map(loadImage)])
  if (!overlay || overlay.naturalWidth !== BOOTH_CONFIG.outputWidth || overlay.naturalHeight !== BOOTH_CONFIG.outputHeight) {
    throw new Error('프레임의 해상도가 올바르지 않습니다. 1200 × 1800 PNG 파일을 확인해 주세요.')
  }
  const canvas = document.createElement('canvas')
  canvas.width = BOOTH_CONFIG.outputWidth
  canvas.height = BOOTH_CONFIG.outputHeight
  const context = canvas.getContext('2d', { willReadFrequently: filter !== 'original' })
  if (!context) throw new Error('이 브라우저에서는 사진 합성을 사용할 수 없습니다.')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  frame.slots.forEach((slot, index) => {
    const image = images[index]!
    const { sx, sy, sw, sh } = centerCrop(image.naturalWidth, image.naturalHeight, slot.width, slot.height)
    context.drawImage(image, sx, sy, sw, sh, slot.x, slot.y, slot.width, slot.height)
    if (filter !== 'original') {
      const data = context.getImageData(slot.x, slot.y, slot.width, slot.height)
      applyPhotoFilter(data.data, filter)
      context.putImageData(data, slot.x, slot.y)
    }
  })
  context.drawImage(overlay, 0, 0)
  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('이미지를 저장하지 못했습니다. 다시 시도해 주세요.')), 'image/png')
  })
  const output = insertPngDensity(new Uint8Array(await png.arrayBuffer()))
  canvas.width = canvas.height = 1
  return new Blob([output.buffer as ArrayBuffer], { type: 'image/png' })
}
