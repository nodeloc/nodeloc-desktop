import { nativeImage, type NativeImage } from 'electron'

let cached: { label: string; image: NativeImage } | null = null
const glyphs: Record<string, string> = {
  '0': '111101101101111',
  '1': '010110010010111',
  '2': '111001111100111',
  '3': '111001111001111',
  '4': '101101111001001',
  '5': '111100111001111',
  '6': '111100111101111',
  '7': '111001001001001',
  '8': '111101111101111',
  '9': '111101111001111',
  '+': '000010111010000'
}

/**
 * The taskbar overlay: a numbered red badge, drawn in code so no asset is needed.
 * Anti-aliased by coverage at the circle's edge.
 */
export function unreadBadge(count: number): NativeImage {
  const label = count > 99 ? '99+' : String(Math.max(0, Math.floor(count)))
  if (cached?.label === label) return cached.image
  const size = 16
  const radius = 7
  const center = (size - 1) / 2
  const pixels = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x - center, y - center)
      const alpha = Math.max(0, Math.min(1, radius + 0.5 - distance))
      const offset = (y * size + x) * 4
      // BGRA, premultiplied by coverage.
      pixels[offset] = Math.round(0x4d * alpha)
      pixels[offset + 1] = Math.round(0x48 * alpha)
      pixels[offset + 2] = Math.round(0xe5 * alpha)
      pixels[offset + 3] = Math.round(255 * alpha)
    }
  }
  const startX = Math.floor((size - (label.length * 4 - 1)) / 2)
  for (const [n, digit] of Array.from(label).entries()) {
    for (let i = 0; i < 15; i++) {
      if (glyphs[digit][i] !== '1') continue
      const position = ((5 + Math.floor(i / 3)) * size + startX + n * 4 + (i % 3)) * 4
      pixels.fill(255, position, position + 4)
    }
  }
  const image = nativeImage.createFromBitmap(pixels, { width: size, height: size })
  cached = { label, image }
  return image
}
