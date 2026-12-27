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
    hls.loadSource(url)
    hls.attachMedia(el)
  } else if (el.canPlayType('application/vnd.apple.mpegurl')) { el.src = url; el.load() } // Safari on older iPhones
  else fails()
}
