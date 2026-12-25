// Copyright (c) 2026 abdyas.dev, all rights reserved (see LICENSE).
// The header logo turning into the sitting cat and back: ONE drawing whose outlines blend point by
// point, so there is no moment with two pictures. Outlines are sampled into lists of points with the
// same count per stretch (ear to ear, chin to ear, ...), logo and cat alike.
import { LOGO } from "./logo.js"

export const CAT_UNIT = 56 / 48 // px per unit of the cat's drawing
export const TAIL_REST = -4 // degrees: where the tail's sway starts (ct-sway in frame.css)

const CAT_HEIGHT = 42 // px
const SITTING_AT = [5, 1] // the sitting cat's place in its drawing (.p-sit)
// each stretch: how many of the logo head's curves it takes, the same stretch of the cat, points
const STRETCHES = [
  { curves: 2, cat: "M26 9L26.4 3", points: 12 }, // left side up to the ear
  { curves: 1, cat: "M26.4 3L26.5 1.5L27.6 2.3", points: 6 }, // left ear tip
  { curves: 1, cat: "M27.6 2.3L31.1 4.84", points: 8 },
  { curves: 1, cat: "M31.1 4.84Q32.5 4.75 33.9 4.84", points: 6 }, // between the ears
  { curves: 1, cat: "M33.9 4.84L37.4 2.3", points: 8 },
  { curves: 1, cat: "M37.4 2.3L38.5 1.5L38.6 3", points: 6 }, // right ear tip
  { curves: 2, cat: "M38.6 3L39 9", points: 12 },
  { curves: 1, cat: "M39 9A6.5 6.5 0 0 1 32.5 15.5", points: 14 }, // right side down to the chin
  { curves: 1, cat: "M32.5 15.5A6.5 6.5 0 0 1 26 9", points: 14 },
]
const EYE_POINTS = 48
const CAT_EYES = [[30, 10.5], [35, 10.5]]
const CAT_EYE_RADIUS = 1.3
const LOGO_CHIN = [24, 44.5]
const CAT_CHIN = [32.5, 15.5]
const CAT_NECK = [32.5, 14.5]
const MASK_MARGIN = 12 // px
// The change is drawn ahead as a sheet of pictures, which the browser then only slides along: a fifth
// of the work of drawing it live.
const PICTURES = 120
const PICTURES_A_ROW = 12 // a sheet, not one long strip: every picture stays near the window, so it is ready in time
const SHEET_READY = 200 // ms to paint the sheet; meanwhile its first picture shows, which looks as before

const easeInOut = part => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2)
const easeOut = part => 1 - (1 - part) ** 3
const clamp = value => Math.max(0, Math.min(1, value))
const blend = (from, to, part) => from.map(([x, y], i) => [x + (to[i][0] - x) * part, y + (to[i][1] - y) * part])
const polygon = points => `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}Z`
/** Where the browser paints a box's edge: on a whole screen pixel (its measure is in 64ths of one). */
export const onPixel = value => Math.round(Math.round(value * window.devicePixelRatio * 64) / 64) / window.devicePixelRatio

/** `count` points at even distances along a path, from `start` to `end` (px along it). */
function sample(d, count, start = 0, end) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
  path.setAttribute("d", d)
  const stop = end ?? path.getTotalLength()
  return Array.from({ length: count }, (_, i) => {
    const point = path.getPointAtLength(start + ((stop - start) * i) / count)
    return [point.x, point.y]
  })
}

function pathLength(d) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
  path.setAttribute("d", d)
  return path.getTotalLength()
}

/** The logo head's outline as points, stretch by stretch. */
function logoHead() {
  const [move, ...curves] = LOGO.head.match(/[MCQS][^MCQSZ]*/g)
  let drawn = move
  let start = 0
  return STRETCHES.flatMap(({ curves: count, points }) => {
    drawn += curves.splice(0, count).join("")
    const end = pathLength(drawn)
    const stretch = sample(drawn, points, start, end)
    start = end
    return stretch
  })
}

