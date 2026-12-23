// Writes the app icon from the same outline as the logo. PNGs: icons/render.sh
import { writeFileSync } from 'node:fs'
const outline = (size, lobes = 9, depth = 0.12) => 'M' + Array.from({ length: 180 }, (_, i) => {
  const a = i / 180 * 2 * Math.PI, r = size * (1 - depth * (1 - Math.cos(lobes * a)) / 2)
  return `${(50 + r * Math.sin(a)).toFixed(2)} ${(50 - r * Math.cos(a)).toFixed(2)}`
}).join('L') + 'Z'
const play = s => `<path d="M${50 - 9 * s} ${50 - 14 * s}L${50 + 15 * s} 50L${50 - 9 * s} ${50 + 14 * s}Z" fill="#001e5a" stroke="#001e5a" stroke-width="${5 * s}" stroke-linejoin="round"/>`
const svg = (back, size, s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${back}<path d="${outline(size)}" fill="#7b9cff"/>${play(s)}</svg>\n`
const night = '<path fill="#18191e" d="M0 0h100v100H0z"/>'
writeFileSync('public/icon.svg', svg('', 49, 1.15))
writeFileSync('icons/icon-maskable.svg', svg(night, 37, 0.87)) // inside every launcher's safe circle
