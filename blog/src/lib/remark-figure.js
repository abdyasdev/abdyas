// An image alone in a paragraph becomes a figure with its alt text as caption,
// as gatsby-remark-images did (showCaptions). Astro still optimizes the image inside.
const attr = (name, value) => ({ type: "mdxJsxAttribute", name, value })
const jsx = (name, attributes, children) => ({ type: "mdxJsxFlowElement", name, attributes, children })

export default function remarkFigure() {
  return tree => {
    tree.children = tree.children.map(node => {
      const kids = node.type === "paragraph" ? node.children.filter(c => !(c.type === "text" && !c.value.trim())) : []
      if (kids.length !== 1 || kids[0].type !== "image") return node
      const image = kids[0]
      const caption = image.title || image.alt
      return jsx("figure", [attr("className", "gatsby-resp-image-figure")], [
        image,
        ...(caption ? [jsx("figcaption", [attr("className", "gatsby-resp-image-figcaption")], [{ type: "text", value: caption }])] : []),
      ])
    })
  }
}
