import './style.css'
import { Soundscape } from './sound'
const engineAudio = new Soundscape()
import { init } from './world'
import { Pilot, clamp, levels } from './mission'
import { Broadcast } from './broadcast'
import { BroadcastSound, fetchCrowd, fetchRadio, prepareSound } from './broadcast-sound'
import { Overlay, overlayState } from './overlay'
import { startLater, later } from './later'
import { lean } from './lean'
const castAudio = new BroadcastSound()
const $ = (id) => document.getElementById(id),
  qa = (q) => document.querySelectorAll(q)
const icon = (d) => '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>'
const muteIcon = () =>
  icon('M3 9h4l5-4v14l-5-4H3Z ' + (sound ? 'M16 9q3 3 0 6m3-9q6 6 0 12' : 'M16 10l5 5m0-5-5 5'))
let blur = true,
  sound = true,
  level = 'pilot',
  start = 'live',
  game = new Pilot(),
  view,
  menu = true,
  rate = 1,
  running = false,
  clock = 0
let keys = {},
  input = { x: 0, z: 0, burn: 0 },
  touch = { x: 0, z: 0, burn: 0 }
function resetView(id = 0) {
  view = { id, yaw: 0, el: 0, zoom: 1, blur }
}
resetView()
$('audio').innerHTML = muteIcon()
$('full').innerHTML = icon('M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5')
$('config').innerHTML = icon(
  'M9.5 4 10 2h4l.5 2 2.9 1.7 2.1-.6 2 3.5-1.5 1.6v3.6l1.5 1.6-2 3.5-2.1-.6-2.9 1.7-.5 2h-4l-.5-2-2.9-1.7-2.1.6-2-3.5L4 13.8v-3.6L2.5 8.6l2-3.5 2.1.6ZM15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0',
)
$('help').insertAdjacentHTML(
  'afterbegin',
  icon('M6 6h12q3 0 4 7l.5 3q0 5-5 1L16 15H8l-1.5 2q-5 4-5-1l.5-3q1-7 4-7Zm1 3v4m-2-2h4m6 1h.2M18 10h.2'),
)
$('pause').innerHTML = icon('M8 5v14M16 5v14')
$('camera').innerHTML = icon('M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0')
const dialog = document.querySelector('dialog')
function load() {
  try {
    const world = init($('world'), () => {
      // Upload textures and warm the plume pass while the loading cover is up.
      world.draw(new Pilot(1), false, view, 0)
      requestAnimationFrame(() => {
        world.draw(game, menu, view, 0)
        requestAnimationFrame(() => {
          running = true
          $('loader').hidden = true
          startLater()
          fetchRadio().catch(() => {})
          fetchCrowd().catch(() => {})
          const tune = () => prepareSound() || later(tune)
          later(tune)
        })
      })
    })
    return world
  } catch (error) {
    $('loader').innerHTML =
      '<h2>3D rendering unavailable</h2><p>Enable WebGL 2 and hardware acceleration, then reload.</p>'
    throw error
  }
}
const world = load()
// A phone may take the graphics back while the page is away, and the pictures cannot be sent again.
if (lean)
  $('world').addEventListener('webglcontextlost', () => {
    $('loader').innerHTML =
      '<h2>The phone paused the graphics</h2><p>It ran short of memory. Reload to carry on.</p><button>Reload</button>'
    $('loader').querySelector('button').onclick = () => location.reload()
    $('loader').hidden = false
  })
