import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { useState } from 'preact/hooks'
import { expect, it } from 'vitest'
import { Search } from '../src/ui/Search'

const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Find' })
const type = (value: string) => fireEvent.input(field(), { target: { value } })
function Page({ onSearch }: { onSearch: (q: string) => void }) {
  const [q, setQ] = useState('')
  return <><Search label="Find" value={q} wait={20} onChange={t => { setQ(t); onSearch(t) }} /><button onClick={() => setQ('')}>All</button></>
}

it('keeps what is typed at the moment a search starts', async () => {
  const asked: string[] = []
  render(<Page onSearch={q => { asked.push(q); if (q === 'ab') type('abc') }} />); type('ab')
  await waitFor(() => expect(asked).toEqual(['ab', 'abc'])); expect(field()).toHaveValue('abc')
})
it('follows the page when that clears the search, and forgets what was still waiting', async () => {
  const asked: string[] = []
  render(<Page onSearch={q => asked.push(q)} />); type('ab'); await waitFor(() => expect(asked).toEqual(['ab'])); type('abc'); fireEvent.click(screen.getByText('All'))
  await waitFor(() => expect(field()).toHaveValue('')); await new Promise(r => setTimeout(r, 40)); expect(asked).toEqual(['ab'])
})
