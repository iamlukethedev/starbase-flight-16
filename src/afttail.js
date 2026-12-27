import * as T from 'three'
import { develop, expose, exposure, pin, stopAt, stops } from './hullview'
import { smoothNoise } from './column'
import { read } from './shots'
import { climbGround } from './climbground'

// What the ship's aft-looking camera sees past the end of the hull, laid out in the programme's
// 1280 by 720 pixels: the short stub of the booster with its grid fins, painted once, and the
// launch cloud, flame and frost behind it, shaped where they were measured in the picture.
const S = 4,
  X = 600,
  Y = 325,
  SIDE = 200
const table = (text) => text.split('|').map((row) => row.trim().split(/\s+/).map(Number))
const points = (text) => text.split(' ').map((p) => p.split(',').map(Number))
const random = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

function paint() {
  const c = document.createElement('canvas')
  c.width = SIDE * S * 3
  c.height = SIDE * S
  const g = c.getContext('2d'),
    rnd = random(83)
  g.lineCap = g.lineJoin = 'round'
  const sheet = (i) => {
    g.restore()
    g.save()
    g.setTransform(S, 0, 0, S, (i * SIDE - X) * S, -Y * S)
    g.beginPath()
    g.rect(X, Y, SIDE, SIDE)
    g.clip()
  }
  const trace = (list, shut) => {
    g.beginPath()
    list.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    if (shut) g.closePath()
  }
  const fill = (list, tone) => {
    trace(list, true)
    g.fillStyle = tone
    g.fill()
  }
  const line = (list, width, tone) => {
    trace(list)
    g.lineWidth = width
    g.strokeStyle = tone
    g.stroke()
  }
  const within = (list, paint) => {
    g.save()
    trace(list, true)
    g.clip()
    paint()
    g.restore()
  }
  const mix = (a, b, k) => a.map(([x, y], i) => [x + (b[i][0] - x) * k, y + (b[i][1] - y) * k])
  // Hoops of the booster, from the ship's last edge to the far end, all seen nearly end on.
  const bend = (list) => {
    const out = []
    for (let i = 0; i < list.length - 1; i++)
      for (let j = 0; j < 8; j++) {
        const [a, b, c, d] = [list[i - 1] ?? list[i], list[i], list[i + 1], list[i + 2] ?? list[i + 1]],
          t = j / 8
        out.push(
          [0, 1].map(
            (k) =>
              b[k] +
              0.5 *
                t *
                (c[k] -
                  a[k] +
                  t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k]))),
          ),
        )
      }
    return [...out, list[list.length - 1]]
  }
  const first = bend(points('696,330 706,344 714,360 718,378 719,396 718,414 713,432')),
    last = bend(points('716,350 731,370 743,386 751,401 754,416 750,430 740,439')),
    far = bend(points('728,364 742,380 757,395 768,407 772,421 766,440 752,452'))
  const band = (a, b, from, to, tone) => fill([...mix(a, b, from), ...mix(a, b, to).reverse()], tone)
  const speckle = (n, a, b, from, to, tones, size) => {
    for (let i = 0; i < n; i++) {
      const list = mix(a, b, from + rnd() * (to - from)),
        at = Math.floor(rnd() * (list.length - 2))
      g.globalAlpha = 0.25 + rnd() * 0.7
      line(
        [list[at], list[at + 1 + Math.floor(rnd() * 1.6)] ?? list[at + 1]],
        size * (0.5 + rnd()),
        tones[Math.floor(rnd() * tones.length)],
      )
    }
    g.globalAlpha = 1
  }
  // The black hinge at the corner of the hull and the wedge of shadow beneath it.
  const hinge = (glow) => {
    fill(
      points(
        '708.5,397 712,394 717,397 716,414 713.5,432 720,436 727,439 733,444 727,449 716,447 704,451 694,460 690,461 698,447 705,433 708,416',
      ),
      'rgb(11,11,15)',
    )
    line(points('708,398 707.6,414 704,433 697,449 689,462'), 0.8, 'rgba(150,154,166,.75)')
    line(points('712,395.5 716.4,398 715.4,414'), 0.7, 'rgba(92,96,108,.8)')
    for (let i = 0; i < 46; i++) {
      const x = 694 + rnd() * 38,
        y = 432 + rnd() * 22 - (x - 700) * 0.12
      if (x < 706 && y < 444) continue
      const l = 1 + rnd() * 4
      line(
        [
          [x, y],
          [x + l, y + l * 0.5 * (rnd() > 0.4 ? 1 : -1)],
        ],
        0.5 + rnd() * 0.5,
        `rgba(${glow},${0.15 + rnd() * 0.55})`,
      )
    }
  }
  // One grid fin seen along its edge: a long dark box of cells, its web sagging below.
  const fin = (late) => {
    const top = points('718,433 731,441.5 745,449 759,456.5 773,463.5'),
      low = points('708,446 718,450 731,456 745,463 758,469.5 771,475')
    const body = [...top, [775, 466], [774, 473], ...low.slice().reverse()]
    fill(body, late ? 'rgb(54,53,52)' : 'rgb(50,48,48)')
    within(body, () => {
      for (let i = -4; i < 26; i++) {
        const x = 700 + i * 3.6
        line(
          [
            [x, 432 + i * 1.7],
            [x + 9, 452 + i * 1.7],
          ],
          0.55,
          `rgba(${late ? '150,158,176' : '176,166,150'},${0.2 + rnd() * 0.5})`,
        )
        line(
          [
            [x + 9, 430 + i * 1.7],
            [x - 1, 452 + i * 1.7],
          ],
          0.55,
          `rgba(${late ? '140,148,168' : '170,160,146'},${0.2 + rnd() * 0.5})`,
        )
      }
      for (let i = 0; i < 90; i++) {
        const u = rnd(),
          x = 712 + u * 60,
          y = 438 + u * 28 + rnd() * 11
        line(
          [
            [x, y],
            [x + 1.5 + rnd() * 2.5, y + 0.9],
          ],
          0.6,
          `rgba(${rnd() > 0.55 ? '196,200,208' : '4,4,8'},${0.2 + rnd() * 0.6})`,
        )
      }
      line(low, 3, 'rgba(6,6,10,.55)')
    })
    line(top, 0.9, late ? 'rgba(126,132,148,.9)' : 'rgba(178,96,74,.85)')
    // Slots along the upper edge; early on the fire shines through them.
    for (let i = 0; i < 9; i++) {
      const x = 733 + i * 3.6,
        y = 443.6 + i * 1.88
      if (!late)
        line(
          [
            [x - 1.8, y + 0.4],
            [x + 2.4, y + 2.6],
          ],
          3,
          'rgba(226,92,70,.72)',
        )
      line(
        [
          [x - 0.8, y + 1],
          [x + 1.2, y + 2],
        ],
        1.7,
        'rgb(14,8,12)',
      )
    }
    line(
      points('773,463.5 775.5,466.5 774,473.5 771,475.5'),
      1,
      late ? 'rgba(96,100,112,.9)' : 'rgba(150,140,128,.9)',
    )
    const sag = points('726,456 734,466 745,472 757,477 766,475.5 771,475')
    for (let i = 0; i < 15; i++) {
      const u = i / 14,
        a = low[Math.min(5, 1 + Math.floor(u * 4))],
        x = 724 + u * 46,
        y = 453.6 + u * 21,
        deep = 6.6 * Math.sin(Math.PI * Math.min(1, u * 1.02)) + 0.6
      if (!a) continue
      line(
        [
          [x, y],
          [x + 3.6, y + deep],
        ],
        0.5,
        'rgba(16,18,28,.75)',
      )
      line(
        [
          [x + 3.4, y + 0.6],
          [x - 0.8, y + deep * 0.9],
        ],
        0.5,
        'rgba(16,18,28,.75)',
      )
    }
    line(sag, 0.6, 'rgba(18,20,30,.75)')
  }
  // The near fin stands beyond the lower edge of the hull; only its bars show.
  const bars = (late) => {
    for (let r = 0; r < 6; r++)
      for (let i = 0; i < 9; i++) {
        const x = 652 - i * 3.9 - r * 0.6 + rnd(),
          y = 495.5 + i * 1.75 + r * 4.3 + rnd() * 0.7
        if (rnd() < 0.12 || x < 617 + r * 1.6 || x > 655 - r * 2.4) continue
        line(
          [
            [x, y],
            [x - 2.4, y + 1.1],
          ],
          late ? 1.25 : 0.7,
          `rgba(${late ? '14,24,62' : '22,24,30'},${0.5 + rnd() * 0.45})`,
        )
        if (rnd() > 0.35)
          line(
            [
              [x, y],
              [x + 0.7, y + 3.2],
            ],
            0.5,
            `rgba(${late ? '20,34,80' : '30,32,38'},.55)`,
          )
      }
    if (!late) line(points('651,494 646.5,503 641.5,513'), 0.9, 'rgba(196,198,200,.8)')
  }
  const web = (k) => {
    const [a, b, d, e] = points('743,443 755,424 784,436 778,463')
    for (let i = 0; i <= 8; i++) {
      const u = i / 8,
        at = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]
      line([at(a, b, u), at(e, d, u)], 0.45, `rgba(52,56,84,${k})`)
      line([at(a, e, u), at(b, d, u)], 0.45, `rgba(52,56,84,${k})`)
    }
  }

  // --- One: low down the sun and the fire burn the stub out to plain white.
  g.save()
  sheet(0)
  bars(false)
  fill(
    [...first.map(([x, y]) => [x - 8, y + 2]), ...first.slice().reverse()].filter((q) => q[1] < 416),
    'rgb(118,122,120)',
  )
  band(first, far, 0, 1, 'rgb(253,254,253)')
  band(first, far, -0.05, 0.16, 'rgb(150,152,144)')
  speckle(150, first, far, 0, 0.16, ['#e9ebe4', '#3b3d3a', '#77796f'], 0.9)
  line(mix(first, far, 0.03), 1.1, 'rgba(40,42,44,.85)')
  line(mix(first, far, 0.2).slice(6, 44), 0.7, 'rgba(84,86,84,.7)')
  line(mix(first, far, 0.24).slice(22, 46), 0.6, 'rgba(110,112,110,.5)')
  fill(points('736,384 741,387 749,395 747,398.5 741,393'), 'rgb(106,110,116)')
  for (let i = 0; i < 70; i++) {
    const x = 728 + rnd() * 26,
      y = 418 + rnd() * 26 + (x - 740) * 0.5
    line(
      [
        [x, y],
        [x + rnd() * 2 - 1, y + rnd() * 2],
      ],
      0.35 + rnd() * 0.5,
      `rgba(60,62,72,${rnd() * 0.65})`,
    )
  }
  fin(false)
  hinge('204,206,204')

  // --- Two: higher up the hoops show, white frost between dark joints.
  sheet(1)
  bars(true)
  web(0.5)
  fill(
    [...first.map(([x, y]) => [x - 8, y + 2]), ...first.slice().reverse()].filter((q) => q[1] < 416),
    'rgb(84,90,96)',
  )
  band(first, last, 0, 1, 'rgb(196,204,210)')
  for (const [from, to, tone] of [
    [0, 0.07, 'rgb(38,42,46)'],
    [0.07, 0.24, 'rgb(172,178,174)'],
    [0.24, 0.44, 'rgb(88,94,98)'],
    [0.44, 0.53, 'rgb(238,243,244)'],
    [0.53, 0.62, 'rgb(48,52,60)'],
    [0.62, 0.76, 'rgb(236,243,247)'],
    [0.76, 0.83, 'rgb(62,68,78)'],
    [0.83, 0.97, 'rgb(228,237,244)'],
    [0.97, 1, 'rgb(128,140,156)'],
  ])
    band(first, last, from, to, tone)
  speckle(260, first, last, 0.02, 0.46, ['#eef1ec', '#23262a', '#6f7672', '#b9bfb8'], 1)
  speckle(110, first, last, 0.46, 1, ['#ffffff', '#9fb0c0', '#4a525e'], 0.55)
  // The barrel turns away from the sun toward the bottom.
  for (let i = 0; i < 5; i++) {
    const shade = mix(first, last, 0.45 + i * 0.13).slice(38)
    line(shade, 5, 'rgba(40,46,64,.13)')
  }
  line(first, 0.8, 'rgba(210,214,208,.6)')
  line(last.slice(0, 20), 0.9, 'rgba(206,212,208,.8)')
  fill(points('734,379 741,380.5 745,378.5 743,384.5 744,390 739,384'), 'rgb(38,40,48)')
  line(points('736,380 744,379.4'), 0.7, 'rgba(214,214,204,.8)')
  fin(true)
  hinge('186,188,176')
  for (let i = 0; i < 26; i++) {
    const x = 712 + rnd() * 26,
      y = 430 + rnd() * 9 + (x - 715) * 0.3
    line(
      [
        [x, y],
        [x + rnd() * 1.6, y + rnd() * 2.4],
      ],
      0.7 + rnd() * 0.7,
      `rgba(${rnd() > 0.45 ? '232,234,226' : '20,20,24'},.8)`,
    )
  }

  // --- Three: the ship alone. Its skirt ends in a rolled rim over the dark engine bay.
  sheet(2)
  const lip = bend(points('701,331 711,347 719,364 723.5,382 725,401 723.5,421 718,440 708,456 700,463')),
    edge = bend(points('695,331 704,346 711,363 713,381 713,401 711,421 706,440 698,456 692,463'))
  const bay = bend(points('706,345 717,360 725,378 728.5,401 726,423 719,441 708,455'))
  fill(bay, 'rgb(9,9,15)')
  band(edge, lip, 0, 1, 'rgb(52,57,70)')
  band(edge, lip, 0, 0.18, 'rgb(20,22,30)')
  band(edge, lip, 0.62, 0.72, 'rgb(26,28,38)')
  speckle(150, edge, lip, 0.05, 1, ['#8791a6', '#11131b', '#39415a'], 0.7)
  // Sunlit on the side of the tanks, in shadow below.
  for (let i = 0; i < lip.length - 1; i++) {
    const u = i / lip.length,
      k = Math.max(0, 1 - u * 2.1)
    fill([edge[i], lip[i], lip[i + 1], edge[i + 1]], `rgba(206,216,232,${0.62 * k})`)
    line([lip[i], lip[i + 1]], 0.9, `rgba(${u < 0.5 ? '226,232,244' : '142,132,190'},${0.28 + 0.6 * k})`)
  }
  g.restore()
  return c
}

