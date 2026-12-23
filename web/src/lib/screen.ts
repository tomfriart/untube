import { signal } from '@preact/signals'

const narrow = matchMedia('(max-width: 760px)')
/** True where the bottom bar replaces the side menu. Same width as in the CSS. */
export const phone = signal(narrow.matches)
/** iPhones and iPads, whatever the browser. Nothing else knows this property. */
export const ios = globalThis.CSS?.supports?.('-webkit-touch-callout', 'none') ?? false
narrow.addEventListener('change', () => { phone.value = narrow.matches })
