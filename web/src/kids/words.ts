/** All that the Kids look says, in the languages a child can have. */
import type { Relative } from './family'
import type { Back } from './state'

const some = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`
const all = (names: string[], and: string) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`
/** At the beginning of a sentence. */
const first = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], DAGEN = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag']

/** An hour on a clock with hands, and which part of the day it is in: 0 is the night. */
function hour(at: string) {
  const [h = 0, m = 0] = at.split(':').map(Number)
  return { h: h % 12 || 12, m: m ? String(m).padStart(2, '0') : '', part: h < 6 ? 0 : h < 12 ? 1 : h < 18 ? 2 : 3 }
}
const PARTS = ['night', 'morning', 'afternoon', 'evening'], IN = [' at night', '', ' in the afternoon', ' in the evening']
const DELEN = ['nacht', 'ochtend', 'middag', 'avond'], TOEN = [' ’s nachts', '', ' ’s middags', ' ’s avonds']
const clock = (at: string) => { const { h, m } = hour(at); return m ? `${h}:${m}` : `${h}` }
const klok = (at: string) => { const { h, m } = hour(at); return `${m ? `${h}.${m}` : h}\u00a0uur` }

const en = {
  play: (title: string) => `Watch ${title}`, episodes: (n: number) => some(n, 'episode', 'episodes'), series: (title: string, n: number) => `${title}, ${some(n, 'episode', 'episodes')}`, next: 'Next video', previous: 'Previous video', aloud: 'Read the title aloud',
  left: (minutes: number) => minutes < 100 ? some(minutes, 'minute', 'minutes') : some(Math.round(minutes / 60), 'hour', 'hours'),
  oneMore: 'One more video', lost: 'No connection', down: 'UnTube does not answer.', again: 'Try again',
  empty: 'No videos yet. Ask a grown-up to pick some.',
  star: 'Favourite', stars: 'My favourites', noStars: 'No favourites yet. Tap the star while you watch.', noShort: 'No short favourites. Pick another one!', from: (name: string) => `From ${name}`,
  onItsWay: 'On its way', coming: (n: number, from: string[]) => `${n === 1 ? 'A video' : `${n} videos`}${from.length ? ` from ${all(from, 'and')}` : ''} ${n === 1 ? 'is on its way' : 'are on their way'}`,
  forYou: 'For you!', present: (n: number) => `A present with ${n === 1 ? 'a video' : `${n} videos`}`, unwrap: 'Open the present', open: 'Open', ready: (n: number, from: string[]) => `${n === 1 ? 'A video' : `${n} videos`}${from.length ? ` from ${all(from, 'and')}` : ''} ${n === 1 ? 'is' : 'are'} ready.`, presentWaits: 'Your present waits for you.', tomorrow: 'Tomorrow',
  askFor: 'Ask for something', wish: 'What would you like to see?', ask: (names: string[]) => names.length === 1 ? `Ask ${names[0]}` : 'Ask', knows: (names: string[]) => `${first(all(names, 'and'))} ${names.length === 1 ? 'knows' : 'know'} now!`, waits: (subject: string) => `${subject}: asked`,
  subjects: { trains: 'Trains', sea: 'The sea', space: 'Space', boats: 'Boats', bikes: 'Bikes', plants: 'Plants', music: 'Music', cooking: 'Cooking', surprise: 'Surprise!' },
  more: 'Ask for more time', asked: (names: string[]) => `${first(all(names, 'and'))} ${names.length === 1 ? 'knows' : 'know'} that you asked.`, stays: (title: string) => `“${title}” waits for you.`, askedEnd: (names: string[]) => `${first(all(names, 'and'))} ${names.length === 1 ? 'knows' : 'know'} that you’d like to see the end.`, notMore: 'Not today any more. Sleep well!',
  shape: 'Shape', colour: 'Colour', playWith: (name: string) => `Play with ${name}`, parts: { body: 'Shape and colour', hat: 'Hat', mouth: 'Mouth', toy: 'Toy' }, hats: { '': 'No hat', cap: 'Cap', crown: 'Crown', party: 'Party hat', wizard: 'Wizard hat', bow: 'Bow', chef: 'Chef’s hat', pirate: 'Pirate hat' }, mouths: { '': 'Smile', grin: 'Big grin', tongue: 'Tongue out', ooh: 'Ooh', teeth: 'Two teeth', cat: 'Cat', smirk: 'Cheeky', moustache: 'Moustache' }, toys: { '': 'No toy', ball: 'Ball', balloon: 'Balloon', teddy: 'Teddy bear', wand: 'Magic wand', car: 'Car', flower: 'Flower', rocket: 'Rocket' }, itsMe: 'That’s me!', shapes: { c9: 'Cookie', c6: 'Flower', c12: 'Bottle cap', clover: 'Clover', circle: 'Circle', sq: 'Square', sun: 'Sun', c4: 'Cushion' }, colours: ['Purple', 'Orange', 'Turquoise', 'Light green', 'Coral', 'Blue', 'Pink', 'Yellow'],
  hi: (name: string) => `Hi ${name}`, brief: (minutes: number) => minutes < 100 ? `${minutes} min` : some(Math.round(minutes / 60), 'hour', 'hours'), watchTab: 'Watch', starsTab: 'Favourites', askTab: 'Ask', games: 'Games', still: 'You can still play a game',
  find: 'Find in your videos', clear: 'Clear', all: 'All', fresh: 'New', unfinished: 'Not finished', channels: 'Channels', further: 'Show more', shortOnes: 'Only short videos now. The time is almost up.',
  nothing: (typed: string) => `Nothing found for “${typed}”.`, noNew: 'Nothing new right now.', noUnfinished: 'Nothing to finish. Pick something new!',
  ownWords: 'Or in your own words', askedNow: 'You asked for', enough: 'Five of your questions wait already.', sees: (names: string[]) => `${first(all(names, 'and'))} can see what you watch.`,
  home: 'Back to all videos', pause: 'Pause', resume: 'Play', far: 'How far the video is', place: (now: number, all: number) => `${now} of ${some(all, 'minute', 'minutes')}`, broken: 'This video does not work.',
  done: 'All done for today',
  back: (b: Back | null) => {
    if (!b) return 'Ask a grown-up when you can watch again.'
    const day = b.days === 1 ? 'tomorrow' : `on ${DAYS[b.weekday]}`
    return `The sun is back ${day}${b.at && ` ${PARTS[hour(b.at).part]} at\u00a0${clock(b.at)}`}.`
  },
  soon: (at: string): string => hour(at).part < 2 ? 'It is still night' : 'Not yet',
  early: (at: string) => `The sun comes up at\u00a0${clock(at)}${IN[hour(at).part]}.`,
  family: { dad: 'Dad', mom: 'Mom', brother: 'your brother', sister: 'your sister', grandpa: 'Grandpa', grandma: 'Grandma', uncle: 'Uncle', aunt: 'Aunt' } as Record<Relative, string>,
  grownUps: 'For grown-ups', return: 'Back', pin: 'Type your PIN, or the PIN to leave.', digits: (n: number) => some(n, 'digit', 'digits'), erase: 'Delete the last digit', ok: 'OK',
  instead: 'Password instead', password: 'Password', whose: 'Whose password?',
  tooMany: (s: number) => `Too many wrong tries. You can try again in ${s < 90 ? some(s, 'second', 'seconds') : some(Math.ceil(s / 60), 'minute', 'minutes')}.`,
  retry: 'You can try again now.', wrong: (_: string, left?: number) => left ? `That is not right. ${some(left, 'more try', 'more tries')}.` : 'That did not work. Try again.',
}
export type Words = typeof en

