import { useLayoutEffect, useRef } from 'preact/hooks'
import { cover, roof } from '../lib/roof'
import { ios } from '../lib/screen'
import { painted } from '../theme/theme'

/** Names the colour that iOS paints behind the clock, for as long as this screen is there. `of`: a colour of one's own, for a screen that lies over the rest. */
export const Roof = ({ of = roof.value }: { of?: string | undefined }) => ios ? <Named of={of} look={painted.value} /> : null
function Named({ of, look }: { of: string; look: unknown }) {
  const mine = useRef<ReturnType<typeof cover> | null>(null)
  useLayoutEffect(() => { if (mine.current) mine.current.turn(of); else mine.current = cover(of) }, [of, look])
  useLayoutEffect(() => () => mine.current!.leave(), [])
  return null
}
