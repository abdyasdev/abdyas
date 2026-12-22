// Link to the GitHub profile, in the right rail (under the list on phones and tablets).
// No follower count: fetching it sent every visitor's IP to GitHub.

const profiles = [{ name: "GitHub", url: "https://github.com/abdyasdev" }]

export default function Socials() {
  return profiles.map(({ name, url }) => (
    <div key={name} className="nw-gh">
      <span>{name}</span>
      <a className="nw-c nw-f" href={url} target="_blank" rel="noopener">
        Follow
      </a>
    </div>
  ))
}
