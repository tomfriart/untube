import { msg } from './words'

/** Cuts a photo to a square on this device: the server gets a small one, without the place where it was taken. */
const SIZE = 512

/** The biggest square in the middle. */
export const middle = (width: number, height: number) => {
  const side = Math.min(width, height)
  return { x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), side }
}

/** A picture as it is, at most so wide. */
export const fitted = (file: Blob, most: number) => drawn(file, (w, h) => { const by = Math.min(1, most / w); return { x: 0, y: 0, w, h, width: Math.round(w * by), height: Math.round(h * by) } })

export const square = (file: Blob) => drawn(file, (w, h) => { const { x, y, side } = middle(w, h); return { x, y, w: side, h: side, width: SIZE, height: SIZE } })

async function drawn(file: Blob, part: (w: number, h: number) => { x: number; y: number; w: number; h: number; width: number; height: number }): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const { x, y, w, h, width, height } = part(img.naturalWidth, img.naturalHeight), canvas = document.createElement('canvas'), draw = canvas.getContext('2d')!
    canvas.width = width
    canvas.height = height
    draw.fillStyle = '#fff' // behind a picture one can see through
    draw.fillRect(0, 0, width, height)
    draw.drawImage(img, x, y, w, h, 0, 0, width, height)
    const made = await new Promise<Blob | null>(done => { canvas.toBlob(done, 'image/jpeg', .9) })
    if (!made) throw new Error('empty')
    return made
  } catch { throw new Error(msg`This device cannot read this picture. Choose another one.`) } finally { URL.revokeObjectURL(url) }
}
