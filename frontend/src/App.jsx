import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { API, videoThumb, hideBrokenImg, fmtDur, fmtViews, fmtDate, timeAgo, jsonEq, latestOnly, parseTimestamps, daysLabel, daysSince, pct as pctFn, isWatched as isWatchedFn, shuffle, apiFetch, sponsorSettings, watchIdFromHash, markGhost, withoutId, finishedDownloads, hideDownloadingGhosts } from './utils'
import { animateCardChange, markArrivals } from './cardFx'
import { I } from './icons'
import css from './styles'
import { Av } from './components/Avatar'
import { VideoCard } from './components/VideoCard'
import { DownloadCard } from './components/DownloadCard'
import { SidebarContent } from './components/Sidebar'
import { SettingsPanel } from './components/SettingsPanel'
import { BrowseView } from './components/BrowseView'
import { AddChannelModal } from './components/AddChannelModal'
import { CustomPlayer } from './components/CustomPlayer'
import { SkipNotice } from './player/SkipNotice'
import { useFullscreen } from './player/fullscreen'
import { langLabel, pickSubtitleTrack } from './player/playerUtils'
import {
  isOriginalQuality, saveProgress, useChapterTracking, usePlayerAssets,
  useSponsorBlock, useVideoSource, useWatchTracking,
} from './player/usePlayerMedia'
import { useMediaSession } from './player/useMediaSession'
import { FilterBar } from './components/FilterBar'
import { PlaylistView, PlaylistModal } from './components/PlaylistView'
import { Dashboard } from './components/Dashboard'
import { CommandPalette } from './components/CommandPalette'
import { useConfirm, useToast } from './components/ui'

