/** What converts videos and films, and the graphics cards of the server. */
import { useContext } from 'preact/hooks'
import { useGet } from '../../data/get'
import { msg } from '../../lib/words'
import { Icon } from '../../ui/Icon'
import { Loaded } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { Select } from '../../ui/Select'
import { Book, title } from '../settings/fields'
import { CardLoad } from './CardLoad'
import { ConvertLog } from './ConvertLog'
import { Row, Section, Setting } from '../settings/Row'

type Maker = 'nvidia' | 'intel' | 'amd' | ''
/** cards.py says what each state is. */
type State = 'works' | 'away' | 'asleep' | 'machine' | 'closed' | 'video' | 'old' | 'fails' | 'unknown'
interface Overview { chosen: string; /** null: the processor. */ now: { maker: Maker; name: string } | null; cards: { at: string; maker: Maker; name: string; state: State }[] }

const NAMES: Record<string, string> = { auto: msg`Automatic`, nvidia: 'NVIDIA', intel: 'Intel', amd: 'AMD', processor: msg`Processor` }
const GUIDE = 'https://github.com/tomfriart/untube#graphics-cards'
/** It is there and was given, and still does not work. */
const WRONG: State[] = ['closed', 'video', 'old', 'fails']

const about = (state: State, maker: Maker): string => ({
  works: msg`Supported, and ready to use.`,
  away: maker === 'nvidia' ? msg`Supported, but the container of UnTube was not given it. Start the container with --runtime=nvidia, and with NVIDIA_VISIBLE_DEVICES set to all.`
    : msg`Supported, but the container of UnTube was not given it. Add the device /dev/dri to the container, then start it again.`,
  asleep: maker === 'nvidia' ? msg`Supported, but the server has no driver of NVIDIA for it. In Unraid that is the plugin Nvidia Driver.`
    : msg`Supported, but the server has no driver running for it. In Unraid the plugin ${maker === 'amd' ? 'Radeon TOP' : 'Intel GPU TOP'} starts that.`,
  machine: msg`Supported, but the server keeps it for a virtual machine.`,
  closed: msg`Supported, but the server does not let UnTube use it. The user and group of UnTube need rights on /dev/dri.`,
  video: msg`Supported, but it was given without its part for video. Set NVIDIA_DRIVER_CAPABILITIES of the container to video,compute,utility.`,
  old: msg`Supported, but its driver is too old. UnTube needs version 530.41 or newer.`,
  fails: msg`Not supported. UnTube reached this card, but it can not make H.264 video.`,
  unknown: msg`Not supported. UnTube can use cards of NVIDIA, Intel and AMD.`,
})[state]

export function Graphics() {
  const got = useGet<Overview>('/api/admin/cards'), { values, save } = useContext(Book), chosen = String(values.value.convert_with ?? 'auto')
  return (
    <Section name="converting">
      <Loaded got={got} what={msg`The graphics cards`}>{({ cards, now }) => {
        const by = now ? now.name || msg`a graphics card` : msg`the processor`, there = ['nvidia', 'intel', 'amd'].filter(m => m === chosen || cards.some(c => c.maker === m))
        const other = chosen !== 'auto' && chosen !== 'processor' && now?.maker !== chosen
        return <>
          <Setting is="convert_with" text={msg`Videos from YouTube, films and series that a screen can not show as they are, or that somebody watches in a smaller size. UnTube converts them while they play, now with ${by}.`} {...(other && { warn: msg`${NAMES[chosen]!} can not be used now, so UnTube goes on with ${by}.` })}>
            <Select label={title('convert_with')} value={chosen} options={['auto', ...there, 'processor'].map(c => [c, NAMES[c]!] as const)} onChange={(convert_with: string) => { void save({ convert_with }).then(kept => { if (kept) void got.reload() }) }} />
          </Setting>
          {now && <Row wide title={msg`How busy it is`} text={msg`Other apps on the server, such as Plex, can use this chip too.`}><CardLoad says /></Row>}
          {cards.map(c => {
            const text = about(c.state, c.maker)
            return <Row key={c.at} title={c.name || msg`Another graphics card`} {...(WRONG.includes(c.state) ? { warn: text } : { text: c.state === 'works' ? <span class="it-works"><Icon name={MORE.check_circle} size={18} /><span>{text}</span></span> : text })} />
          })}
          {!cards.length && <Row title={msg`No graphics card found`} text={msg`UnTube can use cards of NVIDIA, Intel and AMD. Without one the processor converts, and that takes much more of it.`} />}
          <Row title={msg`Setting up a graphics card`} text={msg`What the container needs, for each kind of card.`}><a class="btn soft" href={GUIDE} target="_blank" rel="noreferrer noopener"><Icon name={MORE.open_in_new} size={20} /><span>{msg`Open the guide`}</span></a></Row>
          <ConvertLog />
        </>
      }}</Loaded>
    </Section>
  )
}
