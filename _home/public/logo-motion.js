// Copyright (c) 2026 abdyas.dev, all rights reserved (see LICENSE).
// How the logo moves, on the home page (logo.js) and on the blog's posts (blog/src/lib/post-greetings.js):
// its > | eyes turn into round ones that look at something, and turning back into > | is its smile,
// with a head tilt, nods and ear flicks (owner: no mouth).
// Each moving value is pulled to its goal like a damped spring and a movement only sets goals, so
// an interrupted movement carries on from where it is and nothing jumps.

// --- constants ---
const PULL = { round: 13, lookX: 12, lookY: 12, earLeft: 38, earRight: 38, tilt: 12, nod: 22 }; // settles in about 6 / pull seconds
const SMILE = [ // [value, goal, ms after the smile starts]
  ["tilt", -7, 0], ["tilt", 0, 1000],
  ["earRight", 16, 0], ["earRight", 0, 150], ["earRight", 12, 760], ["earRight", 0, 900],
  ["earLeft", -12, 90], ["earLeft", 0, 240],
  ["nod", 2.2, 380], ["nod", 0, 560], ["nod", 2.2, 760], ["nod", 0, 940],
];
const EYE_TRAVEL = 1.4; // units of the drawing, 1.5px each
const HEAD_TRAVEL = 1.2;
const HEAD_TURN = 5; // degrees
const FULL_LOOK = 220; // px from the logo at which the eyes are fully turned
const ROUND_EYES = [[17.4, 29], [30.6, 29]];
const ROUND_RADIUS = 3.4;
const EYE_POINTS = 120;
const HEAD_PIVOT = "24 34";
const LEFT_EAR_PIVOT = "20.6 12.4"; // the inner foot of each ear
const RIGHT_EAR_PIVOT = "27.4 12.4";
const SETTLED = 0.001;
const FRAME_MS = 12; // at least this between two drawings: a 144 Hz screen gets 72 a second, not 144
const LOOKING_FRAME_MS = 28; // while the round eyes only look around: slow, small moves, about 30 a second

// --- helpers ---
function outline(path) {
  const length = path.getTotalLength();
  return Array.from({ length: EYE_POINTS }, (_, i) => {
    const point = path.getPointAtLength((length * i) / EYE_POINTS);
    return [point.x, point.y];
  });
}

/** A circle as points that start and run as those of `shape`, so the eye doesn't twist. */
function circleLike(shape, [cx, cy]) {
  const middle = [0, 1].map((axis) => shape.reduce((sum, point) => sum + point[axis], 0) / shape.length);
  const start = Math.atan2(shape[0][1] - middle[1], shape[0][0] - middle[0]);
  return shape.map((_, i) => {
    const angle = start + (2 * Math.PI * i) / shape.length;
    return [cx + ROUND_RADIUS * Math.cos(angle), cy + ROUND_RADIUS * Math.sin(angle)];
  });
}

function blend(from, to, part) {
  const points = from.map(([x, y], i) => [x + (to[i][0] - x) * part, y + (to[i][1] - y) * part]);
  return `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}Z`;
}

