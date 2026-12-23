import * as React from "react"

// Each activity and how long it runs (ms), matching its animation in frame.css.
const ACTIVITIES = { ear: 900, yawn: 2200, scan: 4000, bug: 4500, phish: 5000 }
const WAKE_DISTANCE = 120 // px
const ROAM = 340 // px the cat walks within; the room right of it stays free for the bug and the bait
const MIN_WALK = 70 // px

// the walk, in the drawing's units
const SPEED = 18 // px per second at most
const UNIT = 56 / 48 // px per drawing unit
const HALF_STEP = 3
const GROUND_PART = 0.64 // the part of a step a paw stays down
const STEP = (2 * HALF_STEP) / GROUND_PART
const FLOOR = 34.1
// paws land hind, front, hind, front, a quarter step apart
const LEGS = [
  { hip: 13.2, bend: -1, shift: 0.5 },
  { hip: 33.7, bend: 1, shift: 0.75 },
  { hip: 13.2, bend: -1, shift: 0 },
  { hip: 33.7, bend: 1, shift: 0.25 },
]
// it ducks, changes pose at the lowest point and comes up again: no fading (owner)
const DUCK = [{ transform: "none" }, { transform: "scaleY(.76)", offset: 0.35 }, { transform: "scaleY(1.05)", offset: 0.7 }, { transform: "none" }]
const DUCK_MS = 380

// crypto's generator, so nobody can predict the cat (owner)
const randomBetween = (low, high) => low + (crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * (high - low)
const fixed = value => value.toFixed(2)

/** A shuffled copy of the activity names: one round. */
function newRound() {
  const names = Object.keys(ACTIVITIES)
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(randomBetween(0, i + 1))
    ;[names[i], names[j]] = [names[j], names[i]]
  }
  return names
}

/** Returns the function that draws the walking cat at `stride` steps walked. */
function walkPainter(cat) {
  const body = cat.querySelector(".bd")
  const head = cat.querySelector(".wh")
  const tail = cat.querySelector(".tl")
  const legs = [...cat.querySelectorAll(".lg")]
  return stride => {
    const turn = stride * 2 * Math.PI
    const bob = 0.35 * Math.sin(2 * turn)
    legs.forEach((leg, i) => {
      const { hip, bend, shift } = LEGS[i]
      const phase = (stride + shift) % 1
      const down = phase < GROUND_PART
      const airborne = down ? 0 : (phase - GROUND_PART) / (1 - GROUND_PART) // 0 to 1 while lifted
      const lift = Math.sin(Math.PI * airborne)
      // the step follows the distance walked, so a paw on the ground stays put
      const pawX = hip + (down ? HALF_STEP * (1 - (2 * phase) / GROUND_PART) : -HALF_STEP * Math.cos(Math.PI * airborne))
      const pawY = FLOOR - 1.7 * lift
      const kneeX = (hip + pawX) / 2 + bend * (0.5 + 1.2 * lift)
      leg.setAttribute("d", `M${fixed(hip)} ${fixed(25 + bob)}Q${fixed(kneeX)} ${fixed((25 + pawY) / 2)} ${fixed(pawX)} ${fixed(pawY)}h${fixed(0.9 - 0.4 * lift)}`)
    })
    body.setAttribute("transform", `translate(0 ${fixed(bob)})`)
    head.setAttribute("transform", `translate(${fixed(0.35 * Math.sin(2 * turn + 0.8))} ${fixed(bob * 0.4)})`)
    const sway = Math.sin(turn)
    const lag = Math.sin(turn - 1)
    tail.setAttribute("d", `M10.500 19C3.500 ${fixed(19 + sway * 0.5)} 4.500 ${fixed(12 + sway)} 2 ${fixed(8 + lag)}C.8 ${fixed(6 + lag)} -1.200 ${fixed(5.5 + lag * 1.5)} -2.500 ${fixed(7 + lag * 1.8)}`)
  }
}

