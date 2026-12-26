import { msg } from './words'

/** Cuts a photo to a square on this device: the server gets a small one, without the place where it was taken. */
const SIZE = 512

/** The biggest square in the middle. */
export const middle = (width: number, height: number) => {
  const side = Math.min(width, height)
  return { x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), side }
}

export async function square(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const { x, y, side } = middle(img.naturalWidth, img.naturalHeight), canvas = document.createElement('canvas'), draw = canvas.getContext('2d')!
    canvas.width = canvas.height = SIZE
    draw.fillStyle = '#fff' // behind a picture one can see through
    draw.fillRect(0, 0, SIZE, SIZE)
    draw.drawImage(img, x, y, side, side, 0, 0, SIZE, SIZE)
    const made = await new Promise<Blob | null>(done => { canvas.toBlob(done, 'image/jpeg', .9) })
    if (!made) throw new Error('empty')
    return made
  } catch { throw new Error(msg`This device cannot read this picture. Choose another one.`) } finally { URL.revokeObjectURL(url) }
}
