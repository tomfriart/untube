import { useEffect, useRef } from 'preact/hooks'
import { useGet } from '../data/get'
import { settings } from '../data/library'
import { me } from '../data/me'
import { msg } from '../lib/words'
import { party } from './now'

/** Whom one can ask to watch along: everybody but the children. */
export const company = () => me.value?.others.filter(p => p.role !== 'child') ?? []
export const mayLink = () => settings.value.together_links !== false
/** Whether there is anybody to share with. While one shares, the strip below the picture says it all. */
export const mayShare = () => !party.value && (company().length > 0 || mayLink())

/** What to say when a page to sign in, before UnTube at the address for outside, stops whoever opens a link. `link`: only when it goes there. */
export function useStopped({ link, address }: { link?: string; address?: unknown }) {
  const got = useGet<{ links: 'fine' | 'kept out' | 'unknown'; at: string }>(mayLink() ? '/api/together/way' : null), way = got.data.value, was = useRef(address)
  useEffect(() => { if (address !== was.current) { was.current = address; void got.reload() } }, [address, got])
  return mayLink() && way?.links === 'kept out' && (!link || new URL(link).host === way.at) ? msg`A page to sign in stands before UnTube at ${way.at} and stops whoever opens a link. It has to let everything under ${'/together/'} through. In Pangolin that is the path ${'/together/*'}.` : undefined
}