/** Starts the cat's life on its <svg>; returns the function that stops it. */
function animate(cat) {
  const box = cat.parentNode
  const face = cat.querySelector(".face")
  const zz = cat.querySelector(".zz")
  const eyes = cat.querySelector(".eyes")
  const drawWalk = walkPainter(cat)
  // every visit starts at another spot, facing either way, walking or already busy (owner)
  let x = randomBetween(0, ROAM)
  let direction = randomBetween(0, 1) < 0.5 ? -1 : 1
  let stride = randomBetween(0, 1)
  let round = newRound()
  let changing = false
  let timer = 0
  let frame = 0

  const after = (ms, next) => {
    clearTimeout(timer)
    timer = setTimeout(next, ms)
  }
  // style property, not a style attribute: the CSP allows it
  const place = () => cat.style.setProperty("transform", `translateX(${fixed(x)}px)`)
  const turnAround = () => {
    face.setAttribute("transform", direction < 0 ? "translate(48 0) scale(-1 1)" : "")
    zz.setAttribute("transform", direction < 0 ? "translate(87 0) scale(-1 1)" : "") // the z stays readable
  }
  const change = (pose, then) => {
    changing = true
    box.animate(DUCK, { duration: DUCK_MS, easing: "ease-in-out" })
    after(DUCK_MS * 0.35, () => {
      changing = false
      cat.dataset.pose = pose
      turnAround()
      then()
    })
  }
  const sleep = () => {
    delete cat.dataset.act
    change("sleep", () => after(randomBetween(6000, 10000), wake))
  }
  const wake = () =>
    change("sit", () => {
      if (!round.length) round = newRound()
      rest()
    })
  const walkTo = (target, then) => {
    direction = target < x ? -1 : 1
    let speed = 0
    let last = 0
    const step = now => {
      const seconds = Math.min(0.05, (now - last) / 1000)
      const left = (target - x) * direction
      last = now
      speed += (Math.min(SPEED, 7 + left * 1.5) - speed) * Math.min(1, seconds * 5) // eases in and out
      const moved = Math.min(speed * seconds, left)
      x += direction * moved
      stride += moved / UNIT / STEP
      drawWalk(stride)
      place()
      if (left < 0.2) change("sit", then)
      else frame = requestAnimationFrame(step)
    }
    change("walk", () => {
      last = performance.now()
      frame = requestAnimationFrame(step)
    })
  }
  const newSpot = () => {
    const spot = randomBetween(0, ROAM - 2 * MIN_WALK)
    return spot > x - MIN_WALK ? Math.min(ROAM, spot + 2 * MIN_WALK) : spot
  }
  // every round holds each activity once, then it sleeps
  const rest = () => {
    delete cat.dataset.act
    after(randomBetween(600, 1500), () => (round.length ? walkTo(newSpot(), () => after(randomBetween(500, 1200), act)) : sleep()))
  }
  const act = () => {
    const activity = round.pop()
    cat.dataset.act = activity
    after(ACTIVITIES[activity], rest)
  }
  // awake: the eyes follow the mouse; asleep: a mouse coming near wakes it
  const onMouseMove = event => {
    const bounds = cat.getBoundingClientRect()
    const dx = event.clientX - (bounds.left + bounds.width * (direction > 0 ? 0.78 : 0.22)) // the head
    const dy = event.clientY - (bounds.top + bounds.height * 0.3)
    const distance = Math.hypot(dx, dy) || 1
    if (distance < WAKE_DISTANCE && cat.dataset.pose === "sleep" && !changing) wake()
    const reach = Math.min(1, distance / 40)
    eyes.style.transform = `translate(${fixed(((direction * dx) / distance) * reach * 1.8)}px,${fixed((dy / distance) * reach * 1.2)}px)`
  }

  window.addEventListener("mousemove", onMouseMove, { passive: true })
  cat.dataset.pose = "sit"
  turnAround()
  drawWalk(stride)
  place()
  if (randomBetween(0, 1) < 0.5) walkTo(newSpot(), act)
  else act()

  return () => {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    box.getAnimations().forEach(animation => animation.cancel())
    window.removeEventListener("mousemove", onMouseMove)
    delete cat.dataset.act
    delete cat.dataset.pose
  }
}

/** Desktop only (frame.css .ct): a cat living on the top bar's bottom line. Decoration, so
    hidden from screen readers. It changes by data attributes, not React state, and has no
    pose (so does not show) until the browser picks its random start. */
