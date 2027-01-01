import { useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import type { Tag } from '../../data/types'
import { api } from '../../lib/api'
import { count } from '../../lib/format'
import { phone } from '../../lib/screen'
import { useAct } from '../../ui/act'
import { Button, IconButton } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { confirm } from '../../ui/Confirm'
import { Dialog } from '../../ui/Dialog'
import { Loaded } from '../../ui/Loaded'
import { Menu, type MenuItem } from '../../ui/Menu'
import { MORE } from '../../ui/more'
import { Select } from '../../ui/Select'
import { Switch } from '../../ui/Switch'
import { Section } from './Row'
import { msg } from '../../lib/words'

interface Rule { id: number; name: string; pattern: string; match_type: 'contains' | 'regex'; field: 'title' | 'description' | 'both'; action: 'tag' | 'reject' | 'keep'; tag_id: number | null; enabled: number | boolean }
type Draft = Omit<Rule, 'id' | 'enabled'>
const FIELDS = [['title', msg`Title`], ['description', msg`Description`], ['both', msg`Title or description`]] as const
const ACTIONS = [['tag', msg`Add a tag`], ['reject', msg`Move to Rejected`], ['keep', msg`Never reject it by a rule`]] as const
const EMPTY: Draft = { name: '', pattern: '', match_type: 'contains', field: 'title', action: 'tag', tag_id: null }

function say(r: Draft, tags: Tag[]): string {
  const tag = tags.find(t => t.id === r.tag_id)?.name
  return msg`When the ${r.field === 'both' ? msg`title or description` : r.field === 'title' ? msg`title` : msg`description`} ${r.match_type === 'regex' ? msg`matches the pattern` : msg`contains`} "${r.pattern}": ${r.action === 'reject' ? msg`move to Rejected` : r.action === 'keep' ? msg`never reject it by a rule` : tag ? msg`add the tag ${tag}` : msg`add a tag that no longer exists`}`
}
/** Only a hint: the server reads patterns a little differently. */
const broken = (r: Draft) => { if (r.match_type !== 'regex' || !r.pattern) return false; try { return !new RegExp(r.pattern) } catch { return true } }

function Edit({ rule, tags, onClose, act }: { rule: Rule | null; tags: Tag[]; onClose: () => void; act: ReturnType<typeof useAct>['act'] }) {
  const [d, setD] = useState<Draft>(rule ? { name: rule.name ?? '', pattern: rule.pattern, match_type: rule.match_type, field: rule.field, action: rule.action, tag_id: rule.tag_id } : EMPTY), [busy, setBusy] = useState(false)
  const set = (patch: Partial<Draft>) => setD(x => ({ ...x, ...patch })), ready = !!d.pattern.trim() && (d.action !== 'tag' || tags.some(t => t.id === d.tag_id))
  const save = async (e: Event) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    const json = { ...d, name: d.name.trim(), pattern: d.pattern.trim(), tag_id: d.action === 'tag' ? d.tag_id : null }
    if (await act('edit', msg`Not saved`, () => api(rule ? `/api/rules/${rule.id}` : '/api/rules', { method: rule ? 'PUT' : 'POST', json }))) onClose()
    else setBusy(false)
  }
  return (
    <Dialog open title={rule ? msg`Edit rule` : msg`New rule`} onClose={onClose}>
      <form class="stack" onSubmit={save}>
        <div class="pair"><span class="lbl">{msg`Where`}</span><Select label={msg`Where`} value={d.field} options={FIELDS} onChange={field => set({ field })} /></div>
        <div class="pair"><span class="lbl">{msg`How`}</span><ButtonGroup label={msg`How`} value={d.match_type} options={[['contains', msg`Contains`], ['regex', msg`Pattern`]]} onChange={match_type => set({ match_type })} /></div>
        <label class="stack"><span class="lbl">{msg`Text to look for`}</span><input class="field" data-first value={d.pattern} autocomplete="off" spellcheck={false} onInput={e => set({ pattern: e.currentTarget.value })} /></label>
        {broken(d) && <p class="bad">{msg`This is not a complete pattern, so it would find nothing.`}</p>}
        <div class="pair"><span class="lbl">{msg`Then`}</span><Select label={msg`Then`} value={d.action} options={ACTIONS} onChange={action => set({ action })} /></div>
        {d.action === 'tag' && (tags.length ? <div class="pair"><span class="lbl">{msg`Tag`}</span><Select label={msg`Tag`} value={String(d.tag_id ?? '')} options={tags.map(t => [String(t.id), t.name] as const)} onChange={v => set({ tag_id: Number(v) || null })} /></div> : <p class="mut">{msg`Make a tag first, on the page Tags.`}</p>)}
        <label class="stack"><span class="lbl">{msg`Name (optional)`}</span><input class="field" value={d.name} maxLength={100} autocomplete="off" onInput={e => set({ name: e.currentTarget.value })} /></label>
        <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" type="submit" busy={busy} disabled={!ready}>{rule ? msg`Save` : msg`Create`}</Button></div>
      </form>
    </Dialog>
  )
}

