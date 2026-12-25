import { Figure, type Mood } from './Figure'
import { ofChannel, type KidsChannel } from './state'
import { Drawing } from './subjects'

/** Who makes the videos: a channel with its own picture, or one that a grown-up made, with a drawing on it. */
export const Maker = ({ of: c, mood = 'awake' }: { of: KidsChannel; mood?: Mood }) => <Figure look={ofChannel(c.id)} picture={c.picture} on={!c.picture && c.drawing && <Drawing of={c.drawing} />} mood={mood} />
