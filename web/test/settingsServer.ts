/** The settings pages with everything version 1.5.8 can send. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import type { Settings } from '../src/data/types'
import type { Answer } from './library'
import { video } from './library'
import { openApp } from './open'

/** As the server fills them in. */
export const DEFAULTS = {
  quality: '720', skip_shorts: true, check_interval: 180, max_concurrent: 1, max_video_duration: 60, new_badge_days: 2, feed_filter: 'All', feed_sort: 'date', ntfy_url: '', webhook_url: '', app_url: '', auto_delete_days: 0, check_fetch_count: 100,
  downloads_paused: false, download_rate_limit_kbps: 0, quiet_hours_enabled: false, quiet_hours_start: '23:00', quiet_hours_end: '07:00', verify_downloads: true, latest_recover_hours: 72, subtitle_langs: 'en', subtitle_backfill: true, min_free_gb: 5,
  notify_failures: true, notify_disk: true, notify_channel_errors: false, auto_pause_failed_channels: false, auto_pause_after: 5, stale_part_days: 14, auto_cleanup_parts: true, codec_preference: 'compatibility', backup_enabled: true, backup_keep: 7,
  card_density: 'comfortable', view_mode: 'grid', thumbnail_size: 'medium', subtitle_size: 'medium', subtitle_bg: 'semi', auto_quality: true, playback_quality_mobile: '', loop_video: false, player_rounded: true, language: 'auto', watched_style: 'dim', theme: 'auto', accent: 'blue', accent_custom: '', incognito: false, autoplay: true,
  show_subtitles: false, subtitle_lang: '', playback_rate: 1, sponsorblock_enabled: false, sponsorblock_categories: 'sponsor,selfpromo,interaction', feed_add_button: true, dearrow_enabled: false, dearrow_titles: true, dearrow_thumbnails: false, comments_enabled: false,
  smart_retention_days: 0, smart_retention_protect_liked: true, rejected_retention_days: 0, playlist_countdown: 5, intro_skip: '5', ending_skip: '5', pieces_folder: '', together_links: true,
}
export const ANSWERS: Record<string, Answer> = {
  'GET /api/watch-stats': () => ({ today: 1500, this_week: 9000, this_month: 40000, all_time: 400000 }),
  'GET /api/downloads/queue': () => ({ queue: [], count: 0, max_attempts: 6, paused: false, quiet_hours_active: false }),
  'GET /api/skipped/details': () => [], 'GET /api/subtitles/missing': () => [],
  'GET /api/storage/status': () => ({ total_gb: 1000, used_gb: 400, free_gb: 600, used_pct: 40, media_gb: 350, min_free_gb: 5, days_until_full: 90, puid: 99, pgid: 100, pieces: { folder: '/app/data', chosen: '', error: '', free: 600 * 1024 ** 3 } }),
  'GET /api/storage/cleanup': () => ({ parts: [], orphans: [], parts_bytes: 0, orphans_bytes: 0 }), 'GET /api/storage': () => ({}),
  'GET /api/settings/cookies': () => ({ present: false, size: 0, updated_at: '', name: 'cookies.txt' }),
  'PUT /api/me/network': () => ({ ok: true }), 'GET /api/tags': () => [], 'GET /api/rules': () => [], 'GET /api/backups': () => [], 'GET /api/ytdlp/logs': () => [], 'GET /api/now/converting': () => [],
  'GET /api/version': () => ({ app: '1.5.8', schema: 14, ytdlp: '2026.12.1', loaded_ytdlp: '2026.12.1', uptime_seconds: 5000 }),
  'GET /api/ytdlp/version': () => ({ version: '2026.12.1', loaded: '2026.12.1', restart_required: false }),
  'GET /api/ytdlp/latest': () => ({ version: '2026.12.1', installed: '2026.12.1', fetched: true }),
  // Only asked for once people sign in.
  'GET /api/admin/settings': () => DEFAULTS, 'GET /api/admin/people': () => [], 'GET /api/admin/bin': () => [], 'GET /api/me/messages': () => ({ on: false, own: false, topic: '', server: 'https://ntfy.sh', address: '', login: false }), 'GET /api/admin/ntfy': () => ({ server: '', at: '', set: false }),
  'GET /api/admin/downloads': () => ({ queue: [], max_attempts: 6 }), 'GET /api/admin/idle': () => ({ who: 30, password: 15 }), 'GET /api/admin/sign-in': () => ({ on: false, issuer: '', client: '', secret: false, name: 'authentik', groups: [], others: '', new: true, address: '', heard: '', passwords: true, keeper: '', unconnected: [] }),
  'GET /api/admin/cards': () => ({ chosen: 'auto', now: { maker: 'intel', name: 'Intel' }, cards: [{ at: '0000:00:02.0', maker: 'intel', name: 'Intel', state: 'works' }] }),
  'GET /api/admin/films': () => ({ folders: [], given: false, looked: '', key: false, wrong: '', unknown: 0, intros: { on: true, busy: false, all: false, done: 0, of: 0 }, now: { step: '', done: 0, of: 0 } }),
  'GET /api/admin/storage': () => ({ free: 600 * 1024 ** 3, total: 1000 * 1024 ** 3, days_until_full: null, people: [], bin: { bytes: 0, videos: 0 }, saved: 0, several: [{ id: 'v', title: 'A video', channel: 'A channel', size: 9, people: 3 }] }), 'GET /api/me/space': () => ({ used: 0, most: 50, full: false, videos: [] }), 'GET /api/me/devices': () => [],
  'GET /api/ytdlp/update-status': () => ({ updating: false, restart_required: false, version: '2026.12.1' }),
}
export const openSettings = (tab: string, settings: object = {}, answers: Record<string, Answer> = {}, more: { phone?: boolean } = {}) =>
  openApp([video('x')], `#settings/${tab}`, { settings: { ...DEFAULTS, ...settings } as Partial<Settings>, answers: { ...ANSWERS, ...answers }, ...more })
export const row = (at: string) => { const e = document.querySelector<HTMLElement>(`[data-at="${at}"]`); if (!e) throw new Error(`No row ${at}`); return e }
export const inRow = (at: string) => within(row(at))
export const press = (name: string, at?: string) => userEvent.click((at ? inRow(at) : screen).getByRole('button', { name }))
export const answer = async (button: string) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: button }))
export const settle = () => waitFor(() => { if (document.querySelector('.wait')) throw new Error('still loading') })
