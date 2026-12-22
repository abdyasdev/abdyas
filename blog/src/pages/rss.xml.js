// RSS feed at /rss.xml (same URL as Gatsby). The home page build reads its newest item.
import rss from "@astrojs/rss"
import { SITE, getPosts } from "../lib/posts.js"

export async function GET(context) {
  const posts = await getPosts()
  return rss({
    title: "blog.abdyas.dev",
    description: SITE.description,
    site: context.site,
    items: posts.map(p => ({
      title: p.title,
      description: p.excerpt,
      link: p.slug,
      pubDate: p.date,
    })),
  })
}
