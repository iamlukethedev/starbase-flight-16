import * as T from 'three'
import { box, cyl, bar, group, batch } from './models'
// The closing shots look at the tower for a long time, so it gets open-truss arms,
// the winch house at its head and patched cladding lower down.
export function finaleTower(base, m) {
  const g = group(base)
  const head = group(g, 0, 0, 0)
  const panel = m.paint.clone()
  panel.color.set(0x5c5f60)
  panel.metalness = 0.15
  box(head, panel, -7.4, 144.6, 0, 9.4, 9.6, 11)
  for (let i = 0; i < 12; i++) {
    box(head, m.slate, -12.15, 144.6, -5.2 + i * 0.94, 0.12, 9.4, 0.16)
    if (i < 10) for (const z of [-5.55, 5.55]) box(head, m.slate, -11.7 + i * 0.94, 144.6, z, 0.16, 9.4, 0.12)
  }
  batch(head)
  // Handrail and masts stand on the tower's own square roof.
  const roof = group(g, 0, 149.8, 0)
  roof.rotation.y = Math.PI / 4
  for (let i = 0; i <= 14; i++)
    for (const q of [-6.9, 6.9]) {
      box(roof, m.slate, i - 7, 0.9, q, 0.13, 1.9, 0.13)
      box(roof, m.slate, q, 0.9, i - 7, 0.13, 1.9, 0.13)
    }
  for (const y of [0.9, 1.8])
    for (const q of [-6.9, 6.9]) {
      box(roof, m.slate, 0, y, q, 14, 0.1, 0.1)
      box(roof, m.slate, q, y, 0, 0.1, 0.1, 14)
    }
  for (const [x, z] of [
    [-5, -6],
    [-1, 6],
    [6, -2],
  ])
    cyl(roof, m.slate, x, 1.6, z, 0.13, 3.4, 0.13, 12)
  batch(roof)
  // Hoist lines and block under the winch house.
  for (const z of [-1.4, 1.4]) cyl(head, m.dark, -10.4, 134.8, z, 0.09, 11, 0.09, 12)
  box(head, m.dark, -10.4, 129, 0, 2.2, 3, 3)
  batch(head)
  // Cladding: pale sheets, no two alike, up to the lower arm.
  const skin = group(g)
  skin.rotation.y = Math.PI / 4
  const sheets = [0x7d7a72, 0x74726b, 0x86827a, 0x6d6c69, 0x79746b].map((c) => {
    const s = m.paint.clone()
    s.color.set(c)
    s.metalness = 0.12
    s.roughness = 0.72
    return s
  })
  for (let face = 0; face < 4; face++) {
    const f = group(skin)
    f.rotation.y = (face * Math.PI) / 2
    for (let r = 0; r < 15; r++)
      for (let c = 0; c < 3; c++) {
        const pick = (r * 7 + c * 5 + face * 3) % 11
        if (r > 11 && pick % 3 === 0) continue
        box(f, sheets[pick % 5], -4.1 + c * 4.1, 11 + r * 5.2, 6.9, 4.02, 5.12, 0.16)
      }
    // Bright guide rails run the full height on every corner.
    box(f, sheets[2], -6.7, 78, 6.7, 0.9, 136, 0.9)
    batch(f)
  }
  const carriage = group(g, -9, 0, 0)
  for (const s of [-1, 1]) {
    const a = group(carriage, 0, 0, s * 5.7)
    const z = 0
    for (const w of [-0.9, 0.9]) {
      bar(a, m.dark, 0, 0, w, -30, 0, w, 0.7, 0.8)
      bar(a, m.dark, 0, -1.7, w, -30, -1.7, w, 0.45)
      bar(a, m.dark, -0.4, 0, w, -0.4, -18.4, w, 0.9)
      bar(a, m.dark, -0.4, -18, w, -11.5, -1.5, w, 0.95)
      bar(a, m.dark, -5, -1, w, -0.4, -9, w, 0.55)
      bar(a, m.dark, -5, -1, w, -3.6, -13.4, w, 0.5)
      // The tip frame hangs below the deck and carries the landing rail.
      bar(a, m.dark, -30, 0, w, -26.6, -7.6, w, 0.6)
      bar(a, m.dark, -26.6, -7.6, w, -18.4, -3.6, w, 0.6)
      bar(a, m.dark, -18.4, -3.6, w, -18.4, 0, w, 0.5)
      bar(a, m.dark, -26.6, -7.6, w, -24, 0, w, 0.5)
      bar(a, m.dark, -22.4, -5.6, w, -24, 0, w, 0.42)
      for (let i = 0; i < 15; i++)
        bar(a, m.dark, -i * 2, i % 2 ? 0 : -1.7, w, -i * 2 - 2, i % 2 ? -1.7 : 0, w, 0.26)
    }
    box(a, m.dark, -15, 0.4, z, 30, 0.16, 2.5)
    for (let i = 0; i <= 20; i++) box(a, m.dark, -i * 1.5, 1.1, s * 1.2, 0.09, 1.4, 0.09)
    for (const y of [1.1, 1.8]) box(a, m.dark, -15, y, s * 1.2, 30, 0.08, 0.08)
    for (let i = 0; i < 6; i++) box(a, m.dark, -2.6 - i * 4.3, 1, -s * 0.5, 1 + (i % 3) * 0.5, 1.2, 0.8)
    batch(a)
  }
  for (const y of [0, -17.8]) box(carriage, m.dark, 0.2, y, 0, 1.6, 1.5, 15)
  batch(carriage)
  return {
    group: g,
    skin,
    arms: carriage,
  }
}
// Tall assembly halls up the road, softened by three kilometres of haze.
export function distantHalls(root) {
  const g = group(root)
  const tone = (c) => new T.MeshBasicMaterial({ color: c, fog: false })
  const front = tone(0x4d5b68),
    seam = tone(0x3c4854),
    low = tone(0x5b6771)
  box(g, front, 36, 52, 2840, 196, 104, 60)
  for (const x of [-20, 28, 84]) box(g, seam, x, 50, 2808, 5, 96, 4)
  box(g, front, -112, 42, 2840, 46, 84, 50)
  box(g, low, 210, 12, 2820, 150, 24, 50)
  box(g, low, -230, 10, 2800, 170, 20, 40)
  g.traverse((o) => (o.castShadow = o.receiveShadow = false))
  return g
}
// The tank farm behind the pad, laid out from the drone's picture.
export function tankFarm(root, m) {
  const g = group(root)
  const pale = m.cement.clone()
  pale.color.set(0xb7afa2)
  const cream = m.white.clone()
  cream.color.set(0xd9d6cc)
  const rust = m.iron.clone()
  rust.color.set(0x7a5c46)
  const berm = (x, z, X, Z, h, mat, w = 1.6) => {
    const o = box(g, mat, (x + X) / 2, h / 2, (z + Z) / 2, Math.hypot(X - x, Z - z), h, w)
    o.rotation.y = -Math.atan2(Z - z, X - x)
    return o
  }
  berm(-189, -43, -128, -176, 9, m.slate, 5)
  berm(-128, -176, -98, -234, 6, pale, 3)
  berm(-101, -47, -74, -60, 6, pale, 12)
  // Tall storage in pairs, and one squat pair by the pipe racks.
  for (const [x, z, h, r] of [
    [-83, -131, 21, 2.5],
    [-80, -138.5, 20.6, 2.5],
    [-72, -147, 14.5, 2.1],
    [-69, -154, 14.4, 2.1],
    [-95, -62, 8, 1.6],
    [-92, -67, 8, 1.8],
  ]) {
    cyl(g, cream, x, h / 2, z, r, h)
    cyl(g, cream, x, h + r * 0.2, z, r, r * 0.4, r * 0.55)
    box(g, m.slate, x + r, h / 2, z, 0.2, h, 0.6)
  }
  // Pipe racks and vaporisers.
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 5; j++) {
      const x = -128 + j * 6.4 + i * 1.5,
        z = -60 - i * 6
      box(g, m.dark, x, 2.8, z, 0.7, 5.6, 0.7)
      box(g, m.dark, x + 2, 4.2 + (j % 2), z, 6, 0.6, 0.8)
      box(g, m.slate, x, 5.5, z - 2.6, 1.2, 1.2, 5)
      if ((i + j) % 3 === 0) box(g, m.slate, x + 1, 6.6, z, 2, 2, 2)
    }
  for (let i = 0; i < 9; i++)
    bar(g, rust, -92 + i * 5.4, 1.6, -72 - i * 1.6, -98 + i * 5.4, 1.6, -112 - i * 1.6, 0.8)
  for (let i = 0; i < 8; i++)
    bar(g, rust, -44 + i * 5, 1.4, -98 - i * 1.6, -54 + i * 5, 1.4, -134 - i * 1.6, 0.8)
  for (const [x, z, X, Z, r] of [
    [-66, -98, -76, -122, 2.3],
    [-57, -96, -52, -84, 1.7],
    [-52, -96, -47, -84, 1.7],
    [-28, -104, -36, -126, 2],
    [-22, -106, -30, -128, 2],
  ])
    bar(g, cream, x, 2.6, z, X, 2.6, Z, r, r, true)
  box(g, m.dark, -118, 3.6, -118, 14, 7.2, 12)
  box(g, m.dark, -108, 5, -122, 5, 10, 5)
  box(g, pale, -86, 3.4, -119, 22, 6.8, 8)
  box(g, m.slate, -88, 5, -160, 16, 10, 26)
  box(g, pale, -146, 2.8, -86, 9, 5.6, 14)
  box(g, pale, -134, 2.6, -112, 5, 5.2, 13)
  for (let i = 0; i < 5; i++) cyl(g, m.al, -160 + (i % 2) * 3, 5, -68 - i * 2.4, 0.9, 10, 0.9, 12)
  // The old test vehicle on its legs.
  cyl(g, m.clad, -176, 14.5, -200, 8.6, 17, 6.6)
  cyl(g, m.al, -176, 24.2, -200, 6.6, 2.6, 2.4)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.5
    bar(
      g,
      m.slate,
      -176 + 7 * Math.cos(a),
      19,
      -200 + 7 * Math.sin(a),
      -176 + 11.5 * Math.cos(a),
      0,
      -200 + 11.5 * Math.sin(a),
      1.4,
    )
  }
  box(g, pale, -170, 0.5, -186, 44, 1, 50)
  batch(g)
  return g
}
