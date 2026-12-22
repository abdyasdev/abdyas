
import Layout from "../components/Layout"
import TopicFrame from "./TopicHeader"

export default function TagsPage({ site }) {
  const n = site.tags.length
  return (
    // every topic is in the list already: the right rail shows no topics block here
    <Layout active="topics" site={site} topics={null}>
      <TopicFrame heading={`${n > 1 ? `${n} topics` : `${n} topic`} to read about`} linkText="Back home" linkHref="/">
        <div className="tp-c">
          {site.tags.map(tag => (
            <a key={tag.name} className="nw-c tc" href={tag.path}>
              {tag.name} <span>({tag.count})</span>
            </a>
          ))}
        </div>
      </TopicFrame>
    </Layout>
  )
}
