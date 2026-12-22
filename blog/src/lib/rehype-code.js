// Prism highlighting with the markup gatsby-remark-prismjs produced, so the existing
// one-dark and line-numbers CSS applies unchanged.
import { refractor } from "refractor/all"
import { toString } from "hast-util-to-string"
import { SKIP, visit } from "unist-util-visit"

const el = (tagName, properties, children = []) => ({ type: "element", tagName, properties, children })

function highlightBlock(code) {
  const cls = (code.properties.className || []).find(c => String(c).startsWith("language-"))
  const lang = cls ? String(cls).slice("language-".length) : "text"
  const text = toString(code).replace(/\n$/, "")
  const tokens = refractor.registered(lang) ? refractor.highlight(text, lang).children : [{ type: "text", value: text }]
  const rows = el(
    "span",
    { ariaHidden: "true", className: ["line-numbers-rows"], style: "white-space: normal; width: auto; left: 0;" },
    text.split("\n").map(() => el("span", {}))
  )
  return el("div", { className: ["gatsby-highlight"], dataLanguage: lang }, [
    el("pre", { className: [`language-${lang}`, "line-numbers"] }, [
      el("code", { className: [`language-${lang}`] }, tokens),
      rows,
    ]),
  ])
}

export default function rehypeCode() {
  return tree => {
    visit(tree, "element", (node, index, parent) => {
      if (!parent) return
      if (node.tagName === "pre") {
        const code = node.children.find(c => c.type === "element" && c.tagName === "code")
        if (!code) return
        parent.children[index] = highlightBlock(code)
        return SKIP
      }
      if (node.tagName === "code") node.properties.className = ["language-text"]
    })
  }
}
