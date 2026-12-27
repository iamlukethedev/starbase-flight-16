import { flatsMaps, glintMap } from './flats'
// The painted ground of the broadcast shots, as bare pixels: the same work in the worker or out of it.
export function paintMaps() {
  const { sheets, far } = flatsMaps()
  return [sheets, far, glintMap()].map((t) => t.image)
}
