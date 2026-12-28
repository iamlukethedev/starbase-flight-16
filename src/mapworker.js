import { paintMaps } from './paintmaps'
onmessage = ({ data: half }) => {
  const maps = paintMaps(half)
  postMessage(
    maps,
    maps.map((m) => m.data.buffer),
  )
}
