/** What a phone shows while it is locked: the name and the picture of what plays, whatever plays, and it stays there. */
import { act, cleanup, render, waitFor } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { heading, open } from './cinema'
import { film } from './film'
import { press as tap } from './finn'
import { film as ofChild, hill, openKids } from './kids'
import { video } from './library'
import { asData, lockScreen, noLockScreen, picture } from './lock'
import { fakeMedia } from './media'
import { settle, watch } from './watching'

let phone: ReturnType<typeof lockScreen>
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); phone = lockScreen() })
afterEach(() => { cleanup(); noLockScreen() })
const X = 'GET /api/videos/x/thumb', Y = 'GET /api/videos/y/thumb', has = (says = 'x', type?: string) => waitFor(() => expect(phone.metadata?.artwork).toEqual(asData(says, type)))

describe('the picture of what plays', () => {
  it('goes along as it is, so that a locked phone has nothing left to get', async () => { const s = await watch({ answers: { [X]: picture() } }); s.media.ready(); await has(); expect(phone.metadata).toMatchObject({ title: 'Title of x', artist: 'Slow Rails' }) })
  it('of any kind', async () => { await watch({ answers: { [X]: picture('w', 'image/webp') } }); await has('w', 'image/webp') })
  it('stays when one pauses and goes on: locking a phone is a pause, and after that the page sleeps', async () => {
    const s = await watch({ answers: { [X]: picture() } }); s.media.ready(); await has(); await waitFor(() => expect(phone.playbackState).toBe('playing')); await settle(); const was = phone.metadata, many = phone.told.length
    for (const _ of [1, 2, 3]) { act(() => phone.does.pause!({})); expect(phone.playbackState).toBe('paused'); act(() => phone.does.play!({})); await waitFor(() => expect(phone.playbackState).toBe('playing')) }
    expect(phone.metadata).toBe(was); expect(phone.told).toHaveLength(many); expect(s.sent('GET', '/api/videos/x/thumb')).toHaveLength(1)
  })
  it('stays when the details of the video come in anew', async () => { const s = await watch({ answers: { [X]: picture() } }); s.media.ready(); await has(); await settle(); const many = phone.told.length; act(() => { s.lib.settings.value = { ...s.lib.settings.value, volume: .4 } }); await settle(); expect(phone.told).toHaveLength(many); expect(s.sent('GET', '/api/videos/x/thumb')).toHaveLength(1) })
  it('is told once more when it begins to play', async () => { const s = await watch({ answers: { [X]: picture() } }); await has(); const many = phone.told.length; s.media.ready(); await waitFor(() => expect(phone.playbackState).toBe('playing')); expect(phone.told).toHaveLength(many + 1); expect(phone.metadata!.artwork).toEqual(asData()) })
  it('is of the next video, never of the one before', async () => {
    let come = (_: Response) => {}; const s = await watch({ videos: [video('x'), video('y')], answers: { [X]: () => new Promise(done => { come = done }), [Y]: picture('y') } }); s.media.ready(); await act(async () => { location.hash = '#watch/y' }); await has('y'); expect(phone.metadata!.title).toBe('Title of y')
    await act(async () => { come(picture('late')()) }); await settle(); expect(phone.metadata!.artwork).toEqual(asData('y'))
  })
  it('is not asked for again where there is none', async () => { await watch(); await settle(40); expect(phone.metadata).toMatchObject({ title: 'Title of x' }); expect(phone.metadata!.artwork).toBeUndefined() })
  it('is left to the phone when it did not come', async () => { await watch({ answers: { [X]: () => Promise.reject(new TypeError('no connection')) } }); await waitFor(() => expect(phone.metadata!.artwork![0]!.src).toMatch(/^http.*\/api\/videos\/x\/thumb$/)) })
  it('is gone when nothing plays', async () => { const s = await watch({ answers: { [X]: picture() } }); s.media.ready(); await has(); location.hash = '#rejected'; await waitFor(() => expect(phone.metadata).toBeNull()); expect(phone.playbackState).toBe('none') })
})

describe('whatever plays', () => {
  const STILL = 'GET /api/films/stills/f1.1', DROP = 'GET /api/films/pictures/small/drop.jpg'
  it('a film', async () => { await open('#films/f1', { answers: { 'GET /api/films/f1': () => film({ backdrop: 'drop.jpg' }), [STILL]: picture('still'), [DROP]: picture('drop') } }); await heading('The night train'); await has('drop'); expect(phone.metadata).toMatchObject({ title: 'The night train', artist: '' }) })
  it('a film without a picture of its own: one out of it', async () => { await open('#films/f1', { answers: { [STILL]: picture('still') } }); await has('still') })
  it('an episode: its own picture, and of which series it is', async () => {
    await open('#series/f2', { answers: { 'GET /api/films/f2': () => film({ id: 'f2', of: 3, title: 'Kelp', series: 'Tidewatch', number: 'S1 E1', season: 1, episode: 1, until: 1, backdrop: 'drop.jpg' }), [STILL]: picture('still'), [DROP]: picture('drop') } }); await heading('Kelp'); await has('still'); expect(phone.metadata).toMatchObject({ title: 'Kelp', artist: 'Tidewatch, season 1, episode 1' })
  })
  it('an episode without one: that of its series', async () => { await open('#series/f2', { answers: { 'GET /api/films/f2': () => film({ id: 'f2', of: 3, title: 'Kelp', series: 'Tidewatch', number: 'S1 E1', season: 1, episode: 1, until: 1, backdrop: 'drop.jpg' }), [DROP]: picture('drop') } }); await has('drop') })
  it('what a child watches', async () => {
    const media = fakeMedia(), of = ofChild('train', 'The night train', 'UCa', { picture: '/api/kids/pictures/train' }), s = await openKids(hill({ videos: [of] }), { answers: { 'GET /api/kids/pictures/train': picture('train') } }); await tap('Watch The night train'); await has('train'); expect(phone.metadata!.title).toBe('The night train')
    await act(() => media.ready()); await waitFor(() => expect(phone.playbackState).toBe('playing')); const many = phone.told.length; act(() => media.el().pause()); expect(phone.playbackState).toBe('paused'); expect(phone.told).toHaveLength(many); await tap('Back to all videos'); await waitFor(() => expect(phone.metadata).toBeNull()); void s
  })
  it('what several people watch together', async () => {
    const [{ asVideo }, { Player }, { Playback }] = await Promise.all([import('../src/films/source'), import('../src/player/Player'), import('../src/player/playback')]); vi.stubGlobal('fetch', picture('boat'))
    fakeMedia(); render(<Player p={new Playback()} video={asVideo({ id: 'boat', title: 'The boat', duration: 600, time: 0 }, { poster: '/together/a/picture', qualities: () => [['original', 'Original']], first: () => 'original', worse: () => null, sounds: [], tracks: [], chapters: [], at: () => ({ url: '/boat.mp4', stream: false }), keep: () => {}, stop: () => {} })} />)
    await waitFor(() => expect(phone.metadata).toMatchObject({ title: 'The boat', artwork: asData('boat') }))
  })
})
