import * as T from 'three'
import { group } from './models'

// Vented gas round the caught ship: a thin trail from its foot across the tower in the morning
// shots, small wisps between arm and ship in the late ones. It moves with broadcast time only.
function puff() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  let seed = 5
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let i = 0; i < 26; i++) {
    const x = 32 + (rnd() - 0.5) * 30,
      y = 32 + (rnd() - 0.5) * 22,
      r = 7 + rnd() * 9
    const fade = g.createRadialGradient(x, y, 0, x, y, r)
    fade.addColorStop(0, 'rgba(255,255,255,.34)')
    fade.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = fade
    g.fillRect(0, 0, 64, 64)
  }
  return new T.CanvasTexture(c)
}
const step = (a, b, x) => T.MathUtils.smoothstep(x, a, b)

export function vapour(body) {
  const map = puff()
  // Each stream: where it starts and ends in the tower's frame, sizes, colour, strength over time.
  const streams = [
    {
      from: [-36, 93, -1],
      to: [-17, 101, 42],
      size: [2.6, 8],
      count: 26,
      period: 3.2,
      color: 0xa3abb6,
      late: 0x5f6b7a,
      thick: 0.72,
      alpha: (v) => step(573.5, 575.5, v) * (1 - 0.8 * step(582, 586, v)) * (1 - step(588, 589.4, v)),
    },
    {
      from: [-11.8, 126.8, 14.8],
      to: [-7.4, 130, 11.6],
      size: [2.6, 6.4],
      count: 9,
      period: 3.4,
      color: 0x7d858c,
      late: 0x7d858c,
      thick: 0.75,
      alpha: (v) => (v < 605.45 ? 0 : 1),
    },
  ].map((s) => ({
    ...s,
    puffs: Array.from({ length: s.count }, () => {
      const p = new T.Sprite(
        new T.SpriteMaterial({ map, color: s.color, transparent: true, depthWrite: false, fog: false }),
      )
      group(body).add(p)
      return p
    }),
  }))
  const dim = new T.Color()
  return (v) => {
    for (const s of streams) {
      const strength = s.alpha(v)
      s.puffs.forEach((p, i) => {
        p.visible = strength > 0
        if (!p.visible) return
        const u = (((i / s.count + v / s.period) % 1) + 1) % 1,
          wobble = Math.sin(i * 7.3 + v * 1.7) * u
        p.position.set(
          T.MathUtils.lerp(s.from[0], s.to[0], u) + wobble * 0.8,
          T.MathUtils.lerp(s.from[1], s.to[1], u) + Math.sin(i * 3.1 + v * 2.3) * u * 1.6,
          T.MathUtils.lerp(s.from[2], s.to[2], u),
        )
        p.scale.setScalar(T.MathUtils.lerp(s.size[0], s.size[1], u))
        p.material.opacity =
          strength * step(0, 0.12, u) * (1 - step(0.45, 1, u)) * s.thick * (0.6 + 0.4 * Math.sin(i * 5.7))
        p.material.color.set(s.color).lerp(dim.set(s.late), step(0.2, 0.6, u))
      })
    }
  }
}
