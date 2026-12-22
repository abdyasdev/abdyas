// Search dialog. Stories come from the Pagefind index built after `astro build`
// (replaces Algolia); tags are filtered from the list every page already has.
import * as React from "react"

import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Dialog from "@mui/material/Dialog"
import Divider from "@mui/material/Divider"
import IconButton from "@mui/material/IconButton"
import InputAdornment from "@mui/material/InputAdornment"
import List from "@mui/material/List"
import ListItemButton from "@mui/material/ListItemButton"
import ListItemIcon from "@mui/material/ListItemIcon"
import ListItemText from "@mui/material/ListItemText"
import ListSubheader from "@mui/material/ListSubheader"
import TextField from "@mui/material/TextField"
import Typography from "@mui/material/Typography"

import ArticleIcon from "@mui/icons-material/Article"
import LocalOfferIcon from "@mui/icons-material/LocalOffer"
import SearchIcon from "@mui/icons-material/Search"

const PAGEFIND = "/pagefind/pagefind.js"
let pagefindPromise
const loadPagefind = () => (pagefindPromise ??= import(/* @vite-ignore */ PAGEFIND).catch(() => null))

const escapeHtml = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const markMatch = (text, query) => {
  const i = text.toLowerCase().indexOf(query.toLowerCase())
  if (i < 0) return escapeHtml(text)
  return escapeHtml(text.slice(0, i)) + "<mark>" + escapeHtml(text.slice(i, i + query.length)) + "</mark>" + escapeHtml(text.slice(i + query.length))
}

const iconBox = Icon => (
  <ListItemIcon sx={{ minWidth: "2.5rem", "@media (max-width: 600px)": { display: "none" } }}>
    <IconButton disableRipple size="small" sx={{ backgroundColor: "action.selected", color: "text.primary" }}>
      <Icon sx={{ fontSize: "14px" }} />
    </IconButton>
  </ListItemIcon>
)

const markSx = { "* > mark": { backgroundColor: "unset", color: "primary.main" } }
// text.disabled is under 4.5:1 on the light theme's panels: secondary there
const quiet = { color: "text.disabled", ".mode-light &": { color: "text.secondary" } }

function PageHit({ hit }) {
  return (
    <ListItemButton component="a" href={hit.url}>
      {iconBox(ArticleIcon)}
      <ListItemText
        primary={
          <>
            <span dangerouslySetInnerHTML={{ __html: hit.title }} />
            <Typography sx={{ ...quiet, display: "inline" }}>－{hit.date}</Typography>
          </>
        }
        secondary={<span dangerouslySetInnerHTML={{ __html: hit.excerpt }} />}
        sx={{
          ...markSx,
          "> .MuiTypography-body2": { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", mr: 4 },
        }}
      />
    </ListItemButton>
  )
}

function TagHit({ hit }) {
  return (
    <ListItemButton component="a" href={hit.path}>
      {iconBox(LocalOfferIcon)}
      <ListItemText
        primary={
          <>
            <span dangerouslySetInnerHTML={{ __html: hit.title }} />
            <Typography sx={{ ...quiet, display: "inline" }}>－{hit.count}</Typography>
          </>
        }
        sx={markSx}
      />
    </ListItemButton>
  )
}

function HitsInIndex({ name, hits, Hit }) {
  return (
    <>
      <List
        subheader={
          <ListSubheader component="div" sx={{ background: "none", ...quiet }}>
            {name}
          </ListSubheader>
        }
        sx={{ py: 1, "& ul": { padding: 0, listStyle: "none" } }}
      >
        {hits.map(hit => (
          <Hit key={hit.url ?? hit.path} hit={hit} />
        ))}
      </List>
      <Divider sx={{ mx: 2, ":last-of-type": { display: "none" } }} />
    </>
  )
}

export default function SearchDialog({ open, handleClose, tags = [] }) {
  const [query, setQuery] = React.useState("")
  const [stories, setStories] = React.useState([])

  React.useEffect(() => {
    const q = query.trim()
    if (!q) return setStories([])
    let stale = false
    loadPagefind().then(async pagefind => {
      if (!pagefind) return
      const search = await pagefind.debouncedSearch(q, {}, 200)
      if (!search || stale) return
      const data = await Promise.all(search.results.slice(0, 8).map(r => r.data()))
      if (stale) return
      setStories(
        data.map(d => ({ url: d.url, title: markMatch(d.meta.title ?? "", q), date: d.meta.date ?? "", excerpt: d.excerpt }))
      )
    })
    return () => {
      stale = true
    }
  }, [query])

  const q = query.trim()
  const tagHits = q
    ? tags.filter(t => t.name.toLowerCase().includes(q.toLowerCase())).map(t => ({ ...t, title: markMatch(t.name, q) }))
    : []

  return (
    <Dialog
      fullWidth
      maxWidth="string"
      open={open}
      onClose={handleClose}
      PaperProps={{ elevation: 0 }}
      sx={{
        backdropFilter: "blur(4px)",
        "& .MuiDialog-container": { alignItems: "flex-start" },
        "& .MuiDialog-paper": {
          marginTop: "6rem",
          mx: "1rem",
          width: "100%",
          maxWidth: "720px",
          borderRadius: "28px", // a pill while empty, as the rail's search box (owner)
          border: "1px solid",
          borderColor: "divider",
          "@media (max-width: 600px)": { marginTop: "2rem" },
        },
      }}
    >
      <Box>
        <form onSubmit={e => e.preventDefault()}>
          <TextField
            fullWidth
            autoFocus
            variant="outlined"
            autoComplete="off"
            type="text"
            placeholder="Search Posts"
            aria-label="Search"
            onChange={e => setQuery(e.target.value)}
            value={query}
            InputProps={{
              style: { fontSize: 16 },
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
              endAdornment: (
                <Button
                  variant="outlined"
                  onClick={handleClose}
                  color="primary"
                  size="small"
                  sx={{
                    py: 0,
                    minWidth: 0,
                    fontSize: "14px",
                    fontWeight: "400",
                    textTransform: "none",
                    color: "text.secondary",
                    borderColor: "divider",
                    borderRadius: "2rem",
                  }}
                >
                  esc
                </Button>
              ),
            }}
            sx={{ "& fieldset": { border: "none" } }}
          />
        </form>
        {q.length > 0 && (
          <Box sx={{ borderTop: "1px solid", borderColor: "divider" }}>
            <HitsInIndex name="Stories" hits={stories} Hit={PageHit} />
            <HitsInIndex name="Tags" hits={tagHits} Hit={TagHit} />
          </Box>
        )}
      </Box>
    </Dialog>
  )
}
