/** All that the games say, in the languages a child can have. Only a letter is said aloud; that is in voice/: after a change of `letter`, run scripts/voice.mjs. */
import type { Form } from './forms'
import type { GameId } from './list'
import type { Picture } from './pictures'
import type { Kind, ThingName } from './things'
import type { Tracing } from './tracing'
import type { By } from './train'

const en = {
  what: 'What shall we play?', home: 'Back to the videos', games: 'Back to the games', room: 'My drawings', noDrawings: 'Nothing hangs here yet. Make a drawing!', blank: 'An empty sheet',
  names: { puzzle: 'Puzzle', drawing: 'Drawing', shapes: 'Shapes', train: 'Sorting', pairs: 'Pairs', counting: 'Counting', tracing: 'Tracing', next: 'What’s next?', music: 'Music', hiding: 'Hide and seek', writing: 'Writing', name: 'My name', first: 'First letter' } as Record<GameId, string>,
  level: (n: number) => `Level ${n}`, levels: 'All levels', closed: (n: number) => `Level ${n}, not open yet`, done: 'Well done!', on: 'Go on', again: 'Again', repeat: 'Say it again', voice: 'Voice', earlier: 'Previous games', later: 'Next games', others: 'Other games', over: 'That was all for today', all: 'You did all levels!',
  colours: ['Purple', 'Orange', 'Turquoise', 'Light green', 'Coral', 'Blue', 'Pink', 'Yellow'],
  puzzle: 'Make the picture whole', piece: (n: number) => `Piece ${n}`, place: (n: number) => `Place ${n}`,
  draw: { free: 'Colour it in as you like', dots: 'The dots say which colour', like: 'Make it look the same', blank: 'Draw what you like' }, example: 'So it should look', part: (n: number) => `Part ${n}`, paints: 'Colours', paint: ['Red', 'Yellow', 'Blue', 'Green', 'Orange', 'Purple', 'Pink', 'Brown', 'Light blue', 'Grey', 'Black', 'White'], fill: 'Fill a part', crayon: 'Draw', wipe: 'Start again', hang: 'Ready: hang it up', hangs: 'It hangs with your drawings!', notKept: 'It could not be kept. Try again.',
  picture: { balloon: 'A balloon', boat: 'A boat', flower: 'A flower', snail: 'A snail', fish: 'A fish', house: 'A house', butterfly: 'A butterfly', rocket: 'A rocket', robot: 'A robot', castle: 'A castle', car: 'A car', cake: 'A cake', turtle: 'A turtle', owl: 'An owl', train: 'A train' } as Record<Picture['name'], string>,
  shapes: 'Which shape goes where?', flies: 'The rocket flies!', hole: (form: string) => `Hole: ${form}`, small: (what: string) => `${what}, small`,
  form: { circle: 'Circle', square: 'Square', triangle: 'Triangle', star: 'Star', heart: 'Heart', rectangle: 'Rectangle', diamond: 'Diamond', half: 'Half circle', oval: 'Oval', hexagon: 'Hexagon', moon: 'Moon', cross: 'Plus', drop: 'Drop', pentagon: 'Pentagon', trapezoid: 'Skirt', octagon: 'Octagon', flower: 'Flower', star6: 'Star with six points', slant: 'Slanted', arrow: 'Arrow' } as Record<Form, string>,
  train: { colour: 'Each colour has a wagon', kind: 'What belongs together?', form: 'Each shape has a wagon', size: 'Big and small apart', both: 'Look at colour and shape' } as Record<By, string>, sizes: ['Big', 'In between', 'Small'], wagon: (n: number) => `Wagon ${n}`, aboard: 'All aboard!',
  kind: { fruit: 'Fruit', animal: 'Animals', vehicle: 'Things that go', clothes: 'Clothes', toy: 'Toys', kitchen: 'In the kitchen' } as Record<Kind, string>,
  thing: { apple: 'Apple', banana: 'Banana', strawberry: 'Strawberry', pear: 'Pear', duck: 'Duck', fish: 'Fish', cat: 'Cat', frog: 'Frog', car: 'Car', boat: 'Boat', bus: 'Bus', rocket: 'Rocket', shirt: 'Shirt', hat: 'Hat', sock: 'Sock', shoe: 'Shoe', ball: 'Ball', kite: 'Kite', balloon: 'Balloon', block: 'Block', cup: 'Cup', pan: 'Pan', spoon: 'Spoon', jug: 'Jug', egg: 'Egg', moon: 'Moon', sun: 'Sun', tree: 'Tree', house: 'House', lamp: 'Lamp', tent: 'Tent', nose: 'Nose', guitar: 'Guitar', whale: 'Whale', owl: 'Owl', yoyo: 'Yoyo', igloo: 'Igloo', umbrella: 'Umbrella', grapes: 'Grapes', zebra: 'Zebra', volcano: 'Volcano', octopus: 'Octopus', cactus: 'Cactus', ring: 'Ring' } as Record<ThingName, string>,
  pairs: { same: 'Find two of the same', together: 'Find what belongs together' }, card: (n: number) => `Card ${n}`, figure: (n: number) => `Friend ${n}`, dots: (n: number) => `${n} ${n === 1 ? 'dot' : 'dots'}`, allFound: 'All found!',
  counting: 'Pick as many as I want', apple: 'Apple', picked: 'Apple in the basket', enough: 'That is enough', wants: (n: number | string) => `I would like ${n}`, thanks: 'Yum, thank you!',
  tracing: { road: 'Bring the bee to the flower', digit: 'Write the number', number: 'Write the numbers', letters: 'Write the letters', word: 'Write the word', name: 'Write your name' } as Record<Tracing['what'], string>, bee: 'Hold the bee and follow the road', there: 'The bee is there!',
  writing: { letters: 'Write the letters', word: 'Write the word', heart: 'Write your name by heart' }, pen: 'Hold the pencil and follow the arrows', write: (sign: string) => `Write ${sign}`, looks: 'You write so well!',
  first: { letter: 'What begins with this letter?', small: 'What begins with this letter?', sound: 'What begins with this letter?', first: 'Which letter is missing?', inside: 'Which letter is missing?', word: 'Make the word' }, letter: (l: string) => `Letter ${l}`, reads: 'You know your letters!',
  next: 'What comes next?', whole: 'The caterpillar is whole!',
  music: 'Listen, then sing it back', singer: (n: number) => `Singer ${n}`, sing: 'Sing it again', concert: 'What a concert!',
  hiding: { all: 'Who is hiding here?', like: 'Find only these' }, bush: (n: number) => `Bush ${n}`, found: (n: number, of: number) => `${n} of ${of} found`, everyone: 'You found everyone!',
}
export type Words = typeof en

