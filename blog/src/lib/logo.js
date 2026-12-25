// The logo and the word "blog" beside it, from the content folder (@content: alias in astro.config.mjs).
import markSvg from "@content/home/logo.svg?raw"
import movingMarkSvg from "@content/home/logo-alive.svg?raw"
import wordmarkSvg from "@content/home/wordmark-blog.svg?raw"

// movingMarkSvg: the same drawing with movable parts, for _home/public/logo-motion.js
export { markSvg, movingMarkSvg, wordmarkSvg }

const drawing = markSvg.match(/ d="([^"]+)"/)?.[1] ?? ""
const [head, chevron, block] = drawing.split(/(?=M)/)

// The logo's shapes, for the header cat that grows out of it. null when the content folder holds
// another logo than head, > and block, or one without movable parts: then the blog has no header cat.
export const LOGO = block && movingMarkSvg.includes('class="parts"')
  ? { head, eyes: [chevron, block], viewBox: markSvg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number) }
  : null
