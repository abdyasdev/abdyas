
import Layout from "../components/Layout"
import { ChipRow, PostSection, usePostCounts } from "../components/PostItem"
import TopicFrame from "./TopicHeader"

export default function TagPage({ site, tag, posts }) {
  const n = posts.length
  const countsOf = usePostCounts(posts)
  return (
    <Layout active="topics" site={site}>
      <ChipRow tags={site.tags} />
      <TopicFrame heading={`${n} post${n === 1 ? "" : "s"} tagged with "${tag}"`} linkText="All topics" linkHref="/tags">
        <PostSection posts={posts} countsOf={countsOf} />
      </TopicFrame>
    </Layout>
  )
}
