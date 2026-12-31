/** Pictures from elsewhere always come through UnTube, never from Google directly. */
export function pictureUrl(url: string | null | undefined): string {
  if (!url) return ''
  if (/^(\/(?!\/)|blob:)/.test(url)) return url // a blob is a file somebody chose here
  return `/api/thumb?url=${encodeURIComponent(url)}`
}

/** What public/sw.js keeps of them on this device. */
export const forgetPictures = () => { if ('caches' in globalThis) void caches.delete('untube-pictures-1').catch(() => {}) }

/** How wide a picture is asked for, in its own pixels: beside a title, on a card, and for the large cards of a child. The server knows no other widths. */
export const LINE = 360, CARD = 720, LARGE = 1080
/** The same picture in the size it is shown: as they are, those of YouTube are 1280 wide. Others are left alone. */
export const sized = (address: string, w: typeof LINE | typeof CARD | typeof LARGE) => /^\/[^?]+\/(thumb|picture)$/.test(address) ? `${address}?w=${w}` : /^\/api\/thumb\?(?!.*&w=)/.test(address) ? `${address}&w=${w}` : address
