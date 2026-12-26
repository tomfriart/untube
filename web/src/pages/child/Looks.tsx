/** The two looks of the child's UnTube, as small drawings in their own colours. */
import { radioKeys } from '../../ui/radio'
import type { Child } from './Child'
import { msg } from '../../lib/words'

const LOOKS = [['younger', msg`Younger`, msg`Pictures, no reading`], ['older', msg`Older`, msg`More at once, search`]] as const
const Eyes = ({ x, y }: { x: number; y: number }) => <><circle cx={x - 5} cy={y} r="4.500" fill="#fff" /><circle cx={x + 5} cy={y} r="4.500" fill="#fff" /><circle cx={x - 4.5} cy={y} r="2" fill="#0e2350" /><circle cx={x + 5.5} cy={y} r="2" fill="#0e2350" /></>
const Young = () => (
  <svg viewBox="0 0 150 104" aria-hidden="true"><path fill="#8edcff" d="M0 0h150v104H0z" /><circle cx="36" cy="18" r="9" fill="#ffcb2e" /><rect x="40" y="20" width="70" height="44" rx="10" fill="#ff9d42" /><path d="M69 33v18l15-9z" fill="#fff" /><path d="M0 78Q50 60 96 74T150 72V104H0Z" fill="#5bd68b" />
    {([[38, '#ff8ccb'], [75, '#35d6c7'], [112, '#5b9dff']] as const).map(([x, c]) => <g key={x}><rect x={x - 11} y="75" width="22" height="22" rx="8" fill={c} /><Eyes x={x} y={75} /></g>)}</svg>
)
const Old = () => (
  <svg viewBox="0 0 150 104" aria-hidden="true"><path fill="#17184a" d="M0 0h150v104H0z" /><rect x="14" y="10" width="122" height="13" rx="6.500" fill="#2c2f78" />{([[14, 30, '#ff9d42'], [78, 30, '#b394ff'], [14, 67, '#5b9dff'], [78, 67, '#35d6c7']] as const).map(([x, y, c]) => <rect key={c} x={x} y={y} width="58" height="31" rx="8" fill={c} />)}</svg>
)

export function Looks({ look, onChange }: { look: Child['look']; onChange: (look: Child['look']) => void }) {
  const radio = radioKeys(LOOKS.map(l => l[0]), look, onChange)
  return <div class="two-looks" role="radiogroup" aria-label={msg`Look`}>{LOOKS.map(([l, name, text], i) => <button key={l} {...radio(l, i)}>{l === 'younger' ? <Young /> : <Old />}<strong>{name}</strong><span class="mut">{text}</span></button>)}</div>
}
