/** The settings for the quality a video begins in. */
import { cleanup, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { choices, choose } from './choose'
import { inRow, openSettings, row } from './settingsServer'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1'
const network = () => screen.queryByText('This network')?.closest('.opt')
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })
afterEach(() => { cleanup(); vi.restoreAllMocks(); Reflect.deleteProperty(navigator, 'connection') })

describe('the quality a video begins in', () => {
  it('one for Wi-Fi and one for mobile data, which begins the same', async () => {
    const s = await openSettings('playback', { quality: 'best', playback_quality: '1080' }), list = (at: string) => inRow(at).getByRole('combobox'); await waitFor(() => row('playback_quality_mobile'))
    expect([list('playback_quality').textContent, list('playback_quality_mobile').textContent]).toEqual([expect.stringContaining('1080p'), expect.stringContaining('As on Wi-Fi')]); expect(await choices(list('playback_quality_mobile'))).toEqual(['As on Wi-Fi', 'Original', '1080p', '720p', '480p', '360p'])
    await choose(list('playback_quality_mobile'), '480p'); await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ playback_quality_mobile: '480' }])); expect(row('playback_quality_mobile')).toHaveTextContent('An iPhone or iPad does not say which network it is on, so there it can be wrong.'); expect(network()).toBeFalsy()
  })
  it('can be switched off, and then there is nothing to set', async () => {
    const s = await openSettings('playback'); await waitFor(() => row('auto_quality')); await userEvent.click(inRow('auto_quality').getByRole('switch')); await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ auto_quality: false }]))
    await waitFor(() => expect(document.querySelector('[data-at=playback_quality]')).toBeNull()); expect(document.querySelector('[data-at=playback_quality_mobile]')).toBeNull()
  })
  it('an iPhone says what this network counts as, and one can say that it is Wi-Fi', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE); const s = await openSettings('playback'), { heard } = await import('../src/lib/network'); heard('home'); await waitFor(() => expect(network()).toHaveTextContent('The same network as UnTube, so this counts as Wi-Fi.')); expect(within(network() as HTMLElement).queryByRole('button')).toBeNull()
    heard('away'); await waitFor(() => expect(network()).toHaveTextContent('UnTube does not know this network, so it counts as mobile data.')); await userEvent.click(within(network() as HTMLElement).getByRole('button', { name: 'It is Wi-Fi' })); await waitFor(() => expect(s.sent('PUT', '/api/me/network').map(c => c.body)).toEqual([{ wifi: true }]))
    heard('known'); await waitFor(() => expect(network()).toHaveTextContent('You said that this is Wi-Fi.')); await userEvent.click(within(network() as HTMLElement).getByRole('button', { name: 'It is not Wi-Fi' })); await waitFor(() => expect(s.sent('PUT', '/api/me/network').at(-1)!.body).toEqual({ wifi: false }))
  })
  it('Android knows it by itself', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 16) Chrome/143.0.0.0 Mobile Safari/537.36'); Object.defineProperty(navigator, 'connection', { value: Object.assign(new EventTarget(), { type: 'cellular' }), configurable: true })
    await openSettings('playback'); await waitFor(() => expect(network()).toHaveTextContent('This device is on mobile data.')); expect(within(network() as HTMLElement).queryByRole('button')).toBeNull()
  })
})
