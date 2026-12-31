import { expect, test } from 'vitest'
import { fileOf, NONE } from '../demo/files'
import type { World } from '../demo/world'

const w = {
  facts: new Map([['v1', { duration: 164 }]]), thumbnails: new Map([['A', 'https://yt3.example/demo-1'], ['B', '']]), titles: new Map([[1, { poster: 'ferry.jpg' }], [2, { poster: 'bram.jpg' }]]),
  parts: [{ id: 'f1', film: 1, season: null, seconds: 252, part: '', episode: 0 }, { id: 'f2', film: 2, season: 1, seconds: 74, part: '', episode: 1 }, { id: 'f3', film: 2, season: 1, seconds: 74, part: '', episode: 2 }],
  pictures: { 'v/v1': 'one.jpg', 'c/demo-1': 'chan.jpg', 'f/ferry.jpg': 'ferry1.jpg', 's/ferry.jpg': 'ferry2.webp', 's/bram.jpg': 'bram2.webp', 'e/f2': 'plant-2.jpg' },
} as unknown as World

test.each([
  ['/media/Boats/The%20keel%20[v1].mp4', './c/boat.mp4'],
  ['/api/hls/v1/720/index.m3u8', './c/boat.mp4'],
  ['/api/films/f1/file', './c/city.mp4'],
  ['/api/films/f1/abcd1234/0-0/index.m3u8?from=12', './c/city.mp4'],
  ['/api/films/f1/subtitles/bnl.vtt', './s/nl.vtt'],
  ['/api/films/f1/subtitles/ben.vtt', './s/en.vtt'],
  ['/api/videos/v1/thumb', './p/one.jpg'],
  ['/api/videos/v1/thumb?w=720', './p/one.jpg'],
  ['/api/admin/videos/v1/thumb', './p/one.jpg'],
  ['/api/children/4/videos/v1/thumb', './p/one.jpg'],
  ['/api/kids/videos/v1/picture', './p/one.jpg'],
  ['/api/thumb?url=https%3A%2F%2Fi.ytimg.com%2Fvi%2Fv1%2Fhqdefault.jpg', './p/one.jpg'],
  ['/api/thumb?url=https%3A%2F%2Fyt3.example%2Fdemo-1', './p/chan.jpg'],
  ['/api/kids/channels/A/picture', './p/chan.jpg'],
  ['/api/kids/channels/B/picture', NONE],
  ['/api/films/pictures/ferry.jpg', './p/ferry1.jpg'],
  ['/api/films/pictures/small/ferry.jpg', './p/ferry2.webp'],
  ['/api/films/pictures/boat-wide.jpg', './c/boat-wide.jpg'],
  ['/api/films/pictures/small/boat-wide.jpg', './c/boat-wide.jpg'],
  ['/api/films/stills/f2.17', './c/plant-2.jpg'],
  ['/api/kids/films/1/picture', './p/ferry2.webp'],
  ['/api/kids/films/1/picture?w=1080', './p/ferry2.webp'],
  ['/api/kids/episodes/f2/picture', './c/plant-2.jpg'],
  ['/api/children/4/films/f1/picture', './p/ferry2.webp'],
  ['/api/children/4/films/f2/picture', './c/plant-2.jpg'],
  ['/api/videos/gone/thumb', NONE],
  ['/api/people/4/face?2', NONE],
  ['/api/feed?list=later', null],
  ['/icon.svg', null],
])('%s', (address, file) => { expect(fileOf(w, address)).toBe(file) })
