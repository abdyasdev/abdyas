import * as React from "react"

import ContactDrawer from "./ContactDrawer"

import BottomNavigation from "@mui/material/BottomNavigation"
import BottomNavigationAction from "@mui/material/BottomNavigationAction"
import Paper from "@mui/material/Paper"
import Slide from "@mui/material/Slide"
import useScrollTrigger from "@mui/material/useScrollTrigger"

import AlternateEmailOutlinedIcon from "@mui/icons-material/AlternateEmailOutlined"
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined"
import HomeIcon from "@mui/icons-material/Home"
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined"
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined"

function HideOnScroll({ children }) {
  const trigger = useScrollTrigger()
  return (
    <Slide appear={false} direction="up" in={!trigger}>
      {children}
    </Slide>
  )
}

export default function BottomNav({ isRootPath, onToggleTheme, showFor }) {
  const [contactOpen, setContactOpen] = React.useState(false)
  const toggleDrawer = open => event => {
    if (event.type === "keydown" && (event.key === "Tab" || event.key === "Shift")) return
    setContactOpen(open)
  }

  return (
    <HideOnScroll>
      <Paper
        className="mui-fixed"
        elevation={0}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        sx={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          "@media (min-width: 1081px)": { display: "none" },
        }}
      >
        <BottomNavigation>
          <BottomNavigationAction
            label="Home"
            onClick={() => {
              window.location.href = "/"
            }}
            icon={isRootPath ? <HomeIcon sx={{ color: "text.primary" }} /> : <HomeOutlinedIcon />}
          />
          <BottomNavigationAction label="Contact" onClick={toggleDrawer(true)} icon={<AlternateEmailOutlinedIcon />} />
          <ContactDrawer open={contactOpen} onClose={toggleDrawer(false)} />
          <BottomNavigationAction
            label="Theme"
            onClick={onToggleTheme}
            sx={showFor}
            icon={
              <>
                <LightModeOutlinedIcon className="for-dark" />
                <DarkModeOutlinedIcon className="for-light" />
              </>
            }
          />
        </BottomNavigation>
      </Paper>
    </HideOnScroll>
  )
}
