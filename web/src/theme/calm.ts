/** "Reduce login screen motion". It belongs to the device: what is slow is a browser, not a person. */
import { signal } from '@preact/signals'
import { read, write } from '../lib/storage'

const KEY = 'untube_calm'
export const calm = signal(read<boolean>(KEY, false, v => typeof v === 'boolean'))
export function setCalm(on: boolean) { calm.value = on; write(KEY, on) }
