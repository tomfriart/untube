import { signal } from '@preact/signals'

const narrow = matchMedia('(max-width: 760px)')
/** True where the bottom bar replaces the side menu. Same width as in the CSS. */
export const phone = signal(narrow.matches)
const tall = matchMedia('(max-aspect-ratio: 1/1)')
/** A device that stands up. Same shape as in the CSS of Kids. */
export const upright = signal(tall.matches)
/** iPhones and iPads, whatever the browser. Nothing else knows this property. */
export const ios = globalThis.CSS?.supports?.('-webkit-touch-callout', 'none') ?? false
/** An iPad calls itself a Mac. */
export const ipad = ios && !/iPhone|iPod/.test(navigator.userAgent)
narrow.addEventListener('change', () => { phone.value = narrow.matches })
tall.addEventListener('change', () => { upright.value = tall.matches })
