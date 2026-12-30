import {themes} from '#/alf/themes'
import {VERIFICATION_COLORS} from './colors'

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(offset => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })
  return r * 0.2126 + g * 0.7152 + b * 0.0722
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

// WCAG 2.1 asks for 3:1 where graphics carry meaning.
it.each(Object.entries(VERIFICATION_COLORS))(
  'the %s color stands out from every background and its check',
  (_, color) => {
    expect(contrast(color, '#FFFFFF')).toBeGreaterThanOrEqual(3)
    for (const mode of ['light', 'dark', 'dim'] as const) {
      const background = themes[mode].atoms.bg.backgroundColor
      expect(contrast(color, background)).toBeGreaterThanOrEqual(3)
    }
  },
)