// The launch cloud as a painter would build it up: great masses, laid down from far to near, each a
// few billows run together and followed through the picture. The low sun stands beyond the lower
// right, so the masses burn out below and in the middle, and take on colour toward the upper rim.
// Colours as the programme shows them, early and then late in the shot.
const SNOW = [
    [150, 176, 226, 214, 227, 248, 255, 255, 255],
    [206, 196, 176, 246, 242, 230, 255, 255, 253],
  ],
  CREAM = [
    [112, 116, 112, 192, 187, 164, 250, 247, 230],
    [158, 140, 108, 230, 217, 182, 255, 252, 238],
  ],
  TRAIL = [
    [66, 76, 88, 142, 142, 126, 196, 190, 164],
    [92, 92, 84, 164, 156, 130, 214, 204, 172],
  ],
  TAN = [
    [62, 47, 34, 150, 122, 92, 216, 190, 152],
    [70, 50, 34, 164, 134, 96, 240, 218, 176],
  ],
  SOOT = [
    [20, 10, 4, 46, 24, 8, 246, 184, 62],
    [30, 19, 13, 58, 40, 27, 150, 112, 62],
  ],
  DUSK = [
    [48, 40, 34, 104, 90, 74, 160, 146, 122],
    [66, 52, 42, 128, 108, 86, 184, 164, 134],
  ]
