import { change, type Card, type Me } from './me'
import { api } from '../lib/api'

/** `before`: what comes between the server's yes and the page that is loaded anew. Opens UnTube for a child on this device. The theme stays the device's: the Kids look is its own. */
export async function openFor({ id, name, role, shape, tint, photo, wears }: Card, { always = null }: Partial<Pick<Me, 'always'>> = {}, before?: () => Promise<unknown>) {
  await api('/api/door/open', { method: 'POST', json: { person: id } })
  await before?.()
  change({ id, name, role, shape, tint, photo, ...(wears && { wears }), pin: 0, asks: false, password_at: '', shared: true, always, others: [], children: [] })
}