export default function App() {
  const confirm = useConfirm()
  const { toast } = useToast()
  const [view, setView] = useState('feed')
  const [showCommand, setShowCommand] = useState(false)
  const [channels, setCh] = useState([])
  const [videos, setVids] = useState([])
  const [sortVids, setSortVids] = useState([])
  const [vidMeta, setVidMeta] = useState({ total: 0, pages: 1, page: 1 })
  const [feedPage, setFeedPage] = useState(1)
  const [loadingMore, setLoadingMore] = useState(false)
  const [settings, setS] = useState({ quality: '720', skip_shorts: true, check_interval: 60, max_concurrent: 1, max_video_duration: 60 })
  const [cur, setCur] = useState(null)
  const [chFilter, setChF] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [addUrl, setAddUrl] = useState('')
  const [addMode, setAddMode] = useState('all')
  const [addMaxDays, setAddMaxDays] = useState(0)
  const [addErr, setAddErr] = useState('')
  const [addLoading, setAddLoading] = useState(false)
  const [checking, setChecking] = useState(false)
  const [editCh, setEditCh] = useState(null)
  const [dls, setDls] = useState([])
  const [wp, setWp] = useState({})
  const [showGhosts, setShowGhosts] = useState(true)
  const [confirmRedownload, setConfirmRedownload] = useState(null)
  const [browseCh, setBrowseCh] = useState(null)
  const [browseVids, setBrowseVids] = useState([])
  const [browseLoading, setBrowseLoading] = useState(false)
  const [browseSelected, setBrowseSelected] = useState(new Set())
  const [browseDownloading, setBrowseDownloading] = useState(false)
  const [cwSelected, setCwSelected] = useState(new Set())
  const [cwSelectMode, setCwSelectMode] = useState(false)
  const [feedFilter, setFeedFilter] = useState('All')
  const [feedSort, setFeedSort] = useState('date')
  const [feedSearch, setFeedSearch] = useState('')
  const [confirmMarkAll, setConfirmMarkAll] = useState(false)
  const confirmMarkAllRef = useRef(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('sb_collapsed') === 'true')
  const toggleSidebar = () => setSidebarCollapsed(p => { localStorage.setItem('sb_collapsed', !p); return !p })
  const [settingsPage, setSettingsPage] = useState('downloads')
  const changeSettingsPage = (tab) => {
    setSettingsPage(tab)
    history.replaceState({ view: 'settings', settingsPage: tab }, '', '#settings/' + tab)
  }
  const [mobileMenu, setMobileMenu] = useState(false)
  const [showChapters, setShowChapters] = useState(false)
  const [showDesc, setShowDesc] = useState(false)
  const [searchMode, setSearchMode] = useState(false)
  const [searchQ, setSearchQ] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [showSegs, setShowSegs] = useState(false)
  const [scrolledDown, setScrolledDown] = useState(false)
  const [seenVids, setSeenVids] = useState(() => new Set(JSON.parse(localStorage.getItem('seenVids') || '[]')))
  const [showOneOff, setShowOneOff] = useState(false)
  const [oneOffUrl, setOneOffUrl] = useState('')
  const [oneOffStatus, setOneOffStatus] = useState('')
  const [newCounts, setNewCounts] = useState({})
  const [pullY, setPullY] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const pullStartY = useRef(null)
  const [playbackQ, setPlaybackQ] = useState('original')
  const [continueVids, setContinueVids] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [activePlaylist, setActivePlaylist] = useState(null)
  const [playlistQueue, setPlaylistQueue] = useState([])
  const [playlistQueueIdx, setPlaylistQueueIdx] = useState(-1)
  const [showPlaylistModal, setShowPlaylistModal] = useState(null)
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false)
  const [rejectedCount, setRejectedCount] = useState(0)
  const [watchLaterCount, setWatchLaterCount] = useState(0)
  const [rejectedVids, setRejectedVids] = useState([])
  const [watchLaterVids, setWatchLaterVids] = useState([])
  const [dearrowCache, setDearrowCache] = useState({})
  const [comments, setComments] = useState([])
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [showComments, setShowComments] = useState(false)
  const [feedQueue, setFeedQueue] = useState([])
  const [feedQueueIdx, setFeedQueueIdx] = useState(-1)
  const useCustomPlayer = settings.player_mode === 'custom'
  const sponsor = useMemo(() => sponsorSettings(settings), [settings])
  // The <video> element is kept both in a ref (for imperative calls) and in
  // state, so the player hooks re-run when the element is replaced: another
  // video, a player-mode switch, or crossing the mobile/desktop breakpoint.
  const vRef = useRef(null)
  const [videoEl, setVideoEl] = useState(null)
  const attachVideo = useCallback(el => { vRef.current = el; setVideoEl(el) }, [])
  useEffect(() => { if (videoEl && settings.volume !== undefined) videoEl.volume = settings.volume }, [videoEl, settings.volume])
  const contentRef = useRef(null)
  const watchScrollRef = useRef(null)
  const sidebarNavRef = useRef(null)
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 768)

  useEffect(() => {
    const onKey = e => {
      if ((e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === 'k') {
        e.preventDefault()
        setShowCommand(v => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Native player: rotate to landscape → fullscreen (the custom player has its own).
  useFullscreen(useCustomPlayer ? null : videoEl, videoEl, { autoRotate: !useCustomPlayer })

  const chFilterRef = useRef(chFilter)
  const videosRef = useRef(videos)
  videosRef.current = videos
  const lastDlsRef = useRef({ filter: null, list: [] })
  const fContinueRef = useRef(null)
  useEffect(() => { chFilterRef.current = chFilter }, [chFilter])
  const feedPageRef = useRef(feedPage)
  useEffect(() => { feedPageRef.current = feedPage }, [feedPage])
  const wpRef = useRef(wp)
  useEffect(() => { wpRef.current = wp }, [wp])

  const smartSet = setter => d => setter(prev => jsonEq(prev, d) ? prev : d)
  const fCh = useCallback(async () => { try { const r = await fetch(`${API}/api/channels`); if (r.ok) smartSet(setCh)(await r.json()) } catch (e) { console.error('Failed to fetch channels:', e) } }, [])
  const fV = useCallback(async (c, pg = 1, append = false, perPage = 100, keepTail = false) => {
    try {
      const params = new URLSearchParams({ per_page: String(perPage), page: String(pg), status: 'active', ...(c ? { channel_id: c } : {}) })
      const r = await fetch(`${API}/api/videos?${params}`)
      if (r.ok) {
        const d = await r.json()
        const vlist = d.videos || []
        const meta = { total: d.total, pages: d.pages, page: d.page }
        if (append) { setVids(prev => [...prev, ...vlist.filter(v => !prev.find(p => p.id === v.id))]) }
        else if (keepTail) {
          // Background refresh: the first `perPage` videos are fresh; keep
          // anything further down that the user already scrolled to (a
          // single request is capped server-side).
          setVids(prev => {
            const ids = new Set(vlist.map(v => v.id))
            const next = [...vlist, ...prev.slice(vlist.length).filter(v => !ids.has(v.id))]
            return jsonEq(prev, next) ? prev : next
          })
        }
        else { smartSet(setVids)(vlist) }
        if (!keepTail) setVidMeta(meta)
        else setVidMeta(m => ({ ...meta, page: m.page, pages: m.pages }))
      }
    } catch (e) { console.error('Failed to fetch videos:', e) }
  }, [])
  const fPool = useCallback(async () => { try { const r = await fetch(`${API}/api/videos?per_page=500&page=1`); if (r.ok) { const d = await r.json(); smartSet(setSortVids)(d.videos || []) } } catch (e) { console.error('Failed to fetch video pool:', e) } }, [])
  const fD = useCallback(async c => {
    try {
      const r = await fetch(`${API}/api/downloads${c ? `?channel_id=${c}` : ''}`)
      if (!r.ok) return
      const next = await r.json()
      const prev = lastDlsRef.current
      lastDlsRef.current = { filter: c || null, list: next }
      // A download that left the list has finished (or failed): refresh the
      // feed now instead of at the next 15 s poll, and let its card unblur.
      // The download card goes in the same render as the new video card, so
      // the grid never shows a gap.
      const done = prev.filter === (c || null)
        ? finishedDownloads(prev.list, next, videosRef.current) : []
      if (done.length) {
        markArrivals(done)
        await fV(chFilterRef.current, 1, false, Math.min(feedPageRef.current * 100, 1000), true)
        fContinueRef.current?.()
      }
      smartSet(setDls)(next)
    } catch (e) { console.error('Failed to fetch downloads:', e) }
  }, [])
  const fS = useCallback(async () => { try { const r = await apiFetch(`${API}/api/settings`); if (r.ok) smartSet(setS)(await r.json()) } catch (e) { console.error('Failed to fetch settings:', e) } }, [])
  const fWp = useCallback(async () => { try { const r = await fetch(`${API}/api/progress`); if (r.ok) smartSet(setWp)(await r.json()) } catch (e) { console.error('Failed to fetch watch progress:', e) } }, [])
  const fNewCounts = useCallback(async () => {
    try { const r = await fetch(`${API}/api/new-counts`); if (r.ok) smartSet(setNewCounts)(await r.json()) } catch (e) { console.error('Failed to fetch new counts:', e) }
  }, [])
  // Seen ids not yet confirmed by the server. Only these are pushed on sync:
  // pushing everything kept in localStorage re-added ids the server had
  // pruned, so the list only ever grew.
  const readPendingSeen = () => { try { return JSON.parse(localStorage.getItem('seenPending') || '[]') } catch { return [] } }
  const writePendingSeen = ids => { try { localStorage.setItem('seenPending', JSON.stringify(ids)) } catch {} }
  const pushSeen = useCallback(ids => {
    if (!ids.length) return Promise.resolve()
    return apiFetch(`${API}/api/seen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ids) })
      .then(r => { if (r.ok) writePendingSeen(readPendingSeen().filter(id => !ids.includes(id))) })
      .catch(() => {})
  }, [])
  const fSeen = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/seen`)
      if (r.ok) {
        const serverIds = await r.json()
        const pending = readPendingSeen()
        await pushSeen(pending)
        const merged = new Set([...serverIds, ...pending])
        try { localStorage.setItem('seenVids', JSON.stringify([...merged])) } catch {}
        setSeenVids(prev => jsonEq([...prev], [...merged]) ? prev : merged)
      }
    } catch (e) { console.error('Failed to fetch seen videos:', e) }
  }, [pushSeen])
  const markSeen = id => {
    setSeenVids(prev => {
      if (prev.has(id)) return prev
      const next = new Set(prev); next.add(id)
      try { localStorage.setItem('seenVids', JSON.stringify([...next])) } catch {}
      return next
    })
    writePendingSeen([...new Set([...readPendingSeen(), id])])
    pushSeen([id]).then(() => fNewCounts())
  }
  const fRejected = useCallback(async () => {
    try { const r = await fetch(`${API}/api/videos/rejected?per_page=1`); if (r.ok) { const d = await r.json(); setRejectedCount(d.total || 0) } } catch (e) {}
  }, [])
  const fWatchLater = useCallback(async () => {
    try { const r = await fetch(`${API}/api/watch-later`); if (r.ok) { const d = await r.json(); setWatchLaterCount((d.videos || []).length) } } catch (e) {}
  }, [])

  // Several refreshes can overlap (returning to the feed, then the position
  // saved on leaving the player); only the newest response is shown.
  const fContinue = useMemo(() => latestOnly(async () => {
    try { const r = await fetch(`${API}/api/continue`); if (r.ok) return await r.json() } catch (e) { console.error('Failed to fetch continue watching:', e) }
  }, smartSet(setContinueVids)), [])
  fContinueRef.current = fContinue

  const fPlaylists = useCallback(async () => {
    try { const r = await fetch(`${API}/api/playlists`); if (r.ok) smartSet(setPlaylists)(await r.json()) } catch (e) { console.error('Failed to fetch playlists:', e) }
  }, [])

  useEffect(() => {
    fCh(); fV(null, 1); fPool(); fD(); fS(); fWp(); fSeen(); fNewCounts(); fContinue(); fPlaylists()
    let tick = 0
    const s = setInterval(() => {
      fV(chFilterRef.current, 1, false, Math.min(feedPageRef.current * 100, 1000), true); fCh(); fWp(); fNewCounts(); fRejected(); fWatchLater()
      if (++tick % 4 === 0) fPool()  // channel ordering + "up next" pool, once a minute
    }, 15e3)
    const f = setInterval(() => fD(chFilterRef.current), 2e3)
    return () => { clearInterval(s); clearInterval(f) }
  }, [])
  useEffect(() => { setFeedPage(1); fV(chFilter, 1); fD(chFilter) }, [chFilter])

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => { if (settings.playback_quality) setPlaybackQ(settings.playback_quality) }, [settings.playback_quality])
  useEffect(() => { if (settings.feed_filter) setFeedFilter(settings.feed_filter) }, [settings.feed_filter])
  useEffect(() => { if (settings.feed_sort) setFeedSort(settings.feed_sort) }, [settings.feed_sort])

  useEffect(() => {
    const el = contentRef.current
    if (!el) return
    const onScroll = () => { setScrolledDown(el.scrollTop > 30 && view === 'watch') }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [view])

  useEffect(() => {
    const el = contentRef.current
    if (!el) return
    const THRESHOLD = 65
    const onStart = e => {
      if (view !== 'feed' || el.scrollTop > 0) return
      pullStartY.current = e.touches[0].clientY
    }
    const onMove = e => {
      if (pullStartY.current === null) return
      const dy = e.touches[0].clientY - pullStartY.current
      if (dy <= 0) { pullStartY.current = null; setPullY(0); return }
      setPullY(Math.min(dy, THRESHOLD))
    }
    const onEnd = async () => {
      if (pullStartY.current === null) return
      const triggered = pullY >= THRESHOLD
      pullStartY.current = null
      setPullY(0)
      if (!triggered) return
      setRefreshing(true)
      setFeedPage(1)
      await Promise.all([fV(chFilter), fCh(), fWp(), fSeen(), fPool()])
      setRefreshing(false)
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: true })
    el.addEventListener('touchend', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
    }
  }, [view, pullY, chFilter, fV, fCh, fWp, fSeen, fPool])

  useEffect(() => {
    const hash = window.location.hash.slice(1)
    if (hash.startsWith('watch/')) {
      const videoId = hash.slice(6)
      if (videoId) {
        setView('watch')
        fetch(`${API}/api/videos/${videoId}`).then(r => r.ok ? r.json() : null).then(v => { if (v) setCur(v) }).catch(() => {})
        history.replaceState({ view: 'watch', videoId }, '', `#watch/${videoId}`)
      } else {
        history.replaceState({ view: 'feed' }, '', '#feed')
      }
    } else if (hash.startsWith('settings')) {
      const sub = hash.replace('settings', '').replace('/', '')
      const validTabs = ['downloads', 'playback', 'channels', 'tags', 'rules', 'appearance', 'system']
      setSettingsPage(validTabs.includes(sub) ? sub : 'downloads')
      setView('settings'); history.replaceState({ view: 'settings', settingsPage: sub || 'downloads' }, '', '#' + hash)
    } else if (hash.startsWith('browse/')) {
      const cid = hash.slice(7)
      if (cid) {
        setView('browse')
        fetch(`${API}/api/channels/${cid}/browse?max=100`).then(r => r.ok ? r.json() : []).then(d => { setBrowseVids(d); setBrowseCh({ id: cid, name: cid }) }).catch(() => {})
        history.replaceState({ view: 'browse', chId: cid }, '', `#browse/${cid}`)
      }
    } else if (hash.startsWith('playlist/')) {
      const plId = hash.slice(9)
      if (plId) { setView('playlist'); setActivePlaylist(plId); history.replaceState({ view: 'playlist', playlistId: plId }, '', `#playlist/${plId}`) }
    } else if (hash === 'rejected') {
      setView('rejected')
      fetch(`${API}/api/videos/rejected?per_page=100`).then(r => r.ok ? r.json() : { videos: [] }).then(d => setRejectedVids(d.videos || [])).catch(() => {})
      history.replaceState({ view: 'rejected' }, '', '#rejected')
    } else if (hash === 'watch-later') {
      setView('watch-later')
      fetch(`${API}/api/watch-later`).then(r => r.ok ? r.json() : { videos: [] }).then(d => setWatchLaterVids(d.videos || [])).catch(() => {})
      history.replaceState({ view: 'watch-later' }, '', '#watch-later')
    } else if (hash === 'dashboard') {
      setView('dashboard')
      history.replaceState({ view: 'dashboard' }, '', '#dashboard')
    } else if (hash.startsWith('feed/')) {
      const cid = hash.slice(5)
      if (cid) { setView('feed'); setChF(cid) }
      history.replaceState({ view: 'feed', chFilter: cid }, '', `#feed/${cid}`)
    } else {
      history.replaceState({ view: 'feed' }, '', '#feed')
    }
    const onPop = e => {
      const st = e.state
      if (st) {
        setView(st.view || 'feed'); setChF(st.chFilter || null)
        if (st.view === 'settings' && st.settingsPage) {
          setSettingsPage(st.settingsPage)
        }
        if (st.view === 'watch' && st.videoId) {
          fetch(`${API}/api/videos/${st.videoId}`).then(r => r.ok ? r.json() : null).then(v => { if (v) setCur(v) }).catch(() => {})
        }
        if (st.view === 'rejected') {
          fetch(`${API}/api/videos/rejected?per_page=100`).then(r => r.ok ? r.json() : { videos: [] }).then(d => setRejectedVids(d.videos || [])).catch(() => {})
        }
        if (st.view === 'watch-later') {
          fetch(`${API}/api/watch-later`).then(r => r.ok ? r.json() : { videos: [] }).then(d => setWatchLaterVids(d.videos || [])).catch(() => {})
        }
        if (st.view === 'playlist' && st.playlistId) {
          setActivePlaylist(st.playlistId)
        }
        setMobileMenu(false); setSearchMode(false)
      } else if (watchIdFromHash(window.location.hash)) {
        // A link to #watch/<id> (from a notification) opened in this window.
        const videoId = watchIdFromHash(window.location.hash)
        setView('watch'); setMobileMenu(false); setSearchMode(false)
        fetch(`${API}/api/videos/${videoId}`).then(r => r.ok ? r.json() : null).then(v => { if (v) setCur(v) }).catch(() => {})
        history.replaceState({ view: 'watch', videoId }, '', `#watch/${videoId}`)
      } else {
        setView('feed'); setChF(null); setCur(null); setMobileMenu(false); setSearchMode(false)
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Progress saving, watch tracking, source/HLS setup and resume live in
  // ./player/usePlayerMedia.js; the hooks are called next to `chapters` below.
  const saveProg = saveProgress

  const addChannel = async () => {
    if (!addUrl.trim()) return
    setAddLoading(true); setAddErr('')
    try {
      const r = await apiFetch(`${API}/api/channels`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: addUrl, download_mode: addMode, max_days_old: addMaxDays || 0 }) })
      const d = await r.json()
      if (!r.ok) { setAddErr(d.error || 'Failed'); return }
      setAddUrl(''); setAddMode('all'); setAddMaxDays(0); setShowAdd(false); fCh(); setTimeout(() => fV(chFilter), 3e3)
    } catch (e) { setAddErr('Network error') } finally { setAddLoading(false) }
  }
  const rmCh = async id => {
    const answer = await confirm({
      title: 'Remove channel?',
      message: 'This removes the channel from UnTube and deletes its downloaded videos from disk.',
      checkbox: 'Keep the video files on disk',
      confirmLabel: 'Remove channel',
      danger: true,
    })
    if (!answer) return
    try {
      const keep = answer.checked ? '?keep_files=1' : ''
      const r = await apiFetch(`${API}/api/channels/${id}${keep}`, { method: 'DELETE' })
      if (!r.ok) throw new Error('Request failed')
      toast('Channel removed', { type: 'success' })
      fCh(); fV(chFilter)
    } catch (e) {
      toast('Could not remove channel', { type: 'error' })
      console.error('Failed to delete channel:', e)
    }
  }
  const updCh = async (cid, p) => { try { await apiFetch(`${API}/api/channels/${cid}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }); fCh() } catch (e) { console.error('Failed to update channel:', e) } }
  const pendingSettingsRef = useRef(null)
  const saveTimerRef = useRef(null)

  const updS = useCallback(p => {
    setS(prev => {
      const next = { ...prev, ...p }
      pendingSettingsRef.current = next
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      saveTimerRef.current = setTimeout(() => {
        const toSave = pendingSettingsRef.current
        pendingSettingsRef.current = null
        if (toSave) {
          apiFetch(`${API}/api/settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(toSave) })
            .catch(e => console.error('Failed to save settings:', e))
        }
      }, 300)
      return next
    })
  }, [])
  const checkNow = async () => {
    setChecking(true)
    try {
      const r = await apiFetch(`${API}/api/check-now`, { method: 'POST' })
      if (!r.ok) throw new Error('Request failed')
      toast('Channel check started', { type: 'info' })
    } catch (e) {
      toast('Could not start channel check', { type: 'error' })
      console.error('Failed to trigger check:', e)
    }
    setTimeout(() => { fV(chFilter); setChecking(false) }, 5e3)
  }
  const cancelDl = async vid => { try { await apiFetch(`${API}/api/downloads/${vid}/cancel`, { method: 'POST' }); fD(chFilter) } catch (e) { console.error('Failed to cancel download:', e) } }
  const cancelAll = async () => { try { await apiFetch(`${API}/api/downloads/cancel-all`, { method: 'POST' }); fD(chFilter) } catch (e) { console.error('Failed to cancel all downloads:', e) } }

  const goHome = () => { setView('feed'); setChF(null); setCur(null); setMobileMenu(false); setSearchMode(false); setActivePlaylist(null); history.pushState({ view: 'feed' }, '', '#feed') }
  const navTo = (v, cf) => {
    const savedScroll = sidebarNavRef.current?.scrollTop || 0
    setView(v); setChF(cf); setMobileMenu(false); setSearchMode(false)
    if (v !== 'playlist') setActivePlaylist(null)
    if (v === 'rejected') fetch(`${API}/api/videos/rejected?per_page=100`).then(r => r.ok ? r.json() : { videos: [] }).then(d => setRejectedVids(d.videos || [])).catch(() => {})
    if (v === 'watch-later') fetch(`${API}/api/watch-later`).then(r => r.ok ? r.json() : { videos: [] }).then(d => setWatchLaterVids(d.videos || [])).catch(() => {})
    const hash = v === 'settings' ? `#settings/${settingsPage}` : `#${v}${cf ? '/' + cf : ''}`
    history.pushState({ view: v, chFilter: cf, settingsPage: v === 'settings' ? settingsPage : undefined }, '', hash)
    requestAnimationFrame(() => { if (sidebarNavRef.current) sidebarNavRef.current.scrollTop = savedScroll })
  }
  const playAll = (vids, startIdx = 0) => {
    setPlaylistQueue(vids)
    setPlaylistQueueIdx(startIdx)
    if (vids.length > 0) watch(vids[startIdx], 'queue')
  }
  const playNext = () => {
    if (playlistQueueIdx >= 0 && playlistQueueIdx < playlistQueue.length - 1) {
      const next = playlistQueueIdx + 1
      setPlaylistQueueIdx(next)
      watch(playlistQueue[next], 'queue')
    } else if (feedQueueIdx >= 0 && feedQueueIdx < feedQueue.length - 1) {
      const next = feedQueueIdx + 1
      setFeedQueueIdx(next)
      watch(feedQueue[next], 'feed-queue')
    }
  }
  const playPrev = () => {
    if (playlistQueueIdx > 0) {
      const prev = playlistQueueIdx - 1
      setPlaylistQueueIdx(prev)
      watch(playlistQueue[prev], 'queue')
    } else if (feedQueueIdx > 0) {
      const prev = feedQueueIdx - 1
      setFeedQueueIdx(prev)
      watch(feedQueue[prev], 'feed-queue')
    }
  }
  // Prev/next are playlist-only; feed playback should behave like a single video.
  const canPlayNext = playlistQueueIdx >= 0 && playlistQueueIdx < playlistQueue.length - 1
  const canPlayPrev = playlistQueueIdx > 0
  const watch = (v, ctx) => {
    if (ctx === 'queue') {
      setFeedQueue([])
      setFeedQueueIdx(-1)
    } else if (ctx === 'feed-queue') {
      setPlaylistQueue([])
      setPlaylistQueueIdx(-1)
    } else {
      setPlaylistQueue([])
      setPlaylistQueueIdx(-1)
      setFeedQueue([])
      setFeedQueueIdx(-1)
    }
    setComments([]); setShowComments(false); setCommentsLoading(false)
    if (!v.ghost) {
      // Incognito only skips history (seen, progress, watch time); the video
      // still plays. It used to block opening videos altogether.
      if (!settings.incognito) markSeen(v.id)
      setCur(v); setView('watch'); setMobileMenu(false); setSearchMode(false)
      setShowChapters(false); setShowDesc(false); setShowSegs(false); setScrolledDown(false)
      history.pushState({ view: 'watch', videoId: v.id }, '', '#watch/' + v.id)
      requestAnimationFrame(() => { contentRef.current?.scrollTo(0, 0); watchScrollRef.current?.scrollTo(0, 0) })
      if (settings.dearrow_enabled && !dearrowCache[v.id]) {
        fetch(`${API}/api/dearrow/${v.id}`).then(r => r.ok ? r.json() : {}).then(d => {
          if (d.title || d.thumbnail) setDearrowCache(prev => ({ ...prev, [v.id]: d }))
        }).catch(() => {})
      }
      if (settings.comments_enabled) {
        setCommentsLoading(true)
        fetch(`${API}/api/comments/${v.id}`).then(r => r.ok ? r.json() : {}).then(d => {
          if (d.comments?.length) setComments(d.comments)
          setCommentsLoading(false)
        }).catch(() => { setCommentsLoading(false) })
      }
    }
  }
  const seekTo = t => { if (vRef.current) { vRef.current.currentTime = t; vRef.current.play() } }

  const submitOneOff = async () => {
    if (!oneOffUrl.trim()) return
    setOneOffStatus('Queuing…')
    try {
      const r = await apiFetch(`${API}/api/downloads/oneoff`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: oneOffUrl }),
      })
      const d = await r.json()
      if (r.ok) {
        setOneOffStatus('Download queued!')
        toast('Download queued', { type: 'success' })
        setOneOffUrl('')
        fD(chFilter); fCh()
        setTimeout(() => { setShowOneOff(false); setOneOffStatus('') }, 1500)
      } else {
        setOneOffStatus(d.error || 'Error')
        toast(d.error || 'Could not queue download', { type: 'error' })
      }
    } catch {
      setOneOffStatus('Error')
      toast('Could not queue download', { type: 'error' })
    }
  }

  const deleteVideo = async (e, vid, localUpdate) => {
    e?.stopPropagation()
    const ok = await confirm({
      title: 'Delete video?',
      message: 'The video file and its database entry will be removed.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    try {
      const r = await apiFetch(`${API}/api/videos/${vid}`, { method: 'DELETE' })
      if (!r.ok) throw new Error('Request failed')
      // Update the card in place: reloading the feed would drop every page
      // loaded beyond the first. A shown ghost morphs, a hidden one leaves.
      await animateCardChange(vid, 'delete', () => {
        setVids(l => markGhost(l, vid))
        setSearchResults(l => withoutId(l, vid))
        setRejectedVids(l => withoutId(l, vid))
        setContinueVids(l => withoutId(l, vid))
        setWatchLaterVids(l => markGhost(l, vid))
        localUpdate?.()
      })
      toast('Video deleted', { type: 'success' })
    } catch (err) {
      toast('Could not delete video', { type: 'error' })
      console.error('Failed to delete video:', err)
    }
  }
  const removeVideo = async (v, localUpdate) => {
    const ok = await confirm({
      title: 'Remove for good?',
      message: `${v.title}\n\nIt disappears from your feed, playlists and Watch Later, and UnTube won't download it again. You can still get it back with Download URL.`,
      confirmLabel: 'Remove',
      danger: true,
    })
    if (!ok) return
    try {
      const r = await apiFetch(`${API}/api/videos/${v.id}/remove`, { method: 'POST' })
      if (!r.ok) throw new Error('Request failed')
      await animateCardChange(v.id, 'delete', () => {
        setVids(l => withoutId(l, v.id))
        setWatchLaterVids(l => withoutId(l, v.id))
        setSearchResults(l => withoutId(l, v.id))
        localUpdate?.()
      })
      toast('Video removed', { type: 'success' })
    } catch (e) {
      toast('Could not remove video', { type: 'error' })
      console.error('Failed to remove video:', e)
    }
  }

  const redownloadVideo = async v => {
    setConfirmRedownload(null)
    try {
      const r = await apiFetch(`${API}/api/videos/${v.id}/restore`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'Request failed')
      toast(d.already_downloaded ? 'This video is already in your library'
        : d.already_queued ? 'Already downloading' : 'Re-download queued', { type: 'success' })
      fD(chFilter)
    } catch (e) {
      toast(e.message === 'Channel not found' ? 'Its channel was removed, so it cannot be re-downloaded' : 'Could not queue re-download', { type: 'error' })
      console.error('Failed to restore video:', e)
    }
  }

  const openBrowse = async ch => {
    setBrowseCh(ch); setBrowseVids([]); setBrowseSelected(new Set()); setBrowseLoading(true)
    setView('browse'); setMobileMenu(false); history.pushState({ view: 'browse', chId: ch.id }, '', '#browse/' + ch.id)
    try { const r = await fetch(`${API}/api/channels/${ch.id}/browse?max=100`); if (r.ok) setBrowseVids(await r.json()) } catch (e) {}
    setBrowseLoading(false)
  }
  const toggleBrowseSelect = (vid, status) => {
    if (status === 'downloaded' || status === 'downloading') return
    setBrowseSelected(s => { const n = new Set(s); if (n.has(vid)) n.delete(vid); else n.add(vid); return n })
  }
  const downloadSelected = async () => {
    if (browseSelected.size === 0 || !browseCh) return
    const ids = [...browseSelected]
    setBrowseSelected(new Set())
    setBrowseDownloading(true)
    try { await apiFetch(`${API}/api/videos/download`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ video_ids: ids, channel_id: browseCh.id }) }) } catch (e) { console.error('Failed to queue downloads:', e) }
    setBrowseDownloading(false)
    try { const r = await fetch(`${API}/api/channels/${browseCh.id}/browse?max=100`); if (r.ok) setBrowseVids(await r.json()) } catch (e) {}
    fD(chFilter)
  }
  const selectAllAvailable = () => setBrowseSelected(new Set(browseVids.filter(v => v.status === 'available').map(v => v.id)))

  const searchTimerRef = useRef(null)
  const doSearch = useCallback(q => {
    setSearchQ(q)
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
    if (!q.trim()) { setSearchResults([]); return }
    searchTimerRef.current = setTimeout(async () => {
      try { const r = await fetch(`${API}/api/videos/search?q=${encodeURIComponent(q)}`); if (r.ok) setSearchResults(await r.json()) } catch (e) { console.error('Search failed:', e) }
    }, 300)
  }, [])

  const pct = v => pctFn(v, wp)
  const isWatched = v => isWatchedFn(v, wp)

  const chVids = useMemo(() => {
    if (!cur) return []
    const pool = videos.filter(v => v.channel_id === cur.channel_id && !v.ghost && v.id !== cur.id)
    return shuffle(pool).slice(0, 6)
  }, [cur, videos])
  const recommendations = useMemo(() => {
    if (!cur) return []
    return shuffle(sortVids.filter(v => v.channel_id !== cur.channel_id && !v.ghost)).slice(0, 8)
  }, [cur, sortVids])
  // Ids only change when a download starts or ends, not on every progress tick.
  const dlIdsKey = dls.map(d => d.id).join(',')
  const feedVideos = useMemo(() => hideDownloadingGhosts(
    [...videos.filter(v => !v.ghost), ...(showGhosts ? videos.filter(v => v.ghost) : [])],
    dlIdsKey ? dlIdsKey.split(',').map(id => ({ id })) : []), [videos, showGhosts, dlIdsKey])
  const ghostCount = useMemo(() => videos.filter(v => v.ghost).length, [videos])

  useEffect(() => {
    if (!confirmMarkAll) return
    const handler = e => { if (confirmMarkAllRef.current && !confirmMarkAllRef.current.contains(e.target)) setConfirmMarkAll(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [confirmMarkAll])

  const filteredAndSortedFeed = useMemo(() => {
    const currentWp = wpRef.current
    let list = feedVideos.filter(v => v.status !== 'rejected')
    if (feedSearch.trim()) {
      const q = feedSearch.toLowerCase()
      list = list.filter(v => v.title?.toLowerCase().includes(q) || v.channel_name?.toLowerCase().includes(q))
    }
    if (feedFilter === 'New') {
      const days = settings.new_badge_days ?? 2
      list = list.filter(v => !isWatchedFn(v, currentWp) && !seenVids.has(v.id) && v.downloaded_at && (Date.now() - new Date(v.downloaded_at).getTime()) < days * 86400000)
    } else if (feedFilter === 'Today') {
      list = list.filter(v => daysSince(v.upload_date || v.downloaded_at) === 0)
    } else if (feedFilter === 'This week') {
      list = list.filter(v => daysSince(v.upload_date || v.downloaded_at) < 7)
    } else if (feedFilter === 'Unwatched') {
      list = list.filter(v => !isWatchedFn(v, currentWp))
    } else if (feedFilter === 'In progress') {
      list = list.filter(v => { const p = pctFn(v, currentWp); return p > 0 && p < 95 })
    }
    if (feedSort === 'views') {
      list = [...list].sort((a, b) => (b.view_count || 0) - (a.view_count || 0))
    } else if (feedSort === 'channel') {
      list = [...list].sort((a, b) => (a.channel_name || '').localeCompare(b.channel_name || ''))
    } else {
      list = [...list].sort((a, b) => (b.downloaded_at || '').localeCompare(a.downloaded_at || ''))
    }
    return list
  }, [feedVideos, feedFilter, feedSort, feedSearch, seenVids, settings.new_badge_days])

  const visibleContinueVids = useMemo(() => {
    return continueVids.filter(v => {
      const t = wp[v.id]
      const d = v.duration
      return !(t && d && t / d >= 0.95)
    })
  }, [continueVids, wp])

  const watchFromFeed = useCallback((v) => {
    const idx = filteredAndSortedFeed.findIndex(x => x.id === v.id)
    if (idx >= 0) {
      setFeedQueue(filteredAndSortedFeed)
      setFeedQueueIdx(idx)
      watch(v, 'feed-queue')
    } else {
      watch(v)
    }
  }, [filteredAndSortedFeed])

  const markVideoWatched = useCallback(v => {
    const currentWp = wpRef.current
    const t = currentWp[v.id], d = v.duration
    const watched = !!(t && d && t / d >= 0.95)
    if (watched) {
      setWp(p => ({ ...p, [v.id]: 0 }))
      saveProg(v.id, 0)
    } else if (d > 0) {
      setWp(p => ({ ...p, [v.id]: d }))
      saveProg(v.id, d)
    }
    fContinue()
  }, [saveProg, fContinue])

  const markAllWatched = useCallback(() => {
    setConfirmMarkAll(false)
    const currentWp = wpRef.current
    const newWp = { ...currentWp }
    for (const v of filteredAndSortedFeed) {
      if (!v.ghost && v.duration > 0) {
        const t = currentWp[v.id]
        if (!(t && v.duration && t / v.duration >= 0.95)) {
          newWp[v.id] = v.duration
          saveProg(v.id, v.duration)
        }
      }
    }
    setWp(newWp)
    fContinue()
  }, [filteredAndSortedFeed, saveProg, fContinue])

  const archiveVideo = useCallback(async (v) => {
    const ok = await confirm({
      title: 'Reject video?',
      message: `${v.title}\n\nIt moves to Rejected. You can restore it from there.`,
      confirmLabel: 'Reject',
    })
    if (!ok) return
    try {
      const r = await apiFetch(`${API}/api/videos/${v.id}/archive`, { method: 'POST' })
      if (!r.ok) throw new Error('Request failed')
      await animateCardChange(v.id, 'reject', () => {
        setVids(l => withoutId(l, v.id))
        setRejectedCount(c => c + 1)
      })
    } catch (e) {
      toast('Could not reject video', { type: 'error' })
      console.error('Failed to archive:', e)
    }
  }, [confirm, toast])
  const watchLaterVideo = useCallback(async (v) => {
    try {
      await apiFetch(`${API}/api/watch-later`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ video_id: v.id, bucket: 'today' }) })
      setWatchLaterCount(prev => prev + 1)
    } catch (e) { console.error('Failed to add to watch later:', e) }
  }, [])
  const removeFromWatchLater = useCallback(async (v) => {
    try {
      await apiFetch(`${API}/api/watch-later/${v.id}`, { method: 'DELETE' })
      setWatchLaterVids(prev => prev.filter(x => x.id !== v.id))
      setWatchLaterCount(prev => Math.max(0, prev - 1))
    } catch (e) { console.error('Failed to remove from watch later:', e) }
  }, [])
  const loadMore = useCallback(async () => {
    if (loadingMore || feedPage >= vidMeta.pages) return
    const next = feedPage + 1; setLoadingMore(true)
    await fV(chFilter, next, true); setFeedPage(next); setLoadingMore(false)
  }, [loadingMore, feedPage, vidMeta.pages, fV, chFilter])
  const filteredDls = useMemo(() => chFilter ? dls.filter(d => d.channel_id === chFilter) : dls, [dls, chFilter])
  const chapters = useMemo(() => cur ? parseTimestamps(cur.description) : [], [cur])

  // ── Player media (shared by the custom and the native player) ─────────
  const { storyboard, subtitleTracks, origHeight } = usePlayerAssets(cur)
  const { onLoaded, rememberPosition } = useVideoSource({
    video: videoEl, cur, quality: playbackQ, autoplay: settings.autoplay,
    volume: settings.volume, wpRef,
  })
  const onVolumePersist = useCallback(volume => updS({ volume }), [updS])
  const { isBuffering, pipSupported } = useWatchTracking({ video: videoEl, cur, setWp, onVolumeChange: onVolumePersist, onSaved: fContinue, incognito: !!settings.incognito })
  useMediaSession({ video: videoEl, cur, onNext: canPlayNext ? playNext : null, onPrev: canPlayPrev ? playPrev : null })
  // A channel's own speed wins over the global playback speed.
  const channelSpeed = cur ? Number(channels.find(c => c.id === cur.channel_id)?.playback_speed) || 1 : 1
  const playerSettings = useMemo(
    () => (channelSpeed !== 1 ? { ...settings, playback_rate: channelSpeed } : settings),
    [settings, channelSpeed])
  useEffect(() => {
    // The custom player applies playerSettings.playback_rate itself.
    if (!videoEl || useCustomPlayer) return
    const rate = Number(playerSettings.playback_rate) || 1
    const apply = () => { videoEl.playbackRate = rate }
    apply()
    videoEl.addEventListener('loadedmetadata', apply)
    return () => videoEl.removeEventListener('loadedmetadata', apply)
  }, [videoEl, useCustomPlayer, playerSettings.playback_rate, cur?.id])
  const activeChapterIdx = useChapterTracking({ video: videoEl, chapters, duration: cur?.duration || 0 })
  const { segments: sponsorSegs, lastSkip, undoSkip, dismissSkip } = useSponsorBlock({ video: videoEl, cur, sponsor })
  const nativeSubtitle = settings.show_subtitles ? pickSubtitleTrack(subtitleTracks, settings.subtitle_lang) : null
  const changeQuality = q => {
    rememberPosition()
    setPlaybackQ(q); updS({ playback_quality: q })
  }
  const requestPip = () => {
    const v = vRef.current
    if (!v) return
    if (v.requestPictureInPicture) v.requestPictureInPicture().catch(() => {})
    else if (v.webkitSetPresentationMode) v.webkitSetPresentationMode('picture-in-picture')
  }

  const qualityOpts = useMemo(() => {
    const all = [{ v: 'original', l: 'Original' }, { v: '1080', l: '1080p' }, { v: '720', l: '720p' }, { v: '480', l: '480p' }, { v: '360', l: '360p' }]
    if (!origHeight || origHeight <= 0) return all
    return all.filter(o => o.v === 'original' || parseInt(o.v) < origHeight)
  }, [origHeight])
  // One player element for both the mobile and the desktop watch layout.
  const playerEl = !cur ? null : useCustomPlayer
    ? <CustomPlayer key={cur.id} video={videoEl} videoRef={attachVideo} cur={cur}
        chapters={chapters} sponsorSegs={sponsorSegs}
        settings={playerSettings} playbackQ={playbackQ} qualityOpts={qualityOpts} changeQuality={changeQuality}
        isBuffering={isBuffering} pipSupported={pipSupported} onPip={requestPip} onLoaded={onLoaded}
        subtitleTracks={subtitleTracks}
        onSubsToggle={v => updS({ show_subtitles: v })}
        onSubtitleLang={lang => updS({ subtitle_lang: lang })}
        onRateChange={r => updS({ playback_rate: r })}
        storyboard={storyboard}
        onPlayNext={canPlayNext ? playNext : null}
        onPlayPrev={canPlayPrev ? playPrev : null}
        skipNotice={lastSkip} onUndoSkip={undoSkip} onDismissSkip={dismissSkip} />
    : <>
        <video ref={attachVideo} key={cur.id} controls loop={settings.loop_video === true} playsInline webkit-playsinline="true" x-webkit-airplay="allow"
          autoPlay={settings.autoplay !== false && isOriginalQuality(playbackQ)}
          onLoadedMetadata={onLoaded}
          onEnded={() => { if (canPlayNext) playNext() }}
          style={isMobile ? { width: '100%', display: 'block', maxHeight: '100%' } : undefined}>
          {subtitleTracks.map(t => (
            <track key={t.lang} kind="subtitles" src={t.url} srcLang={t.lang} label={langLabel(t.lang)}
              default={nativeSubtitle?.lang === t.lang} />
          ))}
        </video>
        {isBuffering && <div className="player-buffering-overlay"><I.Buffering /></div>}
        <SkipNotice skip={lastSkip} onUndo={undoSkip} onDismiss={dismissSkip} />
        {!isMobile && pipSupported && <button className="pip-btn" title="Picture in Picture" onClick={requestPip}><I.Pip /></button>}
      </>

  const sortedChannels = useMemo(() => {
    const latestMap = {}
    for (const v of sortVids) {
      if (v.ghost) continue
      const ud = v.upload_date || v.downloaded_at || ''
      if (!latestMap[v.channel_id] || ud > latestMap[v.channel_id]) latestMap[v.channel_id] = ud
    }
    return [...channels].sort((a, b) => (latestMap[b.id] || '').localeCompare(latestMap[a.id] || ''))
  }, [channels, sortVids])

  // Refresh continue-watching when returning to the feed
  useEffect(() => { if (view === 'feed') fContinue() }, [view, fContinue])

  const sidebarProps = {
    view, chFilter, sidebarCollapsed, setSidebarCollapsed: toggleSidebar,
    sortedChannels, newCounts, checking, navTo, setShowAdd, setMobileMenu, checkNow,
    navRef: sidebarNavRef,
    openOneOff: () => { setShowOneOff(true); setMobileMenu(false) },
    activePlaylist, playlists,
    onSelectPlaylist: (plId) => { setView('playlist'); setActivePlaylist(plId); setMobileMenu(false); history.pushState({ view: 'playlist', playlistId: plId }, '', `#playlist/${plId}`) },
    onCreatePlaylist: () => { setShowCreatePlaylist(true); setMobileMenu(false) },
    rejectedCount, watchLaterCount,
  }

  const watchSidebar = (
    <div className="watch-sidebar">
      {playlistQueue.length > 0 && <>
      <div className="watch-sidebar-header">
        <span>Now Playing</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>{playlistQueueIdx + 1} / {playlistQueue.length}</span>
      </div>
      <div className="playlist-list">
        {playlistQueue.map((v, i) => {
          const p = pct(v)
          return (
            <div key={v.id} className={`playlist-item ${v.id === cur?.id ? 'active' : ''}`} onClick={() => { setPlaylistQueueIdx(i); watch(v, 'queue') }}>
              <div className="playlist-thumb">
                <img src={videoThumb(v)} alt="" loading="lazy" onError={hideBrokenImg} />
                {v.duration > 0 && <div className="playlist-thumb-duration">{fmtDur(v.duration)}</div>}
                {p > 0 && <div className="watch-progress-bar" style={{ width: `${p}%` }} />}
              </div>
              <div className="playlist-info">
                <div className="playlist-title">{v.title}</div>
                <div className="playlist-meta">{v.channel_name}</div>
              </div>
            </div>
          )
        })}
      </div>
      </>}
      {cur?.channel_id !== 'uncategorized' && chVids.length > 0 && <>
      <div className="watch-sidebar-header">More from {cur?.channel_name}</div>
      <div className="playlist-list">
        {chVids.map(v => {
          const p = pct(v)
          return (
            <div key={v.id} className={`playlist-item ${v.id === cur?.id ? 'active' : ''}`} onClick={() => watch(v)}>
              <div className="playlist-thumb">
                <img src={videoThumb(v)} alt="" loading="lazy" onError={hideBrokenImg} />
                {v.duration > 0 && <div className="playlist-thumb-duration">{fmtDur(v.duration)}</div>}
                {p > 0 && <div className="watch-progress-bar" style={{ width: `${p}%` }} />}
              </div>
              <div className="playlist-info">
                <div className="playlist-title">{v.title}</div>
                <div className="playlist-meta">{fmtViews(v.view_count)} · {timeAgo(v.upload_date || v.downloaded_at)}</div>
              </div>
            </div>
          )
        })}
      </div>
      </>}
      {recommendations.length > 0 && <>
        <div className="section-divider">Videos you may like</div>
        <div className="playlist-list">
          {recommendations.map(v => {
            const p = pct(v)
            return (
              <div key={v.id} className="playlist-item" onClick={() => watch(v)}>
                <div className="playlist-thumb">
                  <img src={videoThumb(v)} alt="" loading="lazy" onError={hideBrokenImg} />
                  {v.duration > 0 && <div className="playlist-thumb-duration">{fmtDur(v.duration)}</div>}
                  {p > 0 && <div className="watch-progress-bar" style={{ width: `${p}%` }} />}
                </div>
                <div className="playlist-info">
                  <div className="playlist-title">{v.title}</div>
                  <div className="playlist-meta">{v.channel_name} · {fmtViews(v.view_count)}</div>
                </div>
              </div>
            )
          })}
        </div>
      </>}
    </div>
  )

  const watchInfo = (
    <div className="watch-info">
      <div className="watch-title">{dearrowCache[cur?.id]?.title || cur?.title}</div>
      <div className="watch-meta">
        <a href={`https://www.youtube.com/watch?v=${cur?.id}`} target="_blank" rel="noreferrer"
           style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'inherit', textDecoration: 'none' }}>
          <Av src={channels.find(c => c.id === cur?.channel_id)?.thumbnail} name={cur?.channel_name || (cur?.channel_id === 'uncategorized' ? 'Uncategorized' : '?')} size={28} />
          <span style={{ fontWeight: 600, fontSize: 14 }}>{cur?.channel_name}</span>
        </a>
        <span style={{ color: 'var(--text-muted)' }}>·</span><span>{fmtViews(cur?.view_count)}</span>
        <span style={{ color: 'var(--text-muted)' }}>·</span><span>{fmtDate(cur?.upload_date)}</span>
        {!useCustomPlayer && (
          <select className="quality-dropdown" value={playbackQ} onChange={e => changeQuality(e.target.value)}>
            {qualityOpts.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
        )}
      </div>
      {sponsorSegs.length > 0 && (
        <div className="sponsor-toggle" style={{ cursor: 'pointer' }} onClick={() => setShowSegs(s => !s)}>
          <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="sponsor-badge">SB</span> Skip sponsors ({sponsorSegs.length} segments)
          </span>
          <button className={`toggle ${sponsor.enabled ? 'on' : ''}`} onClick={e => { e.stopPropagation(); updS({ sponsorblock_enabled: !sponsor.enabled }) }}>
            <div className="toggle-knob" />
          </button>
          <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--text-muted)' }}>{showSegs ? '▲' : '▼'}</span>
        </div>
      )}
      {sponsorSegs.length > 0 && showSegs && (
        <div className="seg-list">
          {sponsorSegs.map((s, i) => {
            const cats = sponsor.categories
            const active = cats.includes(s.category)
            return (
              <div key={i} className="seg-item" style={active ? {} : { opacity: .35 }}>
                <span className="chapter-time">{fmtDur(s.segment?.[0] || 0)}</span>
                <span>→</span>
                <span className="chapter-time">{fmtDur(s.segment?.[1] || 0)}</span>
                <span className="seg-cat">{(s.category || '').replace('_', ' ')}</span>
                {!active && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>off</span>}
              </div>
            )
          })}
        </div>
      )}
      {chapters.length > 0 && <>
        <button className="chapters-toggle" onClick={() => setShowChapters(!showChapters)}>
          <I.List /> {chapters.length} chapters {showChapters ? '▲' : '▼'}
        </button>
        {showChapters && (
          <div className="chapters-list">
            {chapters.map((c, i) => (
              <div key={i} className={`chapter-item${i === activeChapterIdx ? ' active' : ''}`} onClick={() => seekTo(c.time)}>
                <span className="chapter-time">{c.display}</span>
                <span className="chapter-label">{c.label}</span>
              </div>
            ))}
          </div>
        )}
      </>}
      {cur?.description && <>
        <div className={`watch-description ${showDesc ? '' : 'collapsed'}`}>{cur.description}</div>
        {cur.description.length > 200 && (
          <button className="desc-toggle" onClick={() => setShowDesc(!showDesc)}>
            {showDesc ? 'Show less' : 'Show more'}
          </button>
        )}
      </>}
    </div>
  )

  return (
    <><style>{css}</style>
    <div className={`app density-${settings.card_density || 'comfortable'} watched-${settings.watched_style || 'dim'} view-${settings.view_mode || 'grid'} thumb-${settings.thumbnail_size || 'medium'} sub-${settings.subtitle_size || 'medium'} sub-bg-${settings.subtitle_bg || 'semi'}`}>
      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <SidebarContent {...sidebarProps} isMobileMenu={false} />
      </aside>

      {mobileMenu && (
        <div className="mobile-overlay">
          <div className="mobile-overlay-bg" onClick={() => setMobileMenu(false)} />
          <aside className="sidebar" style={{ display: 'flex' }}>
            <SidebarContent {...sidebarProps} isMobileMenu={true} />
          </aside>
        </div>
      )}

      <div className={`main${isMobile && view === 'watch' ? ' watch-active' : ''}`}>
        {/* Mobile header */}
        <div className={`mobile-header ${scrolledDown ? 'compact' : ''}${view === 'watch' ? ' hide-strip' : ''}`}>
          <div className="mobile-header-top">
            <div className="mobile-header-logo" onClick={goHome} spellCheck={false}>
              <div className="logo-icon"><I.Play /></div>
              <span style={{ color: 'var(--text-primary)' }}>Un</span>
              <span style={{ color: 'var(--accent)' }}>Tube</span>
            </div>
            <div className="mobile-header-right">
              {settings.incognito && <span style={{ color: 'var(--accent)', fontSize: 12, fontWeight: 600 }}>INCOGNITO</span>}
              {dls.length > 0 && <div className="checking-badge"><div className="spinner" />{dls.length}</div>}
              <button className="btn-icon btn-ghost" onClick={() => { setSearchMode(!searchMode); setSearchQ(''); setSearchResults([]) }}><I.Search /></button>
              <button className="btn-icon btn-ghost" onClick={() => setMobileMenu(true)}><I.Menu /></button>
            </div>
          </div>
          {channels.length > 0 && (
            <div className="mobile-channel-strip">
              <Av name="All" size={34} onClick={() => navTo('feed', null)} active={!chFilter && view === 'feed'} src="" icon={<I.Home />} />
              {sortedChannels.filter(c => c.id !== 'uncategorized').map(c => <Av key={c.id} src={c.thumbnail} name={c.name} size={34} onClick={() => navTo('feed', c.id)} active={chFilter === c.id} />)}
            </div>
          )}
        </div>

        {/* Top bar */}
        <div className={`topbar ${scrolledDown && view === 'watch' ? 'collapsed' : ''}${view === 'watch' ? ' watch-mobile' : ''}${view === 'feed' ? ' feed-topbar' : ''}`}>
          <div className="topbar-title">
            {view === 'browse' && (
              <button className="btn-icon" onClick={() => navTo('settings', null)} style={{ marginRight: 4 }}>
                <I.Back />
              </button>
            )}
            <span className="topbar-title-text">
              {searchMode ? 'Search'
                : view === 'dashboard' ? 'Dashboard'
                : view === 'settings' ? ({ downloads: 'Downloads', playback: 'Playback', channels: 'Channels', tags: 'Tags', rules: 'Rules', appearance: 'Appearance', system: 'System' }[settingsPage] || 'Settings')
                : view === 'watch' ? (cur?.channel_name || 'Watch')
                : view === 'browse' ? `Browse: ${browseCh?.name || ''}`
                : view === 'playlist' ? 'Playlist'
                : chFilter ? channels.find(c => c.id === chFilter)?.name || 'Channel'
                : 'Your Feed'}
            </span>
          </div>
          <div className="topbar-actions">
            <button className="topbar-command" onClick={() => setShowCommand(true)} title="Search or jump to (Ctrl+K)">
              <I.Search /><span>Search</span><kbd>⌘K</kbd>
            </button>
            {view === 'feed' && !searchMode && (
              <>
                <span className="video-count">{filteredAndSortedFeed.filter(v => !v.ghost).length} videos</span>
                <div style={{ position: 'relative' }}>
                  {cwSelected.size > 0 ? (
                    <button
                      className="btn btn-accent btn-sm"
                      onClick={() => {
                        for (const id of cwSelected) {
                          const v = visibleContinueVids.find(x => x.id === id)
                          if (v) markVideoWatched(v)
                        }
                        setCwSelected(new Set())
                      }}
                    >
                      Mark {cwSelected.size} as watched
                    </button>
                  ) : (
                    <button
                      className="btn btn-sm"
                      onClick={() => setConfirmMarkAll(true)}
                      disabled={filteredAndSortedFeed.filter(v => !v.ghost && !isWatched(v)).length === 0}
                    >
                      Mark all as watched
                    </button>
                  )}
                  {confirmMarkAll && (
                    <div ref={confirmMarkAllRef} className="confirm-mark-all-popup">
                      <div className="confirm-mark-all-text">
                        Mark <strong>{filteredAndSortedFeed.filter(v => !v.ghost && !isWatched(v)).length} videos</strong> as watched?
                      </div>
                      <div className="confirm-mark-all-btns">
                        <button className="btn btn-sm btn-accent" onClick={markAllWatched}>Confirm</button>
                        <button className="btn btn-sm" onClick={() => setConfirmMarkAll(false)}>Cancel</button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
            {view === 'feed' && ghostCount > 0 && (
              <button className="btn btn-sm" onClick={() => setShowGhosts(!showGhosts)}>
                {showGhosts ? <I.EyeOff /> : <I.Eye />}<span className="btn-text"> {ghostCount}</span>
              </button>
            )}
            {(view === 'browse' && browseCh?.id !== 'uncategorized' && browseSelected.size > 0) || browseDownloading ? (
              <button className="btn btn-accent btn-sm" onClick={downloadSelected} disabled={browseDownloading}>
                {browseDownloading
                  ? <><span className="dl-spinner" style={{ borderTopColor: 'currentColor' }} /> Queuing…</>
                  : <><I.Download /><span className="btn-text"> {browseSelected.size}</span></>}
              </button>
            ) : null}
            {view === 'browse' && browseCh?.id !== 'uncategorized' && <button className="btn btn-sm" onClick={selectAllAvailable}>Select All</button>}
            {dls.length > 0 && <>
              <div className="checking-badge"><div className="spinner" />{dls.length}</div>
              <button className="btn btn-sm" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }} onClick={cancelAll}><I.X /></button>
            </>}
            {view === 'feed' && chFilter && <button className="btn-icon btn-danger" onClick={() => rmCh(chFilter)}><I.Trash /></button>}
          </div>
        </div>

        {!searchMode && view === 'feed' && (
          <FilterBar
            filter={feedFilter}
            setFilter={f => { setFeedFilter(f); updS({ feed_filter: f }) }}
            sort={feedSort}
            setSort={s => { setFeedSort(s); updS({ feed_sort: s }) }}
            searchQ={feedSearch}
            setSearchQ={setFeedSearch}
            viewMode={settings.view_mode || 'grid'}
            setViewMode={v => updS({ view_mode: v })}
            thumbSize={settings.thumbnail_size || 'medium'}
            setThumbSize={v => updS({ thumbnail_size: v })}
          />
        )}

        <div className={`content${isMobile && view === 'watch' ? ' watch-active' : ''}`} ref={contentRef}>
          {/* Search */}
          {searchMode && (
            <div>
              <div className="search-bar">
                <I.Search />
                <input autoFocus placeholder="Search videos..." value={searchQ} onChange={e => doSearch(e.target.value)} />
                {searchQ && <button className="btn-icon btn-ghost" style={{ padding: 4 }} onClick={() => { setSearchQ(''); setSearchResults([]) }}><I.X /></button>}
              </div>
              {searchResults.length > 0
                ? <div className="video-grid">{searchResults.map(v => <VideoCard key={v.id} v={v} wp={wp} seenVids={seenVids} newBadgeDays={settings.new_badge_days ?? 2} onWatch={watch} onDelete={deleteVideo} onRedownload={setConfirmRedownload} onMarkWatched={markVideoWatched} onAddToPlaylist={setShowPlaylistModal} watchedStyle={settings.watched_style} />)}</div>
                : searchQ ? <div className="empty-state" style={{ padding: 60 }}>
                    <div className="empty-icon"><I.Search /></div>
                    <div className="empty-title">No results found</div>
                    <div className="empty-text">Try a different search term.</div>
                  </div>
                : null}
            </div>
          )}

          {/* Pull-to-refresh indicator */}
          {view === 'feed' && (
            <div className={`pull-indicator${(pullY >= 65 || refreshing) ? ' visible' : ''}`}>
              <div className="spinner" />
            </div>
          )}

          {/* Dashboard */}
          {!searchMode && view === 'dashboard' && (
            <Dashboard
              videos={videos}
              channels={channels}
              continueVids={continueVids}
              wp={wp}
              seenVids={seenVids}
              settings={settings}
              onWatch={watch}
              navTo={navTo}
              checkNow={checkNow}
              checking={checking}
              onAddChannel={() => setShowAdd(true)}
              onOneOff={() => setShowOneOff(true)}
              onDelete={deleteVideo}
              onMarkWatched={markVideoWatched}
              onAddToPlaylist={setShowPlaylistModal}
              onArchive={archiveVideo}
              onWatchLater={watchLaterVideo}
            />
          )}

          {/* Feed */}
          {!searchMode && view === 'feed' && (
            filteredAndSortedFeed.length === 0 && filteredDls.length === 0
              ? <div className="empty-state">
                  <div className="empty-icon"><I.Channel /></div>
                  <div className="empty-title">{channels.length === 0 ? 'No channels yet' : feedFilter !== 'All' || feedSearch ? 'No videos match' : 'No videos yet'}</div>
                  <div className="empty-text">{channels.length === 0 ? 'Add a YouTube channel to get started.' : feedFilter !== 'All' || feedSearch ? 'Try a different filter or search.' : 'Videos are being downloaded...'}</div>
                  {channels.length === 0 && <button className="btn btn-accent" style={{ marginTop: 24 }} onClick={() => setShowAdd(true)}><I.Plus /> Add Channel</button>}
                </div>
              : <>
                  {!chFilter && feedFilter === 'All' && !feedSearch && visibleContinueVids.length > 0 && (
                    <div className="continue-row-wrap">
                      <div className="continue-row-title">
                        Continue watching
                        {isMobile && (
                          <button className="btn btn-sm cw-select-toggle" onClick={() => {
                            if (cwSelectMode) { setCwSelectMode(false); setCwSelected(new Set()) }
                            else setCwSelectMode(true)
                          }}>{cwSelectMode ? 'Done' : 'Select'}</button>
                        )}
                      </div>
                      <div className="continue-row">
                        {visibleContinueVids.map(v => (
                          <div key={`cw-${v.id}`} className={`continue-card${cwSelectMode && isMobile ? ' select-mode' : ''}`}>
                            <VideoCard
                              v={v} wp={wp} seenVids={seenVids}
                              newBadgeDays={settings.new_badge_days ?? 2}
                              onWatch={watch} onDelete={deleteVideo}
                              onRedownload={setConfirmRedownload}
                              onAddToPlaylist={setShowPlaylistModal}
                              onMarkWatched={markVideoWatched}
                              watchedStyle={settings.watched_style}
                              cwSelect={isMobile ? cwSelectMode : true}
                              cwClickPlay={!isMobile}
                              cwSelected={cwSelected.has(v.id)}
                              onCwToggle={() => setCwSelected(s => { const n = new Set(s); if (n.has(v.id)) n.delete(v.id); else n.add(v.id); return n })}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {isMobile && cwSelectMode && cwSelected.size > 0 && (
                    <div className="cw-bottom-bar">
                      <button className="btn btn-sm" onClick={() => { setCwSelectMode(false); setCwSelected(new Set()) }}>Cancel</button>
                      <button className="btn btn-accent btn-sm" onClick={() => {
                        for (const id of cwSelected) {
                          const v = visibleContinueVids.find(x => x.id === id)
                          if (v) markVideoWatched(v)
                        }
                        setCwSelected(new Set())
                        setCwSelectMode(false)
                      }}>Mark {cwSelected.size} as watched</button>
                    </div>
                  )}
                  <div className="video-grid">
                    {filteredDls.map(dl => <DownloadCard key={`dl-${dl.id}`} dl={dl} onCancel={cancelDl} />)}
                    {filteredAndSortedFeed.map(v => (
                      <VideoCard
                        key={v.id}
                        v={v}
                        wp={wp}
                        seenVids={seenVids}
                        newBadgeDays={settings.new_badge_days ?? 2}
                        dearrow={settings.dearrow_enabled ? dearrowCache[v.id] : null}
                        onWatch={watchFromFeed}
                        onDelete={deleteVideo}
                        onRedownload={setConfirmRedownload}
                        onRemove={removeVideo}
                        onMarkWatched={markVideoWatched}
                        onAddToPlaylist={setShowPlaylistModal}
                        onArchive={archiveVideo}
                        onWatchLater={watchLaterVideo}
                        watchedStyle={settings.watched_style}
                      />
                    ))}
                  </div>
                  {vidMeta.pages > 1 && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '28px 0' }}>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Page {feedPage} of {vidMeta.pages} · {vidMeta.total} videos total</div>
                      {feedPage < vidMeta.pages && (
                        <button className="btn" onClick={loadMore} disabled={loadingMore} style={{ minWidth: 160 }}>
                          {loadingMore ? <><span className="dl-spinner" /> Loading...</> : <><I.Download /> Load More</>}
                        </button>
                      )}
                    </div>
                  )}
                </>
          )}

          {/* Rejected */}
          {!searchMode && view === 'rejected' && (
            <div style={{ maxWidth: 1200 }}>
              <div style={{ padding: '0 0 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                <I.Archive />
                <span style={{ fontSize: 18, fontWeight: 600 }}>Rejected Videos</span>
              </div>
              {rejectedVids.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon"><I.Archive /></div>
                  <div>No rejected videos</div>
                  <div className="empty-text">Archived videos will appear here.</div>
                </div>
              ) : (
                <div className="video-grid">
                  {rejectedVids.map(v => (
                    <VideoCard
                      key={v.id} v={v} wp={wp} seenVids={seenVids}
                      newBadgeDays={settings.new_badge_days ?? 2}
                      onWatch={watch} onDelete={deleteVideo}
                      onRedownload={setConfirmRedownload}
                      onMarkWatched={markVideoWatched}
                      onAddToPlaylist={setShowPlaylistModal}
                      onRestore={() => {
                        apiFetch(`${API}/api/videos/${v.id}/restore`, { method: 'POST' }).then(r => {
                          if (!r.ok) { toast('Could not restore video', { type: 'error' }); return }
                          setRejectedVids(prev => prev.filter(x => x.id !== v.id))
                          setRejectedCount(prev => Math.max(0, prev - 1))
                          fV(chFilter)
                        }).catch(e => console.error('Failed to restore:', e))
                      }}
                      watchedStyle={settings.watched_style}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Watch Later */}
          {!searchMode && view === 'watch-later' && (
            <div style={{ maxWidth: 1200 }}>
              <div style={{ padding: '0 0 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                <I.Clock />
                <span style={{ fontSize: 18, fontWeight: 600 }}>Watch Later</span>
              </div>
              {watchLaterVids.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon"><I.Clock /></div>
                  <div>No videos scheduled</div>
                  <div className="empty-text">Right-click or use the menu on a video to schedule it for later.</div>
                </div>
              ) : (
                <div className="video-grid">
                  {watchLaterVids.map(v => (
                    <VideoCard
                      key={v.id} v={v} wp={wp} seenVids={seenVids}
                      newBadgeDays={settings.new_badge_days ?? 2}
                      onWatch={watch} onDelete={deleteVideo}
                      onRedownload={setConfirmRedownload}
                      onRemove={removeVideo}
                      onMarkWatched={markVideoWatched}
                      onAddToPlaylist={setShowPlaylistModal}
                      onRemoveFromWatchLater={removeFromWatchLater}
                      watchedStyle={settings.watched_style}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Watch */}
          {!searchMode && view === 'watch' && cur && (isMobile ? (
            <>
              <div className="mobile-watch-player" style={{ position: 'relative' }}>
                {playerEl}
              </div>
              <div className="watch-scroll-body" ref={watchScrollRef}>
                <div className="watch-info" style={{ paddingTop: 14 }}>
                  {watchInfo.props.children}
                </div>
                {settings.comments_enabled && (
                  <div className="comments-section" style={{ marginTop: 16, padding: '12px 0', borderTop: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} onClick={() => setShowComments(s => !s)}>
                      <I.Message /> Comments & Stats {showComments ? '▲' : '▼'}
                    </div>
                    {showComments && (
                      commentsLoading ? (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '4px 0' }}>Loading…</div>
                      ) : comments.length > 0 ? (
                        comments.map((c, i) => (
                          <div key={i} style={{ fontSize: 13, color: 'var(--text-secondary)', padding: '4px 0' }}>
                            {c.text}
                          </div>
                        ))
                      ) : (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '4px 0' }}>No stats available</div>
                      )
                    )}
                  </div>
                )}
                {watchSidebar}
              </div>
            </>
          ) : (
            <div className={`watch-layout ${scrolledDown ? 'watch-sticky' : ''}`}>
              <div className="watch-main">
                <div className="player-wrap">
                  <div className="player-container" style={{ position: 'relative' }}>
                    {playerEl}
                  </div>
                </div>
                {watchInfo}
                {settings.comments_enabled && (
                  <div className="comments-section" style={{ marginTop: 16, padding: '12px 0', borderTop: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} onClick={() => setShowComments(s => !s)}>
                      <I.Message /> Comments & Stats {showComments ? '▲' : '▼'}
                    </div>
                    {showComments && (
                      commentsLoading ? (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '4px 0' }}>Loading…</div>
                      ) : comments.length > 0 ? (
                        comments.map((c, i) => (
                          <div key={i} style={{ fontSize: 13, color: 'var(--text-secondary)', padding: '4px 0' }}>
                            {c.text}
                          </div>
                        ))
                      ) : (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '4px 0' }}>No stats available</div>
                      )
                    )}
                  </div>
                )}
              </div>
              {watchSidebar}
            </div>
          ))}

          {/* Browse */}
          {!searchMode && view === 'browse' && (
            <div style={{ maxWidth: 820 }}>
              <BrowseView
                browseLoading={browseLoading}
                browseVids={browseVids}
                browseSelected={browseSelected}
                toggleBrowseSelect={toggleBrowseSelect}
              />
            </div>
          )}

          {/* Playlist */}
          {!searchMode && view === 'playlist' && activePlaylist && (
            <div style={{ maxWidth: 960 }}>
              <PlaylistView
                playlistId={activePlaylist}
                onWatch={(vids, idx) => {
                  setPlaylistQueue(vids)
                  setPlaylistQueueIdx(idx)
                  watch(vids[idx], 'queue')
                }}
                onDelete={deleteVideo}
                wp={wp}
                seenVids={seenVids}
                newBadgeDays={settings.new_badge_days ?? 2}
                onRedownload={setConfirmRedownload}
                onRemove={removeVideo}
                onMarkWatched={markVideoWatched}
                onAddToPlaylist={setShowPlaylistModal}
                onRefresh={fPlaylists}
                onPlayAll={playAll}
                onBack={() => { setView('feed'); setActivePlaylist(null); history.pushState({ view: 'feed' }, '', '#feed') }}
              />
            </div>
          )}

          {/* Settings */}
          {!searchMode && view === 'settings' && (
            <SettingsPanel
              settings={settings}
              channels={channels}
              sortedChannels={sortedChannels}
              updS={updS}
              updCh={updCh}
              rmCh={rmCh}
              openBrowse={openBrowse}
              setShowAdd={setShowAdd}
              editCh={editCh}
              setEditCh={setEditCh}
              checkNow={checkNow}
              checking={checking}
              settingsPage={settingsPage}
              setSettingsPage={changeSettingsPage}
              onRefresh={() => { fCh(); fV(chFilter) }}
            />
          )}
        </div>
      </div>

      <CommandPalette
        open={showCommand}
        onClose={() => setShowCommand(false)}
        channels={channels}
        onNavigate={navTo}
        onWatch={watch}
        onAddChannel={() => { setShowCommand(false); setShowAdd(true) }}
        onOneOff={() => { setShowCommand(false); setShowOneOff(true) }}
        onCheckNow={checkNow}
      />

      {showAdd && (
        <AddChannelModal
          onClose={() => setShowAdd(false)}
          addUrl={addUrl} setAddUrl={setAddUrl}
          addMode={addMode} setAddMode={setAddMode}
          addMaxDays={addMaxDays} setAddMaxDays={setAddMaxDays}
          addErr={addErr} addLoading={addLoading}
          onAdd={addChannel}
        />
      )}

      {showPlaylistModal && (
        <PlaylistModal
          videoId={showPlaylistModal.id}
          videoTitle={showPlaylistModal.title}
          onClose={() => setShowPlaylistModal(null)}
          onCreated={fPlaylists}
        />
      )}

      {showCreatePlaylist && (
        <CreatePlaylistModal
          onClose={() => setShowCreatePlaylist(false)}
          onCreated={(plId) => {
            fPlaylists()
            setShowCreatePlaylist(false)
            if (plId) { setView('playlist'); setActivePlaylist(plId); history.pushState({ view: 'playlist', playlistId: plId }, '', `#playlist/${plId}`) }
          }}
        />
      )}

      {confirmRedownload && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setConfirmRedownload(null) }}>
          <div className="modal">
            <div className="modal-title">
              Re-download Video
              <button className="btn-icon" onClick={() => setConfirmRedownload(null)}><I.X /></button>
            </div>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 10, lineHeight: 1.5 }}>Download this video again?</p>
            <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 24 }}>{confirmRedownload.title}</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setConfirmRedownload(null)}>Cancel</button>
              <button className="btn btn-accent" onClick={() => redownloadVideo(confirmRedownload)}><I.Download /> Download</button>
            </div>
          </div>
        </div>
      )}
      {showOneOff && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) { setShowOneOff(false); setOneOffUrl(''); setOneOffStatus('') } }}>
          <div className="modal">
            <div className="modal-title">
              Download YouTube URL
              <button className="btn-icon" onClick={() => { setShowOneOff(false); setOneOffUrl(''); setOneOffStatus('') }}><I.X /></button>
            </div>
            <div className="form-group">
              <label className="form-label">YouTube URL</label>
              <input
                className="form-input"
                placeholder="https://www.youtube.com/watch?v=..."
                value={oneOffUrl}
                onChange={e => setOneOffUrl(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submitOneOff()}
                autoFocus
              />
              <div className="form-hint">Paste any YouTube video URL — it will be saved under Uncategorized</div>
              {oneOffStatus && (
                <div style={{ fontSize: 13, marginTop: 8, color: oneOffStatus.includes('Error') ? 'var(--accent)' : 'var(--green)' }}>{oneOffStatus}</div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => { setShowOneOff(false); setOneOffUrl(''); setOneOffStatus('') }}>Cancel</button>
              <button className="btn btn-accent" onClick={submitOneOff} disabled={!oneOffUrl.trim()}>
                <I.Download /> Download
              </button>
            </div>
          </div>
        </div>
      )}
    </div></>
  )
}

function CreatePlaylistModal({ onClose, onCreated }) {
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [creating, setCreating] = useState(false)

  const create = async () => {
    if (!name.trim()) return
    setCreating(true)
    try {
      const r = await apiFetch(`${API}/api/playlists`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), description: desc.trim() }),
      })
      if (r.ok) {
        const pl = await r.json()
        onCreated?.(pl.id)
      }
    } catch (e) {
      console.error('Failed to create playlist:', e)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal playlist-modal">
        <div className="modal-title">
          Create Playlist
          <button className="btn-icon" onClick={onClose}><I.X /></button>
        </div>
        <div className="playlist-modal-create">
          <input
            className="form-input"
            placeholder="Playlist name"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && create()}
            autoFocus
          />
          <input
            className="form-input"
            placeholder="Description (optional)"
            value={desc}
            onChange={e => setDesc(e.target.value)}
          />
          <button
            className="btn btn-accent"
            onClick={create}
            disabled={!name.trim() || creating}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            {creating ? 'Creating...' : 'Create'}
          </button>
        </div>
      </div>
    </div>
  )
}