// Character: tones, depth of the edge, height and scale of the knobs, contrast of the light, cover, exposure;
// then the billows, each with time, place and radius.
const masses = [
  // Thin brown smoke fills the gaps.
  [
    DUSK,
    [0.8, 0.6, 1, 0.6, 0.9, -0.1],
    '43.3 870 490 60|43.6 870 490 60|45 896 462 54|46 902 440 52|47.5 890 402 50|48.8 888 368 48|50.6 870 330 41|51.6 872 306 38|53 852 284 35|55.5 800 268 28|58 768 310 30|61 762 322 26|64 750 328 22|66 744 332 20',
    '43.3 780 440 50|43.6 780 440 50|45 790 440 46|46 800 440 44|47.5 806 420 40|48.8 800 385 36|50.6 790 352 32|51.6 786 338 31|53 780 330 28|55.5 760 335 24|58 748 340 19|61 748 342 15|64 740 344 11|66 736 348 10',
  ],
  [
    SNOW,
    [0.1, 0.9, 1, 0.75, 1, 0.16],
    '43.3 628 154 50|43.6 630 159 50|45 646 194 42|46 655 222 34|47.5 656 262 28|48.8 665 285 20|50.6 680 312 10|51.6 690 330 3|66 700 340 0',
    '43.3 615 120 34|43.6 617 126 34|45 640 166 27|46 648 198 20|47.5 650 243 17|48.8 662 270 12|50.6 676 302 6|51.6 690 330 2|66 700 340 0',
    '43.3 604 196 34|43.6 606 198 34|45 628 214 28|46 640 244 24|47.5 648 276 18|48.8 656 296 14|50.6 676 318 8|51.6 690 330 2|66 700 340 0',
  ],
  [
    CREAM,
    [0.19, 1.1, 1.2, 0.5, 0.98, 0.07],
    '43.3 687 264 54|43.6 687 266 54|45 699 273 46|46 700 292 42|47.5 710 323 30|48.8 715 325 24|50.6 720 337 17|51.6 725 350 14|53 728 356 10|55.5 730 360 6|58 730 362 0|66 730 362 0',
    '43.3 716 299 37|43.6 716 301 37|45 723 322 32|46 735 332 30|47.5 730 350 22|48.8 735 354 18|50.6 732 356 14|51.6 735 364 12|53 734 364 8|55.5 734 366 4|58 730 366 0|66 730 366 0',
    '43.3 662 240 32|43.6 662 242 32|45 676 252 27|46 680 274 25|47.5 692 306 19|48.8 700 316 14|50.6 710 330 10|51.6 716 344 7|53 722 354 5|55.5 730 360 2|58 730 362 0|66 730 362 0',
  ],
  // A grey trail that ties the two together.
  [
    TRAIL,
    [0.5, 0.9, 1, 0.6, 0.9, 0.12],
    '43.3 769 272 42|43.6 769 273 42|45 771 294 39|46 773 298 37|47.5 760 311 33|48.8 754 307 29|50.6 742 316 25|51.6 735 321 23|53 730 332 22|55.5 726 330 23|58 722 336 19|61 720 344 15|64 717 348 11|66 714 352 9',
    '43.3 823 315 48|43.6 823 316 48|45 828 330 42|46 828 325 40|47.5 821 317 36|48.8 810 297 33|50.6 789 287 29|51.6 784 282 27|53 769 287 25|55.5 740 316 24|58 734 330 20|61 730 338 15|64 726 344 11|66 722 349 9',
    '43.3 760 316 34|43.6 760 318 34|45 770 330 32|46 772 330 30|47.5 768 340 28|48.8 768 334 26|50.6 762 326 24|51.6 756 332 22|53 748 338 21|55.5 736 344 20|58 738 348 16|61 734 352 12|64 730 356 9|66 726 358 8',
  ],
  [
    TAN,
    [0.3, 0.95, 1.1, 0.45, 0.94, 0],
    '43.3 1010 408 47|43.6 1009 409 47|45 1005 394 43|46 995 352 41|47.5 978 296 36|48.8 946 261 35|50.6 906 236 29|51.6 885 227 24|53 846 220 21|55.5 770 235 17|58 728 280 13|61 716 292 9|64 704 312 7|66 698 318 6',
    '43.3 980 458 37|43.6 980 459 37|45 984 430 32|46 984 386 33|47.5 970 332 29|48.8 950 295 27|50.6 914 262 21|51.6 890 250 18|53 854 245 16|55.5 776 255 13|58 732 296 10|61 718 306 7|64 706 322 6|66 700 328 5',
  ],
  [
    CREAM,
    [0.17, 1.15, 1.2, 0.5, 1, 0.07],
    '43.3 944 358 80|43.6 944 359 80|45 949 351 75|46 926 343 70|47.5 914 310 62|48.8 896 290 57|50.6 855 262 49|51.6 840 257 47|53 810 241 46|55.5 750 263 43|58 710 297 33|61 709 311 27|64 709 330 23|66 706 337 20',
    '43.3 930 429 57|43.6 930 430 57|45 935 408 54|46 928 386 48|47.5 921 345 45|48.8 905 320 40|50.6 868 282 33|51.6 850 276 32|53 820 261 31|55.5 744 297 31|58 722 323 25|61 722 342 21|64 722 350 16|66 718 355 14',
    '43.3 966 322 44|43.6 966 323 43|45 949 316 39|46 936 300 38|47.5 914 266 33|48.8 881 251 31|50.6 841 231 27|51.6 850 217 24|53 820 211 23|55.5 757 231 20|58 710 271 17|61 700 296 14|64 697 317 12|66 694 325 11',
    '43.3 884 344 42|43.6 884 345 42|45 896 350 38|46 876 338 36|47.5 872 318 33|48.8 856 302 30|50.6 822 280 27|51.6 812 278 26|53 786 266 24|55.5 730 280 22|58 700 306 17|61 700 318 13|64 700 336 11|66 698 342 10',
  ],
  // The smoke over the pad is burnt nearly black.
  [
    SOOT,
    [0.42, 0.75, 1.1, 1.15, 0.98, -0.2],
    '43.3 823 422 66|43.6 823 423 66|45 826 424 67|46 832 416 64|47.5 832 404 58|48.8 830 372 48|50.6 825 347 40|51.6 825 337 37|53 819 321 33|55.5 778 322 28|58 764 330 25|61 765 334 22|64 754 336 19|66 750 338 17',
    '43.3 830 472 42|43.6 830 473 42|45 846 456 45|46 864 440 47|47.5 862 424 43|48.8 855 391 35|50.6 854 361 30|51.6 845 346 28|53 839 326 25|55.5 789 325 21|58 770 348 21|61 765 351 19|64 757 352 17|66 752 354 16',
    '43.3 786 398 36|43.6 786 398 36|45 788 400 34|46 792 404 37|47.5 794 404 34|48.8 796 386 30|50.6 794 368 27|51.6 794 358 26|53 792 346 24|55.5 764 344 20|58 756 348 16|61 756 350 13|64 750 350 11|66 746 352 10',
  ],
  [
    CREAM,
    [0.5, 0.6, 1, 0.6, 0.92, -0.03],
    '43.3 685 500 43|43.6 687 501 43|45 728 494 37|46 754 490 35|47.5 799 473 33|48.8 824 445 31|50.6 820 415 30|51.6 825 405 28|53 830 375 25|55.5 816 351 20|58 800 354 17|61 788 350 14|64 775 349 12|66 770 350 11',
    '43.3 716 492 34|43.6 718 493 34|45 752 484 32|46 776 478 31|47.5 806 454 29|48.8 812 424 28|50.6 808 396 27|51.6 808 386 26|53 810 364 24|55.5 800 356 18|58 796 358 13|61 780 356 11|64 768 356 9|66 764 357 8',
  ],
  [
    TAN,
    [0.14, 1.2, 1.05, 0.62, 1, 0],
    '43.3 823 536 51|43.6 823 537 50|45 856 529 46|46 880 498 41|47.5 912 451 43|48.8 922 400 45|50.6 905 364 41|51.6 906 334 40|53 881 311 38|55.5 830 297 33|58 790 298 27|61 777 303 24|64 751 310 21|66 746 315 19',
    '43.3 816 588 32|43.6 816 587 32|45 868 572 26|46 885 542 25|47.5 914 494 25|48.8 922 446 33|50.6 927 376 31|51.6 920 360 26|53 890 335 24|55.5 843 317 20|58 803 318 17|61 790 323 15|64 763 327 13|66 757 331 12',
    '43.3 880 543 36|43.6 880 544 36|45 914 509 30|46 925 488 28|47.5 942 444 26|48.8 940 385 28|50.6 900 335 25|51.6 885 305 24|53 860 291 24|55.5 811 277 20|58 777 284 17|61 770 290 14|64 743 297 13|66 738 303 12',
  ],
  [
    SNOW,
    [0.09, 1.05, 0.85, 0.8, 1, 0.16],
    '43.3 740 528 40|43.6 741 530 39|45 781 530 34|46 812 512 26|47.5 842 478 30|48.8 860 454 28|50.6 865 410 25|51.6 865 385 23|53 855 359 21|55.5 835 328 14|58 800 326 9|61 788 322 4|64 770 323 0|66 766 325 0',
    '43.3 728 556 26|43.6 730 558 26|45 772 556 23|46 804 536 19|47.5 836 504 19|48.8 862 474 18|50.6 870 426 15|51.6 872 400 14|53 864 374 13|55.5 842 338 9|58 806 334 6|61 792 328 3|64 774 330 0|66 770 332 0',
  ],
  // A pale veil in front of the gap.
  [
    TRAIL,
    [1, 0.5, 1, 0.4, 0.6, -0.06],
    '43.3 896 480 34|43.6 896 480 34|45 922 462 30|46 926 442 28|47.5 948 398 26|48.8 942 350 24|50.6 920 312 22|51.6 902 294 20|53 868 276 18|55.5 812 256 14|58 768 266 10|61 756 282 8|64 736 292 6|66 730 298 5',
  ],
  [
    SNOW,
    [0.09, 1.1, 1.7, 0.55, 1, 0.2],
    '43.3 1062 574 96|43.6 1060 573 96|45 1058 550 97|46 1066 506 92|47.5 1060 428 85|48.8 1040 356 78|50.6 1008 282 68|51.6 975 252 65|53 925 222 62|55.5 837 211 49|58 770 231 41|61 723 250 36|64 703 270 33|66 698 280 30',
    '43.3 982 556 74|43.6 980 557 74|45 992 530 68|46 1006 486 62|47.5 1021 388 56|48.8 1000 331 48|50.6 960 281 42|51.6 935 261 41|53 886 236 38|55.5 804 191 31|58 738 211 24|61 698 262 20|64 684 277 18|66 680 286 16',
    '43.3 1146 578 56|43.6 1144 580 56|45 1140 526 54|46 1124 516 78|47.5 1121 415 55|48.8 1088 372 56|50.6 1042 300 52|51.6 1008 268 48|53 960 200 39|55.5 863 203 32|58 790 243 28|61 749 262 25|64 723 277 22|66 718 286 20',
    '43.3 940 600 60|43.6 938 601 60|45 1035 594 62|46 1078 556 66|47.5 1056 473 54|48.8 1028 396 53|50.6 1002 320 47|51.6 985 301 34|53 940 266 31|55.5 811 236 26|58 751 257 24|61 730 290 20|64 723 303 16|66 717 310 15',
    '43.3 1100 520 38|43.6 1098 522 38|45 1118 486 43|46 1148 456 42|47.5 1088 364 46|48.8 1060 296 37|50.6 1004 228 32|51.6 975 204 30|53 914 182 27|55.5 850 164 22|58 770 191 18|61 730 224 16|64 703 243 14|66 696 252 13',
  ],
  [
    SNOW,
    [0.1, 1.1, 1.4, 0.55, 1, 0.2],
    '43.3 694 436 0|50 694 436 0|51.5 690 442 16|53 676 482 21|55.5 697 490 32|58 737 497 31|61 770 490 29|64 777 478 26|66 780 474 25',
    '43.3 690 440 0|50 690 440 0|51.5 680 446 12|53 656 490 16|55.5 664 498 22|58 717 508 22|61 751 478 20|64 763 482 18|66 766 480 17',
    '43.3 698 436 0|50 698 436 0|51.5 700 440 12|53 698 470 15|55.5 720 478 20|58 757 477 20|61 784 463 19|64 790 451 17|66 792 448 16',
  ],
].map(([tones, feel, ...billows]) => ({ tones, feel, billows: billows.map(table) }))
// How far the thin smoke between them reaches, in pixels.
const size = table('43.3 64|46 60|47.5 54|50.6 42|53 37|55.5 33|58 28|61 23|64 19|66 18')
const N = masses.reduce((n, m) => n + m.billows.length, 0)
// The cloud turns in the picture as the ship rolls.
const turning = table('43.3 0|47.5 -.4|51 -.8|55 -1.3|58 -1.6|64 -2|66 -2.1')
// Flame off the skirt: foot x y half width, head x y half width, power, then the yellow glow low down.
const flame = table(
  '43.3 772 420 9 790 400 14 .10 0|46 774 418 10 794 396 16 .16 0|47.5 776 416 12 800 398 20 .45 0|48.8 776 416 14 806 392 24 .8 0|50.6 774 416 16 808 378 28 1 0|51.6 772 414 18 806 370 31 1 0|53 772 412 20 808 362 36 1 0|55.5 770 412 21 800 350 34 1 .05|58 772 412 19 788 352 28 1 .5|61 776 414 16 784 362 19 1 1|64 774 416 14 769 364 17 1 1|66 774 416 14 766 366 16 1 .9',
)
// High up the plume swells into one pale ball: x, y, radius, power.
const ball = table(
  '92 778 438 62 .8|100 784 444 58 .95|108 790 450 54 1|114 791 455 44 .95|119 790 460 28 .7|124 788 463 14 .3|128 786 464 8 0',
)
// Frost torn off the end of the stub: three points of the string, size and strength.
const string = table(
  '92 760 412 764 424 760 436 4 0|112 760 416 768 430 772 446 4 0|118 762 422 773 440 784 460 5 .7|126 762 424 775 443 785 463 7 1|130 762 425 775 443 785 463 7.4 1|136 759 405 770 430 768 450 6.6 1|140 757 394 767 420 757 439 6.4 1|150 757 397 765 421 756 440 6 .9|160 757 402 763 421 755 438 5.4 .6|162 757 402 763 421 755 438 5 .5',
)
const flake = table(
  '92 763 350 .5|108 763 352 1|130 741 372 1|140 772 346 1|150 790 326 .7|160 800 310 .2|162 800 308 0',
)

