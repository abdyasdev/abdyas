import test from "node:test"
import assert from "node:assert/strict"
import { countPictures, countWords, minutesToRead, SLOWDOWNS } from "../src/lib/reading-time.js"

const text = value => ({ type: "text", value })
const root = (...children) => ({ type: "root", children })

test("reading time counts the words a reader sees, not imports, link addresses or picture code", () => {
  const tree = root(
    { type: "mdxjsEsm", value: 'import waldo from "./waldo.png"' },
    { type: "paragraph", children: [text("Read "), { type: "link", url: "https://example.com/a b", children: [text("this page")] }, text(", now - please.")] },
    { type: "mdxJsxFlowElement", name: "figure", children: [{ type: "mdxFlowExpression", value: "waldo.src" }] },
    { type: "code", value: "npm test" }
  )
  assert.equal(countWords(tree), 7)
})

test("a word split by bold text counts once, two paragraphs do not join", () => {
  const p = (...c) => ({ type: "paragraph", children: c })
  assert.equal(countWords(root(p(text("un"), { type: "strong", children: [text("like")] }, text("ly")), p(text("end")))), 2)
})

test("each slowdown makes the same post take longer; from 175 words a minute down to 100", () => {
  assert.equal(minutesToRead(1750, []), 10)
  assert.equal(minutesToRead(1750, ["new-idea"]), 11)
  assert.equal(minutesToRead(1750, SLOWDOWNS), 18) // 17.5
})

test("minutes round to the nearest, never below 1", () => {
  assert.equal(minutesToRead(750, []), 4) // 4.3
  assert.equal(minutesToRead(20, []), 1)
})

test("pictures add time: a figure counts once, and each next picture adds less", () => {
  const tree = root(
    { type: "paragraph", children: [{ type: "image", url: "a.png" }] },
    { type: "mdxJsxFlowElement", name: "figure", children: [{ type: "mdxJsxFlowElement", name: "img", children: [] }] }
  )
  assert.equal(countPictures(tree), 2)
  assert.equal(minutesToRead(175, [], 0), 1)
  assert.equal(minutesToRead(175, [], 4), 2) // 1 min + 42 s
})