const frame = $('frame')
const overlay = new Overlay(frame)
const live = () => !menu && game instanceof Broadcast
// The picture stays clean: controls and pointer appear only while the mouse is moving.
let awake = 0
const wake = () => (awake = performance.now() + 2600)
for (const e of ['pointermove', 'pointerdown', 'focusin']) addEventListener(e, wake)
function programme(s) {
  overlay.update({ ...overlayState(s.v), visible: true })
}
const microphone = {
  pad: 'pad',
  ground: 'pad',
  aft: 'onboard',
  fins: 'onboard',
  shipaft: 'onboard',
  track: 'tracking',
  flip: 'tracking',
}
function hear(s, playing) {
  if (live())
    castAudio.update({
      v: game.v,
      playing,
      enabled: sound,
      rate,
      shot: s.cast.crowd ?? microphone[s.cast.id] ?? 'drone',
    })
  else castAudio.update({ v: 0, playing: false, enabled: false })
  engineAudio.update(s, sound && !menu && !live(), !playing, game.trim || 0)
}
// Sound is on from the start. Browsers only let it begin with a tap or a key, which every flight does.
function listen() {
  // Like any video, it is heard on an iPhone whose silent switch is on.
  if (navigator.audioSession) navigator.audioSession.type = 'playback'
  // The programme and free flight each have a sound engine of their own.
  if (live()) castAudio.start()
  else engineAudio.start()
}
function go(t) {
  menu = t === undefined
  resetView()
  game =
    t === 'live'
      ? new Broadcast(0)
      : t?.v !== undefined
        ? new Broadcast(t.v)
        : new Pilot(menu ? -8 : t, level, Math.random() * 1000)
  document.body.classList.toggle('live', live())
  if (sound && !menu) listen()
  frame.hidden = !live()
  document.querySelector('main').hidden = !menu
  document.body.classList.toggle('playing', !menu)
  $('hud').hidden = menu
  rate = 1
  $('rate').textContent = '1×'
  dialog.close()
  clear()
}
qa('[data-start]').forEach(
  (b) =>
    (b.onclick = () => {
      qa('[data-start]').forEach((el) => el.classList.toggle('chosen', b === el))
      start = b.dataset.start === 'live' ? 'live' : Number(b.dataset.start)
      $('launch').querySelector('span').textContent =
        start === 'live' || start < 0 ? 'Launch mission' : 'Start approach'
    }),
)
$('launch').onclick = () => go(start)
$('home').onclick = () => go()
$('camera').onclick = () => resetView((view.id + 1) % 4)
$('rate').onclick = () => {
  $('rate').textContent = (rate = rate === 1 ? 2 : rate === 2 ? 4 : rate === 4 ? 0.5 : 1) + '×'
}
$('audio').onclick = () => {
  sound = !sound
  if (sound) listen()
  hear(game.telemetry(), !dialog.open)
  $('audio').innerHTML = muteIcon()
}
$('full').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
if (!document.fullscreenEnabled) $('full').hidden = true
function panel(title, html, buttons) {
  $('panel').innerHTML = '<div class="label">FLIGHT 16</div><h2>' + title + '</h2>' + html
  buttons.forEach(([name, fn], i) => {
    let b = document.createElement('button')
    b.textContent = name
    b.onclick = fn
    if (!i) b.className = 'primary'
    $('panel').appendChild(b)
  })
  if (!dialog.open) dialog.showModal()
  clear()
}
function close() {
  if (game.over || game.done) go()
  else dialog.close()
}
$('close').onclick = close
dialog.oncancel = (e) => {
  e.preventDefault()
  close()
}
const back = () => (menu ? dialog.close() : pause())
const settings = () => {
  panel(
    'Settings',
    '<label>Landing<select id="assist"><option>Assisted</option><option>Pilot</option><option>Expert</option></select></label><label>Motion blur<select id="blur"><option>Off</option><option>On</option></select></label><label>Sound<select id="sfx"><option>Off</option><option>On</option></select></label><p>Assisted holds the center for you. Pilot leaves the steering to you, in gusts, with 0.8 m to spare. Expert has stronger gusts and 0.5 m.</p><p><a href="/credits.txt" target="_blank" rel="noopener">Mission &amp; asset credits ↗</a></p>',
    [['Done', back]],
  )
  $('blur').selectedIndex = +blur
  $('blur').onchange = (e) => (view.blur = blur = !!e.target.selectedIndex)
  const names = Object.keys(levels)
  $('assist').selectedIndex = names.indexOf(level)
  $('sfx').selectedIndex = +sound
  $('assist').onchange = (e) => (game.level = level = names[e.target.selectedIndex])
  $('sfx').onchange = () => $('audio').click()
}
const help = () =>
  panel(
    'Flight controls',
    [
      ['Steer', 'W A S D / Arrows'],
      ['Thrust trim', 'Shift + / Ctrl −'],
      ['Orbit / Zoom', 'Drag / Scroll'],
      ['Cycle 4 cameras', 'C'],
      ['Pause / Resume', 'Space'],
      ['Sound / Fullscreen', 'M / F'],
    ]
      .map(([a, b]) => '<label>' + a + '<b>' + b + '</b></label>')
      .join('') +
      '<p>Keep the dot inside the green circle. The line on it shows drift; the orange arrow shows where the wind pushes. Steer with short taps, early, and let go before contact. Miss the arms, or arrive too fast, and the vehicle is lost. Settings has an easier and a harder landing. On touchscreens, steer with the thumbstick, trim with + / − and pinch to zoom.</p>',
    [['Got it', back]],
  )