/** `logo`: the <svg> of logo-alive.svg. Returns what it can do. */
export function animateLogo(logo) {
  const look = logo.querySelector(".look");
  const head = logo.querySelector(".parts");
  const leftEar = logo.querySelector(".ear-left");
  const rightEar = logo.querySelector(".ear-right");
  const eyes = [...logo.querySelectorAll(".eye")].map((path, i) => {
    const shape = outline(path);
    return { path, drawing: path.getAttribute("d"), shape, round: circleLike(shape, ROUND_EYES[i]) };
  });

  // --- state ---
  const now = Object.fromEntries(Object.keys(PULL).map((name) => [name, 0]));
  const goal = { ...now };
  const speed = { ...now };
  let queue = []; // what the movement still has to do: { at, run }, on this logo's own clock
  let clock = 0;
  let frame = 0;
  let last = 0;
  let drawnRound; // how round the eyes are drawn now

  // --- drawing ---
  const draw = () => {
    logo.toggleAttribute("data-moving", Object.keys(now).some((name) => now[name] !== 0 || goal[name] !== 0));
    // redrawing the outlines is the slow part, and they stay the same while the eyes only look around
    if (now.round !== drawnRound) for (const eye of eyes) eye.path.setAttribute("d", blend(eye.shape, eye.round, now.round));
    drawnRound = now.round;
    const travel = EYE_TRAVEL * now.round;
    look.setAttribute("transform", `translate(${now.lookX * travel} ${now.lookY * travel})`);
    head.setAttribute("transform", `translate(${now.lookX * HEAD_TRAVEL} ${now.lookY * HEAD_TRAVEL + now.nod}) rotate(${now.tilt + now.lookX * HEAD_TURN} ${HEAD_PIVOT})`);
    leftEar.setAttribute("transform", `rotate(${now.earLeft} ${LEFT_EAR_PIVOT})`);
    rightEar.setAttribute("transform", `rotate(${now.earRight} ${RIGHT_EAR_PIVOT})`);
  };

  /** Moves one value towards its goal; false once it is there. */
  const pull = (name, seconds) => {
    // a critically damped spring, solved so that it stays steady at any frame length
    const damping = 2 * seconds * PULL[name];
    const stiffness = seconds * PULL[name] ** 2;
    const weight = 1 / (1 + damping + seconds * stiffness);
    const next = ((1 + damping) * now[name] + seconds * speed[name] + seconds * stiffness * goal[name]) * weight;
    speed[name] = (speed[name] + stiffness * (goal[name] - now[name])) * weight;
    now[name] = next;
    if (Math.abs(goal[name] - next) >= SETTLED || Math.abs(speed[name]) >= SETTLED * PULL[name]) return true;
    now[name] = goal[name];
    speed[name] = 0;
    return false;
  };

  const step = (time) => {
    if (time - last < (now.round === 1 && goal.round === 1 ? LOOKING_FRAME_MS : FRAME_MS)) {
      frame = requestAnimationFrame(step);
      return;
    }
    const passed = Math.min(50, time - last); // a hidden tab goes on where it stopped
    last = time;
    clock += passed;
    const due = queue.filter((item) => item.at <= clock);
    queue = queue.filter((item) => item.at > clock);
    due.forEach((item) => item.run());
    const moving = Object.keys(now).filter((name) => pull(name, passed / 1000));
    draw();
    frame = moving.length || queue.length ? requestAnimationFrame(step) : 0;
  };
  const start = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  // --- movements ---
  const later = (delay, run) => queue.push({ at: clock + delay, run });
  const lookAt = (x, y) => Object.assign(goal, { lookX: x, lookY: y });
  const openEyes = () => {
    queue = [];
    Object.assign(goal, { round: 1, earLeft: 0, earRight: 0, tilt: 0, nod: 0 });
    start();
  };
  const smile = () => {
    Object.assign(goal, { round: 0, lookX: 0, lookY: 0 });
    for (const [name, value, delay] of SMILE) later(delay, () => { goal[name] = value; });
  };
  const lookAround = () => {
    openEyes();
    later(300, () => lookAt(-1, 0.1));
    later(900, () => lookAt(1, 0.1));
    later(1500, () => lookAt(0, 0));
    later(1800, smile);
  };

  /** Follows a point `dx`, `dy` px from the logo, and smiles `rest` ms after the last call. */
  const follow = (dx, dy, rest) => {
    const distance = Math.hypot(dx, dy) || 1;
    const reach = Math.min(1, distance / FULL_LOOK);
    openEyes();
    lookAt((dx / distance) * reach, (dy / distance) * reach);
    later(rest, smile);
  };
  /** Looks to its right and smiles. */
  const glance = () => {
    openEyes();
    later(250, () => lookAt(1, 0));
    later(1250, () => lookAt(0, 0));
    later(1500, smile);
  };
  /** Ends every movement: the logo is at rest at once. */
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    queue = [];
    for (const name of Object.keys(now)) now[name] = goal[name] = speed[name] = 0;
    draw();
    for (const eye of eyes) eye.path.setAttribute("d", eye.drawing);
  };
  return { stop, follow, glance, lookAround, isMoving: () => frame !== 0 };
}
