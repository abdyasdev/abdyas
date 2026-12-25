// The header logo is this cat at rest: it turns into the cat, which walks, plays and naps on the top
// bar. It becomes the logo again only when the reader drags it back there (owner).
// On a post it stays in the logo's place: it only comes out to greet (lib/post-greetings.js).
// Copyright (c) 2026 abdyas.dev, all rights reserved (see LICENSE).
import * as React from "react"

import { LOGO } from "../lib/logo"
import { watchPost } from "../lib/post-greetings"
import { CAT_UNIT, createMorph, onPixel, TAIL_REST } from "../lib/logo-morph"

// Each activity and how long it runs (ms), matching its animation in frame.css.
const ACTIVITIES = { greet: 2800, ear: 900, yawn: 2200, scan: 4000, bug: 4500, phish: 5000 }
const MORPH_MS = 2000 // logo to cat, and back
const FIRST_OUTING = 4000 // ms after the page opens
const NAP = [6000, 10000] // ms
const WAKE_DISTANCE = 120 // px
const LOGO_REST = [30000, 45000] // ms the logo stays after the cat was brought home
// The walk is a flip-book: one finished picture (a PNG) with every moment of a step, which the browser
// only slides along. In Brave that costs a third less than sliding a drawing (SVG).
const STEP_FRAMES = 36 // pictures of one step
const EYES_OPEN = [1, 0.55, 0.1] // a row of pictures each, for the blink
const CELL = [54, 36] // one picture, in drawing units; .p-walk in frame.css is its window
const BOOK_SIZE = [STEP_FRAMES * CELL[0] * CAT_UNIT, EYES_OPEN.length * CELL[1] * CAT_UNIT] // px
const CELL_LEFT = 6 // units of it left of the cat's box, for the tail
const SAMPLES = 60 // positions a second in a planned walk
const BLINK_EVERY = 4000 // ms
const BLINK_MS = 240
const DRAG_START = 4 // px the mouse moves before a press becomes a drag
const HOME_PULL = 40 // px from its place in the logo at which a dragged cat snaps to it
const HEAD_X = 43.75 // px from the cat's left edge to the middle of its sitting head, facing right
const ROAM = 340 // px the cat walks within; the room right of it stays free for the bug and the bait
const MIN_WALK = 70 // px
const CAT_WIDTH = 56 // px
const EYE_WAIT = 32 // ms between two moves of the eyes: about 30 a second is smooth, and more only costs
const EYE_GLIDE = 0.29 // of the way left, each time: they arrive in about a quarter of a second
// narrow screens: the cat lives between the word "blog" and the first button
const NARROW = "(max-width: 1180px)" // as frame.css .ct
const BUTTON_GAP = 4 // px
const REACH = { bug: 138, phish: 84, scan: 74 } // px an activity takes, from the cat's back to where its guest appears

// the walk, in the drawing's units
const SPEED = 18 // px per second at most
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
const BODY = "M8.25 22C8 16.75 12 14.5 17 14.9C22 15.35 27 15.65 32 14.3C37 13.2 39.25 16.5 38.65 20.5C38 25.5 34.25 27.65 29.75 27.25C25.5 26.85 21.75 26.8 17.75 27.5C12.5 28.6 8.5 26.75 8.25 22Z"
const EARS = "M26.1 9L26.5 1.5L32 5.5ZM38.9 9L38.5 1.5L33 5.5Z"
const HEAD = "M26 9C26 6 29 4.8 32.5 4.8S39 6 39 9A6.5 6.5 0 1 1 26 9Z"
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

