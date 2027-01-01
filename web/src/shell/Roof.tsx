import { useLayoutEffect, useRef } from 'preact/hooks'
import { cover, roof, sheets } from '../lib/roof'
import { ios } from '../lib/screen'
import { painted } from '../theme/theme'

/** Names the colour that iOS paints behind the clock, for as long as this screen is there. `of`: a colour of one's own, for a screen that lies over the rest. `sheet`: on an iPad that one begins below the clock. */
export const Roof = ({ of = roof.value, sheet }: { of?: string | undefined; sheet?: boolean }) => ios && !(sheet && sheets) ? <Named of={of} look={painted.value} /> : null
function Named({ of, look }: { of: string; look: unknown }) {
  const mine = useRef<ReturnType<typeof cover> | null>(null)
  useLayoutEffect(() => { if (mine.current) mine.current.turn(of); else mine.current = cover(of) }, [of, look])
  useLayoutEffect(() => () => mine.current!.leave(), [])
  return null
}
