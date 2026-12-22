
import Layout from "../components/Layout"
import TopicFrame from "./TopicHeader"

import Typography from "@mui/material/Typography"

export default function NotFoundPage({ site }) {
  return (
    <Layout site={site}>
      <TopicFrame heading="404: Not Found" linkText="Back home" linkHref="/">
        <Typography>You just hit a route that doesn&#39;t exist... the sadness.</Typography>
      </TopicFrame>
    </Layout>
  )
}