/** Draws one picture of the walking cat: `stride` steps walked, `open` how far its eyes are. */
function drawStep(context, stride, open, { cat, background }) {
  const turn = stride * 2 * Math.PI
  const bob = 0.35 * Math.sin(2 * turn)
  const drawLeg = ({ hip, bend, shift }) => {
    const phase = (stride + shift) % 1
    const down = phase < GROUND_PART
    const airborne = down ? 0 : (phase - GROUND_PART) / (1 - GROUND_PART) // 0 to 1 while lifted
    const lift = Math.sin(Math.PI * airborne)
    // the step follows the distance walked, so a paw on the ground stays put
    const pawX = hip + (down ? HALF_STEP * (1 - (2 * phase) / GROUND_PART) : -HALF_STEP * Math.cos(Math.PI * airborne))
    const pawY = FLOOR - 1.7 * lift
    const kneeX = (hip + pawX) / 2 + bend * (0.5 + 1.2 * lift)
    context.lineWidth = 3.8
    context.stroke(new Path2D(`M${hip} ${25 + bob}Q${kneeX} ${(25 + pawY) / 2} ${pawX} ${pawY}h${0.9 - 0.4 * lift}`))
  }
  context.lineCap = context.lineJoin = "round"
  context.fillStyle = cat
  context.strokeStyle = `color-mix(in srgb, ${cat} 72%, ${background})` // the two legs behind
  LEGS.slice(0, 2).forEach(drawLeg)

  context.strokeStyle = cat
  const sway = Math.sin(turn)
  const lag = Math.sin(turn - 1)
  context.save()
  context.translate(0, bob)
  context.lineWidth = 3
  context.stroke(new Path2D(`M10.5 19C3.5 ${19 + sway * 0.5} 4.5 ${12 + sway} 2 ${8 + lag}C.8 ${6 + lag} -1.2 ${5.5 + lag * 1.5} -2.5 ${7 + lag * 1.8}`))
  context.fill(new Path2D(BODY))
  context.restore()
  LEGS.slice(2).forEach(drawLeg)

  context.save()
  context.translate(40.7 + 0.35 * Math.sin(2 * turn + 0.8), 13 + bob * 0.4)
  context.scale(0.93, 0.93)
  context.translate(-32.5, -10.5)
  context.fill(new Path2D(EARS))
  context.fill(new Path2D(HEAD))
  context.fillStyle = background
  for (const eyeX of [32, 36.8]) {
    context.beginPath()
    context.ellipse(eyeX, 10.8, 1.3, 1.3 * open, 0, 0, 2 * Math.PI)
    context.fill()
  }
  context.restore()
}

/** The flip-book as a PNG, in these colours and as sharp as this screen. */
function drawFlipBook(colors) {
  const canvas = document.createElement("canvas")
  const density = window.devicePixelRatio
  canvas.width = Math.round(BOOK_SIZE[0] * density)
  canvas.height = Math.round(BOOK_SIZE[1] * density)
  const context = canvas.getContext("2d")
  context.scale((canvas.width / BOOK_SIZE[0]) * CAT_UNIT, (canvas.height / BOOK_SIZE[1]) * CAT_UNIT)
  EYES_OPEN.forEach((open, row) => {
    for (let i = 0; i < STEP_FRAMES; i++) {
      context.save()
      context.translate(i * CELL[0] + CELL_LEFT, row * CELL[1])
      drawStep(context, i / STEP_FRAMES, open, colors)
      context.restore()
    }
  })
  return canvas.toDataURL()
}

/** Keeps the flip-book right for the theme and the zoom; returns the function that ends it. */
function keepFlipBook(book) {
  let drawnFor
  const update = () => {
    const style = getComputedStyle(book)
    const colors = { cat: style.color, background: style.getPropertyValue("--mui-palette-background-default").trim() }
    const wanted = [colors.cat, colors.background, window.devicePixelRatio].join()
    if (wanted === drawnFor) return
    drawnFor = wanted
    book.src = drawFlipBook(colors)
  }
  Object.assign(book.style, { width: `${BOOK_SIZE[0]}px`, height: `${BOOK_SIZE[1]}px` })
  update()
  const theme = new MutationObserver(update)
  theme.observe(document.documentElement, { attributes: true })
  window.addEventListener("resize", update)
  return () => {
    theme.disconnect()
    window.removeEventListener("resize", update)
  }
}

/** Starts the cat's life: `cat` its box, `drawing` the one that draws the change from the logo.
    The header's data-morph says who shows (frame.css): home (logo), out, away (cat), in.
    Returns the function that stops it. */
