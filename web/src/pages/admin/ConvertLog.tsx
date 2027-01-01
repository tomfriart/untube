/** What is converted at this moment and was just before, in the words of the log (convertlog.py). */
import { useGet } from '../../data/get'
import { msg } from '../../lib/words'
import { LogList } from '../settings/Log'
import { Row } from '../settings/Row'

interface Line { i: number; at: string; text: string; bad: boolean; /** ffmpeg can say the same of a file many times. */ times: number }
const EVERY = 2000

export function ConvertLog() {
  const lines = useGet<Line[]>('/api/now/converting', { every: EVERY }).data.value
  return (
    <Row wide title={msg`Log of converting`} text={msg`What is converted now and was just before. What went wrong is red.`}>
      {lines && (lines.length ? <LogList small label={msg`Log of converting`} lines={lines.map(l => ({ key: l.i, time: l.at, text: l.times > 1 ? `${l.text} (${l.times}×)` : l.text, tone: l.bad ? 'bad' : '' }))} /> : <p class="mut use-none">{msg`Nothing was converted yet.`}</p>)}
    </Row>
  )
}