$('config').onclick = settings
$('help').onclick = help
const chapters = [
  [0, 'Launch'],
  [43.3, 'Ascent, onboard'],
  [160, 'Hot staging'],
  [222.7, 'Coast'],
  [367.9, 'Booster landing burn'],
  [395.6, 'Booster catch'],
  [458.5, 'Ship entry'],
  [538.8, 'Ship flip'],
  [561.8, 'Ship catch'],
  [589.6, 'Recovered'],
]
const pause = () => {
  const list = live()
    ? '<label>Jump to<select id="chapter">' +
      chapters.map(([, name]) => '<option>' + name + '</option>').join('') +
      '</select></label>'
    : ''
  panel('Paused', list, [
    ['Resume', close],
    ['Controls', help],
    ['Settings', settings],
    ['Restart', () => go(start)],
    ['Mission menu', () => go()],
  ])
  if (!list) return
  $('chapter').selectedIndex = chapters.findLastIndex(([v]) => game.v >= v)
  $('chapter').onchange = (e) => {
    const caught = game.catches
    const v = chapters[e.target.selectedIndex][0]
    go({ v })
    game.catches = caught.filter((c) => (c.ship ? 568 : 404.5) < v)
  }
}
$('pause').onclick = pause
function clear() {
  keys = {}
  touch = { x: 0, z: 0, burn: 0 }
  $('stick').firstChild.style.transform = ''
}
window.onblur = () => {
  clear()
  if (!menu && !dialog.open) pause()
}
window.onkeydown = (e) => {
  const k = e.key.toLowerCase()
  if (!menu && ['control', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k))
    e.preventDefault()
  if (dialog.open) {
    if (k === ' ' && $('panel').querySelector('h2').textContent === 'Paused') {
      e.preventDefault()
      close()
    }
    return
  }
  if (e.repeat) return
  keys[k] = true
  if (k === 'm') $('audio').click()
  if (k === 'f') $('full').click()
  if (k === 'c' && !menu) $('camera').click()
  if (k === 'escape' || k === ' ') {
    e.preventDefault()
    if (!menu) pause()
    else if (k === ' ') go(start)
  }
}
window.onkeyup = (e) => (keys[e.key.toLowerCase()] = false)
const canvas = $('world')
let drag
const fingers = new Map()
let span = 0
canvas.onpointerdown = (e) => {
  fingers.set(e.pointerId, e)
  drag = e
  canvas.setPointerCapture(e.pointerId)
  if (fingers.size === 2) span = pinch()
}
function pinch() {
  const [a, b] = fingers.values()
  return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))
}
canvas.onpointermove = (e) => {
  if (!fingers.has(e.pointerId) || !drag) return
  fingers.set(e.pointerId, e)
  if (fingers.size === 2) {
    const next = pinch()
    view.zoom = clamp((view.zoom * span) / next, 0.3, 2.5)
    span = next
    return
  }
  view.yaw -= (e.clientX - drag.clientX) * 0.006
  view.el = clamp(view.el + (e.clientY - drag.clientY) * 0.005, -1, 1)
  drag = e
}
canvas.onlostpointercapture = (e) => {
  fingers.delete(e.pointerId)
  drag = fingers.values().next().value
}
canvas.onwheel = (e) => (view.zoom = clamp(view.zoom * Math.exp(e.deltaY * 0.001), 0.3, 2.5))
canvas.ondblclick = () => resetView(view.id)
const stick = $('stick')
stick.onpointerdown = (e) => {
  stick.setPointerCapture(e.pointerId)
  steer(e)
}
function steer(e) {
  const r = stick.getBoundingClientRect()
  touch.x = clamp((e.clientX - r.x - r.width / 2) / 32, -1, 1)
  touch.z = clamp((e.clientY - r.y - r.height / 2) / 32, -1, 1)
  stick.firstChild.style.transform = 'translate(' + touch.x * 30 + 'px,' + touch.z * 30 + 'px)'
}
stick.onpointermove = (e) => {
  if (stick.hasPointerCapture(e.pointerId)) steer(e)
}
stick.onlostpointercapture = () => {
  touch.x = touch.z = 0
  stick.firstChild.style.transform = ''
}
qa('[data-burn]').forEach((b) => {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId)
    touch.burn = +b.dataset.burn
  }
  b.onlostpointercapture = () => (touch.burn = 0)
})
function result() {
  let c = game.catches.at(-1)
  if (!c)
    return panel(
      'Mission complete',
      '<p>Both vehicles are home. Fly through the two catches to earn a recovery score.</p>',
      [
        ['Fly again', () => go(start)],
        ['Mission menu', () => go()],
      ],
    )
  const rows = game.catches
    .map(
      (v) =>
        '<label>' +
        (v.ship ? 'Starship' : 'Super Heavy') +
        '<b>' +
        v.error.toFixed(2) +
        ' m offset</b></label>',
    )
    .join('')
  const msg = game.failed
    ? (c.ship ? 'Starship' : 'Super Heavy') +
      ' was lost. ' +
      c.cause +
      ' · ' +
      c.velocity.toFixed(1) +
      ' m/s at ' +
      c.angle.toFixed(1) +
      '° tilt. Aim within ' +
      game.skill.reach +
      ' m, below ' +
      game.skill.speed +
      ' m/s and under ' +
      game.skill.angle +
      '° tilt.'
    : 'Recovery score &nbsp; ' +
      Math.round(game.catches.reduce((a, b) => a + b.score, 0) / game.catches.length) +
      ' / 100'
  panel(game.failed ? 'Missed catch' : 'Mission complete', rows + '<p>' + msg + '</p>', [
    [
      game.failed ? 'Retry catch' : 'Fly again',
      () => {
        const previous = game.failed && c.ship ? game.catches.slice(0, -1) : []
        go(game.failed ? (c.ship ? 171 : 69) : start)
        game.catches = previous
      },
    ],
    ['Mission menu', () => go()],
  ])
}
const time = (n) =>
  [Math.floor(n / 3600), Math.floor((n % 3600) / 60), Math.floor(n % 60)]
    .map((v) => String(v).padStart(2, '0'))
    .join(':')
