import { low, high } from './climbsheets'
for (const paint of [low, high]) {
  const drawn = paint()
  drawn.canvases = drawn.canvases.map((c) => {
    const { width, height, data } = c.getContext('2d').getImageData(0, 0, c.width, c.height)
    return { width, height, data: new Uint8Array(data.buffer) }
  })
  postMessage(
    drawn,
    drawn.canvases.map((c) => c.data.buffer),
  )
}
