/** What comes in pieces, put into a <video>: a smaller size of a video, or a film. */
import type Hls from 'hls.js'

/** The first piece can take a while: a disk that has to start turning, and a film that has to be converted. */
const AGAIN = { maxNumRetry: 3, retryDelayMs: 1000, maxRetryDelayMs: 8000 }, PATIENT = { default: { maxTimeToFirstByteMs: 50_000, maxLoadTimeMs: 120_000, timeoutRetry: AGAIN, errorRetry: AGAIN } }
const FILM = { backBufferLength: 60, fragLoadPolicy: PATIENT, playlistLoadPolicy: PATIENT, manifestLoadPolicy: PATIENT }

interface Opens {
  from: number; film?: boolean; /** Whether it is still what one waits for. */ wanted: () => boolean
  /** Not where the browser plays the pieces by itself. */ opened: (hls: Hls) => void; ready: () => void
  /** The server converts as many as it can. */ busy?: () => void
  /** With what was answered instead of a piece, 0 when nothing came, and nothing when the browser can not play it. */ fails: (code?: number) => void
}
/**
 * Whether a browser takes the pieces and keeps nothing of them, without a word. Firefox on a Mac does (154 to 163) with HEVC
 * whose pieces begin at a CRA picture: https://bugzilla.mozilla.org/show_bug.cgi?id=2065822. Two in a row, and nothing left to play.
 */
function watchLoss(el: HTMLVideoElement, hls: Hls, { FRAG_BUFFERED, DESTROYING }: typeof Hls.Events, lost: () => void) {
  let gone = 0
  const ends = new AbortController(), kept = (from: number, to: number) => { const b = el.buffered; for (let i = 0; i < b.length; i++) if (b.start(i) <= from && b.end(i) >= to) return true; return false }
  const look = () => { const t = el.currentTime; if (gone > 1 && !ends.signal.aborted && !kept(t, t + 0.5)) { ends.abort(); lost() } }
  hls.on(FRAG_BUFFERED, (_, { frag: { sn, start, duration } }) => { if (typeof sn !== 'number') return; const middle = start + duration / 2; gone = kept(middle, middle) ? 0 : gone + 1; look() })
  hls.on(DESTROYING, () => ends.abort())
  el.addEventListener('waiting', look, { signal: ends.signal })
  el.addEventListener('seeking', () => { gone = 0 }, { signal: ends.signal })
}

export async function openStream(el: HTMLVideoElement, url: string, { from, film = false, wanted, opened, ready, busy, fails }: Opens) {
  const Hls = (await import('hls.js/light').catch(() => null))?.default
  if (!wanted()) return
  if (Hls?.isSupported()) {
    let failures = 0
    const hls = new Hls({ maxBufferLength: 30, maxMaxBufferLength: 60, maxBufferHole: 2, maxFragLookUpTolerance: 0.5, startPosition: from || -1, ...(film && FILM) })
    opened(hls)
    hls.on(Hls.Events.MANIFEST_PARSED, ready)
    hls.on(Hls.Events.ERROR, (_, e) => {
      if (!e.fatal || !wanted()) return
      if (busy && e.response?.code === 503) { hls.destroy(); busy(); return }
      if (++failures > 3 || e.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR) { if (e.type === Hls.ErrorTypes.NETWORK_ERROR) fails(e.response?.code ?? 0); else fails() }
      else if (e.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError()
      else hls.startLoad()
    })
    watchLoss(el, hls, Hls.Events, () => { if (wanted()) { hls.destroy(); fails() } })
    hls.loadSource(url)
    hls.attachMedia(el)
  } else if (el.canPlayType('application/vnd.apple.mpegurl')) { el.src = url; el.load() } // Safari on older iPhones
  else fails()
}
