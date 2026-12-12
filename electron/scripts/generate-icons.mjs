import sharp from 'sharp'
import pngToIco from 'png-to-ico'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const electronRoot = path.resolve(__dirname, '..')

const brandDir = path.join(electronRoot, 'resources/brand')
// Full app icon (tile included): chunkier strokes and deeper tones than logo.svg so it holds up in the Dock.
const appIconSvgPath = path.join(brandDir, 'app-icon.svg')
const appIconSmallSvgPath = path.join(brandDir, 'app-icon-small.svg')
const appIconTinySvgPath = path.join(brandDir, 'app-icon-tiny.svg')
// Small-size cuts: thicker lines; at 16px only the front arch, sun and sparkle.
const smallSvgPath = path.join(brandDir, 'logo-small.svg')
const tinySvgPath = path.join(brandDir, 'logo-tiny.svg')

const iconsDir = path.join(electronRoot, 'resources/icons')
const iconsetDir = path.join(iconsDir, 'icon.iconset')
const rendererPublicDir = path.join(electronRoot, 'src/renderer/public')

const MASTER_SIZE = 1024
const CORNER_RADIUS = 180
const ICON_BODY_SIZE = 824
const ICON_BODY_OFFSET = Math.round((MASTER_SIZE - ICON_BODY_SIZE) / 2)
const ICON_BODY_RADIUS = Math.round((CORNER_RADIUS * ICON_BODY_SIZE) / MASTER_SIZE)

const iconsetSizes = [
  { name: 'icon_16x16.png', size: 16 },
  { name: 'icon_16x16@2x.png', size: 32 },
  { name: 'icon_32x32.png', size: 32 },
  { name: 'icon_32x32@2x.png', size: 64 },
  { name: 'icon_128x128.png', size: 128 },
  { name: 'icon_128x128@2x.png', size: 256 },
  { name: 'icon_256x256.png', size: 256 },
  { name: 'icon_256x256@2x.png', size: 512 },
  { name: 'icon_512x512.png', size: 512 },
  { name: 'icon_512x512@2x.png', size: 1024 },
]

const icoSizes = [16, 24, 32, 48, 64, 128, 256]

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

function pngBuffer(image) {
  return image.png().withMetadata({ density: 72 }).toBuffer()
}

async function renderMaster(svgBuffer) {
  const tile = `<svg width="${MASTER_SIZE}" height="${MASTER_SIZE}" xmlns="http://www.w3.org/2000/svg">
    <rect
      x="${ICON_BODY_OFFSET}"
      y="${ICON_BODY_OFFSET}"
      width="${ICON_BODY_SIZE}"
      height="${ICON_BODY_SIZE}"
      rx="${ICON_BODY_RADIUS}"
      ry="${ICON_BODY_RADIUS}"
      fill="#FFFFFF"
    />
  </svg>`

  const logo = await sharp(svgBuffer)
    .resize(ICON_BODY_SIZE, ICON_BODY_SIZE, { fit: 'contain' })
    .png()
    .withMetadata({ density: 72 })
    .toBuffer()

  return pngBuffer(sharp({
    create: {
      width: MASTER_SIZE,
      height: MASTER_SIZE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: Buffer.from(tile), top: 0, left: 0 },
      { input: logo, top: ICON_BODY_OFFSET, left: ICON_BODY_OFFSET },
    ]))
}

async function renderAppIcon(svgBuffer) {
  return pngBuffer(sharp(svgBuffer).resize(MASTER_SIZE, MASTER_SIZE))
}

