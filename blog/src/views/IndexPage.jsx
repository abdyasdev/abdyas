import Layout from "../components/Layout"
import { ChipRow, PostSection } from "../components/PostItem"

import PushPinIcon from "@mui/icons-material/PushPin"

export default function IndexPage({ site, posts }) {
  // the home list shows reading time only, no counts (owner), so it loads no counts either
  const pinned = new Set(site.pinned.map(p => p.slug))
  return (
    <Layout isRootPath site={site}>
      <ChipRow tags={site.tags} />
      <PostSection heading="Pinned" Icon={PushPinIcon} posts={site.pinned} />
      <PostSection heading="Latest" posts={posts.filter(p => !pinned.has(p.slug))} />
    </Layout>
  )
}
