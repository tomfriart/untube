"""What UnTube says outside its pages, in the language of whoever hears it. The pages have their own list, web/src/words/nl.ts."""
import re

import people

NL = {
    'New video from {}': 'Nieuwe video van {}',
    '{} wants to add a channel': '{} wil een kanaal toevoegen',
    '{} wants to add a video': '{} wil een video toevoegen',
    '{} wants the older videos of a channel': '{} wil de oudere video’s van een kanaal',
    '{} asks you to watch along': '{} vraagt je om mee te kijken',
    'One of your children asks for more time': 'Een van je kinderen vraagt meer tijd',
    'One of your children would like to see the end of a film': 'Een van je kinderen wil graag het einde van een film zien',
    'One of your children would like to see something': 'Een van je kinderen wil graag iets zien',
    '15 minutes': '15 minuten',
    '30 minutes': '30 minuten',
    'To the end': 'Tot het einde',
    'No': 'Nee',
    'New videos wait until you have looked at them': 'Nieuwe video’s wachten tot jij ernaar gekeken hebt',
    'Download failed': 'Download mislukt',
    '{} gave up after {} attempts: {}': '{} is opgegeven na {} pogingen: {}',
    'Channel check failing': 'Controle van een kanaal mislukt',
    'Channel paused': 'Kanaal gepauzeerd',
    '{} was paused after {} failed checks: {}': '{} is gepauzeerd na {} mislukte controles: {}',
    'Low disk space': 'Weinig schijfruimte',
    'Only {} GB free on the downloads volume (minimum {} GB). Downloads are paused until space is available.': 'Nog maar {} GB vrij op de schijf met de downloads (minstens {} GB nodig). Downloads zijn gepauzeerd tot er weer ruimte is.',
    'UnTube test': 'Test van UnTube',
    'UnTube test notification': 'Testmelding van UnTube',
    'Test notification': 'Testmelding',
}
_FITS = [(re.compile('(.+?)'.join(map(re.escape, k.split('{}'))), re.S), v) for k, v in NL.items() if '{}' in k]


def say(language, text):
    """A text as UnTube has it, in English with everything in it, in that language."""
    if language != 'nl':
        return text
    if text in NL:
        return NL[text]
    return next((v.format(*found.groups()) for fits, v in _FITS if (found := fits.fullmatch(text))), text)


def of(conn, person):
    """The language somebody chose, or the one of the device that opened UnTube last."""
    s = people.settings(conn, person)
    return s['language'] if s['language'] != 'auto' else s.get('spoken', 'en')


def heard(conn, person, languages):
    """A device says which languages it likes, the best first. Kept for messages, and only written when it is another one."""
    spoken = next((two for l in languages if (two := l[:2].lower()) in ('nl', 'en')), 'en')
    s = people.settings(conn, person)
    if s.get('spoken', 'en') != spoken:
        people.save_settings(conn, person, {**s, 'spoken': spoken}, server=False)