async function applyRoundedCorners(source, size) {
  const scale = size / MASTER_SIZE
  const radius = Math.max(2, Math.round(CORNER_RADIUS * scale))
  const mask = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="white"/>
  </svg>`
  return pngBuffer(sharp(source)
    .composite([{ input: Buffer.from(mask), blend: 'dest-in' }])
  )
}

async function resizeMaster(master, size) {
  return pngBuffer(sharp(master).resize(size, size))
}

// Picks the drawing made for the target size.
function masterFor(masters, size) {
  if (size <= 16) return masters.appTiny
  if (size <= 32) return masters.appSmall
  return masters.main
}

async function writeIcns() {
  const icnsPath = path.join(iconsDir, 'icon.icns')
  const { execFileSync } = await import('child_process')

  try {
    execFileSync('iconutil', ['-c', 'icns', iconsetDir, '-o', icnsPath], { stdio: 'inherit' })
    return
  } catch (err) {
    console.warn('  iconutil failed, trying app-builder:', err.message)
  }

  const appBuilderName = process.arch === 'arm64' ? 'app-builder_arm64' : 'app-builder_amd64'
  const appBuilderPath = path.join(electronRoot, '..', 'node_modules/app-builder-bin/mac', appBuilderName)
  const outDir = path.join(iconsDir, '.icns-build')

  fs.rmSync(outDir, { recursive: true, force: true })
  ensureDir(outDir)

  try {
    execFileSync(
      appBuilderPath,
      [
        'icon',
        '--format',
        'icns',
        '--root',
        path.join(electronRoot, 'resources'),
        '--input',
        'icons/icon.iconset/icon_512x512@2x.png',
        '--out',
        outDir,
      ],
      { stdio: 'inherit' },
    )
    fs.copyFileSync(path.join(outDir, 'icon.icns'), icnsPath)
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true })
  }
}

async function generate() {
  for (const svgPath of [appIconSvgPath, appIconSmallSvgPath, appIconTinySvgPath, smallSvgPath, tinySvgPath]) {
    if (!fs.existsSync(svgPath)) {
      console.error(`Missing source SVG: ${svgPath}`)
      process.exit(1)
    }
  }

  ensureDir(iconsDir)
  fs.rmSync(iconsetDir, { recursive: true, force: true })
  ensureDir(iconsetDir)
  ensureDir(rendererPublicDir)

  console.log('Rendering 1024x1024 masters from app-icon*.svg, logo-small.svg, logo-tiny.svg...')
  const masters = {
    main: await renderAppIcon(fs.readFileSync(appIconSvgPath)),
    appSmall: await renderAppIcon(fs.readFileSync(appIconSmallSvgPath)),
    appTiny: await renderAppIcon(fs.readFileSync(appIconTinySvgPath)),
    small: await renderMaster(fs.readFileSync(smallSvgPath)),
    tiny: await renderMaster(fs.readFileSync(tinySvgPath)),
  }

  console.log('Writing macOS iconset PNGs...')
  for (const { name, size } of iconsetSizes) {
    const resized = await resizeMaster(masterFor(masters, size), size)
    fs.writeFileSync(path.join(iconsetDir, name), resized)
    console.log(`  ${name}`)
  }

  console.log('Writing icon.png (512x512)...')
  const icon512 = await resizeMaster(masters.main, 512)
  fs.writeFileSync(path.join(iconsDir, 'icon.png'), icon512)

  console.log('Writing icon.ico (multi-size)...')
  const icoBuffers = await Promise.all(
    icoSizes.map((size) => resizeMaster(masterFor(masters, size), size)),
  )
  const icoBuffer = await pngToIco(icoBuffers)
  fs.writeFileSync(path.join(iconsDir, 'icon.ico'), icoBuffer)

  if (process.platform === 'darwin') {
    console.log('Writing icon.icns via iconutil...')
    await writeIcns()
  } else {
    console.log('Skipping icon.icns (not darwin)')
  }

  console.log('Writing renderer favicons...')
  fs.copyFileSync(smallSvgPath, path.join(rendererPublicDir, 'favicon.svg'))
  const favicon32 = await applyRoundedCorners(await resizeMaster(masters.small, 32), 32)
  const favicon16 = await applyRoundedCorners(await resizeMaster(masters.tiny, 16), 16)
  const faviconIco = await pngToIco([favicon16, favicon32])
  fs.writeFileSync(path.join(rendererPublicDir, 'favicon.ico'), faviconIco)

  console.log('\nDone.')
  console.log(`  ${path.relative(electronRoot, iconsDir)}/`)
  console.log(`  ${path.relative(electronRoot, rendererPublicDir)}/`)
}

generate().catch((err) => {
  console.error(err)
  process.exit(1)
})
