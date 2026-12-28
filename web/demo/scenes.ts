/** The made-up clips of the demo (e2e/demo/clips.sh): how long each is, and its strip of small pictures: one every so many seconds, and how many. All lengths differ, so a length says which clip it is. */
export const SCENES = {
  boat: [164, 7, 23], bike: [137, 6, 22], chisel: [98, 4, 24], city: [252, 11, 22], depot: [201, 9, 22], iron: [86, 4, 21], kelp: [183, 8, 22],
  moon: [229, 10, 22], pan: [112, 5, 22], plant: [74, 3, 24], server: [146, 6, 24], synth: [171, 7, 24], train: [276, 12, 23],
} as const
export type Scene = keyof typeof SCENES
/** So many pictures of every clip stand for episodes. */
export const STILLS = 6
const byLength = new Map(Object.entries(SCENES).map(([name, [seconds]]) => [seconds as number, name as Scene]))
export const sceneOf = (seconds: number): Scene => byLength.get(Math.round(seconds)) ?? 'train'