function animate(cat, drawing, onPost) {
  const box = cat.parentNode
  const book = cat.querySelector(".book")
  const bookRows = cat.querySelector(".rows")
  const sittingEyes = cat.querySelectorAll(".p-sit .ey")
  const eyes = cat.querySelector(".eyes")
  const tail = cat.querySelector(".sway")
  const header = cat.closest("header")
  const mark = header.querySelector(".mk .mark")
  const dropFlipBook = onPost ? undefined : keepFlipBook(book)
  const morph = createMorph({ drawing, mark, outline: header.querySelector(".mk .ghost"), cat })
  let x = 0
  let homeX = 0
  let direction = 1
  let stride = 0
  let round = []
  let changing = false
  let timer = 0
  let endMorph // takes the running change away
  let blinkTimer = 0
  let looking = [0, 0] // where the eyes look, in the drawing's units
  let mouse // its last place: [x, y]
  let eyeTimer = 0
  let walk // the walk under way: { plan, slide, steps }; undefined while it stands

  const after = (ms, next) => {
    clearTimeout(timer)
    timer = setTimeout(next, ms)
  }
  // style property, not a style attribute: the CSP allows it
  const place = () => cat.style.setProperty("transform", `translateX(${fixed(x)}px)`)
  const turnAround = () => (cat.dataset.facing = direction < 0 ? "left" : "right")
  const picture = steps => `translateX(${-(Math.round(steps * STEP_FRAMES) % STEP_FRAMES) * CELL[0] * CAT_UNIT}px)`
  const showStep = () => book.style.setProperty("transform", picture(stride))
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
  /** The whole walk worked out ahead, so the browser can play it without this script. */
  const planWalk = target => {
    const plan = [{ x, stride }]
    let speed = 0
    let left = Math.abs(target - x)
    while (left >= 0.2) {
      speed += ((Math.min(SPEED, 7 + left * 1.5) - speed) * 5) / SAMPLES // eases in and out
      const moved = Math.min(speed / SAMPLES, left)
      const before = plan.at(-1)
      left -= moved
      plan.push({ x: before.x + direction * moved, stride: before.stride + moved / CAT_UNIT / STEP })
    }
    return plan
  }
  /** Ends the walk where it is now. */
  const halt = () => {
    if (!walk) return
    const { plan, slide, steps } = walk
    walk = undefined
    ;({ x, stride } = plan[Math.min(plan.length - 1, Math.round(((slide.currentTime ?? 0) * SAMPLES) / 1000))])
    place()
    showStep()
    slide.cancel()
    steps.cancel()
  }
  const walkTo = (target, then) => {
    direction = target < x ? -1 : 1
    change("walk", () => {
      const plan = planWalk(target)
      const timing = { duration: ((plan.length - 1) * 1000) / SAMPLES, fill: "forwards" }
      const slide = cat.animate(plan.map(at => ({ transform: `translateX(${fixed(at.x)}px)` })), timing)
      const steps = book.animate(plan.map(at => ({ transform: picture(at.stride), easing: "step-end" })), timing)
      walk = { plan, slide, steps }
      slide.onfinish = () => {
        halt()
        change("sit", then)
      }
    })
  }
  const blink = () => {
    blinkTimer = setTimeout(blink, BLINK_EVERY)
    if (cat.dataset.pose === "walk") {
      const rows = [1, 2, 1, 0].map(row => ({ transform: `translateY(${-row * CELL[1] * CAT_UNIT}px)`, easing: "step-end" }))
      bookRows.animate(rows, BLINK_MS)
    } else if (cat.dataset.pose === "sit" && cat.dataset.act !== "greet") {
      sittingEyes.forEach(eye => eye.animate([{ transform: "none" }, { transform: "scaleY(.1)" }, { transform: "none" }], BLINK_MS))
    }
  }
  /** The px the cat may use, from its box's left edge. Measured each time: a phone can be turned. */
  const freeWidth = () => {
    if (!window.matchMedia(NARROW).matches) return Infinity
    const left = box.getBoundingClientRect().left
    const buttons = [...header.querySelectorAll("a:not(.home-link), button")].map(button => button.getBoundingClientRect())
    return Math.min(...buttons.filter(button => button.width && button.left > left).map(button => button.left)) - left - BUTTON_GAP
  }
  const roam = () => Math.max(0, Math.min(ROAM, freeWidth() - CAT_WIDTH))
  const newSpot = () => {
    const range = roam()
    const minWalk = Math.min(MIN_WALK, range / 3)
    const spot = randomBetween(0, range - 2 * minWalk)
    return spot > x - minWalk ? Math.min(range, spot + 2 * minWalk) : spot
  }
  const nap = () => change("sleep", () => after(randomBetween(...NAP), wake))
  const wake = () => {
    round = newRound() // now, not after the pose change: a reader may pick it up in between
    change("sit", rest)
  }
  // every round holds each activity once, then it naps
  const rest = () => {
    delete cat.dataset.act
    after(randomBetween(600, 1500), () => (round.length ? walkTo(newSpot(), () => after(randomBetween(500, 1200), act)) : nap()))
  }
  const act = () => {
    const activity = round.pop()
    const perform = () => {
      cat.dataset.act = activity
      after(ACTIVITIES[activity], rest)
    }
    const width = freeWidth()
    const reach = REACH[activity] ?? 0
    const fits = facing => width === Infinity || (facing > 0 ? x + reach <= width : x + CAT_WIDTH >= reach)
    if (fits(direction)) perform()
    else if (fits(-direction)) {
      direction = -direction
      change("sit", perform)
    } else rest() // no room for it on this screen
  }
  const findHome = () => {
    const logo = mark.getBoundingClientRect()
    homeX = onPixel(logo.left + logo.width / 2 - box.getBoundingClientRect().left - HEAD_X)
  }
  const sitAtHome = () => {
    x = homeX
    direction = 1
    turnAround()
    place()
  }
  const tailAngle = () => {
    const { a, b } = new DOMMatrix(getComputedStyle(tail).transform)
    return (Math.atan2(b, a) * 180) / Math.PI
  }
  const explore = () => {
    round = newRound()
    walkTo(randomBetween(0, Math.min(100, roam())), () => after(randomBetween(500, 1200), act))
  }
  const waveAndReturn = () => {
    cat.dataset.act = "greet"
    after(ACTIVITIES.greet, () => {
      delete cat.dataset.act
      after(900, becomeLogo)
    })
  }
  const leaveHome = () => {
    findHome()
    sitAtHome()
    morph.measure(homeX)
    morph.setTail(TAIL_REST)
    header.dataset.morph = "out"
    endMorph = morph.play(0, 1, MORPH_MS, () => {
      cat.dataset.pose = "sit"
      header.dataset.morph = "away" // shown now, so its tail starts where the drawing left it
      blinkTimer = setTimeout(blink, BLINK_EVERY)
      after(700, onPost ? waveAndReturn : explore)
    })
  }
  const becomeLogo = () => {
    morph.measure(homeX)
    morph.setTail(tailAngle())
    clearTimeout(blinkTimer)
    header.dataset.morph = "in"
    delete cat.dataset.pose
    endMorph = morph.play(1, 0, MORPH_MS, () => {
      header.dataset.morph = "home"
      morph.release()
      if (!onPost) after(randomBetween(...LOGO_REST), leaveHome)
    })
  }
  // --- dragged by the reader ---
  // Heard on the header and the window, not on the cat: it also walks behind the word "blog", whose
  // link lies on top. A press that doesn't move stays a normal click on that link.
  let pressedAt // the mouse's x at the press; undefined while nothing is pressed
  let grabbedAt // the mouse's x minus the cat's; undefined while nobody holds it
  let pickedUpAt = 0 // the cat's x at that moment
  let dragged = false
  const press = event => {
    dragged = false
    const bounds = cat.getBoundingClientRect()
    const onCat =
      event.clientX >= bounds.left && event.clientX <= bounds.right && event.clientY >= bounds.top && event.clientY <= bounds.bottom
    if (event.button === 0 && onCat && header.dataset.morph === "away") pressedAt = event.clientX
  }
  const pickUp = mouseX => {
    clearTimeout(timer)
    halt()
    changing = false
    dragged = true
    delete cat.dataset.act
    cat.dataset.pose = "walk" // its legs run along
    header.toggleAttribute("data-held", true)
    findHome()
    pickedUpAt = x
    grabbedAt = mouseX - x
  }
  const drag = event => {
    if (header.dataset.morph !== "away") pressedAt = undefined // it became the logo under the press
    if (pressedAt === undefined) return
    if (grabbedAt === undefined) {
      if (Math.abs(event.clientX - pressedAt) < DRAG_START) return
      pickUp(event.clientX)
    }
    const wanted = Math.max(homeX, Math.min(roam(), event.clientX - grabbedAt))
    // only on the way home: a cat picked up beside the logo can be dragged off
    const next = wanted < pickedUpAt && wanted - homeX < HOME_PULL ? homeX : wanted
    if (next === x) return
    direction = next < x ? -1 : 1
    stride += Math.abs(next - x) / CAT_UNIT / STEP
    x = next
    header.toggleAttribute("data-near", x === homeX)
    showStep()
    turnAround()
    place()
  }
  const letGo = () => {
    pressedAt = undefined
    if (grabbedAt === undefined) return
    grabbedAt = undefined
    header.removeAttribute("data-held")
    header.removeAttribute("data-near")
    setTimeout(() => (dragged = false)) // after this release's own click, if it makes one
    if (x === homeX) {
      direction = 1 // sits as it left
      change("sit", () => after(400, becomeLogo))
    } else change("sit", rest)
  }
  // while the cat is pressed the browser must not select text or drag the link: that would end our drag
  const keepStill = event => pressedAt !== undefined && event.preventDefault()
  // letting go over the logo is not a click on its link
  const swallowClick = event => {
    if (dragged) event.preventDefault()
    dragged = false
  }
  const listeners = [
    [header, "pointerdown", press],
    [header, "mousedown", keepStill],
    [header, "click", swallowClick],
    [window, "pointermove", drag],
    [window, "pointerup", letGo],
    [window, "pointercancel", letGo],
  ]
  // awake: the eyes follow the mouse; asleep: a mouse coming near wakes it
  const lookAtMouse = () => {
    eyeTimer = 0
    if (header.dataset.morph !== "away") return
    const bounds = cat.getBoundingClientRect()
    const dx = mouse[0] - (bounds.left + bounds.width * (direction > 0 ? 0.78 : 0.22)) // the head
    const dy = mouse[1] - (bounds.top + bounds.height * 0.3)
    const distance = Math.hypot(dx, dy) || 1
    if (distance < WAKE_DISTANCE && cat.dataset.pose === "sleep" && !changing) wake()
    const reach = Math.min(1, distance / 40)
    const goal = [((direction * dx) / distance) * reach * 1.8, (dy / distance) * reach * 1.2]
    const left = Math.hypot(goal[0] - looking[0], goal[1] - looking[1])
    if (left === 0) return
    looking = left < 0.05 ? goal : looking.map((value, i) => value + (goal[i] - value) * EYE_GLIDE)
    eyes.style.transform = `translate(${fixed(looking[0])}px,${fixed(looking[1])}px)`
    eyeTimer = setTimeout(lookAtMouse, EYE_WAIT)
  }
  const onMouseMove = event => {
    mouse = [event.clientX, event.clientY]
    if (!eyeTimer) eyeTimer = setTimeout(lookAtMouse, EYE_WAIT)
  }

  window.addEventListener("mousemove", onMouseMove, { passive: true })
  if (!onPost) for (const [target, name, listener] of listeners) target.addEventListener(name, listener)
  header.dataset.morph = "home"
  let stopWatching
  if (onPost) stopWatching = watchPost({ header, mark, greet: leaveHome })
  else after(FIRST_OUTING, leaveHome)

  return () => {
    clearTimeout(timer)
    endMorph?.()
    stopWatching?.()
    clearTimeout(blinkTimer)
    clearTimeout(eyeTimer)
    halt()
    dropFlipBook?.()
    box.getAnimations().forEach(animation => animation.cancel())
    window.removeEventListener("mousemove", onMouseMove)
    for (const [target, name, listener] of listeners) target.removeEventListener(name, listener)
    header.removeAttribute("data-held")
    header.removeAttribute("data-near")
    morph.release()
    delete header.dataset.morph
    delete cat.dataset.act
    delete cat.dataset.pose
  }
}