export default function HeaderCat() {
  const catRef = React.useRef(null)

  React.useEffect(() => {
    const cat = catRef.current
    // reduced motion: a still, sleeping cat
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cat.dataset.pose = "sleep"
      return
    }
    const narrow = window.matchMedia("(max-width: 1180px)") // as frame.css, where the cat is hidden
    let stop
    const update = () => {
      stop?.()
      stop = narrow.matches ? undefined : animate(cat)
    }
    update()
    narrow.addEventListener("change", update)
    return () => {
      narrow.removeEventListener("change", update)
      stop?.()
    }
  }, [])

  return (
    <div className="ct" aria-hidden="true">
      <svg ref={catRef} className="cat" viewBox="0 0 48 36" width="56" height="42">
        <g className="face">
          <g className="p-walk">
            <path className="lg far" />
            <path className="lg far" />
            <g className="bd">
              <path className="tl" />
              <path className="fl" d="M8.25 22.00C8.00 16.75 12.00 14.50 17.00 14.90C22.00 15.35 27.00 15.65 32.00 14.30C37.00 13.20 39.25 16.50 38.65 20.50C38.00 25.50 34.25 27.65 29.75 27.25C25.50 26.85 21.75 26.80 17.75 27.50C12.50 28.60 8.50 26.75 8.25 22.00Z" />
            </g>
            <path className="lg" />
            <path className="lg" />
            <g className="wh">
              <g transform="translate(40.700 13) scale(.93) translate(-32.500 -10.500)">
                <path className="fl" d="M26.100 9L26.500 1.500L32 5.500ZM38.900 9L38.500 1.500L33 5.500Z" />
                <path className="fl" d="M26 9C26 6 29 4.800 32.500 4.800S39 6 39 9A6.500 6.500 0 1 1 26 9Z" />
                <circle className="ey" cx="32" cy="10.800" r="1.300" />
                <circle className="ey" cx="36.800" cy="10.800" r="1.300" />
              </g>
            </g>
          </g>
          <g className="p-sit" transform="translate(5 1)">
            <path className="ln sway" d="M17 33C10 35 5 32 7 26" />
            <path className="fl" d="M14 35C12 25 19 15 28 15L35 17C37 23 36 30 36 35Z" />
            <path className="ln paw" d="M33 25V32.500" />
            <g className="hd">
              <path className="fl" d="M26.100 9L26.500 1.500L32 5.500Z" />
              <path className="fl ear" d="M38.900 9L38.500 1.500L33 5.500Z" />
              <path className="fl" d="M26 9C26 6 29 4.800 32.500 4.800S39 6 39 9A6.500 6.500 0 1 1 26 9Z" />
              <g className="look">
                <g className="eyes">
                  <circle className="ey" cx="30" cy="10.500" r="1.300" />
                  <circle className="ey" cx="35" cy="10.500" r="1.300" />
                </g>
              </g>
              <path className="cl shut" d="M28.500 10.500Q30 9 31.500 10.500M33.500 10.500Q35 9 36.500 10.500" />
              <ellipse className="yw" cx="32.500" cy="14" rx="1.700" ry="2" />
            </g>
            <g className="scan">
              <path d="M44 5A9 9 0 0 1 44 17" />
              <path d="M48 2A13 13 0 0 1 48 20" />
              <path d="M52 -1A17 17 0 0 1 52 23" />
            </g>
            <g className="bug">
              <path className="bl b2" d="M-1.800 -.400V1.800" />
              <path className="bl" d="M1.400 -.400V1.800" />
              <path className="bl b2" d="M4.400 -.400V1.800" />
              <g className="bb">
                <path d="M-5 -3.500Q-6 -6 -7.500 -6.500M-4.500 -4Q-4.500 -6.500 -5.500 -8" />
                <ellipse cx="1" cy="-2.800" rx="4" ry="2.700" />
                <circle cx="-3.800" cy="-2.500" r="1.900" />
                <path className="sp" d="M1 -5.400V-.2" />
              </g>
              <path className="bl" d="M-2.400 -.400V1.800" />
              <path className="bl b2" d="M.8 -.400V1.800" />
              <path className="bl" d="M3.800 -.400V1.800" />
            </g>
            <g className="fish">
              <path className="line" d="M58 -14V9Q58 12 55.500 11" />
              <path className="fb" d="M50 15C52 10.500 58 10.500 61 15L65 12V18L61 15C58 19.500 52 19.500 50 15Z" />
              <circle className="ey2" cx="53.500" cy="14.300" r=".8" />
            </g>
          </g>
          <g className="p-sleep" transform="translate(3 1)">
            <g className="br">
              <path className="fl" d="M6 35C4 25 13 19 22 19C31 19 36 24 37 35Z" />
            </g>
            <path className="fl" d="M29 25L29.500 19L33.500 22H37L41 19L41.500 26.500A6.300 6.300 0 0 1 35 35A6.300 6.300 0 0 1 29 28Z" />
            <path className="cl" d="M31.500 28.500Q33 30 34.500 28.500M36.500 28.500Q38 30 39.500 28.500" />
            <g className="zz">
              <text className="z" x="40" y="15">z</text>
              <text className="z z2" x="43" y="9">z</text>
            </g>
          </g>
        </g>
      </svg>
    </div>
  )
}