const set = (id, v) => {
  if ($(id).textContent !== v) $(id).textContent = v
}
let guideTip = ''
function hud(s) {
  set('stage', s.ship ? 'STARSHIP  /  S43' : s.t < 37 ? 'STARSHIP  /  FLIGHT 16' : 'SUPER HEAVY  /  B23')
  set('phase', s.phase)
  set('timer', 'T' + (s.t < 0 ? '−' : '+') + time(Math.abs(s.mission) + 1e-6))
  $('align').hidden = !s.landing
  if (s.landing) {
    const x = s.trackX ?? game.x,
      z = s.trackZ ?? game.z
    const err = Math.hypot(x, z)
    const near = s.pins && s.pins.gap < 2.5
    const { reach, speed, angle } = game.skill ?? levels.assisted
    const good = err <= reach && (!near || (s.pins.speed <= speed && s.pins.angle <= angle))
    const marker = $('scope').firstElementChild
    // The green circle is the arms' reach. Beyond it the scale closes up, so a far dot stays on the dial.
    const far = err <= reach ? (17 * err) / reach : 17 + 27 * (1 - Math.exp((reach - err) / 3.2)),
      k = err ? ((far / err) * $('scope').offsetWidth) / 116 : 0
    marker.style.transform = 'translate(' + x * k + 'px,' + z * k + 'px)'
    const push = Math.hypot(s.wind?.x ?? 0, s.wind?.z ?? 0),
      arrow = $('scope').lastElementChild
    arrow.hidden = push < 6
    arrow.style.transform =
      'rotate(' +
      Math.atan2(s.wind?.z ?? 0, s.wind?.x ?? 0) +
      'rad) scaleX(' +
      clamp(push / 32, 0.35, 1.6) +
      ')'
    marker.style.setProperty('--heading', Math.atan2(game.vz, game.vx) + 'rad')
    marker.style.setProperty('--drift', Math.min(30, Math.hypot(game.vx, game.vz) * 10) + 'px')
    set(
      'signal',
      err.toFixed(1) +
        ' M OFFSET\n' +
        (s.pins
          ? Math.max(0, s.pins.gap).toFixed(1) +
            ' M TO ARMS\n' +
            (s.vertical > 0 ? '↑ ' : '↓ ') +
            Math.abs(s.vertical).toFixed(1) +
            ' M/S'
          : 'ALIGNMENT'),
    )
    $('signal').style.color = good ? '#bdffdf' : '#ffb38b'
    marker.style.background = good ? '#a1ffce' : '#ff632b'
  }
  const alt = s.alt + (s.dynamic ? 0 : game.dy)
  const speed = s.dynamic
    ? s.speed
    : Math.hypot(s.speed + (s.landing ? -1 : 1) * game.vy * 3.6, game.vx * 3.6, game.vz * 3.6)
  const html = [
    [alt < 1000 ? Math.round(alt) : (alt / 1000).toFixed(1), 'ALTITUDE', alt < 1000 ? 'm' : 'km'],
    [Math.round(speed).toLocaleString('en-US'), 'SPEED', 'km/h'],
    [s.engines, 'ENGINES', ''],
    s.dynamic ? [Math.round(s.throttle * 100), 'THROTTLE', '%'] : [Math.round(game.trim * 20), 'TRIM', '%'],
  ]
    .map(
      ([v, l, u]) =>
        '<div><div class="label">' + l + '</div><strong>' + v + '</strong><span>' + u + '</span></div>',
    )
    .join('')
  if ($('instruments').innerHTML !== html) $('instruments').innerHTML = html
  const tip = game.failed
    ? s.crash?.boom === null
      ? 'MISSED THE ARMS'
      : 'VEHICLE LOST'
    : s.remaining <= 0
      ? s.ship
        ? 'SHIP SECURED'
        : 'BOOSTER SECURED   /   TRANSFERRING TO STARSHIP'
      : s.landing
        ? 'CENTER THE DOT  /  WITHIN ' + game.skill.reach + ' M, BELOW ' + game.skill.speed + ' M/S'
        : '<kbd>WASD</kbd>STEER<kbd>SHIFT / CTRL</kbd>TRIM<kbd>C</kbd>CAMERA'
  if (guideTip !== tip) $('guide').innerHTML = guideTip = tip
  // The key hints step aside once flying is under way, and return on each new leg.
  $('guide').classList.toggle('quiet', !s.landing && s.remaining > 0 && s.t > 9 && !(s.t > 100 && s.t < 107))
  $('progress').style.setProperty('--t', ((s.t + 8) / 207) * 100 + '%')
}
let last = performance.now()
function loop(now) {
  let dt = clamp((now - last) / 1000, 0, 0.1)
  last = now
  if (running && dialog.open) hear(game.telemetry(), false)
  document.body.classList.toggle('idle', live() && !dialog.open && now > awake)
  if (running && !dialog.open) {
    clock += dt
    if (!menu) {
      const on = (a, b) => +(keys[a] || keys[b] || false)
      input.x = touch.x + on('d', 'arrowright') - on('a', 'arrowleft')
      input.z = touch.z + on('s', 'arrowdown') - on('w', 'arrowup')
      input.burn = touch.burn + on('shift', '=') - on('control', '-')
      for (let t = dt * rate; t > 0; t -= 1 / 90) game.step(Math.min(t, 1 / 90), input)
    }
    let s = world.draw(game, menu, view, clock)
    hear(s, true)
    if (live()) programme(s)
    else if (!menu) hud(s)
    if (game.over || game.done) result()
  }
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
if (import.meta.env.DEV)
  window.sim = {
    world,
    get game() {
      return game
    },
    cast(v) {
      sound = false
      go({ v })
      running = false
      this.render()
    },
    seek(t) {
      go(-8)
      // Nobody is steering on the way there.
      game.level = 'assisted'
      this.advance(t)
      game.level = level
      running = false
      this.render()
    },
    advance(t) {
      while (game.t < t - 1e-7 && !game.done && !game.failed)
        game.step(Math.min(t - game.t, 1 / 90), { x: 0, z: 0, burn: 0 })
      if (Math.abs(game.t - t) < 1e-7) game.t = t
    },
    render() {
      let s = world.draw(game, menu, view, clock)
      if (live()) programme(s)
      else if (!menu) hud(s)
    },
    menu() {
      go()
      running = false
      this.render()
    },
    run() {
      running = true
    },
    get view() {
      return view
    },
  }