const nl: Words = {
  play: title => `${title} kijken`, episodes: n => some(n, 'aflevering', 'afleveringen'), series: (title, n) => `${title}, ${some(n, 'aflevering', 'afleveringen')}`, next: 'Volgend filmpje', previous: 'Vorig filmpje', aloud: 'Lees de titel voor',
  left: minutes => minutes < 100 ? some(minutes, 'minuut', 'minuten') : `${Math.round(minutes / 60)} uur`,
  oneMore: 'Nog één filmpje', lost: 'Geen verbinding', down: 'UnTube geeft geen antwoord.', again: 'Nog een keer',
  empty: 'Nog geen filmpjes. Vraag een groot mens om er een paar te kiezen.',
  star: 'Lievelingsfilmpje', stars: 'Mijn lievelingsfilmpjes', noStars: 'Nog geen lievelingsfilmpjes. Tik op de ster als je kijkt.', noShort: 'Geen korte lievelingsfilmpjes. Kies een ander!', from: name => `Van ${name}`,
  onItsWay: 'Onderweg', coming: (n, from) => `Er ${n === 1 ? 'is een filmpje' : `zijn ${n} filmpjes`}${from.length ? ` van ${all(from, 'en')}` : ''} onderweg`,
  forYou: 'Voor jou!', present: n => `Een cadeautje met ${n === 1 ? 'een filmpje' : `${n} filmpjes`}`, unwrap: 'Maak het cadeautje open', open: 'Openen', ready: (n, from) => `Er ${n === 1 ? 'ligt een filmpje' : `liggen ${n} filmpjes`}${from.length ? ` van ${all(from, 'en')}` : ''} klaar.`, presentWaits: 'Je cadeautje wacht op je.', tomorrow: 'Morgen',
  askFor: 'Vraag iets', wish: 'Wat wil je graag zien?', ask: names => names.length === 1 ? `Vraag het aan ${names[0]}` : 'Vraag het', knows: names => `${first(all(names, 'en'))} ${names.length === 1 ? 'weet' : 'weten'} het nu!`, waits: subject => `${subject}: gevraagd`,
  subjects: { trains: 'Treinen', sea: 'De zee', space: 'De ruimte', boats: 'Boten', bikes: 'Fietsen', plants: 'Planten', music: 'Muziek', cooking: 'Koken', surprise: 'Verrassing!' },
  more: 'Vraag om meer tijd', asked: names => `${first(all(names, 'en'))} ${names.length === 1 ? 'weet' : 'weten'} dat je het vroeg.`, stays: title => `“${title}” wacht op je.`, askedEnd: names => `${first(all(names, 'en'))} ${names.length === 1 ? 'weet' : 'weten'} dat je het einde wilt zien.`, notMore: 'Vandaag niet meer. Slaap lekker!',
  shape: 'Vorm', colour: 'Kleur', playWith: name => `Speel met ${name}`, parts: { body: 'Vorm en kleur', hat: 'Hoed', mouth: 'Mond', toy: 'Speelgoed' }, hats: { '': 'Geen hoed', cap: 'Pet', crown: 'Kroon', party: 'Feestmuts', wizard: 'Tovenaarshoed', bow: 'Strik', chef: 'Koksmuts', pirate: 'Piratenhoed' }, mouths: { '': 'Lach', grin: 'Brede lach', tongue: 'Tong uit', ooh: 'Oo', teeth: 'Twee tanden', cat: 'Kat', smirk: 'Ondeugend', moustache: 'Snor' }, toys: { '': 'Geen speelgoed', ball: 'Bal', balloon: 'Ballon', teddy: 'Knuffelbeer', wand: 'Toverstaf', car: 'Auto', flower: 'Bloem', rocket: 'Raket' }, itsMe: 'Dat ben ik!', shapes: { c9: 'Koekje', c6: 'Bloem', c12: 'Kroonkurk', clover: 'Klavertje', circle: 'Rondje', sq: 'Vierkant', sun: 'Zon', c4: 'Kussen' }, colours: ['Paars', 'Oranje', 'Turkoois', 'Lichtgroen', 'Koraal', 'Blauw', 'Roze', 'Geel'],
  hi: name => `Hoi ${name}`, brief: minutes => minutes < 100 ? `${minutes} min` : `${Math.round(minutes / 60)} uur`, watchTab: 'Kijken', starsTab: 'Favorieten', askTab: 'Vraag', games: 'Spelletjes', still: 'Je kunt nog een spelletje spelen',
  find: 'Zoek in je filmpjes', clear: 'Wissen', all: 'Alles', fresh: 'Nieuw', unfinished: 'Niet afgekeken', channels: 'Kanalen', further: 'Meer laten zien', shortOnes: 'Alleen nog korte filmpjes. De tijd is bijna om.',
  nothing: typed => `Niets gevonden voor “${typed}”.`, noNew: 'Nu even niets nieuws.', noUnfinished: 'Alles is afgekeken. Kies iets nieuws!',
  ownWords: 'Of in je eigen woorden', askedNow: 'Je vroeg om', enough: 'Er wachten al vijf vragen van je.', sees: names => `${first(all(names, 'en'))} ${names.length === 1 ? 'kan' : 'kunnen'} zien wat je kijkt.`,
  home: 'Terug naar alle filmpjes', pause: 'Pauze', resume: 'Speel', far: 'Hoe ver het filmpje is', place: (now, all) => `${now} van ${some(all, 'minuut', 'minuten')}`, broken: 'Dit filmpje doet het niet.',
  done: 'Klaar voor vandaag',
  back: b => {
    if (!b) return 'Vraag een groot mens wanneer je weer mag kijken.'
    return `${b.days === 1 ? 'Morgen' : DAGEN[b.weekday]}${b.at && `${DELEN[hour(b.at).part]} om ${klok(b.at)}`} is de zon er weer.`
  },
  soon: at => hour(at).part < 2 ? 'Het is nog nacht' : 'Nog even wachten',
  early: at => `Om ${klok(at)}${TOEN[hour(at).part]} komt de zon op.`,
  family: { dad: 'papa', mom: 'mama', brother: 'je broer', sister: 'je zus', grandpa: 'opa', grandma: 'oma', uncle: 'nonkel', aunt: 'tante' },
  grownUps: 'Voor grote mensen', return: 'Terug', pin: 'Typ je pincode, of de pincode om weg te gaan.', digits: n => some(n, 'cijfer', 'cijfers'), erase: 'Wis het laatste cijfer', ok: 'OK',
  instead: 'Liever een wachtwoord', password: 'Wachtwoord', whose: 'Wiens wachtwoord?',
  tooMany: s => `Te vaak fout. Over ${s < 90 ? some(s, 'seconde', 'seconden') : some(Math.ceil(s / 60), 'minuut', 'minuten')} kan het weer.`,
  retry: 'Je kunt het nu weer proberen.', wrong: (_, left) => left ? `Dat klopt niet. Nog ${left} keer proberen.` : 'Dat lukte niet. Probeer het nog eens.',
}
export const WORDS = { en, nl }
