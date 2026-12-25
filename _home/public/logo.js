// Copyright (c) 2026 abdyas.dev, all rights reserved (see LICENSE).
// The home page's logo follows the mouse and now and then looks around by itself.
import { animateLogo } from "./logo-motion.js";

const SMILE_AFTER = 1500; // ms after the mouse stops
const FIRST_LOOK = 4000; // ms after the page opens
const EVERY = [15000, 25000]; // ms between looks around

// crypto's generator, so nobody can predict the cat (owner)
const between = (low, high) => low + (crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * (high - low);

function start(logo) {
  const { follow, lookAround, isMoving } = animateLogo(logo);
  let pointer = "";
  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    // the browser also reports a move when only the page under a still mouse changed
    const place = `${event.clientX} ${event.clientY}`;
    const first = pointer === "";
    if (place === pointer) return;
    pointer = place;
    if (first) return; // only says where the mouse was when the page opened
    const box = logo.getBoundingClientRect();
    follow(event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height / 2), SMILE_AFTER);
  }, { passive: true });
  logo.addEventListener("click", lookAround); // phones: on a tap
  const onItsOwn = () => {
    if (!isMoving() && !document.hidden) lookAround();
    setTimeout(onItsOwn, between(...EVERY));
  };
  setTimeout(onItsOwn, FIRST_LOOK);
}

const logo = document.querySelector(".avatar svg");
// a content folder with another logo has no movable parts
if (logo.querySelector(".parts") && !matchMedia("(prefers-reduced-motion: reduce)").matches) start(logo);
