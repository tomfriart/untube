/** Opens the whole app on an address, with a small pretend library. */
import { render, screen, waitFor } from '@testing-library/preact'
import { expect, vi } from 'vitest'
import { fakeDevice } from './setup'
import { server, type Answer } from './library'
import type { Channel, Playlist, Settings, Video } from '../src/data/types'

export const channel = (id: string, name: string, more: Partial<Channel> = {}) => ({ id, name, latest_upload: '20261220', enabled: true, thumbnail: '', url: '', ...more }) as Channel
interface Setup { phone?: boolean; settings?: Partial<Settings>; answers?: Record<string, Answer>; playlists?: Playlist[]; down?: boolean }
export async function openApp(videos: Video[], hash: string, { phone = false, settings = {}, answers = {}, playlists = [], down = false }: Setup = {}) {
  vi.resetModules(); history.replaceState(null, '', hash); fakeDevice(true, phone)
  const s = server(videos, answers); s.down = down; s.settings = settings
  const lib = await import('../src/data/library'); (await import('../src/data/get')).forgetGets(); const { App } = await import('../src/app')
  lib.channels.value = [channel('a', 'Slow Rails'), channel('b', 'Tidewatch')]; lib.playlists.value = playlists; s.down = false; await lib.loadSettings(new AbortController().signal, () => true); s.down = down; lib.loaded.value = true
  render(<App />); await screen.findByRole('heading', { level: 1 })
  if (!down) await waitFor(() => expect(document.querySelector('.wait')).toBeNull())
  return Object.assign(s, { lib })
}
export const titles = (within: ParentNode = document) => [...within.querySelectorAll('.card .ti, .row .ti')].map(e => e.textContent)
