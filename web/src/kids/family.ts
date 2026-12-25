/** What a child calls who looks after it: by name, or as a grown-up chose on its page. */
import { WORDS } from './words'

export const FAMILY = ['dad', 'mom', 'brother', 'sister', 'grandpa', 'grandma', 'uncle', 'aunt'] as const
export type Relative = typeof FAMILY[number]
/** Of these a child often has more than one: they keep their name. */
const NAMED: readonly string[] = ['brother', 'sister', 'uncle', 'aunt']
export const isRelative = (word: string): word is Relative => (FAMILY as readonly string[]).includes(word)

/** `called`: by name, one of FAMILY or a word of their own. Names are unique. */
export function callsFor(name: string, called: Record<string, string>, language: 'en' | 'nl'): string {
  const word = Object.hasOwn(called, name) ? called[name]! : ''
  if (!isRelative(word)) return word || name
  const twice = Object.values(called).filter(w => w === word).length > 1
  return NAMED.includes(word) || twice ? `${WORDS[language].family[word]} ${name}` : WORDS[language].family[word]
}
