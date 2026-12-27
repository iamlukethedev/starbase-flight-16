// The converted files of public/people: a length, a JSON header, then the arrays.
export async function binary(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  const buf = await response.arrayBuffer()
  const size = new DataView(buf).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size)))
  const types = { Int16Array, Int8Array, Uint16Array, Uint8Array, Float32Array }
  for (const [name, type, at, length] of head.arrays) head[name] = new types[type](buf, 4 + size + at, length)
  return head
}