export function Rules() {
  const got = useGet<Rule[]>('/api/rules'), tags = useGet<Tag[]>('/api/tags').data.value ?? [], { act, busy } = useAct(got.reload), [editing, setEditing] = useState<Rule | 'new' | null>(null)
  const remove = async (r: Rule, name: string) => { if (await confirm({ title: msg`Delete this rule?`, text: msg`${name}\nWhat it did to videos stays.`, action: msg`Delete`, danger: true })) void act(`delete ${r.id}`, msg`Not deleted`, () => api(`/api/rules/${r.id}`, { method: 'DELETE' }), msg`Rule deleted`) }
  const apply = async () => {
    if (await confirm({ icon: MORE.playlist_add_check, title: msg`Apply the rules to all videos?`, text: msg`New videos already go through them. This also tags, or moves to Rejected, the videos you have.`, action: msg`Apply` }))
      void act('apply', msg`Not applied`, () => api<{ affected: number }>('/api/rules/apply', { method: 'POST' }), r => msg`Rules applied, ${count(r.affected, msg`video`, msg`videos`)} moved to Rejected`)
  }
  return (
    <div class="two"><div class="two-main">
      <Section name="rule_list" acts={<>{!!got.data.value?.length && <Button icon={MORE.playlist_add_check} busy={busy('apply')} onClick={() => { void apply() }}>{phone.value ? msg`Apply now` : msg`Apply to all videos`}</Button>}<Button icon="add" onClick={() => setEditing('new')}>{msg`New rule`}</Button></>}>
        <Loaded got={got} what={msg`Your rules`}>{rules => !rules.length ? <div class="opt"><p class="opt-text mut">{msg`No rules yet. A rule tags or rejects new videos by the words in their title or description.`}</p></div> : rules.map(r => {
          const words = say(r, tags), name = r.name || words, edit = () => setEditing(r), drop = () => { void remove(r, name) }
          const both: MenuItem[] = [{ label: msg`Edit`, icon: 'edit', onSelect: edit }, { label: msg`Delete`, icon: 'delete', danger: true, onSelect: drop }]
          return (
            <div class="opt led" key={r.id}><div class="opt-text"><strong>{name}</strong>{r.name && <p class="mut">{words}</p>}</div>
              <div class="opt-acts">{phone.value ? <Menu label={msg`Options for ${name}`} items={both} trigger={t => <IconButton {...t} icon="more_vert" label={msg`Options for ${name}`} />} />
                : <><IconButton icon="edit" label={msg`Edit ${name}`} onClick={edit} /><IconButton icon="delete" label={msg`Delete ${name}`} onClick={drop} /></>}
                <Switch label={name} checked={!!r.enabled} onChange={enabled => { void act(`switch ${r.id}`, msg`Not saved`, () => api(`/api/rules/${r.id}`, { method: 'PUT', json: { enabled } })) }} /></div></div>)
        })}</Loaded>
      </Section>
      {editing && <Edit rule={editing === 'new' ? null : editing} tags={tags} act={act} onClose={() => setEditing(null)} />}
    </div></div>
  )
}
