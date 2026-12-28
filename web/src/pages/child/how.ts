/** How it goes with a letter or number, from its last times: 1 was right at once, the newest is at the end. */
export type State = 'well' | 'some' | 'hard'
export const stateOf = (recent: string): State => /111$/.test(recent) ? 'well' : [...recent.slice(-4)].filter(c => c === '0').length > 1 ? 'hard' : 'some'
