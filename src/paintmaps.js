import { flatsMaps, glintMap, halved } from './flats'
// The painted ground of the broadcast shots, as bare pixels: the same work in the worker or out of it.
// On phones all of it comes out at half the size.
export function paintMaps(half) {
  const { sheets, far } = flatsMaps(half),
    fit = half ? halved : (image) => image
  return [sheets.image, fit(far.image), fit(glintMap().image)]
}
