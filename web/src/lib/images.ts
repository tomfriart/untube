/** Pictures from elsewhere always come through UnTube, never from Google directly. */
export function pictureUrl(url: string | null | undefined): string {
  if (!url) return ''
  if (/^(\/(?!\/)|blob:)/.test(url)) return url // a blob is a file somebody chose here
  return `/api/thumb?url=${encodeURIComponent(url)}`
}