const nl: Words = {
  what: 'Wat gaan we spelen?', home: 'Terug naar de filmpjes', games: 'Terug naar de spelletjes', room: 'Mijn tekeningen', noDrawings: 'Hier hangt nog niets. Maak een tekening!', blank: 'Een leeg blad',
  names: { puzzle: 'Puzzel', drawing: 'Tekenen', shapes: 'Vormen', train: 'Sorteren', pairs: 'Memory', counting: 'Tellen', tracing: 'Overtrekken', next: 'Wat volgt?', music: 'Muziek', hiding: 'Verstoppertje', writing: 'Schrijven', name: 'Mijn naam', first: 'Beginletter' },
  level: n => `Stap ${n}`, levels: 'Alle stappen', closed: n => `Stap ${n}, nog niet open`, done: 'Goed zo!', on: 'Verder', again: 'Nog eens', repeat: 'Zeg het nog eens', voice: 'Stem', earlier: 'Vorige spelletjes', later: 'Volgende spelletjes', others: 'Andere spelletjes', over: 'Dat was het voor vandaag', all: 'Je hebt alles gedaan!',
  colours: ['Paars', 'Oranje', 'Turkoois', 'Lichtgroen', 'Koraal', 'Blauw', 'Roze', 'Geel'],
  puzzle: 'Maak de plaat weer heel', piece: n => `Stukje ${n}`, place: n => `Plek ${n}`,
  draw: { free: 'Kleur het zoals jij wilt', dots: 'De stippen zeggen welke kleur', like: 'Maak hem precies zo', blank: 'Teken wat je wilt' }, example: 'Zo moet het worden', part: n => `Vlak ${n}`, paints: 'Kleuren', paint: ['Rood', 'Geel', 'Blauw', 'Groen', 'Oranje', 'Paars', 'Roze', 'Bruin', 'Lichtblauw', 'Grijs', 'Zwart', 'Wit'], fill: 'Een vlak vullen', crayon: 'Tekenen', wipe: 'Opnieuw beginnen', hang: 'Klaar: hang maar op', hangs: 'Hij hangt bij je tekeningen!', notKept: 'Bewaren lukte niet. Probeer het nog eens.',
  picture: { balloon: 'Een luchtballon', boat: 'Een boot', flower: 'Een bloem', snail: 'Een slak', fish: 'Een vis', house: 'Een huis', butterfly: 'Een vlinder', rocket: 'Een raket', robot: 'Een robot', castle: 'Een kasteel', car: 'Een auto', cake: 'Een taart', turtle: 'Een schildpad', owl: 'Een uil', train: 'Een trein' },
  shapes: 'Welke vorm past waar?', flies: 'De raket vliegt!', hole: form => `Gat: ${form}`, small: what => `${what}, klein`,
  form: { circle: 'Cirkel', square: 'Vierkant', triangle: 'Driehoek', star: 'Ster', heart: 'Hart', rectangle: 'Rechthoek', diamond: 'Ruit', half: 'Halve cirkel', oval: 'Ovaal', hexagon: 'Zeshoek', moon: 'Maan', cross: 'Plusje', drop: 'Druppel', pentagon: 'Vijfhoek', trapezoid: 'Rokje', octagon: 'Achthoek', flower: 'Bloem', star6: 'Ster met zes punten', slant: 'Scheef', arrow: 'Pijl' },
  train: { colour: 'Elke kleur heeft een wagon', kind: 'Wat hoort bij elkaar?', form: 'Elke vorm heeft een wagon', size: 'Groot en klein apart', both: 'Kijk naar kleur en vorm' }, sizes: ['Groot', 'Ertussenin', 'Klein'], wagon: n => `Wagon nummer ${n}`, aboard: 'Iedereen is ingestapt!',
  kind: { fruit: 'Lekker fruit', animal: 'Dieren', vehicle: 'Dingen die rijden en varen', clothes: 'Kleren', toy: 'Speelgoed', kitchen: 'In de keuken' },
  thing: { apple: 'Appel', banana: 'Banaan', strawberry: 'Aardbei', pear: 'Peer', duck: 'Eend', fish: 'Vis', cat: 'Kat', frog: 'Kikker', car: 'Auto', boat: 'Boot', bus: 'Bus', rocket: 'Raket', shirt: 'Trui', hat: 'Hoed', sock: 'Sok', shoe: 'Schoen', ball: 'Bal', kite: 'Vlieger', balloon: 'Ballon', block: 'Blok', cup: 'Beker', pan: 'Pan', spoon: 'Lepel', jug: 'Kan', egg: 'Ei', moon: 'Maan', sun: 'Zon', tree: 'Boom', house: 'Huis', lamp: 'Lamp', tent: 'Tent', nose: 'Neus', guitar: 'Gitaar', whale: 'Walvis', owl: 'Uil', yoyo: 'Jojo', igloo: 'Iglo', umbrella: 'Paraplu', grapes: 'Druiven', zebra: 'Zebra', volcano: 'Vulkaan', octopus: 'Inktvis', cactus: 'Cactus', ring: 'Ring' },
  pairs: { same: 'Zoek twee dezelfde', together: 'Zoek wat bij elkaar hoort' }, card: n => `Kaart ${n}`, figure: n => `Vriendje ${n}`, dots: n => `${n} ${n === 1 ? 'stip' : 'stippen'}`, allFound: 'Alles gevonden!',
  counting: 'Pluk er zoveel als ik wil', apple: 'Appel', picked: 'Appel in de mand', enough: 'Dat is genoeg', wants: n => `Ik wil er ${n}`, thanks: 'Mmm, dank je wel!',
  tracing: { road: 'Breng de bij naar de bloem', digit: 'Schrijf het cijfer', number: 'Schrijf de cijfers', letters: 'Schrijf de letters', word: 'Schrijf het woord', name: 'Schrijf je naam' }, bee: 'Hou de bij vast en volg de weg', there: 'De bij is er!',
  writing: { letters: 'Schrijf de letters', word: 'Schrijf het woord', heart: 'Schrijf je naam uit je hoofd' }, pen: 'Hou het potlood vast en volg de pijlen', write: sign => `Schrijf ${sign}`, looks: 'Wat schrijf jij mooi!',
  first: { letter: 'Wat begint met deze letter?', small: 'Wat begint met deze letter?', sound: 'Wat begint met deze letter?', first: 'Welke letter mist er?', inside: 'Welke letter mist er?', word: 'Maak het woord' }, letter: l => `De letter ${l}`, reads: 'Jij kent je letters goed!',
  next: 'Wat komt er nu?', whole: 'De rups is weer heel!',
  music: 'Luister en zing het na', singer: n => `Zanger ${n}`, sing: 'Zing het nog eens', concert: 'Wat een concert!',
  hiding: { all: 'Wie heeft zich verstopt?', like: 'Zoek alleen deze' }, bush: n => `Struik ${n}`, found: (n, of) => `${n} van ${of} gevonden`, everyone: 'Je hebt ze allemaal!',
}
export const WORDS = { en, nl }