/** A cat living on the top bar's bottom line. Decoration, so
    hidden from screen readers. It changes by data attributes, not React state, and has no
    pose (so does not show) until it first leaves the logo. Reduced motion: the logo alone. */
export default function HeaderCat({ onPost = false }) {
  const catRef = React.useRef(null)
  const drawingRef = React.useRef(null)

  React.useEffect(() => {
    if (!LOGO || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const narrow = window.matchMedia(NARROW) // its place in the bar changes there: start over
    let stop
    const update = () => {
      stop?.()
      stop = animate(catRef.current, drawingRef.current, onPost)
    }
    update()
    narrow.addEventListener("change", update)
    return () => {
      narrow.removeEventListener("change", update)
      stop?.()
    }
  }, [onPost])

  return (
    <>
      <div className="ct" aria-hidden="true">
        <div ref={catRef} className="cat">
          <div className="face">
            <div className="p-walk">
              <div className="rows">
                <img className="book" alt="" />
              </div>
            </div>
            <div className="p-sit">
              <svg className="sway" viewBox="0 0 48 36">
                <path className="ln" transform="translate(5 1)" d="M17 33C10 35 5 32 7 26" />
              </svg>
              <svg viewBox="0 0 48 36">
                <g transform="translate(5 1)">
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
                    <g className="hi">
                      <g className="keep">
                        <path d="M29.850 8.700L32.250 10.500L29.850 12.300" />
                        <path className="hi-i" d="M35.150 8.700V12.300" />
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
              </svg>
            </div>
            <div className="p-sleep">
              <svg className="br" viewBox="0 0 48 36">
                <path className="fl" transform="translate(3 1)" d="M6 35C4 25 13 19 22 19C31 19 36 24 37 35Z" />
              </svg>
              <svg viewBox="0 0 48 36">
                <g transform="translate(3 1)">
                  <path className="fl" d="M29 25L29.500 19L33.500 22H37L41 19L41.500 26.500A6.300 6.300 0 0 1 35 35A6.300 6.300 0 0 1 29 28Z" />
                  <path className="cl" d="M31.500 28.500Q33 30 34.500 28.500M36.500 28.500Q38 30 39.500 28.500" />
                </g>
              </svg>
              <div className="zz">
                <svg className="z" viewBox="0 0 48 36">
                  <text x="43" y="16">z</text>
                </svg>
                <svg className="z z2" viewBox="0 0 48 36">
                  <text x="46" y="10">z</text>
                </svg>
              </div>
            </div>
          </div>
          {!onPost && <div className="grip" />}
        </div>
      </div>
      <svg ref={drawingRef} className="mo" aria-hidden="true">
        <mask id="mo-eyes" maskUnits="userSpaceOnUse">
          <rect fill="#fff" />
          <path className="mo-eye" fill="#000" />
          <path className="mo-eye" fill="#000" />
        </mask>
        <g mask="url(#mo-eyes)">
          <g className="mo-body">
            <path className="ln mo-tail" d="M17 33C10 35 5 32 7 26" />
            <path d="M14 35C12 25 19 15 28 15L35 17C37 23 36 30 36 35Z" />
            <path className="ln" d="M33 25V32.500" />
          </g>
          <path className="mo-head" />
        </g>
      </svg>
    </>
  )
}
