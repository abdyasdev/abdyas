// Links in a post open in a new tab, as the Gatsby MDX link component did.
import { visit } from "unist-util-visit"

export default function rehypeLinks() {
  return tree =>
    visit(tree, "element", node => {
      if (node.tagName === "a") Object.assign(node.properties, { target: "_blank", rel: ["noopener"] })
    })
}
