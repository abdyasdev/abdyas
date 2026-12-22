// Store a plain-text excerpt in the frontmatter, the way Gatsby's MDX excerpt did
// (140 characters, cut at a word, ending in "…"). Used by post cards and the RSS feed.
import { toString } from "mdast-util-to-string"

const LENGTH = 140

// Port of underscore.string prune(), which Gatsby used.
function prune(str, length, end = "…") {
  if (str.length <= length) return str
  let tmpl = str
    .slice(0, length + 1)
    .replace(/.(?=\W*\w*$)/g, c => (c.toUpperCase() !== c.toLowerCase() ? "A" : " "))
  if (/\w\w/.test(tmpl.slice(tmpl.length - 2))) tmpl = tmpl.replace(/\s*\S+$/, "")
  else tmpl = tmpl.slice(0, tmpl.length - 1).trimEnd()
  return (tmpl + end).length > str.length ? str : str.slice(0, tmpl.length) + end
}

export default function remarkExcerpt() {
  return (tree, file) => {
    const parts = []
    for (const node of tree.children) {
      if (node.type === "paragraph" || node.type === "heading" || node.type === "blockquote" || node.type === "list") {
        parts.push(toString(node, { includeImageAlt: false }))
      }
    }
    const text = parts.join(" ").replace(/\s+/g, " ").trim()
    file.data.astro.frontmatter.excerpt = prune(text, LENGTH)
  }
}