const hearth = table('43.3 1|53 1|58 .95|62 .85|66 .8')
const scene2d = `precision highp float;
uniform vec4 fire,head,orb,torn,torn2,chip;uniform vec3 lobe[${N}],tone[${masses.length * 3}],sun;uniform mat2 roll;uniform float unit,now,early,vacuum;
uniform float late;uniform vec2 slip;uniform highp sampler3D field,puffs;varying vec2 at;
${smoothNoise}${develop}
float fwide;vec3 flow;
const int of[${N}]=int[${N}](${masses.flatMap((m, i) => m.billows.map(() => i))});
float billow(vec3 q){
 float s=0.,a=.56;
 for(int i=0;i<3;i++){
  float g=grad(q);
  s+=a*sqrt(g*g+.004)*2.1;
  q=vec3(mat2(1.58,1.17,-1.17,1.58)*q.xy+7.3,q.z*1.3+3.1);a*=.46;
 }
 return s;
}
void lay(inout vec4 o,vec3 c,float a){a=clamp(a,0.,1.);o=vec4(c*a+o.rgb*(1.-a),a+o.a*(1.-a));}
// Balls packed in a volume. x: how far a point lies inside the nearest one, zero on average;
// y: the height of its cap.
vec2 ball(vec3 p){float v=texture(puffs,p).r;return vec2(.67-sqrt(max(0.,1.-v*v)),v);}
// Billows a to b run together: depth inside their outline, in pixels.
float body(vec2 p,int a,int b){
 float m=-1e3;
 for(int i=a;i<b;i++){
  if(lobe[i].z<.5)continue;
  float d=lobe[i].z-distance(p,lobe[i].xy),r=lobe[a].z*.45,k=clamp(.5+.5*(d-m)/r,0.,1.);
  m=mix(m,d,k)+r*.5*k*(1.-k);
 }
 return m;
}
// The same with knobs on it, and the height toward the lens. h: how deep the creases are.
float skin(vec2 p,int a,int b,vec4 f,out float z,out float h){
 float R=lobe[a].z,m=body(p,a,b),t=clamp((m/R+.4)/1.4,0.,1.);
 z=sqrt(t*(2.-t))*1.1;
 vec2 q=roll*(p-lobe[a].xy)/R;
 vec3 P=(vec3(q,t*.55)+float(a)*vec3(1.7,2.3,.9)-flow)*f.z;
 // Some stretches stay smooth, others burst into cauliflower.
 vec3 bend=texture(field,P*.15).rgb-.5;
 float wild=smoothstep(-.10,.10,bend.b);
 vec3 w=P+.30*bend;
 vec2 big=ball(w*.38),mid=ball(w.yzx*.86+.37),fine=ball(w.zxy*2.1+.71);
 float A=.46/f.z,B=.25/f.z*mix(.25,1.,wild),C=.10/f.z*wild;
 h=mix(1.,big.y,.6)*mix(1.,mid.y,.45*mix(.4,1.,wild));
 z+=(big.y*A*1.1+mid.y*B*1.1+fine.y*C)*f.y;
 return m+(big.x*A+mid.x*B+fine.x*C)*f.y*R;
}
// What is thin comes apart in small soft puffs. Zero on average.
float shreds(vec2 p){
 vec3 q=vec3(roll*(p-lobe[0].xy)/unit,now*.012);
 q+=.35*(texture(field,q*.16).rgb-.5);
 return ball(q*.30+.2).x*.9+ball(q.yzx*.71+.6).x*.75+ball(q.zxy*1.7+.4).x*.42+(texture(field,q*.24+.3).r-.48)*1.1;
}
void mass(vec2 p,int i,int a,int b,vec4 f,float cover,float gain,vec3 key,float rag,inout vec4 o){
 float R=lobe[a].z;
 if(R<.8)return;
 float m=body(p,a,b);
 if(m<-R*.75-2.)return;
 float z,zx,zy,h,g;
 float d=skin(p,a,b,f,z,h);
 float mx=body(p+vec2(R*.12,0.),a,b),my=body(p+vec2(0.,R*.12),a,b);
 vec2 out2=-(vec2(mx,my)-m)/(R*.12);
 // Crisp where the sun strikes the knobs; elsewhere the edge thins out into torn wisps.
 float turned=smoothstep(.55,-.45,dot(out2,sun.xy)+(texture(field,vec3(roll*(p-lobe[a].xy)/R*.17,float(i)*.31)).r-.48)*2.6);
 float loose=f.x*mix(.55,1.,turned)+.05*turned;
 d+=rag*min(R,unit)*(.12+.88*turned)*.27;
 float edge=max(loose*R,1.5*fwide),al=clamp((d+.25*edge)/(1.25*edge),0.,1.);
 al=mix(al*al*(3.-2.*al),1.-pow(1.-al,2.2),.5*turned);
 if(al<.004)return;
 float e=max(1.2,R*.20/f.z);
 skin(p+vec2(e,0.),a,b,f,zx,g);skin(p+vec2(0.,e),a,b,f,zy,g);
 vec3 n=normalize(vec3(-(vec2(zx,zy)-z)*R/e*.85,1.));
 // Broad light over the whole mass, then the light on each knob.
 vec2 way=out2*(1.-smoothstep(.0,.95,m/R));
 float broad=dot(way,key.xy)*.58+smoothstep(-.3,.75,m/R)*.30;
 float knob=dot(n,normalize(key))-.62;
 float slow=texture(field,vec3(roll*(p-lobe[a].xy)/R*.21+float(i)*.37,now*.01)).r-.48;
 // What is overexposed burns out in the middle and keeps its shading near the rim.
 float burnt=smoothstep(.12,.17,gain)*smoothstep(.15,.75,m/R);
 float l=.44+gain+broad+((knob*.62+(h-.72)*.16)*f.w+slow*.75)*(1.-.45*burnt)+.10*burnt;
 int k=i*3;
 vec3 c=mix(tone[k],tone[k+1],smoothstep(.0,.52,l));
 c=mix(c,tone[k+2],smoothstep(.44,.92,l));
 lay(o,c,al*cover);
}
// Thin smoke joins all the masses into one body and takes its colour from those next to it.
void bed(vec2 p,float rag,inout vec4 o){
 float all=0.,sum=0.;vec3 c=vec3(0.);
 for(int i=0;i<${N};i++){
  float R=lobe[i].z;
  if(R<1.)continue;
  float d=R-distance(p,lobe[i].xy);
  if(d<-unit*1.6)continue;
  all+=exp(d/(unit*.34));
  float w=exp(d/(unit*.42));
  sum+=w;c+=w*tone[of[i]*3+1]*.88;
 }
 if(all<=0.)return;
 float m=log(all)*.34+rag*.34;
 lay(o,c/sum,smoothstep(-.20,.34,m)*.94);
}
void cloud(vec2 p,inout vec4 o){
 fwide=max(length(dFdx(p)),.6);
 float rag=shreds(p);
 bed(p,rag,o);
${(() => {
  let at = 0
  return masses
    .map(({ tones, feel, billows }, i) => {
      const [edge, amp, scale, light, cover, gain] = feel.map((x) => x.toFixed(3)),
        // The burnt smoke is lit by the clouds beyond it, not by the sun.
        drive =
          tones === SOOT ? 'vec3(roll*normalize(head.xy-fire.xy)*now*.22,now*.08)' : 'vec3(0.,0.,-now*.012)',
        key = tones === SOOT ? 'vec3(.55,-.70,.30)' : 'sun'
      return ` flow=${drive};mass(p,${i},${at},${(at += billows.length)},vec4(${edge},${amp},${scale},${light}),${cover},${gain},${key},rag,o);`
    })
    .join('\n')
})()}
}
void main(){
 vec2 p=at;vec4 o=vec4(0.);
 if(early>.5){
  cloud(p,o);
  p-=slip;
  float n1=grad(vec3(p*.032+vec2(0.,now*1.8),now*.7)),n2=grad(vec3(p*.075+vec2(3.,now*3.),now));
  // The flame is one soft stroke from the engines into the smoke, yellow along its heart.
  vec2 d=head.xy-fire.xy,side=vec2(-d.y,d.x)/length(d);
  float u=dot(p-fire.xy,d)/dot(d,d),along=clamp(u,0.,1.);
  float n3=texture(field,vec3((p-fire.xy-d*now*2.2)*.011,now*.35)).r-.48,n4=texture(field,vec3((p-fire.xy-d*now*3.4)*.027,now*.6)).r-.48;
  float w=mix(fire.z,head.z,along)*(1.+n3*1.1);
  float far=length(p-fire.xy-d*along+side*(n3*22.+n4*4.))/w;
  float blaze=exp(-far*far*1.05)*smoothstep(1.55,.55,u+n3*1.2)*fire.w;
  // Its light on the smoke round about.
  o.rgb+=vec3(.26,.13,.02)*exp(-far*far*.28)*fire.w*o.a*(1.-smoothstep(.35,.85,o.g));
  vec3 hot=mix(vec3(.62,.30,.06),vec3(.90,.55,.17),smoothstep(.10,.55,blaze+n4*.12));
  hot=mix(hot,vec3(.98,.78,.36),smoothstep(.50,1.05,blaze*(1.25-.55*along)+n3*.35+n4*.08));
  lay(o,hot,smoothstep(.02,.85,blaze)*.94);
  vec2 z;
  // Lower down it burns through beside the fin, yellow and nearly white.
  z=(p-vec2(778.,444.)+vec2(n1,n2)*9.)/vec2(19.,14.);
  float y=exp(-dot(z,z)*1.5)*head.w;
  lay(o,mix(vec3(1.,.72,.16),vec3(1.,.93,.50),smoothstep(.3,.9,y)),smoothstep(.12,.55,y));
 }else if(vacuum>.0){
  p-=slip;
  vec2 z=(p-vec2(731.,404.))/vec2(1.,1.12);float r=length(z);
  float n=.86+.28*grad(vec3(p*.03,now*1.2));
  lay(o,vec3(.36,.30,.66),vacuum*.42*exp(-r*r/1500.)*n);
  lay(o,vec3(.70,.66,.95),vacuum*.60*exp(-r*r/190.));
 }else{
  p-=slip;
  if(orb.w>.01){
   vec2 z=(p-orb.xy)/orb.z;float n=grad(vec3(z*1.3,now*.8)),n2=grad(vec3(z*3.1+5.,now*1.3));
   float r=length(z)*(1.+.16*n+.06*n2);
   // A lilac veil, the ball with its soft rim, and a bright seat held below the bloom.
   lay(o,vec3(.56,.58,.80),orb.w*.20*exp(-r*r*.8)*(1.+n));
   lay(o,mix(vec3(.62,.72,.83),vec3(.76,.80,.92),smoothstep(1.,.3,r)),orb.w*smoothstep(1.02,.66,r)*(.60+.16*n));
   lay(o,vec3(.88,.88,.96),orb.w*.85*exp(-r*r*8.));
   lay(o,vec3(.93,.93,.95),orb.w*exp(-r*r*50.));
  }
  if(torn2.w>.01){
   // A short string of frost hangs from the end of the stub.
   float best=-9.,low=0.;
   for(int i=0;i<9;i++){
    float u=float(i)/8.,odd=float(i);
    vec2 a=mix(torn.xy,torn.zw,u),b=mix(torn.zw,torn2.xy,u),c=mix(a,b,u);
    float r=torn2.z*(.92+.24*sin(odd*2.4+1.)*(1.-u)+.35*u*u);
    c+=1.8*vec2(sin(odd*4.1+now*.9),cos(odd*2.7+now*.7))*(1.-u);
    float d=1.-length(p-c)/r,k=clamp(.5+.5*(d-best)/.45,0.,1.);
    low=mix(low,(p.y-c.y)/r*.7-(p.x-c.x)/r*.35,k);
    best=mix(best,d,k)+.22*k*(1.-k);
   }
   float n=billow(vec3(p*.11,now*.5));
   best+=(n-.5)*.6;
   vec3 c=mix(vec3(.98,1.,1.),vec3(.60,.73,.90),smoothstep(-.35,.75,low+(.5-n)*.9));
   // While the engines still burn, the last puff is warm underneath.
   float warm=chip.w*smoothstep(12.,4.,distance(p,torn2.xy+vec2(-1.,3.)))*smoothstep(-.2,.5,low);
   c=mix(c,vec3(.93,.90,.62),warm);
   lay(o,c,smoothstep(-.02,.22,best)*torn2.w);
   lay(o,vec3(.80,.72,.20),chip.w*.18*exp(-dot(p-torn2.xy-vec2(0.,9.),p-torn2.xy-vec2(0.,9.))/40.)*torn2.w);
  }
  if(chip.z>.01){
   vec2 z=p-chip.xy;z=vec2(z.x*.97-z.y*.24,z.y*.97+z.x*.24)/vec2(3.6,9.5);
   float n=billow(vec3(p*.16+9.,2.));
   float d=1.-length(z)+(n-.5)*1.1;
   lay(o,mix(vec3(.62,.64,.60),vec3(.95,.95,.90),smoothstep(.35,.7,n)),smoothstep(0.,.2,d)*chip.z);
  }
 }
 if(o.a<.003)discard;
 gl_FragColor=vec4(develop(o.rgb/max(o.a,.001),vec2(p.x/1280.,1.-p.y/720.))*o.a,o.a);
}`

