/** Pictures from elsewhere always come through UnTube, never from Google directly. */
export function pictureUrl(url: string | null | undefined): string {
  if (!url) return ''
  if (/^\/(?!\/)/.test(url)) return url
  return `/api/thumb?url=${encodeURIComponent(url)}`
}
