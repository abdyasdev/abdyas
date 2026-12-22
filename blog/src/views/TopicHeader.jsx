// Heading row shared by the topics list, a single topic and the 404 page: a title and a link.

export default function TopicFrame({ heading, linkText, linkHref, children }) {
  return (
    <>
      <div className="tp-h">
        <h1>{heading}</h1>
        {linkText && (
          <a className="nw-all" href={linkHref}>
            {linkText}
          </a>
        )}
      </div>
      {children}
    </>
  )
}
