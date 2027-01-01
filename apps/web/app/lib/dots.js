// The word «mashiro» made of halftone dots. The pointer pushes them apart and lights them up,
// a click sends a ring through the word. The loop sleeps as soon as every dot is at rest.
const reach = 92
const ringLife = 1.25

export function dotWord(canvas, text = 'mashiro') {
  const context = canvas?.getContext('2d')
  if (!context) return
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const pointer = { x: -9999, y: -9999, power: 0, inside: false }
  let dots = new Float32Array(0) // home x, home y, radius, dx, dy, vx, vy, heat
  let count = 0, width = 0, height = 0, cell = 8, frame = 0, last = 0, seen = false, born = 0
  let rings = []
  let accent = '#ff9ccb', ink = '#fafafa'

  function layout() {
    const box = canvas.getBoundingClientRect()
    if (!box.width || (box.width === width && count)) return
    const probe = document.createElement('canvas')
    const pen = probe.getContext('2d', { willReadFrequently: true })
    if (!pen) return
    width = box.width
    cell = Math.max(4.6, width / 168)
    const face = size => `800 ${size}px "Manrope Variable", sans-serif`
    pen.font = face(100)
    const size = 100 * width * .985 / pen.measureText(text).width
    pen.font = face(size)
    const metrics = pen.measureText(text)
    const pad = cell * 1.5
    height = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent + pad * 2)
    canvas.style.height = height + 'px'
    const ratio = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    context.setTransform(ratio, 0, 0, ratio, 0, 0)

    // One pixel per dot: the browser averages the letter inside each cell.
    const columns = Math.ceil(width / cell), rows = Math.ceil(height / cell)
    const fine = 4
    probe.width = columns * fine
    probe.height = rows * fine
    pen.scale(fine / cell, fine / cell)
    pen.font = face(size)
    pen.fillText(text, (width - metrics.width) / 2, pad + metrics.actualBoundingBoxAscent)
    const { data } = pen.getImageData(0, 0, probe.width, probe.height)
    const list = []
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      let sum = 0
      for (let y = 0; y < fine; y++) for (let x = 0; x < fine; x++) {
        sum += data[((row * fine + y) * probe.width + column * fine + x) * 4 + 3]
      }
      const cover = sum / (255 * fine * fine)
      if (cover < .16) continue
      // The size follows a slow sound wave, so the word is not a flat grid.
      const wave = .5 + .5 * Math.sin(column * .085 + Math.sin(row * .21) * 1.3)
      list.push((column + .5) * cell, (row + .5) * cell, cell * (.17 + .27 * wave) * Math.min(1, cover * 1.25), 0, 0, 0, 0, 0)
    }
    dots = new Float32Array(list)
    count = list.length / 8
    if (seen) wake()
  }

  function step(now) {
    frame = 0
    const dt = Math.min((now - last) / 1000 || .016, .033)
    last = now
    const age = calm.matches ? 9 : (now - born) / 1000
    rings = rings.filter(ring => (ring.age += dt) < ringLife)
    pointer.power += ((pointer.inside ? 1 : 0) - pointer.power) * Math.min(1, dt * 9)
    let moving = age < 1.9 || rings.length > 0
    const plain = new Path2D()
    const lit = [new Path2D(), new Path2D(), new Path2D(), new Path2D()]
    const damping = Math.exp(-dt * 7.5)
    for (let i = 0; i < count * 8; i += 8) {
      const homeX = dots[i], homeY = dots[i + 1]
      let radius = dots[i + 2], heat = 0
      let ax = -dots[i + 3] * 95, ay = -dots[i + 4] * 95
      const px = homeX + dots[i + 3] - pointer.x, py = homeY + dots[i + 4] - pointer.y
      const near = px * px + py * py
      if (near < reach * reach && pointer.power > .01) {
        const far = Math.sqrt(near) + .01
        const force = (1 - far / reach) ** 2 * pointer.power
        ax += px / far * force * 5200
        ay += py / far * force * 5200
        heat = Math.min(1, (1 - far / reach) * 1.6) * pointer.power
      }
      for (const ring of rings) {
        const rx = homeX - ring.x, ry = homeY - ring.y
        const far = Math.sqrt(rx * rx + ry * ry) + .01
        const off = (far - ring.age * 760) / 46
        if (off > 2.4 || off < -2.4) continue
        const force = Math.exp(-off * off) * (1 - ring.age / ringLife)
        ax += rx / far * force * 3400
        ay += ry / far * force * 3400
        heat = Math.max(heat, force)
        radius *= 1 + force * .55
      }
      const vx = dots[i + 5] = (dots[i + 5] + ax * dt) * damping
      const vy = dots[i + 6] = (dots[i + 6] + ay * dt) * damping
      dots[i + 3] += vx * dt
      dots[i + 4] += vy * dt
      // Colour fades slower than the dot returns: the pointer leaves a trail.
      dots[i + 7] = Math.max(heat, dots[i + 7] - dt * 1.5)
      if (!moving && (Math.abs(vx) + Math.abs(vy) > .6 || dots[i + 7] > .01)) moving = true
      if (age < 1.9) {
        const t = Math.min(1, Math.max(0, (age - homeX / width * .75) / .7))
        radius *= 1 - (1 - t) ** 3
      }
      if (radius < .08) continue
      const x = homeX + dots[i + 3], y = homeY + dots[i + 4]
      const path = dots[i + 7] > .06 ? lit[Math.min(3, Math.floor(dots[i + 7] * 4))] : plain
      path.moveTo(x + radius, y)
      path.arc(x, y, radius, 0, 6.2832)
    }
    context.clearRect(0, 0, width, height)
    context.fillStyle = ink
    context.globalAlpha = .5
    context.fill(plain)
    lit.forEach((path, i) => {
      context.globalAlpha = .55
      context.fillStyle = ink
      if (i < 2) context.fill(path)
      context.fillStyle = accent
      context.globalAlpha = .35 + i * .2167
      context.fill(path)
    })
    context.globalAlpha = 1
    if (moving || pointer.inside) wake()
  }
  function wake() {
    if (!frame && seen && !document.hidden) frame = requestAnimationFrame(step)
  }

  const place = event => {
    const box = canvas.getBoundingClientRect()
    pointer.x = event.clientX - box.left
    pointer.y = event.clientY - box.top
  }
  const listeners = {
    pointermove(event) { place(event); pointer.inside = !calm.matches; wake() },
    pointerleave() { pointer.inside = false; wake() },
    pointerup(event) { if (event.pointerType !== 'mouse') { pointer.inside = false; wake() } },
    pointercancel() { pointer.inside = false; wake() },
    pointerdown(event) {
      if (calm.matches) return
      place(event)
      rings = [...rings.slice(-3), { x: pointer.x, y: pointer.y, age: 0 }]
      wake()
    },
  }
  for (const [name, listener] of Object.entries(listeners)) canvas.addEventListener(name, listener, { passive: true })
  const visible = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !seen && !born) born = performance.now()
    seen = entry.isIntersecting
    if (seen) { last = performance.now(); wake() }
  }, { threshold: .15 })
  const resized = new ResizeObserver(() => layout())
  const style = getComputedStyle(document.documentElement)
  accent = style.getPropertyValue('--mashiro-accent').trim() || accent
  let stopped = false
  document.fonts.load('800 40px "Manrope Variable"', text).catch(() => {}).then(() => {
    if (stopped) return
    layout()
    resized.observe(canvas)
    visible.observe(canvas)
  })
  return () => {
    stopped = true
    cancelAnimationFrame(frame)
    visible.disconnect()
    resized.disconnect()
    for (const [name, listener] of Object.entries(listeners)) canvas.removeEventListener(name, listener)
  }
}