/** A circle as points that start and run as those of `shape`, so the eye doesn't twist. */
function circleLike(shape, [cx, cy], radius) {
  const middle = [0, 1].map(axis => shape.reduce((sum, point) => sum + point[axis], 0) / shape.length)
  const start = Math.atan2(shape[0][1] - middle[1], shape[0][0] - middle[0])
  return shape.map((_, i) => {
    const angle = start + (2 * Math.PI * i) / shape.length
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]
  })
}

/** Draws the change on `drawing` (svg.mo) between `mark` (the logo's box) and `cat`;
    `outline`: the logo's trace left in its place, if it leaves one. */
export function createMorph({ drawing, mark, outline, cat }) {
  const logoEyes = LOGO.eyes.map(eye => sample(eye, EYE_POINTS))
  const logoShape = { head: logoHead(), eyes: logoEyes }
  const catShape = {
    head: STRETCHES.flatMap(({ cat: stretch, points }) => sample(stretch, points)),
    eyes: logoEyes.map((eye, i) => circleLike(eye, CAT_EYES[i], CAT_EYE_RADIUS)),
  }
  const head = drawing.querySelector(".mo-head")
  const eyes = [...drawing.querySelectorAll(".mo-eye")]
  const body = drawing.querySelector(".mo-body")
  const tail = drawing.querySelector(".mo-tail")
  const maskParts = [drawing.querySelector("mask"), drawing.querySelector("mask rect")]
  const lookingEyes = cat.querySelector(".eyes")
  const tailLength = tail.getTotalLength()
  tail.style.strokeDasharray = `${tailLength}`
  let from
  let to
  let catCorner
  let area // the place where the change happens: { x, y, width, height }

  /** Finds the logo and the cat on the page; `homeX` is where the cat sits, px from its box's left. */
  const measure = homeX => {
    // All three pictures are measured as painted, so nothing shifts by part of a pixel at a hand-over.
    drawing.style.display = "block"
    const own = drawing.getBoundingClientRect()
    drawing.style.removeProperty("display")
    const corner = [onPixel(own.left), onPixel(own.top)]
    const markBox = mark.getBoundingClientRect()
    const catBox = cat.parentNode.getBoundingClientRect()
    const [viewX, viewY, viewWidth] = LOGO.viewBox
    const scale = markBox.width / viewWidth
    const markCorner = [onPixel(markBox.left) - corner[0], onPixel(markBox.top) - corner[1]]
    catCorner = [
      onPixel(catBox.left) + homeX - corner[0] + SITTING_AT[0] * CAT_UNIT,
      onPixel(catBox.bottom - CAT_HEIGHT) - corner[1] + SITTING_AT[1] * CAT_UNIT,
    ]
    const onLogo = ([x, y]) => [markCorner[0] + (x - viewX) * scale, markCorner[1] + (y - viewY) * scale]
    const onCat = ([x, y]) => [catCorner[0] + x * CAT_UNIT, catCorner[1] + y * CAT_UNIT]
    const place = (shape, chin, put) => ({ head: shape.head.map(put), eyes: shape.eyes.map(eye => eye.map(put)), chin: put(chin) })
    from = place(logoShape, LOGO_CHIN, onLogo)
    to = place(catShape, CAT_CHIN, onCat)
    // the mask covers only the place where the change happens: a page-wide one is slow
    const points = [...from.head, ...to.head, onCat([-6, -4]), onCat([48, 38])]
    const xs = points.map(point => point[0])
    const ys = points.map(point => point[1])
    // whole pixels, so every picture of the sheet is painted as sharp as the drawing itself
    const x = Math.floor(Math.min(...xs) - MASK_MARGIN)
    const y = Math.floor(Math.min(...ys) - MASK_MARGIN)
    const wholePixels = value => Math.ceil(value / 4) * 4 // at 1.25x and 1.5x too
    area = { x, y, width: wholePixels(Math.max(...xs) + MASK_MARGIN - x), height: wholePixels(Math.max(...ys) + MASK_MARGIN - y) }
    for (const part of maskParts) for (const [name, value] of Object.entries(area)) part.setAttribute(name, value)
  }

  /** Draws one moment of the change: `progress` 0 is the logo, 1 the cat. */
  const draw = progress => {
    const changed = easeInOut(progress)
    head.setAttribute("d", polygon(blend(from.head, to.head, changed)))
    // the cat's eyes follow the mouse: end where they look right now
    const look = new DOMMatrix(lookingEyes.style.transform || "none")
    const glanceX = look.e * CAT_UNIT * changed
    const glanceY = look.f * CAT_UNIT * changed
    eyes.forEach((eye, i) => {
      const points = blend(from.eyes[i], to.eyes[i], changed)
      eye.setAttribute("d", polygon(points.map(([x, y]) => [x + glanceX, y + glanceY])))
    })
    drawing.style.color = `color-mix(in srgb, var(--mui-palette-text-secondary) ${(100 * changed).toFixed(1)}%, var(--logo-blue))`
    outline?.style.setProperty("opacity", (0.5 * changed).toFixed(3))
    // the body hangs under the chin as the head shrinks, and grows from the neck
    const grown = easeOut(clamp((progress - 0.12) / 0.88))
    const [[chinX, chinY]] = blend([from.chin], [to.chin], changed)
    const bodyX = chinX - to.chin[0] + catCorner[0]
    const bodyY = chinY - to.chin[1] + catCorner[1]
    const [neckX, neckY] = CAT_NECK
    body.setAttribute(
      "transform",
      `translate(${bodyX.toFixed(2)} ${bodyY.toFixed(2)}) scale(${CAT_UNIT}) translate(${neckX} ${neckY}) scale(${grown.toFixed(4)}) translate(${-neckX} ${-neckY})`,
    )
    const tailOut = easeInOut(clamp((progress - 0.45) / 0.55))
    tail.style.strokeDashoffset = `${(tailLength * (1 - tailOut)).toFixed(2)}`
    tail.style.opacity = tailOut > 0 ? 1 : 0
  }

  /** Plays the change from `start` to `end` (0 the logo, 1 the cat) in `ms`, then calls `then`.
      Returns the function that takes it away. */
  const play = (start, end, ms, then) => {
    const { x, y, width, height } = area
    const place = i => [(i % PICTURES_A_ROW) * width, Math.floor(i / PICTURES_A_ROW) * height]
    const film = document.createElement("div")
    const sheet = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    film.className = "mo-film"
    film.setAttribute("aria-hidden", "true")
    Object.assign(film.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
    Object.assign(sheet.style, { width: `${PICTURES_A_ROW * width}px`, height: `${Math.ceil((PICTURES + 1) / PICTURES_A_ROW) * height}px` })
    const slides = []
    const traces = []
    for (let i = 0; i <= PICTURES; i++) {
      draw(start + ((end - start) * i) / PICTURES)
      const [left, top] = place(i)
      const picture = document.createElementNS("http://www.w3.org/2000/svg", "g")
      picture.setAttribute("transform", `translate(${left - x} ${top - y})`)
      picture.style.color = drawing.style.color
      picture.append(...[...drawing.children].map(part => part.cloneNode(true)))
      picture.querySelector("mask").id = `mo-eyes-${i}` // each picture its own eyes
      picture.querySelector("[mask]").setAttribute("mask", `url(#mo-eyes-${i})`)
      sheet.append(picture)
      slides.push({ transform: `translate(${-left}px, ${-top}px)`, easing: "step-end" })
      traces.push({ opacity: outline?.style.opacity ?? 0, easing: "step-end" })
    }
    film.append(sheet)
    drawing.after(film)
    const timing = { duration: ms, delay: SHEET_READY, fill: "both" }
    const trace = outline?.animate(traces, timing)
    const slide = sheet.animate(slides, timing)
    const remove = () => {
      slide.cancel()
      trace?.cancel()
      film.remove()
    }
    slide.onfinish = () => {
      then()
      remove() // after `then` has shown what comes next
    }
    return remove
  }

  const setTail = degrees => tail.setAttribute("transform", `rotate(${degrees.toFixed(2)} 17 33)`)
  /** The outline left in the logo's place goes back to the stylesheet. */
  const release = () => outline?.style.removeProperty("opacity")

  return { measure, play, setTail, release }
}
