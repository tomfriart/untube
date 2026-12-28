/** Which file of the demo an address of UnTube stands for: a made-up clip, a picture, or subtitles. */
import { clipOf, partsOf } from './cinema'
import { SCENES, sceneOf, STILLS } from './scenes'
import type { World } from './world'

/** What a browser can not load either, so that the app shows what it has instead of it. */
export const NONE = 'data:,'
const clip = (scene: string) => `./c/${scene}.mp4`

/** Null: this is not an address that UnTube's server has. */
export function fileOf(w: World, address: string): string | null {
  const [path = '', query = ''] = address.split('?'), at = path.split('/').slice(1).map(decodeURIComponent), last = at.at(-1) ?? ''
  if (at[0] !== 'api' && at[0] !== 'media') return null
  const kept = (name: string) => { const file = w.pictures[name]; return file ? `./${/^[a-z]+-/.test(file) ? 'c' : 'p'}/${file}` : NONE }
  const scene = (id: string) => { const v = w.facts.get(id); return v ? sceneOf(v.duration) : clipOf(w, id) }, playing = (id: string) => { const s = scene(id); return s ? clip(s) : NONE }
  const ofChannel = (id: string) => { const from = w.thumbnails.get(id); return from ? kept(`c/${from.split('/').at(-1)}`) : NONE }
  const ofFilm = (n: number, small = true) => { const name = w.titles.get(n)?.poster; return name ? kept(`${small ? 's' : 'f'}/${name}`) : NONE }
  const still = (id: string) => kept(`e/${id.split('.')[0]}`)

  if (at[0] === 'media') return playing(/\[([^\]]+)\]\.\w+$/.exec(last)?.[1] ?? '')
  if (at[1] === 'hls') return playing(at[2] ?? '')
  if (at[1] === 'thumb') {
    const from = new URLSearchParams(query).get('url') ?? '', video = /\/vi\/([^/]+)\//.exec(from)?.[1]
    return kept(video ? `v/${video}` : `c/${from.split('/').at(-1)}`)
  }
  if (at[1] === 'films') {
    if (at[2] === 'pictures') { const [name] = SCENE.exec(last) ?? []; return name ? `./c/${name}` : kept(`${at[3] === 'small' ? 's' : 'f'}/${last}`) }
    if (at[2] === 'stills') return still(last)
    if (at[3] === 'subtitles') return `./s/${last.endsWith('nl.vtt') ? 'nl' : 'en'}.vtt`
    if (last === 'file' || last === 'index.m3u8') return playing(at[2] ?? '')
    return null
  }
  // Of a child, or for one: the same pictures at other addresses.
  const n = at.findIndex(p => ['videos', 'films', 'episodes', 'channels'].includes(p)), id = at[n + 1] ?? ''
  if (n < 0 || !['thumb', 'picture'].includes(last)) return ['face', 'picture'].includes(last) ? NONE : null
  if (at[n] === 'videos') return kept(`v/${id}`)
  if (at[n] === 'episodes') return still(id)
  if (at[n] === 'channels') return ofChannel(id)
  if (/^\d+$/.test(id)) return ofFilm(Number(id))
  const part = w.parts.find(p => p.id === id)
  return part ? partsOf(w, part.film).length > 1 ? still(id) : ofFilm(part.film) : NONE
}
/** The wide pictures of the clips, behind the titles of Cinema. */
const SCENE = new RegExp(`^(?:${Object.keys(SCENES).join('|')})-(?:wide|[1-${STILLS}])\\.jpg$`)
