/** What stands under a film or episode that plays: what it is of, what it is about, and how it gets here. */
import type { ComponentChildren } from 'preact'
import { whichOne, within, type Place } from '../../films/list'
import { sizeName, type Film, type Way } from '../../films/source'
import type { Playback } from '../../player/playback'
import { msg } from '../../lib/words'
import './films.css'

const CODECS: Record<string, string> = { h264: 'H.264', hevc: 'H.265', av1: 'AV1', vp9: 'VP9', mpeg4: 'MPEG-4', mpeg2video: 'MPEG-2', vc1: 'VC-1', ac3: msg`Dolby Digital`, eac3: msg`Dolby Digital Plus`, truehd: msg`Dolby TrueHD`, dts: 'DTS', aac: 'AAC', mp3: 'MP3', opus: msg`Opus`, flac: 'FLAC' }
const nameOf = (codec: string) => CODECS[codec] ?? codec.toUpperCase()
const CHANNELS: Record<number, string> = { 1: ' mono', 2: ' stereo', 6: ' 5.1', 8: ' 7.1' }
function inWords({ box, picture: p, sounds }: Film, sound: number) {
  const s = sounds[sound]
  return [box.toUpperCase(), `${nameOf(p.codec)}${p.depth > 8 ? msg` in ${p.depth} bit` : ''}`, sizeName(p), p.dolby ? msg`Dolby Vision` : p.hdr && 'HDR', s ? msg`sound in ${nameOf(s.codec)}${CHANNELS[s.channels] ?? ''}` : msg`no sound`].filter(Boolean).join(', ')
}
/** `chosen`: the picture could come as it is, and somebody wants it smaller. */
const HOW: Record<Way, (f: Film, chosen: boolean) => string> = {
  file: () => msg`This browser plays the file as it is.`,
  copy: () => msg`The picture comes as it is, in pieces. Only the sound is converted when it has to be.`,
  convert: (f, chosen) => msg`${f.chip ? msg`The graphics chip` : msg`The processor`} of the server ${chosen ? msg`makes the picture smaller` : msg`converts the picture, as this browser or screen can not show it`}.${f.chip ? '' : msg` That is a lot of work.`}`,
}

export function OfFilm({ f, p, source, at, children }: { f: Film; p: Playback; source: { way: (quality: string, sound: number) => Way; first: () => string }; at: Place; /** What follows on it. */ children?: ComponentChildren }) {
  const about = [f.series, f.season === null ? '' : whichOne(f).replace(/^S/, 's')].filter(Boolean).join(', ')
  return <>
    {about && <p><a class="ci-of" href={within(at, f.of)}>{about}</a></p>}
    {f.text && <p class="title-text">{f.text}</p>}
    {children}
    <details class="ci-how"><summary>{msg`How it plays`}</summary><p class="mut">{inWords(f, p.sound.value)}</p><p class="mut">{HOW[source.way(p.quality.value, p.sound.value)](f, source.first() === 'original')}</p></details>
  </>
}
