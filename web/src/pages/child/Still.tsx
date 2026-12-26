import './child.css'

/** The picture of a video; one that is missing leaves its frame empty. */
export const Still = ({ src }: { src: string }) => <span class="pic still-pic"><img src={src} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} /></span>
