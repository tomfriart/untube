/** What the made-up clips say. They have no words of their own, so these fit every one of them. */
const LINES = {
  en: ['This clip was drawn for the demo of UnTube.', 'There is nobody talking in it, so we do.', 'UnTube shows the subtitles that come with a video.', 'You choose how large they are, and how they look.', 'They move out of the way when the buttons appear.',
    'In a film they can be too early or too late.', 'Then you move them by hand, and UnTube remembers it.', 'Try the arrow keys: ten seconds back, or on.', 'Point at the timeline to see what comes.', 'And with F it fills the whole screen.'],
  nl: ['Dit filmpje is getekend voor de demo van UnTube.', 'Er praat niemand in, dus doen wij het maar.', 'UnTube toont de ondertitels die bij een video horen.', 'Jij kiest hoe groot ze zijn, en hoe ze eruitzien.', 'Ze gaan opzij als de knoppen verschijnen.',
    'Bij een film komen ze soms te vroeg of te laat.', 'Dan schuif je ze met de hand, en UnTube onthoudt het.', 'Probeer de pijltjes: tien seconden terug, of verder.', 'Wijs de tijdlijn aan om te zien wat er komt.', 'En met F vult hij het hele scherm.'],
}
const at = (s: number) => `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.000`
/** As long as the longest clip. */
export const subtitles = (lang: keyof typeof LINES, seconds = 276) => `WEBVTT\n\n${Array.from({ length: Math.floor(seconds / 7) }, (_, i) => `${at(i * 7 + 1)} --> ${at(i * 7 + 6)}\n${LINES[lang][i % LINES[lang].length]!}\n`).join('\n')}`
