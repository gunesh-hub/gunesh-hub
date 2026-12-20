import { defineConfig } from 'vite'
import tailwind from '@tailwindcss/vite'
import {
  copyFileSync as copy,
  mkdirSync,
  readFileSync as read,
  writeFileSync as write,
  existsSync,
  readdirSync,
} from 'node:fs'
const dir = 'public/engine/'
mkdirSync(dir, { recursive: true })
mkdirSync('public/licenses', { recursive: true })
for (const pkg of [
  'stockfish',
  'chess.js',
  'lucide-react',
  'react',
  'react-dom',
  '@fontsource-variable/inter',
  '@fontsource-variable/manrope',
  'tailwindcss',
]) {
  const path = 'node_modules/' + pkg + '/'
  const f = readdirSync(path).find((f) => /^(license|copying|ofl)\b/i.test(f))
  if (f) copy(path + f, 'public/licenses/' + pkg.split('/').pop() + '.txt')
}
const sf = 'node_modules/stockfish/bin/stockfish-19-'
for (const file of ['lite-single.js', 'lite-single.wasm', 'single.js']) copy(sf + file, dir + file)
if (!existsSync(dir + 'sf19-part-11.bin')) {
  const bytes = read(sf + 'single.wasm')
  const size = Math.ceil(bytes.length / 12)
  for (let i = 0; i < 12; i++)
    write(dir + 'sf19-part-' + i + '.bin', bytes.subarray(size * i, size * (i + 1)))
}
const book: Record<string, string[]> = {}
for (const key of 'abcde') {
  const rows = read('data/' + key + '.tsv', 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t')
    book[pgn.replace(/\d+\. /g, '')] = [eco, name]
  }
}
write('public/book.json', JSON.stringify(book))
export default defineConfig({
  plugins: [tailwind()],
  build: { sourcemap: false },
})

// Generate a portable, source-only download without deployment identity or local game data.
import { zipSync } from 'fflate'
const source: Record<string, Uint8Array> = {}
function include(path: string) {
  const entries = readdirSync(path, { withFileTypes: true })
  for (const entry of entries) {
    const file = path + '/' + entry.name
    if (entry.isDirectory() && !['__pycache__', '.venv', 'pieces'].includes(entry.name)) include(file)
    else if (entry.isFile() && !entry.name.startsWith('.') &&
             (path !== 'scanner' || entry.name.endsWith('.py'))) {
      source['Chess-Master/' + file] = read(file)
    }
  }
}
for (const folder of [
  'data',
  'scanner',
  'examples',
  'src',
  'public/alternate',
  'public/icons',
  'public/pieces',
  'tests',
])
  include(folder)
for (const file of [
  'README.md',
  'TESTING.md',
  'LICENSE',
  '.gitignore',
  'index.html',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'public/credits.txt',
  'public/knight.svg',
  'public/manifest.webmanifest',
  'public/full.js',
  'public/vision.bin',
])
  source['Chess-Master/' + file] = read(file)
write('public/Chess-Master-Source.zip', zipSync(source))
