// Where the site content lives: content/ (your own, git-ignored; for abdyas a clone of the
// private abdyas-content repo) when it exists, else content.example/ (sample content).
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL(".", import.meta.url))
export const CONTENT_DIR = root + (existsSync(root + "content") ? "content" : "content.example")
