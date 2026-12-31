// Makes src/games/sounds/games.sounds: what one hears in the games besides the voice.
//   node scripts/sounds.mjs <folder>    needs ffmpeg (another one with FFMPEG="…"); keeps the recordings in <folder>, and fetches what is not there yet
// The recordings are of Joseph Sardin, https://bigsoundbank.com, and those with an f of people on https://freesound.org: all CC0. The page of each was looked at for that, <number> is the one in its address.
// The file is as that of a voice (voice.mjs): 4 bytes with the length of the index, the index as JSON { name: [start, bytes] }, and the clips (MP3) after each other.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { beats, bells, box, swishes } from './voices.mjs'

const RATE = 44100, folder = process.argv[2], ffmpeg = (process.env.FFMPEG ?? 'ffmpeg').split(' ')
/** name: [recording, from, to, how]. `turns`: it goes round, without a seam. `low`: nothing below so many Hz. `faster`: and so much higher. */
const CLIPS = {
  beep: ['3527', .05, .163], coin1: ['0339', .075, .7], coin2: ['0341', .13, .62], coin3: ['0340', .21, .45],
  snip1: ['0008', 11.55, 11.9], snip2: ['0008', 5.85, 6.4], snip3: ['0008', 8.42, 8.95], comb1: ['1857', .03, .4], comb2: ['1857', .66, .98], comb3: ['1857', 1.24, 1.58], comb4: ['1857', 2.46, 2.83],
  foam1: ['0778', .3, 1.05], foam2: ['0778', 1.55, 2.25], foam3: ['0778', 4.1, 4.85], towel1: ['1104', .33, .84], towel2: ['1104', 5.08, 5.48], towel3: ['1104', 6.42, 6.84], spray: ['0048', .25, 1.25, { turns: true }],
  shower: ['0652', .55, 3.05, { turns: true, low: 250 }], dryer: ['0662', 2.5, 5.5, { turns: true, low: 120 }], teeth: ['0718', 5.15, 6.7, { turns: true }],
  plop1: ['1074', .1, .3], plop2: ['1074', 1.42, 1.62], plop3: ['1074', 4.24, 4.45], chop1: ['2070', .17, .4], chop2: ['2070', 1.38, 1.62], chop3: ['2070', 3.8, 4.05], crunch1: ['1114', .08, .85], crunch2: ['1113', .3, .95],
  dog1: ['0682', .755, 1.12], dog2: ['0612', .12, .85], dog3: ['0612', 7.32, 8], cat1: ['0494', .05, .5], cat2: ['1478', .05, .78], cat3: ['1891', .03, 1.55], purr: ['0436', 5.4, 8.1], nibble1: ['0185', 1.78, 2.05], nibble2: ['0185', 7.42, 7.9], nibble3: ['0185', 9.5, 9.85],
  duck1: ['0276', .33, 1.2], duck2: ['0276', 5.6, 6.4], owl: ['3459', .25, 1.25], frog1: ['0819', 2.3, 3.45], frog2: ['0819', 6.3, 7.05],
  yeah1: ['0236', 0, 2.7, { ends: .9 }], yeah2: ['0237', 0, 3.1, { ends: .9 }], horn1: ['1553', .06, .7], horn2: ['1555', .05, 1.08], horn3: ['1557', .04, 1.2], toot: ['1832', .08, .82], train: ['3316', .13, 2.6, { ends: .7 }],
  munch1: ['1430', 2.6, 3.5], munch2: ['1430', 8.6, 9.5], munch3: ['1430', 10.3, 11.15], munch4: ['1430', .14, 1.05], crisp1: ['0407', .1, .56], crisp2: ['0407', 5.04, 5.68], crisp3: ['0407', 9.6, 9.96], slurp1: ['0508', .19, .58], slurp2: ['0508', 1.33, 1.73], slurp3: ['0508', 2.56, 2.86], sip1: ['1244', .3, 1.15], sip2: ['1244', 1.2, 2.05], gurgle: ['1244', 2.2, 3.35], lick1: ['0238', .04, .5], lick2: ['0239', .1, .68],
  woohoo1: ['f620397', .27, 1.34], woohoo2: ['f347904', .92, 1.9], yay1: ['f323703', .02, .5], yes1: ['f488533', .46, .8], yes2: ['f416698', .04, .5], wow1: ['f487514', 0, .6], ooh1: ['f416659', .09, .55],
  hehe1: ['f427718', .2, .62], haha1: ['f872127', .03, .62], hehe2: ['f416702', .03, .62], hehe3: ['f361506', .02, .76], mmm1: ['f170790', .07, 1.22], mmm2: ['f170788', .08, 1.2], mmm3: ['f170794', .03, 1.32], yum1: ['f170787', .44, 1.13], yum2: ['f338959', .02, .65],
  burp1: ['3252', .26, .8, { faster: 1.22 }], burp2: ['3254', .26, .74, { faster: 1.22 }], burp3: ['3251', .45, .73, { faster: 1.15 }], burp4: ['1710', 0, .34, { faster: 1.45 }], burp5: ['0242', 1.53, 2, { faster: 1.45 }], burp6: ['1338', .06, .54, { faster: 1.25 }],
  coo1: ['f416682', 0, .4], coo2: ['f416682', .45, .88], coo3: ['f416675', .05, 1], coo4: ['0980', 2.82, 3.46],
  // Nobody knows how a dinosaur sounded. These are alligators, an elephant that rumbles, and what people made for one; the young of a crocodile really chirp in their egg.
  trex: ['f643747', .25, 2.3, { ends: .7, low: 60 }], tri: ['f675514', .35, 1.75, { ends: .4 }], stego: ['f675514', 3.75, 5.1, { ends: .4 }], ankylo: ['f527844', 8.1, 9.7, { ends: .5 }], spino: ['f675512', 1.75, 3.5, { ends: .5 }], brachio: ['f819668', 3.9, 5.75, { ends: .4, low: 60 }],
  iguano: ['f527844', .85, 2.6, { ends: .5 }], diplo: ['f819668', 6.5, 7.6, { faster: .8, ends: .4, low: 60 }], carno: ['f757589', 0, 1.3, { ends: .3, low: 60 }], styraco: ['f675514', 5.5, 6.65, { faster: .88, ends: .4 }],
  pachy: ['f825609', .02, 1.25, { faster: 1.12, ends: .3 }], theri: ['f770338', .35, 1.75, { faster: .72, ends: .5 }], dilo: ['f622809', .35, 1.9, { ends: .4 }], compso: ['f642548', .4, 1.3, { faster: 1.25, ends: .3 }],
  raptor1: ['f828228', .18, 1.05, { faster: .92, ends: .3 }], raptor2: ['f643850', .15, 1.2, { faster: .9, ends: .3 }], chirp1: ['f814471', 0, .98], chirp2: ['f814471', 1.08, 1.5], chirp3: ['f814471', 1.88, 2.8],
  fry: ['2507', 4, 7, { turns: true, low: 200 }], mixer: ['1752', 3, 5.5, { turns: true, low: 120 }], pour: ['1156', 1.2, 3.7, { turns: true, low: 150 }], shaker1: ['0197', 1.1, 1.31], shaker2: ['0197', 3.58, 3.79], shaker3: ['0197', 5.74, 5.99],
}
/** The song of Brahms for going to sleep, in quarters of a bar of three: [beat, half tones above C]. */
const SLEEP = [[-1, 4], [-.5, 4], [0, 7], [1.5, 4], [2, 4], [3, 7], [5, 4], [5.5, 7], [6, 12], [7, 11], [8, 9], [9, 9], [10, 7], [11, 2], [11.5, 4], [12, 5], [13, 2], [14, 2], [14.5, 4], [15, 5], [17, 2], [17.5, 5], [18, 11], [18.5, 9], [19, 7], [20, 11], [21, 12]], BEAT = .4
/** Made here: a heart, a music box, a bell, something that flies through the air, the mouse, who squeaks twice, and the drill of the dentist, which has to be a friendly one. */
const MADE = {
  heart: beats(.95), lulla: box(SLEEP.map(([beat, tone]) => [(beat + 1) * BEAT, tone]), 24 * BEAT),
  ding: bells([[0, 0], [.14, 5]]), swish: swishes(.3),
  squeak: [.34, t => { const n = t < .13 ? t / .11 : (t - .17) / .13; if (n < 0 || n > 1 || t > .11 && t < .17) return 0; const f = 2900 + 900 * Math.sin(Math.PI * n); return Math.sin(Math.PI * n) * (Math.sin(2 * Math.PI * f * t) + .35 * Math.sin(4 * Math.PI * f * t)) }],
  drill: [1.2, t => { let s = 0; for (const [f, a] of [[230, 1], [460, .5], [690, .22], [920, .1]]) s += a * Math.sin(2 * Math.PI * f * t); return s * (1 + .25 * Math.sin(2 * Math.PI * 20 * t)) }, { turns: true }],
}
const LOUD = -20, PEAK = .84, EDGE = .006, ENDS = .05, SEAM = .25, MARGIN = .15

