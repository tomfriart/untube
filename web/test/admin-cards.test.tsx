/** Admin, System: what converts a film, and which graphics cards the server has. */
import { screen, waitFor, within } from '@testing-library/preact'
import { beforeEach, describe, expect, it } from 'vitest'
import { choices, choose } from './choose'
import { video, type Answer } from './library'
import { openApp } from './open'
import { ANSWERS, DEFAULTS, openSettings, settle } from './settingsServer'
import type { Settings } from '../src/data/types'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [], films: true }, PATH = '/api/admin/cards'
const card = (maker: string, state = 'works', name = ({ intel: 'Intel', amd: 'AMD', nvidia: 'NVIDIA GeForce RTX 3060' } as Record<string, string>)[maker] ?? '') => ({ at: `0000:0${maker.length}:00.0`, maker, name, state })
const INTEL = { maker: 'intel', name: 'Intel' }
const open = async (cards: object[], now: object | null = null, chosen = 'auto', answers: Record<string, Answer> = {}) => {
  let is = { chosen, now, cards }, server: object = { ...DEFAULTS, convert_with: chosen }; localStorage.setItem('untube_me', JSON.stringify(ROBIN))
  const s = await openApp([video('x')], '#admin/system', { settings: DEFAULTS as Partial<Settings>, answers: { ...ANSWERS, 'GET /api/me': () => ROBIN, 'GET /api/admin/settings': () => server, 'PUT /api/admin/settings': c => (server = { ...server, ...c.body as object }), [`GET ${PATH}`]: () => is, ...answers } })
  await screen.findByRole('combobox', { name: 'Convert with' }); await settle(); return { ...s, set: (to: Partial<typeof is>) => { is = { ...is, ...to } } }
}
const part = () => within(screen.getByRole('region', { name: 'Converting' })), list = () => part().getByRole('combobox', { name: 'Convert with' })
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('what converts', () => {
  it('is the best one by itself, and one chooses from what is there', async () => {
    const s = await open([card('intel'), card('nvidia')], { maker: 'nvidia', name: 'NVIDIA' }); part().getByText(/converts them while they play, now with NVIDIA\./); expect(list()).toHaveTextContent('Automatic')
    s.set({ chosen: 'intel', now: INTEL }); await choose(list(), 'Intel'); await waitFor(() => expect(s.sent('PUT', '/api/admin/settings').at(-1)?.body).toEqual({ convert_with: 'intel' })); await part().findByText(/now with Intel\./); expect(list()).toHaveTextContent('Intel')
  })
  it('only what the server has can be chosen', async () => {
    await open([card('intel', 'away'), card('', 'unknown', 'ASPEED')]); expect(await choices(list())).toEqual(['Automatic', 'Intel', 'Processor'])
  })
  it('what was chosen stays there when its card is gone, and one sees what is used instead', async () => {
    await open([card('intel')], INTEL, 'nvidia'); expect(list()).toHaveTextContent('NVIDIA'); part().getByText('NVIDIA can not be used now, so UnTube goes on with Intel.')
  })
  it('the processor, by choice or because there is nothing else', async () => {
    await open([card('intel')], null, 'processor'); part().getByText(/now with the processor\./); expect(part().queryByText(/can not be used now/)).toBeNull()
  })
  it('without a name there is still a card', async () => { await open([card('', 'works')], { maker: '', name: '' }); part().getByText(/now with a graphics card\./) })
  it('counts for the videos of YouTube and for the cinema', async () => { await open([]); part().getByText('Videos from YouTube, films and series that a screen can not show as they are, or that somebody watches in a smaller size. UnTube converts them while they play, now with the processor.') })
})
describe('the cards', () => {
  it.each([
    ['intel', 'works', 'Supported, and ready to use.'], ['intel', 'away', 'Supported, but the container of UnTube was not given it. Add the device /dev/dri to the container, then start it again.'],
    ['nvidia', 'away', 'Supported, but the container of UnTube was not given it. Start the container with --runtime=nvidia, and with NVIDIA_VISIBLE_DEVICES set to all.'],
    ['nvidia', 'asleep', 'Supported, but the server has no driver of NVIDIA for it. In Unraid that is the plugin Nvidia Driver.'], ['amd', 'asleep', 'Supported, but the server has no driver running for it. In Unraid the plugin Radeon TOP starts that.'],
    ['intel', 'asleep', 'Supported, but the server has no driver running for it. In Unraid the plugin Intel GPU TOP starts that.'], ['nvidia', 'machine', 'Supported, but the server keeps it for a virtual machine.'],
    ['intel', 'closed', 'Supported, but the server does not let UnTube use it. The user and group of UnTube need rights on /dev/dri.'], ['nvidia', 'video', 'Supported, but it was given without its part for video. Set NVIDIA_DRIVER_CAPABILITIES of the container to video,compute,utility.'],
    ['nvidia', 'old', 'Supported, but its driver is too old. UnTube needs version 530.41 or newer.'], ['amd', 'fails', 'Not supported. UnTube reached this card, but it can not make H.264 video.'], ['', 'unknown', 'Not supported. UnTube can use cards of NVIDIA, Intel and AMD.'],
  ])('%s that %s', async (maker, state, text) => { await open([card(maker, state)]); part().getByText(text) })
  it('are called by their name', async () => { await open([card('nvidia'), card('', 'unknown', 'ASPEED'), card('', 'unknown')]); for (const name of ['NVIDIA GeForce RTX 3060', 'ASPEED', 'Another graphics card']) part().getByText(name) })
  it('none', async () => { await open([]); part().getByText('No graphics card found'); part().getByText('UnTube can use cards of NVIDIA, Intel and AMD. Without one the processor converts, and that takes much more of it.') })
  it('where it stands how to set them up', async () => { await open([]); expect(part().getByRole('link', { name: 'Open the guide' })).toHaveAttribute('href', 'https://github.com/tomfriart/untube#graphics-cards') })
})
it('stands in the settings of who is alone', async () => {
  const s = await openSettings('system'); await screen.findByRole('combobox', { name: 'Convert with' }); part().getByText('Supported, and ready to use.')
  await choose(list(), 'Processor'); await waitFor(() => expect(s.sent('PUT', '/api/settings').at(-1)?.body).toMatchObject({ convert_with: 'processor' }))
})
