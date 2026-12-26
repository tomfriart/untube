/** A made-up film as the server describes it. */
import type { Film } from '../src/films/source'

export const H264 = 'avc1.640028', HEVC = 'hvc1.2.4.L150.B0'
export const film = (more: Partial<Omit<Film, 'picture'>> & { picture?: Partial<Film['picture']> } = {}): Film => ({
  id: 'f1', of: 1, title: 'The night train', text: '', season: null, part: '', episode: 0, until: 0, still: 'f1.1', backdrop: '', time: 0, next: null, series: '', number: '', duration: 5400, box: 'mkv', sizes: [1080, 720, 480], copies: true, chip: true, chapters: [], subtitles: [],
  sounds: [{ n: 0, codec: 'ac3', channels: 6, lang: 'en', title: '', says: '' }], ...more, picture: { codec: 'h264', width: 1920, height: 804, depth: 8, hdr: false, dolby: 0, says: H264, ...more.picture },
})