const run = (args, input) => { const r = spawnSync(ffmpeg[0], [...ffmpeg.slice(1), '-v', 'error', ...args], { input, maxBuffer: 1 << 28 }); if (r.status) throw new Error(`${args.join(' ')}\n${r.stderr}`); return r.stdout }
const all = new Map()
async function onFreesound(n) { const page = await (await fetch(`https://freesound.org/s/${n}/`)).text(), at = page.match(new RegExp(`https://cdn\\.freesound\\.org/previews/\\d+/${n}_\\d+-[lh]q\\.mp3`)); if (!at) throw new Error(`${n} is not there any more`); return at[0].replace('-lq', '-hq') }
async function recording(n) {
  if (all.has(n)) return all.get(n)
  const at = `${folder}/${n}.mp3`
  if (!existsSync(at)) { const r = await fetch(n.startsWith('f') ? await onFreesound(n.slice(1)) : `https://bigsoundbank.com/UPLOAD/mp3/${n}.mp3`); if (!r.ok) throw new Error(`${n}: ${r.status}`); writeFileSync(at, Buffer.from(await r.arrayBuffer())) }
  const raw = run(['-i', 'pipe:0', '-ac', '1', '-ar', `${RATE}`, '-f', 'f32le', 'pipe:1'], readFileSync(at)), got = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); all.set(n, got); return got
}
/** Takes away what is lower than this. */
function above(x, hz) { const k = Math.exp(-2 * Math.PI * hz / RATE); for (let twice = 0; twice < 2; twice++) { let was = x[0], y = 0; for (let i = 0; i < x.length; i++) { const now = x[i]; y = k * (y + now - was); was = now; x[i] = y } } return x }
/** As loud as this for an ear, which is not the same as the strength of the signal: it hears laughter or a comb much better than a low hum (LUFS, the loudest 0.4 seconds). And never too loud for the loudspeaker. */
function level(x, lufs) {
  const quiet = new Float32Array(RATE), all = Buffer.concat([quiet, x, quiet].map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength))), told = spawnSync(ffmpeg[0], [...ffmpeg.slice(1), '-hide_banner', '-nostats', '-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-i', 'pipe:0', '-af', 'ebur128', '-f', 'null', '-'], { input: all }).stderr.toString()
  const is = Math.max(...[...told.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m => +m[1])), peak = x.reduce((a, b) => Math.max(a, Math.abs(b)), 0), by = Math.min(10 ** ((lufs - is) / 20), PEAK / peak); return { x: x.map(v => v * by), db: is + 20 * Math.log10(by), peak: peak * by }
}
/** Its end goes over into its begin. A bit more than once round is kept on both sides, for a decoder adds some silence: the player goes round from `MARGIN` on, for as long as it says. */
function ring(x) {
  const seam = Math.round(SEAM * RATE), long = x.length - seam, round = new Float32Array(long); for (let i = 0; i < long; i++) { const k = i / seam; round[i] = k < 1 ? x[i] * Math.sin(k * Math.PI / 2) + x[long + i] * Math.cos(k * Math.PI / 2) : x[i] }
  const more = Math.round(MARGIN * 2 * RATE), out = new Float32Array(long + more); for (let i = 0; i < out.length; i++) out[i] = round[i % long]; return { x: out, long: long / RATE }
}
mkdirSync(folder, { recursive: true }); mkdirSync('src/games/sounds', { recursive: true })
const index = {}, clips = [], told = []; let at = 0
for (const [name, [from, a, b, how = {}]] of [...Object.entries(CLIPS), ...Object.entries(MADE).map(([name, [long, f, how]]) => [name, [f, 0, long, how]])]) {
  let x = typeof from === 'function' ? Float32Array.from({ length: Math.round(b * RATE) }, (_, i) => from(i / RATE)) : (await recording(from)).slice(Math.round(a * RATE), Math.round(b * RATE)), long
  if (how.low !== 0) x = above(x, how.low ?? 90)
  if (how.faster) x = Float32Array.from({ length: Math.floor((x.length - 1) / how.faster) }, (_, i) => { const at = i * how.faster, n = Math.floor(at); return x[n] + (x[n + 1] - x[n]) * (at - n) })
  if (how.turns) ({ x, long } = ring(x)); else { const f = Math.round(EDGE * RATE), e = Math.round((how.ends ?? ENDS) * RATE); for (let i = 0; i < x.length; i++) x[i] *= Math.min(1, i / f, (x.length - i) / e) }
  const got = level(x, LOUD), clip = run(['-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '64k', '-write_xing', '0', '-f', 'mp3', 'pipe:1'], Buffer.from(got.x.buffer, got.x.byteOffset, got.x.byteLength))
  index[name] = [at, clip.length, ...(long ? [+long.toFixed(4)] : [])]; at += clip.length; clips.push(clip); told.push(`${name} ${(x.length / RATE).toFixed(2)}s ${got.db.toFixed(0)}dB peak ${got.peak.toFixed(2)}`)
}
const head = Buffer.from(JSON.stringify(index)), long = Buffer.alloc(4); long.writeUInt32LE(head.length)
writeFileSync('src/games/sounds/games.sounds', Buffer.concat([long, head, ...clips])); console.log(told.join('\n')); console.log(clips.length, 'sounds,', ((at + head.length) / 1e3).toFixed(0), 'KB')
