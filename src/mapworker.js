import { paintMaps } from './paintmaps'
const maps = paintMaps()
postMessage(
  maps,
  maps.map((m) => m.data.buffer),
)
