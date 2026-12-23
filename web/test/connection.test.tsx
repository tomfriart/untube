import { act, render, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { online } from '../src/data/library'
import * as sync from '../src/data/sync'
import { api, cancelKey, enterKey } from '../src/lib/api'
import { ApiKeyDialog } from '../src/shell/ApiKeyDialog'
import { OfflineBar } from '../src/shell/OfflineBar'

beforeEach(() => {
  act(() => { cancelKey(); online.value = true })
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => new Response('{"ok":true}', { status: new Headers(init.headers).get('X-API-Key') === 'right' ? 200 : 401 })))
})

it('asks for the key, says when it is wrong, and carries on', async () => {
  render(<ApiKeyDialog />)
  expect(screen.queryByRole('dialog')).toBeNull()
  const result = api('/api/x')
  const field = await screen.findByLabelText('API key')
  expect(field).toHaveFocus(); expect(field).toHaveAttribute('type', 'password')
  await userEvent.keyboard('{Enter}')
  expect(fetch).toHaveBeenCalledTimes(1) // nothing typed, nothing sent
  await userEvent.type(field, 'wrong{Enter}')
  expect(await screen.findByRole('alert')).toHaveTextContent('That key was not accepted.')
  const again = screen.getByLabelText('API key')
  expect(again).toHaveAccessibleDescription(/not accepted/)
  await userEvent.clear(again); await userEvent.type(again, 'right{Enter}')
  expect(await result).toEqual({ ok: true })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('can be left without a key', async () => {
  enterKey('outdated'); render(<ApiKeyDialog />)
  const result = api('/api/x').catch(e => e.message)
  await userEvent.click(await screen.findByRole('button', { name: 'Not now' }))
  expect(await result).toBe('This needs the API key.')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('the offline bar appears only without a connection and can try again', async () => {
  const again = vi.spyOn(sync, 'refreshNow').mockImplementation(() => {})
  render(<OfflineBar />)
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  act(() => { online.value = false })
  expect(screen.getByRole('status')).toHaveTextContent('No connection to UnTube. You see what was loaded before.')
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(again).toHaveBeenCalled()
})
