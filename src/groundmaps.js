import * as T from 'three'
import { filtered } from './flats'
import { later } from './later'
import { lean } from './lean'
import { paintMaps } from './paintmaps'
// Painting the maps of the ground takes about half a second and nothing shows them for eighteen, so a
// worker paints them while the game loads and they go to the card a piece at a time in idle moments.
// Returns what a shot calls when it is about to look at them: whatever is missing is made at once.
export function groundMaps(uniforms, renderer) {
  const blank = (t) => ((t.needsUpdate = true), { value: t })
  uniforms.flats = blank(new T.DataArrayTexture(new Uint8Array(32), 1, 1, 8))
  uniforms.farMap = blank(new T.DataTexture(new Uint8Array(4), 1, 1))
  uniforms.sketch = blank(new T.DataTexture(new Uint8Array(4), 1, 1))
  let worker, maps, ready
  let sent = 0
  const wrap = ([sheets, far, glint]) => [
    filtered(new T.DataArrayTexture(sheets.data, sheets.width, sheets.height, sheets.depth)),
    filtered(new T.DataTexture(far.data, far.width, far.height)),
    filtered(new T.DataTexture(glint.data, glint.width, glint.height)),
  ]
  function show() {
    if (ready) return
    ready = true
    worker?.terminate()
    maps ??= wrap(paintMaps(lean))
    const [sheets, far, glint] = maps
    if (sent < sheets.image.depth) {
      // Not all of it has gone up yet: send the lot.
      sheets.clearLayerUpdates()
      sheets.needsUpdate = true
    } else if (lean) sheets.image.data = null
    for (const name of ['flats', 'farMap', 'sketch']) uniforms[name].value.dispose()
    uniforms.flats.value = sheets
    uniforms.farMap.value = far
    uniforms.sketch.value = glint
  }
  // Without a worker that can paint (older Safari), it is done during loading as it always was.
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') show()
  else {
    worker = new Worker(new URL('./mapworker.js', import.meta.url), { type: 'module' })
    worker.postMessage(lean)
    worker.onerror = () => later(show)
    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (ready) return
      maps = wrap(data)
      const [sheets, far, glint] = maps
      for (let i = 0; i < sheets.image.depth; i++)
        later(() => {
          if (ready) return
          sheets.addLayerUpdate(i)
          sheets.needsUpdate = true
          renderer.initTexture(sheets)
          sent++
        })
      later(() => ready || renderer.initTexture(far))
      later(() => ready || renderer.initTexture(glint))
      later(show)
    }
  }
  return show
}
