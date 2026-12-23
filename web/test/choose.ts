/** Lists to choose from, as a person uses them: open, look, tap. */
import { screen, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'

export async function choices(list: HTMLElement): Promise<string[]> {
  await userEvent.click(list)
  const all = within(screen.getByRole('listbox')).getAllByRole('option').map(o => o.textContent!)
  await userEvent.keyboard('{Escape}')
  return all
}
export async function choose(list: HTMLElement, name: string) {
  await userEvent.click(list)
  await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name }))
}
