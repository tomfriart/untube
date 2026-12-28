/** In the demo every size of a video is the same clip, a file: nothing comes in pieces, so hls.js stays out. */
import type { openStream as Real } from '../src/player/stream'

export const openStream: typeof Real = (el, url, { from, wanted, ready }) => {
  if (wanted()) {
    // The app itself goes to the right moment in what it opens; a converted film begins there.
    el.addEventListener('loadedmetadata', () => { if (wanted()) { if (from && !el.currentTime) el.currentTime = from; ready() } }, { once: true })
    el.src = url; el.load()
  }
  return Promise.resolve()
}
