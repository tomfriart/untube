import { useVideos } from '../../data/list'
import { Card } from '../../video/Card'

/** Shows the chosen colours on a card of the feed. For the eye only. */
export function Preview() {
  const v = useVideos({}).videos.value.find(v => !v.ghost)
  return (
    <aside class="preview" aria-hidden="true" inert>
      <h2>Preview</h2>
      {v && <ul class="cards"><Card v={{ ...v, fresh: true, watched: false, time: v.duration * .62 }} /></ul>}
      <div class="preview-acts"><span class="btn fill">Resume</span><span class="btn tonal">Later</span></div>
    </aside>
  )
}
