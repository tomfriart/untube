/** Short messages at the bottom of the screen. */
import { signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'

export interface Message { id: number; text: string; kind: 'info' | 'error'; action?: [label: string, run: () => void] }
export const messages = signal<Message[]>([])
let next = 1

const dismiss = (id: number) => { messages.value = messages.value.filter(m => m.id !== id) }
export const clearToasts = () => { messages.value = [] }

export function toast(text: string, { kind = 'info', action }: Partial<Pick<Message, 'kind' | 'action'>> = {}) {
  const id = next++
  messages.value = [...messages.value, { id, text, kind, ...(action && { action }) }].slice(-3)
  setTimeout(() => dismiss(id), kind === 'error' ? 10000 : action ? 8000 : 4000)
}

/** `children`: what stands above them. */
export function Toasts({ children }: { children?: ComponentChildren }) {
  return (
    <div class="toasts">
      {children}
      {messages.value.map(m => (
        <div key={m.id} class={`toast ${m.kind}`} role={m.kind === 'error' ? 'alert' : 'status'}>
          <span>{m.text}</span>
          {m.action && <button type="button" onClick={() => { dismiss(m.id); m.action![1]() }}>{m.action[0]}</button>}
        </div>
      ))}
    </div>
  )
}