export function aftTail(root, scene, field, puffs) {
  const shared = exposure()
  const map = new T.CanvasTexture(paint())
  map.premultiplyAlpha = true
  const stub = {
    ...shared,
    map: { value: map },
    page: { value: 0 },
    dim: { value: 1 },
    hot: { value: 0 },
    now: { value: 0 },
    late: { value: 0 },
    knee: stops(),
    shut: { value: 0 },
  }
  const card = pin(
    root,
    [X, Y, SIDE, SIDE],
    new T.ShaderMaterial({
      uniforms: stub,
      transparent: true,
      premultipliedAlpha: true,
      fragmentShader: `precision highp float;uniform sampler2D map;uniform float page,dim,hot,now,late;varying vec2 at;
${develop}
${expose}
void main(){
 vec2 p=(at-vec2(${X}.,${Y}.))/${SIDE}.;
 vec4 t=texture2D(map,vec2((page+clamp(p.x,.003,.997))/3.,1.-p.y),-.6);
 // The white heart of the fire hugs the end of the skirt and is fringed with pink on the far side.
 vec2 z=mat2(.96,-.28,.28,.96)*(at-mix(vec2(756.,423.),vec2(752.,418.),late))/mix(vec2(17.,36.),vec2(22.,34.),late);
 float r=length(z)+.05*sin(z.y*6.+now*23.)*sin(z.x*4.-now*17.),beyond=smoothstep(-.35,.55,z.x);
 float fire=hot*smoothstep(mix(1.05,1.95-.5*late,beyond),mix(.35,.85,beyond),r);
 // Early on only its outer rim shows, a crescent round the skirt.
 fire*=mix(smoothstep(-.25,.55,z.x+.25*abs(z.y)),1.,late);
 if(t.a<.02&&fire<.01)discard;
 vec3 c=expose(t.rgb/max(t.a,.001)*dim*255.)/255.;
 vec3 glow=mix(mix(vec3(.74,.36,.28),vec3(.96,.60,.20),late),mix(vec3(.98,.56,.54),vec3(1.,.84,.52),late),smoothstep(1.65,1.05,r));
 glow=mix(glow,vec3(1.,.985,.97),max(smoothstep(1.15,.85,r),1.-beyond));
 float a=fire+t.a*(1.-fire);
 gl_FragColor=vec4(develop((glow*fire+c*t.a*(1.-fire))/max(a,.001),vec2(at.x/1280.,1.-at.y/720.))*a,a);
}`,
    }),
  )
  card.renderOrder = 43
  const per = 0.7 / (360 / Math.tan((37.5 * Math.PI) / 180)),
    nominal = [(760 - 640) * per, (360 - 424) * per, -0.7]
  const v4 = () => ({ value: new T.Vector4() }),
    v3 = (n) => ({ value: Array.from({ length: n }, () => new T.Vector3()) })
  const u = {
    ...shared,
    size: { value: new T.Vector2(1, 1) },
    area: v4(),
    lobe: v3(N),
    tone: v3(masses.length * 3),
    unit: { value: 50 },
    sun: { value: new T.Vector3(0.08, 0.62, 0.72) },
    roll: { value: new T.Matrix2() },
    puffs: { value: puffs },
    field: { value: field },
    slip: { value: new T.Vector2() },
    fire: v4(),
    head: v4(),
    orb: v4(),
    torn: v4(),
    torn2: v4(),
    chip: v4(),
    now: { value: 0 },
    early: { value: 0 },
    late: { value: 0 },
    vacuum: { value: 0 },
  }
  const smoke = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      // Beyond the vehicle, in front of the ground.
      vertexShader: `uniform vec2 size;uniform vec4 area;varying vec2 at;
void main(){
 at=mix(area.xy,area.zw,uv);
 vec4 c=projectionMatrix*vec4(0.,0.,-420.,1.);
 gl_Position=vec4((at.x-640.)*size.y/(360.*size.x),(360.-at.y)/360.,c.z/c.w,1.);
}`,
      fragmentShader: scene2d,
      side: T.DoubleSide,
    }),
  )
  smoke.frustumCulled = false
  smoke.castShadow = smoke.receiveShadow = false
  smoke.renderOrder = 40
  scene.add(smoke)
  const ground = climbGround(scene)
  // Glow and frost hang on the stub, so they follow it when the view shakes.
  const mark = new T.Vector3()
  smoke.onBeforeRender = (renderer, scene, camera) => {
    mark.fromArray(nominal).applyMatrix4(card.matrixWorld).project(camera)
    const { x, y } = u.size.value
    u.slip.value.set((mark.x * 360 * x) / y + 640 - 760, 360 - mark.y * 360 - 424)
  }
  return (s, renderer, early) => {
    ground(s, renderer, early)
    card.visible = s.cast?.kind === 'aft'
    // From 92 s the end of the ship is drawn with the fitted view (aftview.js).
    smoke.visible = card.visible && s.v < 92
    if (!card.visible) return
    const v = s.v
    shared.set(s)
    renderer.getDrawingBufferSize(u.size.value)
    stub.page.value = v < 66 ? 0 : v < 162 ? 1 : 2
    stub.shut.value = v < 61 ? 1 : 0
    stopAt(v, stub.knee.value)
    stub.now.value = v
    stub.late.value = u.late.value = T.MathUtils.smoothstep(v, 50, 53.5)
    stub.hot.value = v < 66 ? read(hearth, v)[0] : 0
    u.now.value = v
    u.early.value = v < 66 ? 1 : 0
    u.vacuum.value = v >= 162 ? Math.min(1, (v - 162) / 1.5) : 0
    let box = [640, 300, 860, 530]
    if (v < 66) {
      box = [700, 330, 850, 500]
      const late = T.MathUtils.smoothstep(v, 47.5, 56),
        [turn] = read(turning, v),
        [c, n] = [Math.cos(turn), Math.sin(turn)]
      u.roll.value.set(c, -n, n, c)
      u.unit.value = read(size, v)[0]
      const room = u.unit.value * 1.25
      let i = 0
      masses.forEach(({ tones: [first, last], billows }, m) => {
        for (let k = 0; k < 9; k++)
          u.tone.value[m * 3 + Math.floor(k / 3)].setComponent(
            k % 3,
            (first[k] + (last[k] - first[k]) * late) / 255,
          )
        for (const t of billows) {
          const [x, y, r] = read(t, v)
          u.lobe.value[i++].set(x, y, Math.max(0, r))
          if (r < 1) continue
          const e = r + room
          box = [
            Math.min(box[0], x - e),
            Math.min(box[1], y - e),
            Math.max(box[2], x + e),
            Math.max(box[3], y + e),
          ]
        }
      })
      const [ax, ay, aw, bx, by, bw, power, low] = read(flame, v)
      u.fire.value.set(ax, ay, aw, power)
      u.head.value.set(bx, by, bw, low)
    } else {
      u.orb.value.set(...read(ball, v))
      if (v > 128) u.orb.value.w = 0
      const [ax, ay, bx, by, cx, cy, r, k] = read(string, v)
      u.torn.value.set(ax, ay, bx, by)
      u.torn2.value.set(cx, cy, r, k)
      const [x, y, on] = read(flake, v)
      u.chip.value.set(x, y, on, Math.max(0, Math.min(1, (135 - v) / 5)))
    }
    u.area.value.set(...box)
  }
}
