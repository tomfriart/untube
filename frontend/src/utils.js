export const API = ''

export const getApiKey = () => localStorage.getItem('untube_api_key') || ''
export const setApiKey = key => localStorage.setItem('untube_api_key', key)
export const authHeaders = () => {
  const key = getApiKey()
  return key ? { 'X-API-Key': key } : {}
}

export const apiFetch = (url, opts = {}) => {
  const headers = { ...opts.headers, ...authHeaders() }
  return fetch(url, { ...opts, headers })
}

export const DEFAULT_SPONSOR_CATEGORIES = ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'music_offtopic']

export const sponsorSettings = settings => {
  const enabled = settings.sponsorblock_enabled !== undefined
    ? !!settings.sponsorblock_enabled
    : settings.skip_sponsors !== undefined
      ? !!settings.skip_sponsors
      : false
  const raw = settings.sponsorblock_categories ?? settings.sponsor_categories
  const categories = []
  for (const value of (Array.isArray(raw) ? raw : String(raw ?? '').split(','))) {
    const category = String(value).trim()
    if (category && !categories.includes(category)) categories.push(category)
  }
  return {
    enabled,
    categories: categories.length > 0 ? categories : DEFAULT_SPONSOR_CATEGORIES,
  }
}

export const fmtDur = s => {
  if (!s) return ''
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60)
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`
}

export const fmtViews = n => {
  if (!n) return ''
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M views`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K views`
  return `${n} views`
}

export const timeAgo = ds => {
  if (!ds) return ''
  const d = ds.length === 8
    ? new Date(`${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6, 8)}`)
    : new Date(ds)
  const upload = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const today = new Date()
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const diffDays = Math.round((now - upload) / 86400000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays} days ago`
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`
  return `${Math.floor(diffDays / 365)} years ago`
}

export const fmtDate = ds => {
  if (!ds) return ''
  if (ds.length === 8) return `${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6, 8)}`
  return new Date(ds).toLocaleDateString()
}

export const daysLabel = d => {
  if (!d || d <= 0) return 'No limit'
  if (d === 1) return '1 day'
  if (d < 30) return `${d} days`
  if (d < 365) return `~${Math.round(d / 30)} months`
  return `~${(d / 365).toFixed(1)} years`
}

export const jsonEq = (a, b) => {
  try { return JSON.stringify(a) === JSON.stringify(b) } catch { return false }
}

/**
 * Wrap an async `load` so only the newest call's result reaches `apply`: an
 * older request that finishes late cannot overwrite newer data. A load that
 * fails should resolve to undefined, which is not applied.
 */
export function latestOnly(load, apply) {
  let latest = 0
  return async (...args) => {
    const call = ++latest
    const result = await load(...args)
    if (call === latest && result !== undefined) apply(result)
  }
}

export const daysSince = ds => {
  if (!ds) return 999
  const raw = ds.length === 8
    ? new Date(`${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6, 8)}`)
    : new Date(ds)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const upload = new Date(raw); upload.setHours(0, 0, 0, 0)
  return Math.round((today - upload) / 86400000)
}

export const pct = (v, wp) => {
  const t = wp[v.id], d = v.duration
  return (!t || !d || t < 2) ? 0 : Math.min(t / d * 100, 100)
}

export const isWatched = (v, wp) => {
  const t = wp[v.id], d = v.duration
  return !!(t && d && t / d >= 0.95)
}

export const shuffle = arr => {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const thumbUrl = url => {
  if (!url) return ''
  try {
    const h = new URL(url).hostname
    const yt = ['i.ytimg.com', 'i1.ytimg.com', 'i2.ytimg.com', 'i3.ytimg.com',
      'img.youtube.com', 'yt3.ggpht.com', 'yt3.googleusercontent.com',
      'lh3.googleusercontent.com']
    if (yt.some(d => h === d || h.endsWith('.' + d)))
      return `${API}/api/thumb?url=${encodeURIComponent(url)}`
  } catch (e) {}
  return url
}

/** A library video's thumbnail, served by UnTube from its own copy. */
export const videoThumb = v => v?.id ? `${API}/api/videos/${encodeURIComponent(v.id)}/thumb` : ''

/** onError for thumbnails: hide a missing image instead of showing it broken. */
export const hideBrokenImg = e => { e.currentTarget.style.visibility = 'hidden' }

/** The video id in a "#watch/<id>" link (notifications use these), or ''. */
export const watchIdFromHash = hash => {
  const m = /^#watch\/(.+)$/.exec(hash || '')
  return m ? m[1] : ''
}

export function parseTimestamps(text) {
  if (!text) return []
  const re = /(?:^|\n)\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+[-–—]?\s*(.+)/gm
  const stamps = []; let m
  while ((m = re.exec(text)) !== null) {
    const h = parseInt(m[1] || '0'), min = parseInt(m[2]), sec = parseInt(m[3])
    stamps.push({
      time: h * 3600 + min * 60 + sec,
      label: m[4].trim(),
      display: m[1] ? `${m[1]}:${m[2]}:${m[3]}` : `${m[2]}:${m[3]}`,
    })
  }
  return stamps
}

// The list with video `id` marked as deleted (a "ghost"); the same list if absent.
export function markGhost(list, id) {
  if (!list.some(v => v.id === id)) return list
  return list.map(v => (v.id === id ? { ...v, ghost: true, file_path: '' } : v))
}

// The list without video `id`; the same list if absent.
export function withoutId(list, id) {
  return list.some(v => v.id === id) ? list.filter(v => v.id !== id) : list
}

// Ids of downloads that dropped out of the download list and are not in the
// feed as a playable video yet: candidates for the "just arrived" animation.
// A re-download of a deleted video is listed only as a ghost, so it counts.
export function finishedDownloads(prevDls, nextDls, videos) {
  const still = new Set(nextDls.map(d => d.id))
  const listed = new Set(videos.filter(v => !v.ghost).map(v => v.id))
  return prevDls.map(d => d.id).filter(id => !still.has(id) && !listed.has(id))
}

// The feed without the "Deleted" cards of videos being re-downloaded: their
// download card stands in for them. The same list when nothing is hidden.
export function hideDownloadingGhosts(list, dls) {
  if (!dls.length) return list
  const downloading = new Set(dls.map(d => d.id))
  return list.some(v => v.ghost && downloading.has(v.id))
    ? list.filter(v => !(v.ghost && downloading.has(v.id))) : list
}
