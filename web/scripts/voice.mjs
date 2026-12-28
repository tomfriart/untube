// Makes src/games/voice/<language>.voice: every letter, number, first word, planet and dinosaur the games can say, spoken once by Piper (https://github.com/OHF-Voice/piper1-gpl).
//   node scripts/voice.mjs lines <folder>   writes <folder>/<language>.json, the lines that are not there yet and how the voice should read them
//   python scripts/voice.py <model.onnx> <folder>/<language>.json <folder>/<language> [slowness]   speaks them, needs ffmpeg
//   node scripts/voice.mjs pack <folder>    puts them with the clips that are there already, in one file per language, without those that nobody says any more
// A voice says one short word better than another time. Those in the app are the clearest of six to sixteen takes, with other values for
// length_scale, noise_scale and noise_w_scale, as faster-whisper (large-v3-turbo) understood them, ten words in one turn.
// A name alone begins too abruptly: that of a dinosaur was said after "Kijk" or "Look" and a pause (': ' or ' , , '), and cut out behind it.
// The file: 4 bytes with the length of the index, the index as JSON { line: [start, bytes] }, and the clips (MP3) after each other.
// Voices: Dutch nl_BE-rdh-medium (CC0), English en_GB-cori-high (public domain), both from https://huggingface.co/rhasspy/piper-voices.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

/** Lines the voice says better when they are written differently, or by their sounds between [[ and ]], and letters before their word. */
const READS = { nl: { 'De letter W': 'De letter wee', 'De letter Y': 'De letter i-grec', 'Dit is Mercurius': 'Dit is [[mɛrkˈyriˌɵs]]', 'Dit is Saturnus': 'Dit is [[saːtˈɵrnɵs]]', 'Dit is Uranus': 'Dit is [[yrˈaːnɵs]]', 'Dit is Neptunus': 'Dit is [[nɛptˈynɵs]]', 'T. rex': '[[tˌeː rˈɛks]]', 'Stegosaurus': '[[stˌeːɣoːsˈʌʊrɵs]]' }, en: { 'T. rex': '[[tˌiː ɹˈɛks]]' } }, SPELLED = { nl: { S: 'es', U: 'uu', V: 'vee', W: 'wee' }, en: { A: 'eh', I: 'eye' } }
const [what, folder] = process.argv.slice(2), LANGUAGES = ['nl', 'en'], fileOf = l => `src/games/voice/${l}.voice`
const there = l => { if (!existsSync(fileOf(l))) return {}; const all = readFileSync(fileOf(l)), long = all.readUInt32LE(0), clips = all.subarray(4 + long); return Object.fromEntries(Object.entries(JSON.parse(all.subarray(4, 4 + long).toString())).map(([line, [at, bytes]]) => [line, clips.subarray(at, at + bytes)])) }
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' }), { linesOf } = await vite.ssrLoadModule('/src/games/lines.ts')
if (what === 'lines') {
  for (const l of LANGUAGES) { const has = there(l), lines = linesOf(l).filter(line => !has[line]).map(line => ({ line, text: READS[l][line] ?? line.replace(/^[A-Z](?= )/, L => SPELLED[l][L] ?? L) })); writeFileSync(`${folder}/${l}.json`, JSON.stringify(lines)); console.log(l, lines.length, 'lines') }
} else if (what === 'pack') {
  mkdirSync('src/games/voice', { recursive: true })
  for (const l of LANGUAGES) {
    const lines = there(l), index = {}, clips = []; let at = 0
    JSON.parse(readFileSync(`${folder}/${l}.json`, 'utf8')).forEach(({ line }, i) => { lines[line] = readFileSync(`${folder}/${l}/${i}.mp3`) })
    for (const line of linesOf(l)) { const clip = lines[line]; if (!clip) throw new Error(`${l}: nobody says “${line}”`); index[line] = [at, clip.length]; at += clip.length; clips.push(clip) }
    const head = Buffer.from(JSON.stringify(index)), long = Buffer.alloc(4); long.writeUInt32LE(head.length)
    writeFileSync(fileOf(l), Buffer.concat([long, head, ...clips])); console.log(l, clips.length, 'lines,', ((at + head.length) / 1e6).toFixed(2), 'MB')
  }
} else { console.error('lines or pack?'); process.exitCode = 1 }
await vite.close()
