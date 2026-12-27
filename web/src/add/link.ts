export type Link = { kind: 'video'; url: string; id: string } | { kind: 'channel'; url: string } | { kind: 'playlist' | 'other' | 'none' }

/** What a pasted link, @handle or channel id stands for. */
export function readLink(text: string): Link {
  const t = text.trim()
  if (!t) return { kind: 'none' }
  if (/^@[^\s/]+$/.test(t) || /^UC[\w-]{22}$/.test(t)) return { kind: 'channel', url: t.startsWith('@') ? t : `https://www.youtube.com/channel/${t}` }
  if (/\s/.test(t)) return { kind: 'other' }
  let u: URL
  try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`) } catch { return { kind: 'other' } }
  const host = u.hostname.replace(/^(www|m|music)\./, ''), video = (id: string | null | undefined): Link => id && /^[\w-]{6,}$/.test(id) ? { kind: 'video', id, url: `https://www.youtube.com/watch?v=${id}` } : { kind: 'other' }
  if (host === 'youtu.be') return video(u.pathname.slice(1).split('/')[0])
  if (host !== 'youtube.com') return { kind: 'other' }
  if (u.searchParams.has('v')) return video(u.searchParams.get('v'))
  const [, first, second] = u.pathname.split('/')
  if (first === 'shorts' || first === 'live' || first === 'embed') return video(second)
  if (first === 'playlist') return { kind: 'playlist' }
  return first ? { kind: 'channel', url: u.href } : { kind: 'other' }
}
