import { useRef, useState } from 'preact/hooks'
import { me } from '../../data/me'
import { copy } from '../../lib/copy'
import { Button } from '../../ui/Button'
import { MORE } from '../../ui/more'
import { Row } from '../settings/Row'

/** How an admin gets in again: whoever can get at the server can always make a new password. */
export function Forgot({ others }: { /** Whether there is another admin. */ others: boolean }) {
  const [copied, setCopied] = useState<boolean>(), at = useRef<HTMLDivElement>(null), name = me.value?.name ?? ''
  // Without a name it says who the admins are. A name with $ or a quote in it would mean something else there.
  const line = `python console.py password${/^[\p{L}\p{N} .,'-]+$/u.test(name) ? ` "${name}"` : ''}`
  return (
    <Row wide title="If you forget your password" text={`${others ? 'Another admin can give you a new one, and so can the server.' : 'Nobody else here can give you a new one, but the server can.'} Open the console of the UnTube container (on Unraid: click UnTube, then Console) and type this line. It shows a new password. This also stands in the README.`}>
      <div class="topic" ref={at}>{line}</div>
      <div class="opt-acts"><Button icon={copied ? 'check' : MORE.copy} onClick={() => { void copy(line, at.current!).then(setCopied) }}>{copied ? 'Copied' : 'Copy'}</Button></div>
      {copied === false && <p class="bad" role="alert">This browser does not let UnTube copy. Select the line above.</p>}
    </Row>
  )
}
