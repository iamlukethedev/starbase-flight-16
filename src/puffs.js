import * as T from 'three'

// A tiling volume of packed spheres for the broadcast's steam: each voxel holds the height of
// the tallest ball over it, so round lobes meet in sharp creases.
const SIZE = 64,
  CELLS = 4
export function puffNoise() {
  let seed = 7
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const points = Array.from({ length: CELLS ** 3 }, (_, i) => [
    (i % CELLS) + 0.1 + 0.8 * random(),
    (Math.floor(i / CELLS) % CELLS) + 0.1 + 0.8 * random(),
    Math.floor(i / CELLS ** 2) + 0.1 + 0.8 * random(),
    (0.66 + 0.3 * random()) ** 2,
  ])
  const data = new Uint8Array(SIZE ** 3)
  const span = SIZE / CELLS
  // Each ball is splatted into the voxels it covers, wrapping at the edges.
  for (const [x, y, z, r2] of points) {
    const r = Math.sqrt(r2) * span
    const [cx, cy, cz] = [x * span, y * span, z * span]
    for (let k = Math.ceil(cz - r); k <= cz + r; k++)
      for (let j = Math.ceil(cy - r); j <= cy + r; j++) {
        const rest = 1 - ((j - cy) ** 2 + (k - cz) ** 2) / (r2 * span * span)
        if (rest <= 0) continue
        const row = (((k + SIZE) % SIZE) * SIZE + ((j + SIZE) % SIZE)) * SIZE
        for (let i = Math.ceil(cx - r); i <= cx + r; i++) {
          const h = rest - (i - cx) ** 2 / (r2 * span * span)
          if (h <= 0) continue
          const at = row + ((i + SIZE) % SIZE),
            v = Math.sqrt(h) * 255
          if (v > data[at]) data[at] = v
        }
      }
  }
  const texture = new T.Data3DTexture(data, SIZE, SIZE, SIZE)
  texture.format = T.RedFormat
  texture.wrapS = texture.wrapT = texture.wrapR = T.RepeatWrapping
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}
// Zero on average, so displacing a surface by it keeps the outline where it was.
export const puffGlsl = `
 uniform sampler3D puffs;
 float puff(vec3 p){return texture(puffs,p).r-.73;}
`
