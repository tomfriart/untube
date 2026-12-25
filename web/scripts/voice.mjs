// Makes src/games/voice/<language>.voice: every letter, number and first word the games can say, spoken once by Piper (https://github.com/OHF-Voice/piper1-gpl).
//   node scripts/voice.mjs lines <folder>   writes <folder>/<language>.json, the lines and how the voice should read them
//   python scripts/voice.py <model.onnx> <folder>/<language>.json <folder>/<language> [slowness]   speaks them, needs ffmpeg
//   node scripts/voice.mjs pack <folder>    puts the clips into one file per language
// A voice says one short word better than another time. Those in the app are the clearest of six to sixteen takes, with other values for
// length_scale, noise_scale and noise_w_scale, as faster-whisper (large-v3-turbo) understood them, ten words in one turn.
// The file: 4 bytes with the length of the index, the index as JSON { line: [start, bytes] }, and the clips (MP3) after each other.
// Voices: Dutch nl_BE-rdh-medium (CC0), English en_GB-cori-high (public domain), both from https://huggingface.co/rhasspy/piper-voices.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

/** Lines the voice says better when they are written differently, and letters before their word. */
const READS = { nl: { 'De letter W': 'De letter wee', 'De letter Y': 'De letter i-grec' }, en: {} }, SPELLED = { nl: { S: 'es', U: 'uu', V: 'vee', W: 'wee' }, en: { A: 'eh', I: 'eye' } }
const [what, folder] = process.argv.slice(2)
if (what === 'lines') {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' }), { linesOf } = await vite.ssrLoadModule('/src/games/lines.ts')
  for (const l of ['nl', 'en']) { const lines = linesOf(l).map(line => ({ line, text: READS[l][line] ?? line.replace(/^[A-Z](?= )/, L => SPELLED[l][L] ?? L) })); writeFileSync(`${folder}/${l}.json`, JSON.stringify(lines)); console.log(l, lines.length, 'lines') }
  await vite.close()
} else if (what === 'pack') {
  mkdirSync('src/games/voice', { recursive: true })
  for (const l of ['nl', 'en']) {
    const lines = JSON.parse(readFileSync(`${folder}/${l}.json`, 'utf8')), index = {}, clips = []; let at = 0
    lines.forEach(({ line }, i) => { const clip = readFileSync(`${folder}/${l}/${i}.mp3`); index[line] = [at, clip.length]; at += clip.length; clips.push(clip) })
    const head = Buffer.from(JSON.stringify(index)), long = Buffer.alloc(4); long.writeUInt32LE(head.length)
    writeFileSync(`src/games/voice/${l}.voice`, Buffer.concat([long, head, ...clips])); console.log(l, lines.length, 'lines,', ((at + head.length) / 1e6).toFixed(2), 'MB')
  }
} else { console.error('lines or pack?'); process.exit(1) }
