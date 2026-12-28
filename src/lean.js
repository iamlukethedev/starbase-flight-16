import * as T from 'three'
// Phones close a page that takes much more than a gigabyte, so there pictures are kept smaller and the
// originals are let go as soon as the graphics card has its own copy. Computers keep everything.
export const lean = globalThis.matchMedia?.('(pointer:coarse)').matches ?? false
const LARGEST = 1280

function release(texture) {
  // An array goes up a layer at a time and is let go by whoever sends it.
  if (texture.userData.keep || texture.isDataArrayTexture) return
  const image = texture.image
  if (image instanceof HTMLCanvasElement) image.width = image.height = 0
  // Its size stays, for the copies of a texture that share the one on the card.
  else if (image instanceof HTMLImageElement)
    texture.source.data = { width: image.naturalWidth, height: image.naturalHeight }
  else if (image instanceof ImageBitmap) {
    texture.source.data = { width: image.width, height: image.height }
    image.close()
  } else if (image?.data?.byteLength > 65536) image.data = null
}
export function slim(renderer) {
  if (!lean) return
  // The renderer scales whatever is larger down to this on its way to the card.
  renderer.capabilities.maxTextureSize = Math.min(LARGEST, renderer.capabilities.maxTextureSize)
  // It calls this after every upload; the constructor's own `null` must not hide it.
  Object.defineProperty(T.Texture.prototype, 'onUpdate', { get: () => release, set() {} })
}
