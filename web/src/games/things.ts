/** What the games are about; how each looks is in Thing.tsx. */
export const KINDS = {
  fruit: ['apple', 'banana', 'strawberry', 'pear'], animal: ['duck', 'fish', 'cat', 'frog'], vehicle: ['car', 'boat', 'bus', 'rocket'],
  clothes: ['shirt', 'hat', 'sock', 'shoe'], toy: ['ball', 'kite', 'balloon', 'block'], kitchen: ['cup', 'pan', 'spoon', 'jug'],
} as const
/** Only for their words: they do not belong to one of the kinds. */
export const MORE = ['egg', 'moon', 'sun', 'tree', 'house', 'lamp', 'tent', 'nose', 'guitar', 'whale', 'owl', 'yoyo', 'igloo', 'umbrella', 'grapes', 'zebra', 'volcano', 'octopus', 'cactus', 'ring'] as const
export type Kind = keyof typeof KINDS
export type ThingName = typeof KINDS[Kind][number] | typeof MORE[number]
export const THINGS = Object.values(KINDS).flat() as ThingName[]
/** Which can have any colour. */
export const ANY: readonly ThingName[] = ['ball', 'balloon', 'hat', 'sock', 'shirt', 'car', 'cup', 'kite', 'shoe', 'bus']
