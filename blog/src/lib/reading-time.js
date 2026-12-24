// Reading time for someone who works in IT but is new to the topic, whose first language may not be English:
// the words they see / a speed that drops with how much the post makes them think, plus the pictures.
// 175 words a minute: adults reading in a second language (174, Dirix 2019). 100: careful reading
// (122, Greene 1931) slowed by the 17% a second language costs (Cop 2015). All three are cited in
// Brysbaert 2019, doi.org/10.1016/j.jml.2019.104047. The four questions are the owner's choice.
export const SLOWDOWNS = [
  "new-idea", // a new idea the reader has to understand
  "builds-up", // each part needs the one before it
  "new-terms", // new terms to remember
  "trace", // a diagram or code to follow
]
const FASTEST = 175 // no slowdown
const SLOWEST = 100 // all of them
const STEP = (FASTEST - SLOWEST) / SLOWDOWNS.length

// 12 seconds for the first picture, one less for each next, never under 3 (the way Medium is said to count)
const pictureSeconds = n => Array.from({ length: n }, (_, i) => Math.max(3, 12 - i)).reduce((a, b) => a + b, 0)

export const minutesToRead = (words, slowdowns, pictures = 0) =>
  Math.max(1, Math.round(words / (FASTEST - STEP * slowdowns.length) + pictureSeconds(pictures) / 60))

const HIDDEN = new Set(["mdxjsEsm", "mdxFlowExpression", "mdxTextExpression", "html", "yaml"]) // code of the page, not text
function visibleText(node) {
  if (HIDDEN.has(node.type)) return ""
  if (node.children) return node.children.map(visibleText).join(node.type === "paragraph" || node.type === "heading" ? "" : " ")
  return node.value ?? "" // text and code; a link's address and an image's alt are not in `value`
}
export const wordsIn = text => text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length
export const countWords = tree => wordsIn(visibleText(tree))

// a <figure> is one picture, whatever it holds
export function countPictures(node) {
  if (node.type === "image" || node.name === "figure" || node.name === "img") return 1
  return (node.children ?? []).reduce((n, c) => n + countPictures(c), 0)
}

/** Remark plugin: puts the counts in the frontmatter as `words` and `pictures`. */
export default function remarkWords() {
  return (tree, file) => {
    file.data.astro.frontmatter.words = countWords(tree)
    file.data.astro.frontmatter.pictures = countPictures(tree)
  }
}
