// @ts-check
/**
 * Icons and splash screens of the native apps, drawn from the brand mark.
 *
 *   node scripts/gen-app-icons.mjs                      writes the ones in assets/
 *   node scripts/gen-app-icons.mjs --pr 15 --out <dir>  the icon of a PR build: red,
 *                                                       with the number in the middle
 *
 * Not part of `pnpm brand`, since fonts and rasterizers differ too much between
 * machines to compare the results in CI.
 */
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {Resvg} from '@resvg/resvg-js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8')
const BRAND = JSON.parse(read('src/config/brand.json'))
const GREEN = BRAND.colors.accents[BRAND.colors.defaultAccent]
const WHITE = '#FFFFFF'
const RED = '#D01D21'

const MARK = /\sd="([^"]+)"/.exec(read('assets/brand/mark.svg'))?.[1]
if (!MARK) throw new Error('assets/brand/mark.svg has no path')

/** The mark in its own 100 x 100 units. */
const mark = color => `<path fill="${color}" d="${MARK}"/>`

/** How far from the center a petal starts and ends in the mark. */
const PETAL = {from: 3, to: 49}

/**
 * The mark with shorter petals, which leaves room for a number in the middle.
 */
function numberedMark(color, number) {
  // A petal and its vein are one subpath each, and the first one points up
  const subpaths = MARK.split('Z').filter(Boolean)
  if (subpaths.length !== 16) {
    throw new Error('The mark is no longer made of eight petals with a vein')
  }
  const petal = `${subpaths[0]}Z${subpaths[1]}Z`
  const from = 21
  const scale = (PETAL.to - from) / (PETAL.to - PETAL.from)
  const petals = Array.from(
    {length: 8},
    (_, i) =>
      `<g transform="translate(50 50) rotate(${i * 45}) translate(0 ${-PETAL.to}) scale(1.1 ${scale}) translate(-50 ${PETAL.to - 50})">` +
      `<path fill="${color}" d="${petal}"/></g>`,
  )
  const fontSize = {1: 34, 2: 29, 3: 20, 4: 15}[number.length] ?? 12
  // Digits of Inter are 0.727 em high
  const baseline = 50 + (fontSize * 0.727) / 2
  return (
    petals.join('') +
    `<text x="50" y="${baseline}" font-family="Inter" font-weight="700" font-size="${fontSize}" text-anchor="middle" fill="${color}">${number}</text>`
  )
}

/** Centers a drawing of 100 x 100 units, `size` pixels wide, on a canvas. */
function render({w, h = w, size, content, background = ''}) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${background}` +
    `<g transform="translate(${(w - size) / 2} ${(h - size) / 2}) scale(${size / 100})">${content}</g></svg>`
  return Buffer.from(
    new Resvg(svg, {
      font: {
        loadSystemFonts: false,
        fontFiles: [path.join(ROOT, 'assets/fonts/inter/Inter-Bold.otf')],
      },
    })
      .render()
      .asPng(),
  )
}

const fill = color => `<rect width="100%" height="100%" fill="${color}"/>`
const gradient = (from, to) =>
  `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>${fill('url(#g)')}`

/*
 * Android shows the middle 72 of an adaptive icon's 108 units, cut to any shape,
 * and only promises to show a circle of 66. That is 626 of 1024 pixels.
 */
const ADAPTIVE = {w: 1024, size: 600}
const TILE = {w: 1024, size: 780}

function write(file, png) {
  fs.mkdirSync(path.dirname(file), {recursive: true})
  fs.writeFileSync(file, png)
  console.log(path.relative(ROOT, file))
}

const args = process.argv.slice(2)
const option = name => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const pr = option('--pr')

if (pr !== undefined) {
  if (!/^[1-9]\d{0,4}$/.test(pr)) throw new Error(`Not a PR number: ${pr}`)
  const out = path.resolve(option('--out') ?? path.join(ROOT, 'assets/pr-icon'))
  const content = numberedMark(WHITE, pr)
  write(path.join(out, 'foreground.png'), render({...ADAPTIVE, content}))
  write(
    path.join(out, 'icon.png'),
    render({...TILE, content, background: fill(RED)}),
  )
} else {
  const asset = (file, options) =>
    write(path.join(ROOT, 'assets', file), render(options))
  const white = mark(WHITE)
  const light = {...TILE, content: white, background: fill(GREEN.primary_500)}
  const dark = {
    ...TILE,
    content: mark(GREEN.primary_300),
    background: fill(GREEN.primary_900),
  }
  asset('icon-android-foreground.png', {...ADAPTIVE, content: white})
  asset('icon-android-monochrome.png', {...ADAPTIVE, content: white})
  asset('icon-android-notification.png', {w: 96, size: 88, content: white})
  asset('app-icons/android_icon_default_next.png', light)
  asset('app-icons/android_icon_legacy_light.png', light)
  asset('app-icons/ios_icon_legacy_light.png', light)
  asset('app-icons/android_icon_legacy_dark.png', dark)
  asset('app-icons/ios_icon_legacy_dark.png', dark)
  asset('splash/android-splash-logo-white.png', {
    w: 306,
    size: 270,
    content: white,
  })
  const screen = {w: 1170, h: 2529, size: 380}
  asset('splash/splash.png', {
    ...screen,
    content: white,
    background: gradient(GREEN.primary_400, GREEN.primary_600),
  })
  asset('splash/splash-dark.png', {
    ...screen,
    content: mark(GREEN.primary_300),
    background: gradient(GREEN.primary_800, GREEN.primary_975),
  })
}
