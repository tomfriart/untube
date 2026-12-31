// Makes src/games/voice/<language>.voice: every letter, number, first word, planet and dinosaur the games can say, film-<language>.voice with what only the game with the dinosaurs says, and sky-<language>.voice with the films of the planets, spoken once by Piper (https://github.com/OHF-Voice/piper1-gpl).
//   node scripts/voice.mjs lines <folder>   writes <folder>/<language>.json, the lines that are not there yet and how the voice should read them
//   python scripts/voice.py <model.onnx> <folder>/<language>.json <folder>/<language> [slowness]   speaks them, needs ffmpeg
//   node scripts/voice.mjs pack <folder>    puts them with the clips that are there already, in one file per language, without those that nobody says any more
// A voice says one short word better than another time. Those in the app are the clearest of six to sixteen takes, with other values for
// length_scale, noise_scale and noise_w_scale, as faster-whisper (large-v3-turbo) understood them, ten words in one turn.
// A name alone begins too abruptly: that of a dinosaur was said after "Kijk" or "Look" ("Look there!") and a pause (': ' or ' , , '), and cut out behind it.
// The file: 4 bytes with the length of the index, the index as JSON { line: [start, bytes] }, and the clips (MP3) after each other.
// Voices: Dutch nl_BE-rdh-medium (CC0), English en_GB-cori-high (public domain), both from https://huggingface.co/rhasspy/piper-voices.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

/** Lines the voice says better when they are written differently, or by their sounds between [[ and ]], and letters before their word. */
const READS = { nl: { 'De letter W': 'De letter wee', 'De letter Y': 'De letter i-grec', 'Dit is Mercurius': 'Dit is [[mɛrkˈyriˌɵs]]', 'Dit is Saturnus': 'Dit is [[saːtˈɵrnɵs]]', 'Dit is Uranus': 'Dit is [[yrˈaːnɵs]]', 'Dit is Neptunus': 'Dit is [[nɛptˈynɵs]]' }, en: {} }, SPELLED = { nl: { S: 'es', U: 'uu', V: 'vee', W: 'wee' }, en: { A: 'eh', I: 'eye' } }
/** The names of the dinosaurs, as they are said in Dutch, in every line they stand in. */
const DINOS = { 'Tyrannosaurus rex': 'tirˌɑnoːsˈʌʊrɵs rˈɛks', Triceratops: 'trisˈeːraːtˌɔps', Stegosaurus: 'stˌeːɣoːsˈʌʊrɵs', Brachiosaurus: 'brˌɑxioːsˈʌʊrɵs', Ankylosaurus: 'ˌɑŋkiloːsˈʌʊrɵs', Velociraptor: 'veːlˌoːsirˈɑptɔr', Spinosaurus: 'spˌinoːsˈʌʊrɵs',
  Iguanodon: 'iɣyʋˈaːnoːdˌɔn', Diplodocus: 'diplˈoːdoːkɵs', Carnotaurus: 'kˌɑrnoːtˈʌʊrɵs', Styracosaurus: 'stˌiraːkoːsˈʌʊrɵs', Pachycephalosaurus: 'pˌɑxiseːfˌaːloːsˈʌʊrɵs', Therizinosaurus: 'tˌeːrizinoːsˈʌʊrɵs', Dilophosaurus: 'dilˌoːfoːsˈʌʊrɵs', Compsognathus: 'kˌɔmpsoːɣnˈaːtɵs' }
const dutch = (l, line) => l === 'nl' ? Object.entries(DINOS).reduce((s, [name, said]) => s.replace(name, `[[${said}]]`), line) : line
const [what, folder] = process.argv.slice(2), LANGUAGES = ['nl', 'en']
const there = file => { if (!existsSync(file)) return {}; const all = readFileSync(file), long = all.readUInt32LE(0), clips = all.subarray(4 + long); return Object.fromEntries(Object.entries(JSON.parse(all.subarray(4, 4 + long).toString())).map(([line, [at, bytes]]) => [line, clips.subarray(at, at + bytes)])) }
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' }), { linesOf, moreLinesOf } = await vite.ssrLoadModule('/src/games/lines.ts')
/** The files of a language, with the lines in each. */
const files = l => [[`src/games/voice/${l}.voice`, linesOf(l)], [`src/games/voice/film-${l}.voice`, moreLinesOf.film(l)], [`src/games/voice/sky-${l}.voice`, moreLinesOf.sky(l)]]
/** Whatever file they were in. */
const kept = l => Object.assign({}, ...files(l).map(([file]) => there(file)))
if (what === 'lines') {
  for (const l of LANGUAGES) { const has = kept(l), lines = files(l).flatMap(([, all]) => all.filter(line => !has[line])).map(line => ({ line, text: READS[l][line] ?? dutch(l, line).replace(/^[A-Z](?= )/, L => SPELLED[l][L] ?? L) })); writeFileSync(`${folder}/${l}.json`, JSON.stringify(lines)); console.log(l, lines.length, 'lines') }
} else if (what === 'pack') {
  mkdirSync('src/games/voice', { recursive: true })
  for (const l of LANGUAGES) {
    const has = kept(l), made = Object.fromEntries(JSON.parse(readFileSync(`${folder}/${l}.json`, 'utf8')).map(({ line }, i) => [line, readFileSync(`${folder}/${l}/${i}.mp3`)]))
    for (const [file, all] of files(l)) {
      const lines = { ...has, ...made }, index = {}, clips = []; let at = 0
      for (const line of all) { const clip = lines[line]; if (!clip) throw new Error(`${l}: nobody says “${line}”`); index[line] = [at, clip.length]; at += clip.length; clips.push(clip) }
      const head = Buffer.from(JSON.stringify(index)), long = Buffer.alloc(4); long.writeUInt32LE(head.length)
      writeFileSync(file, Buffer.concat([long, head, ...clips])); console.log(file, clips.length, 'lines,', ((at + head.length) / 1e6).toFixed(2), 'MB')
    }
  }
} else { console.error('lines or pack?'); process.exitCode = 1 }
await vite.close()
