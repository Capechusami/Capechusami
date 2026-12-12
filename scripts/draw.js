// Draws every hand-sketched, animated SVG used by the profile README, in light and dark.
// Run: node scripts/draw.js   (GITHUB_TOKEN optional; without network it uses scripts/repos.json)
//
// Motion is plain CSS inside each SVG, so it plays on GitHub. Everything respects
// prefers-reduced-motion and falls back to a finished, still drawing.
const fs = require("fs");
const path = require("path");
const rough = require("roughjs");
const opentype = require("opentype.js");

const USER = "Capechusami";
const OUT = path.resolve(__dirname, "..", "assets");
fs.mkdirSync(OUT, { recursive: true });

// ---------- fonts (text becomes paths, so GitHub shows the handwriting exactly) ----------
function loadFont(pkg, file) {
  const dir = path.dirname(require.resolve(`${pkg}/package.json`));
  const b = fs.readFileSync(path.join(dir, "files", file));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
const HAND = loadFont("@fontsource/caveat", "caveat-latin-700-normal.woff");
const NOTE = loadFont("@fontsource/caveat", "caveat-latin-400-normal.woff");
const BODY = loadFont("@fontsource/patrick-hand", "patrick-hand-latin-400-normal.woff");

// opentype's own toPathData mangles some glyphs when rounding, so serialize by hand
const n1 = (v) => String(Math.round(v * 10) / 10);
function pathData(p) {
  return p.commands.map((c) =>
    c.type === "M" || c.type === "L" ? `${c.type}${n1(c.x)} ${n1(c.y)}` :
    c.type === "Q" ? `Q${n1(c.x1)} ${n1(c.y1)} ${n1(c.x)} ${n1(c.y)}` :
    c.type === "C" ? `C${n1(c.x1)} ${n1(c.y1)} ${n1(c.x2)} ${n1(c.y2)} ${n1(c.x)} ${n1(c.y)}` : "Z").join("");
}
const width = (font, s, size) => font.getAdvanceWidth(s, size);
function text(font, s, x, y, size, fill, anchor = "start") {
  const w = width(font, s, size);
  const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
  return `<path fill="${fill}" d="${pathData(font.getPath(s, x0, y, size))}"/>`;
}
function fitSize(font, s, size, maxW) {
  while (size > 10 && width(font, s, size) > maxW) size -= 1;
  return size;
}
function wrap(font, s, size, maxW) {
  const lines = [];
  let cur = "";
  for (const word of s.split(" ")) {
    const next = cur ? cur + " " + word : word;
    if (width(font, next, size) > maxW && cur) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---------- themes: transparent paper, ink that suits each GitHub theme ----------
const THEMES = {
  light: { ink: "#24292f", muted: "#656d76", green: "#1a7f4b", yellow: "#f2c230", red: "#d1422f", hl: "#ffe066", hlOp: 0.55, soft: "#d0d7de" },
  dark:  { ink: "#e6edf3", muted: "#9da7b3", green: "#3fcf7f", yellow: "#f5cf47", red: "#ff7b6b", hl: "#b8920f", hlOp: 0.45, soft: "#3d444d" },
};

// ---------- sketch helpers ----------
const int = (d) => d.replace(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi, (n) => String(Math.round(+n)));
function sketcher(seed) {
  const g = rough.generator();
  let s = seed;
  const opts = (o) => ({ roughness: 1.3, bowing: 1.1, strokeWidth: 2.2, curveStepCount: 7, seed: ++s, ...o });
  // pathLength="1" lets CSS "draw" any stroke with dash offsets
  const out = (drawable) =>
    g.toPaths(drawable).map((p) =>
      `<path pathLength="1" d="${int(p.d)}" stroke="${p.stroke}" stroke-width="${(+p.strokeWidth).toFixed(1)}" fill="${p.fill || "none"}" stroke-linecap="round" stroke-linejoin="round"/>`
    ).join("");
  return {
    rect: (x, y, w, h, o) => out(g.rectangle(x, y, w, h, opts(o))),
    line: (x1, y1, x2, y2, o) => out(g.line(x1, y1, x2, y2, opts(o))),
    circle: (x, y, d, o) => out(g.circle(x, y, d, opts(o))),
    ellipse: (x, y, w, h, o) => out(g.ellipse(x, y, w, h, opts(o))),
    curve: (pts, o) => out(g.curve(pts, opts(o))),
    arc: (x, y, w, h, a, b, closed, o) => out(g.arc(x, y, w, h, a, b, closed, opts(o))),
    poly: (pts, o) => out(g.polygon(pts, opts(o))),
    linear: (pts, o) => out(g.linearPath(pts, opts(o))),
  };
}
// "line boil": the same doodle drawn three times with different wobble, cycled like hand-drawn animation
function boil(seed, draw) {
  return [0, 1, 2].map((k) => `<g class="boil b${k}">${draw(sketcher(seed + k * 997))}</g>`).join("");
}
function swipe(t, x, y, w, h = 26, seed = 1) {
  const j = (n) => ((Math.sin(seed * 9.7 + n) + 1) / 2) * 4 - 2;
  return `<path d="M${n1(x)} ${n1(y + j(1))} C ${n1(x + w * 0.3)} ${n1(y - 3 + j(2))}, ${n1(x + w * 0.7)} ${n1(y + 3 + j(3))}, ${n1(x + w)} ${n1(y + j(4))}" stroke="${t.hl}" stroke-opacity="${t.hlOp}" stroke-width="${h}" stroke-linecap="round" fill="none"/>`;
}
function arrowHead(r, x, y, angle, color, size = 14) {
  const a1 = angle + Math.PI * 0.82, a2 = angle - Math.PI * 0.82;
  return r.line(x, y, x + size * Math.cos(a1), y + size * Math.sin(a1), { stroke: color, roughness: 0.8 }) +
         r.line(x, y, x + size * Math.cos(a2), y + size * Math.sin(a2), { stroke: color, roughness: 0.8 });
}
const at = (x, y) => `transform-origin:${n1(x)}px ${n1(y)}px`;

// shared motion vocabulary
const BASE_CSS = `
@keyframes boil{0%,33.3%{opacity:1}33.4%,100%{opacity:0}}
.boil{animation:boil .5s infinite}.b1{animation-delay:-.1667s}.b2{animation-delay:-.3333s}
@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.draw path{stroke-dasharray:1 1;animation:draw 1.1s ease-out .25s both}
@keyframes inUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes inFade{from{opacity:0}to{opacity:1}}
@keyframes sweep{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes sway{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@keyframes twinkle{0%,100%{opacity:.25;transform:scale(.6)}50%{opacity:1;transform:scale(1.15)}}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes nudge{0%,100%{transform:translateX(0)}50%{transform:translateX(7px)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.25)}}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}
@media (prefers-reduced-motion: reduce){
  *{animation:none!important}
  .b1,.b2,.ghost{display:none}
  .draw path{stroke-dasharray:none}
}`;
function svg(w, h, label, body, css = "") {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><style>${BASE_CSS}${css}</style>${body}</svg>`;
}
function save(name, mode, content) { fs.writeFileSync(path.join(OUT, `${name}-${mode}.svg`), content); }

// ---------- doodles ----------
const DOODLES = {
  sprout(r, t, x, y, s = 1) {
    return r.curve([[x, y], [x - 4 * s, y - 25 * s], [x, y - 50 * s]], { stroke: t.green }) +
      r.ellipse(x - 16 * s, y - 38 * s, 30 * s, 14 * s, { stroke: t.green, fill: t.green, fillStyle: "hachure", hachureGap: 4 }) +
      r.ellipse(x + 15 * s, y - 46 * s, 28 * s, 13 * s, { stroke: t.green, fill: t.green, fillStyle: "hachure", hachureGap: 4 });
  },
  laptop(r, t, x, y) {
    return r.rect(x, y, 210, 130, { stroke: t.ink }) +
      r.rect(x + 12, y + 12, 186, 106, { stroke: t.soft, strokeWidth: 1.4 }) +
      r.poly([[x - 25, y + 130], [x + 235, y + 130], [x + 255, y + 152], [x - 45, y + 152]], { stroke: t.ink });
  },
  chain(r, t, x, y) {
    return r.ellipse(x + 25, y + 50, 50, 30, { stroke: t.ink }) +
      r.ellipse(x + 60, y + 50, 50, 30, { stroke: t.green, strokeWidth: 3 }) +
      r.ellipse(x + 95, y + 50, 50, 30, { stroke: t.ink }) +
      r.circle(x + 60, y + 12, 26, { stroke: t.yellow, fill: t.yellow, fillStyle: "hachure", hachureGap: 4 });
  },
  dashboard(r, t, x, y) {
    return r.rect(x, y + 10, 120, 84, { stroke: t.ink }) +
      r.rect(x + 14, y + 55, 16, 28, { stroke: t.green, fill: t.green, fillStyle: "hachure", hachureGap: 4 }) +
      r.rect(x + 40, y + 40, 16, 43, { stroke: t.yellow, fill: t.yellow, fillStyle: "hachure", hachureGap: 4 }) +
      r.rect(x + 66, y + 28, 16, 55, { stroke: t.red, fill: t.red, fillStyle: "hachure", hachureGap: 4 }) +
      r.circle(x + 102, y + 30, 18, { stroke: t.ink });
  },
  building(r, t, x, y) {
    let s = r.rect(x + 10, y + 30, 60, 70, { stroke: t.ink });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++)
      s += r.rect(x + 20 + j * 24, y + 40 + i * 19, 14, 11, { stroke: t.yellow, strokeWidth: 1.6 });
    return s + r.line(x + 95, y + 100, x + 95, y + 5, { stroke: t.red }) +
      r.line(x + 55, y + 8, x + 125, y + 8, { stroke: t.red }) +
      r.line(x + 120, y + 8, x + 120, y + 40, { stroke: t.ink, strokeWidth: 1.4 }) +
      r.rect(x + 113, y + 40, 14, 10, { stroke: t.ink, strokeWidth: 1.4 });
  },
  scatter(r, t, x, y) {
    let s = r.line(x + 5, y + 100, x + 125, y + 100, { stroke: t.ink }) + r.line(x + 5, y + 100, x + 5, y + 5, { stroke: t.ink });
    const pts = [[22, 80], [35, 70], [48, 74], [60, 55], [72, 50], [86, 38], [98, 30], [110, 18]];
    pts.forEach(([a, b], i) => (s += r.circle(x + a, y + b, 9, { stroke: i % 2 ? t.green : t.yellow, fill: i % 2 ? t.green : t.yellow, fillStyle: "solid" })));
    return s + r.line(x + 15, y + 88, x + 118, y + 12, { stroke: t.red });
  },
  cart(r, t, x, y) {
    return r.linear([[x, y + 20], [x + 20, y + 20], [x + 36, y + 75], [x + 105, y + 75], [x + 118, y + 35], [x + 28, y + 35]], { stroke: t.ink }) +
      r.circle(x + 45, y + 92, 16, { stroke: t.ink }) + r.circle(x + 95, y + 92, 16, { stroke: t.ink }) +
      r.rect(x + 50, y + 5, 22, 22, { stroke: t.red, fill: t.red, fillStyle: "hachure", hachureGap: 4 }) +
      r.rect(x + 78, y + 12, 18, 18, { stroke: t.green, fill: t.green, fillStyle: "hachure", hachureGap: 4 });
  },
  lock(r, t, x, y) {
    return r.arc(x + 50, y + 45, 56, 70, Math.PI, Math.PI * 2, false, { stroke: t.ink, strokeWidth: 2.6 }) +
      r.rect(x + 15, y + 45, 70, 55, { stroke: t.ink, fill: t.yellow, fillStyle: "hachure", hachureGap: 6 }) +
      r.circle(x + 50, y + 66, 12, { stroke: t.ink, fill: t.ink, fillStyle: "solid" }) +
      r.line(x + 50, y + 70, x + 50, y + 86, { stroke: t.ink, strokeWidth: 3 }) +
      r.circle(x + 105, y + 30, 22, { stroke: t.green }) + r.line(x + 116, y + 30, x + 135, y + 30, { stroke: t.green }) +
      r.line(x + 130, y + 30, x + 130, y + 40, { stroke: t.green });
  },
  ring(r, t, x, y) {
    return r.circle(x + 55, y + 62, 72, { stroke: t.yellow, strokeWidth: 5 }) +
      r.circle(x + 55, y + 62, 54, { stroke: t.ink, strokeWidth: 1.4 }) +
      r.poly([[x + 55, y + 2], [x + 73, y + 18], [x + 55, y + 36], [x + 37, y + 18]], { stroke: t.ink, fill: t.green, fillStyle: "hachure", hachureGap: 3 }) +
      r.line(x + 108, y + 14, x + 122, y + 14, { stroke: t.yellow }) + r.line(x + 115, y + 7, x + 115, y + 21, { stroke: t.yellow });
  },
  ticket(r, t, x, y) {
    let s = r.rect(x, y + 14, 120, 76, { stroke: t.ink });
    s += r.line(x, y + 36, x + 120, y + 36, { stroke: t.ink, strokeWidth: 1.6 });
    s += r.line(x + 28, y + 4, x + 28, y + 24, { stroke: t.red, strokeWidth: 3 }) + r.line(x + 92, y + 4, x + 92, y + 24, { stroke: t.red, strokeWidth: 3 });
    for (let i = 0; i < 3; i++) s += r.circle(x + 28 + i * 32, y + 56, 14, { stroke: t.green, fill: t.green, fillStyle: "solid" }) +
      r.arc(x + 28 + i * 32, y + 80, 24, 20, Math.PI, Math.PI * 2, false, { stroke: t.green });
    return s;
  },
  magnifier(r, t, x, y) {
    return r.circle(x - 8, y - 8, 40, { stroke: t.ink }) + r.line(x + 6, y + 6, x + 24, y + 24, { stroke: t.ink, strokeWidth: 4 });
  },
  pencil(r, t, x, y) {
    return r.poly([[x - 22, y + 22], [x + 14, y - 14], [x + 24, y - 4], [x - 12, y + 32]], { stroke: t.ink, fill: t.yellow, fillStyle: "hachure", hachureGap: 4 }) +
      r.line(x - 22, y + 22, x - 28, y + 38, { stroke: t.ink }) + r.line(x - 12, y + 32, x - 28, y + 38, { stroke: t.ink });
  },
  code(r, t, x, y) { return text(HAND, "{ }", x, y + 16, 50, t.green, "middle"); },
  envelope(r, t, x, y) {
    return r.rect(x, y, 120, 80, { stroke: t.ink }) + r.linear([[x, y], [x + 60, y + 45], [x + 120, y]], { stroke: t.red });
  },
  // a doodled mouse pointer, tip at (x, y)
  pointer(r, t, x, y) {
    return r.poly([[x, y], [x, y + 30], [x + 8, y + 23], [x + 14, y + 36], [x + 20, y + 33], [x + 14, y + 21], [x + 24, y + 20]],
      { stroke: t.ink, fill: t.yellow, fillStyle: "solid", strokeWidth: 2, roughness: 0.9 });
  },
};

// ---------- pieces ----------
function header(t) {
  const W = 1200, H = 340;
  const r = sketcher(11);
  const nameW = width(HAND, "Samuel Tesfachew", 100);
  let b = "";
  b += `<g class="hi">${text(NOTE, "hi there, I'm", 70, 92, 42, t.muted)}</g>`;
  b += `<g class="swipe" style="${at(62, 165)}">${swipe(t, 62, 165, nameW + 10, 34, 2)}</g>`;
  b += `<g class="name">${text(HAND, "Samuel Tesfachew", 66, 182, 100, t.ink)}</g>`;
  b += `<g class="sub">${text(BODY, "Full-Stack Developer – Product Designer (UI/UX Designer)", 70, 236, 30, t.ink)}`;
  b += text(BODY, "I design the screen first, then build it fast, responsive and ready for search.", 70, 276, 23, t.muted) + `</g>`;
  b += `<g class="draw">${r.curve([[70, 296], [300, 304], [560, 294], [780, 300]], { stroke: t.green, strokeWidth: 2 })}</g>`;
  // laptop with a blinking cursor and a sprout that sways in the breeze
  b += boil(12, (rr) => DOODLES.laptop(rr, t, 900, 70));
  b += text(HAND, "</>", 990, 152, 54, t.green, "middle");
  b += `<rect class="cursor" x="1034" y="122" width="14" height="4" rx="2" fill="${t.green}"/>`;
  b += `<g class="sprout" style="${at(1060, 72)}">${DOODLES.sprout(r, t, 1060, 72, 0.9)}</g>`;
  b += `<g class="note">${text(NOTE, "Addis Ababa, Ethiopia", 1150, 300, 30, t.red, "end")}</g>`;
  b += `<g class="draw arrow">${r.curve([[1005, 285], [960, 268], [945, 236]], { stroke: t.red, strokeWidth: 1.8 }) + arrowHead(r, t, 945, 236, -Math.PI / 2 - 0.3, t.red, 12)}</g>`;
  [[850, 70], [1160, 120], [870, 250]].forEach(([sx, sy], i) => {
    b += `<g class="star" style="${at(sx, sy)};animation-delay:${i * 0.7}s">` +
      r.line(sx - 7, sy, sx + 7, sy, { stroke: t.yellow, strokeWidth: 2.4 }) + r.line(sx, sy - 7, sx, sy + 7, { stroke: t.yellow, strokeWidth: 2.4 }) + `</g>`;
  });
  const css = `
.hi{animation:inUp .6s ease-out both}
.swipe{animation:sweep .7s cubic-bezier(.3,.7,.3,1) .45s both}
.name{animation:inUp .7s ease-out .15s both}
.sub{animation:inFade .8s ease-out .9s both}
.draw.arrow path{animation-delay:1.4s}
.note{animation:inFade .6s ease-out 1.7s both}
.cursor{animation:blink 1.1s steps(1) infinite}
.sprout{animation:sway 2.8s ease-in-out infinite alternate}
.star{animation:twinkle 2.1s ease-in-out infinite}`;
  return svg(W, H, "Samuel Tesfachew, Full-Stack Developer and Product Designer (UI/UX Designer) in Addis Ababa", b, css);
}

// Buttons can't react to a real mouse on GitHub, so a doodled cursor "hovers" each one in turn.
// Every button shares an 8 s cycle; button i takes its turn at i * 2 s.
function button(t, label, seed, color, slot) {
  const W = 300, H = 92, c = t[color];
  const size = fitSize(HAND, label, 42, W - 70);
  const r = sketcher(seed + 50);
  let b = `<g class="ghost fill">${r.rect(14, 14, W - 28, H - 28, { stroke: "none", fill: c, fillStyle: "hachure", hachureGap: 7, fillWeight: 1.4 })}</g>`;
  b += `<g class="lift" style="${at(W / 2, H / 2)}">`;
  b += boil(seed, (rr) => rr.rect(8, 8, W - 16, H - 16, { stroke: c, strokeWidth: 2.6 }) + rr.rect(12, 12, W - 24, H - 24, { stroke: c, strokeWidth: 1.2, roughness: 1.8 }));
  b += text(HAND, label, W / 2, H / 2 + size * 0.32, size, c, "middle");
  b += `</g>`;
  // click burst and pointer
  const px = W - 56, py = H - 44;
  b += `<g class="ghost burst" style="${at(px, py)}">` +
    r.line(px - 6, py - 6, px - 14, py - 14, { stroke: c, strokeWidth: 2 }) +
    r.line(px + 2, py - 9, px + 3, py - 19, { stroke: c, strokeWidth: 2 }) +
    r.line(px - 9, py + 2, px - 19, py + 3, { stroke: c, strokeWidth: 2 }) + `</g>`;
  b += `<g class="ghost ptr">${DOODLES.pointer(r, t, px, py)}</g>`;
  const d = `${slot * 2}s`;
  const css = `
@keyframes hovFill{0%,3%{opacity:0}7%,22%{opacity:.38}28%,100%{opacity:0}}
@keyframes hovLift{0%,3%{transform:none}7%,22%{transform:translate(0,-4px) rotate(-1.6deg) scale(1.03)}28%,100%{transform:none}}
@keyframes hovPtr{0%{opacity:0;transform:translate(46px,34px)}6%,22%{opacity:1;transform:none}14%{transform:translate(1px,2px)}16%{transform:none}30%,100%{opacity:0;transform:translate(46px,34px)}}
@keyframes hovBurst{0%,13%{opacity:0;transform:scale(.4)}15%{opacity:1;transform:scale(1)}20%,100%{opacity:0;transform:scale(1.4)}}
.fill{opacity:0;animation:hovFill 8s ease-in-out ${d} infinite}
.lift{animation:hovLift 8s cubic-bezier(.3,1.6,.5,1) ${d} infinite}
.ptr{opacity:0;animation:hovPtr 8s ease-in-out ${d} infinite}
.burst{opacity:0;animation:hovBurst 8s ease-out ${d} infinite}`;
  return svg(W, H, label, b, css);
}

function heading(t, num, title, note, seed) {
  const r = sketcher(seed), W = 1200, H = 120;
  const tw = width(HAND, title, 54);
  let b = `<g class="num" style="${at(60, 60)}">${text(HAND, num, 30, 82, 70, t.green)}</g>`;
  b += text(HAND, title, 120, 80, 54, t.ink);
  b += `<g class="draw">${r.curve([[120, 96], [120 + tw * 0.5, 102], [120 + tw, 94]], { stroke: t.red, strokeWidth: 2.4 })}</g>`;
  b += `<g class="note">${text(BODY, note, 140 + tw, 78, 26, t.muted)}</g>`;
  const css = `
@keyframes pop{0%{transform:scale(.3) rotate(-20deg);opacity:0}70%{transform:scale(1.15) rotate(4deg);opacity:1}100%{transform:none}}
.num{animation:pop .7s ease-out both}
.note{animation:inFade .8s ease-out 1s both}`;
  return svg(W, H, `${num} ${title}: ${note}`, b, css);
}

function card(t, p, seed) {
  const r = sketcher(seed), W = 600, H = 340;
  let b = r.rect(10, 10, W - 20, H - 20, { stroke: t.ink, strokeWidth: 2 });
  b += `<g class="doodle">${boil(seed + 5, (rr) => DOODLES[p.doodle](rr, t, 40, 34))}</g>`;
  let tx = W - 34;
  [...p.tags].reverse().forEach((tag, i) => {
    const tw = width(BODY, tag, 21) + 26;
    tx -= tw;
    b += `<g class="tag" style="${at(tx + tw / 2, 58)};animation-delay:${-i * 1.3}s">` +
      r.rect(tx, 40, tw, 36, { stroke: t.green, strokeWidth: 1.6 }) + text(BODY, tag, tx + tw / 2, 65, 21, t.green, "middle") + `</g>`;
    tx -= 10;
  });
  if (p.private) {
    // a red "private repo" stamp with a little padlock, under the tags
    const label = "private repo", lw = width(BODY, label, 21) + 52, sx = W - 34 - lw, sy = 90;
    b += `<g class="stamp" style="${at(sx + lw / 2, sy + 18)}">` +
      r.rect(sx, sy, lw, 36, { stroke: t.red, strokeWidth: 2, fill: t.red, fillStyle: "hachure", hachureGap: 9, fillWeight: 0.8 }) +
      r.arc(sx + 20, sy + 15, 12, 14, Math.PI, Math.PI * 2, false, { stroke: t.red, strokeWidth: 1.8 }) +
      r.rect(sx + 12, sy + 15, 16, 12, { stroke: t.red, fill: t.red, fillStyle: "solid", strokeWidth: 1.4 }) +
      text(BODY, label, sx + 38, sy + 25, 21, t.red) + `</g>`;
  }
  const ts = fitSize(HAND, p.title, 48, W - 80);
  b += text(HAND, p.title, 40, 196, ts, t.ink);
  wrap(BODY, p.desc, 23, W - 80).slice(0, 2).forEach((l, i) => (b += text(BODY, l, 40, 236 + i * 30, 23, t.muted)));
  b += text(NOTE, p.private ? "visit the live site" : "view the code", W - 80, 308, 28, t.red, "end");
  b += `<g class="go">${r.line(W - 72, 300, W - 38, 300, { stroke: t.red, strokeWidth: 2 }) + arrowHead(r, t, W - 38, 300, 0, t.red, 11)}</g>`;
  const css = `
@keyframes wiggle{0%,86%,100%{transform:rotate(0)}89%{transform:rotate(-3deg)}93%{transform:rotate(3deg)}96%{transform:rotate(-1deg)}}
.tag{animation:wiggle 4.5s ease-in-out infinite}
.go{animation:nudge 1.4s ease-in-out infinite}
@keyframes stamp{0%{transform:scale(2.2) rotate(-14deg);opacity:0}60%{transform:scale(.92) rotate(-3deg);opacity:1}100%{transform:rotate(-3deg)}}
.stamp{animation:stamp .55s cubic-bezier(.3,1.4,.5,1) .5s both}`;
  return svg(W, H, `${p.title}: ${p.desc}`, b, css);
}

function toolbox(t) {
  const W = 1200, H = 480;
  const groups = [
    ["frontend", "green", ["React", "Next.js", "Angular", "TypeScript", "Tailwind", "Bootstrap", "GSAP", "Three.js"]],
    ["backend", "red", ["Node.js", "NestJS", "Express", "PHP", "Python"]],
    ["data & AI", "yellow", ["Pandas", "NumPy", "scikit-learn", "PyTorch", "TensorFlow", "Jupyter"]],
    ["databases", "green", ["MongoDB", "MySQL", "PostgreSQL", "SQL Server"]],
    ["design & ship", "red", ["Figma", "Adobe XD", "Photoshop", "Docker", "AWS", "Solidity", "Git"]],
  ];
  const BW = 360, BH = 200, GAP = 30, X0 = 30;
  const r = sketcher(71);
  let b = "";
  groups.forEach(([label, color, items], i) => {
    const x = X0 + (i % 3) * (BW + GAP), y = 20 + Math.floor(i / 3) * (BH + GAP + 10);
    b += `<g class="box" style="animation-delay:${0.15 * i}s">`;
    b += r.rect(x, y, BW, BH, { stroke: t.ink, strokeWidth: 1.8 });
    b += `<g class="sw" style="${at(x + 22, y + 44)};animation-delay:${0.5 + 0.25 * i}s">${swipe(t, x + 22, y + 44, width(HAND, label, 40) + 8, 20, i + 3)}</g>`;
    b += text(HAND, label, x + 24, y + 56, 40, t[color === "yellow" ? "ink" : color]);
    wrap(BODY, items.join("  ·  "), 24, BW - 48).forEach((l, k) => (b += text(BODY, l, x + 24, y + 104 + k * 34, 24, t.ink)));
    b += `</g>`;
  });
  // a little toolbox whose lid keeps popping open
  const x = X0 + 2 * (BW + GAP) + 80, y = 300;
  b += `<g class="spark" style="${at(x + 100, y + 40)}">` + [-50, -20, 10, 40].map((dx, k) =>
    r.line(x + 100 + dx * 0.4, y + 30, x + 100 + dx, y - 5 - (k % 2) * 12, { stroke: t.yellow, strokeWidth: 2.4 })).join("") + `</g>`;
  b += `<g class="lid" style="${at(x + 200, y + 55)}">` +
    r.arc(x + 100, y + 20, 90, 70, Math.PI, Math.PI * 2, false, { stroke: t.ink, strokeWidth: 3 }) +
    r.rect(x, y + 20, 200, 35, { stroke: t.ink, fill: t.red, fillStyle: "hachure", hachureGap: 7 }) + `</g>`;
  b += r.rect(x, y + 55, 200, 75, { stroke: t.ink, fill: t.red, fillStyle: "hachure", hachureGap: 7 });
  b += r.rect(x + 85, y + 45, 30, 20, { stroke: t.ink, fill: t.yellow, fillStyle: "solid" });
  b += text(NOTE, "and whatever the job needs", x + 100, y + 172, 28, t.muted, "middle");
  const css = `
.box{animation:inUp .6s ease-out both}
.sw{animation:sweep .6s ease-out both}
@keyframes lid{0%,70%,100%{transform:none}76%,88%{transform:rotate(22deg)}}
@keyframes spark{0%,72%,100%{opacity:0;transform:scale(.5)}78%,86%{opacity:1;transform:scale(1)}}
.lid{animation:lid 4s ease-in-out 1.2s infinite}
.spark{opacity:0;animation:spark 4s ease-out 1.2s infinite}
@media (prefers-reduced-motion: reduce){.spark{display:none}}`;
  return svg(W, H, "Frontend: React, Next.js, Angular, TypeScript, Tailwind, Bootstrap, GSAP, Three.js. Backend: Node.js, NestJS, Express, PHP, Python. Data and AI: Pandas, NumPy, scikit-learn, PyTorch, TensorFlow, Jupyter. Databases: MongoDB, MySQL, PostgreSQL, SQL Server. Design and ship: Figma, Adobe XD, Photoshop, Docker, AWS, Solidity, Git.", b, css);
}

function processArt(t) {
  const r = sketcher(91), W = 1200, H = 330;
  const steps = [
    ["magnifier", "listen & research", "who is it really for?"],
    ["pencil", "sketch & design", "Figma first, mobile first"],
    ["code", "build & test", "clean, fast, SEO-ready"],
    ["sprout", "launch & tend", "ship it, keep it growing"],
  ];
  let b = "";
  steps.forEach(([icon, label, note], i) => {
    const cx = 150 + i * 300, cy = 110;
    const lw = width(HAND, label, 40);
    // each step lights up in turn: 8 s loop, 2 s per step
    b += `<g class="lit" style="${at(cx - lw / 2, cy + 98)};animation-delay:${i * 2}s">${swipe(t, cx - lw / 2, cy + 98, lw, 24, i + 9)}</g>`;
    b += `<g class="step" style="${at(cx, cy)};animation-delay:${i * 2}s">`;
    b += r.circle(cx, cy, 130, { stroke: t.ink, strokeWidth: 2.2 });
    b += text(HAND, String(i + 1), cx - 52, cy - 40, 34, t.red, "middle");
    b += icon === "sprout" ? DOODLES.sprout(r, t, cx, cy + 30, 0.9) : DOODLES[icon](r, t, cx, cy);
    b += `</g>`;
    b += text(HAND, label, cx, cy + 110, 40, t.ink, "middle");
    b += text(BODY, note, cx, cy + 148, 23, t.muted, "middle");
    if (i < 3) {
      const x1 = cx + 76, x2 = cx + 222;
      b += `<g class="flow">${r.curve([[x1, cy - 6], [(x1 + x2) / 2, cy - 34], [x2, cy - 6]], { stroke: t.green, strokeWidth: 2.4, roughness: 0.6 })}</g>`;
      b += arrowHead(r, t, x2, cy - 6, 0.5, t.green, 14);
    }
  });
  const css = `
@keyframes stepOn{0%,2%{transform:none}6%,20%{transform:scale(1.08) rotate(-2deg)}25%,100%{transform:none}}
@keyframes litOn{0%,2%{opacity:0;transform:scaleX(0)}7%,22%{opacity:1;transform:scaleX(1)}27%,100%{opacity:0;transform:scaleX(1)}}
@keyframes march{to{stroke-dashoffset:-1}}
.step{animation:stepOn 8s cubic-bezier(.3,1.5,.5,1) infinite}
.lit{opacity:0;animation:litOn 8s ease-in-out infinite}
.flow path{stroke-dasharray:.06 .045;animation:march 2.2s linear infinite}
@media (prefers-reduced-motion: reduce){.lit{display:none}.flow path{stroke-dasharray:none}}`;
  return svg(W, H, "Listen and research, then sketch and design, then build and test, then launch and tend", b, css);
}

function footer(t) {
  const r = sketcher(111), W = 1200, H = 220;
  let b = r.rect(12, 12, W - 24, H - 24, { stroke: t.ink, strokeWidth: 1.8 });
  b += `<g class="env">${boil(112, (rr) => DOODLES.envelope(rr, t, 70, 70))}`;
  b += `<g class="dot" style="${at(190, 70)}">${r.circle(190, 70, 26, { stroke: t.green, fill: t.green, fillStyle: "solid" })}</g></g>`;
  b += `<g class="sw" style="${at(236, 92)}">${swipe(t, 236, 92, width(HAND, "say hello!", 70) + 10, 30, 7)}</g>`;
  b += `<g class="hello" style="${at(300, 100)}">${text(HAND, "say hello!", 240, 112, 70, t.ink)}</g>`;
  b += text(BODY, "open to freelance work and collaborations, from landing pages to full products.", 242, 152, 26, t.ink);
  b += `<g class="mail">${text(NOTE, "sami.bachiti@gmail.com", 242, 188, 32, t.red)}</g>`;
  b += `<g class="draw">${r.line(242, 196, 242 + width(NOTE, "sami.bachiti@gmail.com", 32), 197, { stroke: t.red, strokeWidth: 1.6 })}</g>`;
  // a paper plane looping across the top margin
  b += `<g class="plane">${r.poly([[0, 0], [34, 10], [0, 20], [8, 10]], { stroke: t.ink, fill: t.yellow, fillStyle: "solid", strokeWidth: 1.8, roughness: 0.8 })}</g>`;
  const css = `
@keyframes sweepLoop{0%{transform:scaleX(0)}15%,80%{transform:scaleX(1)}95%,100%{transform:scaleX(0)}}
@keyframes wave{0%,60%,100%{transform:rotate(0)}66%{transform:rotate(-4deg)}72%{transform:rotate(3deg)}78%{transform:rotate(-2deg)}}
@keyframes fly{0%{transform:translate(1160px,40px) rotate(-8deg);opacity:0}5%{opacity:1}50%{transform:translate(900px,26px) rotate(6deg)}95%{opacity:1}100%{transform:translate(640px,46px) rotate(-6deg);opacity:0}}
.env{animation:bob 2.4s ease-in-out infinite}
.dot{animation:pulse 1.2s ease-in-out infinite}
.sw{animation:sweepLoop 6s ease-in-out infinite}
.hello{animation:wave 6s ease-in-out infinite}
.plane{opacity:0;animation:fly 7s ease-in-out 1s infinite}
@media (prefers-reduced-motion: reduce){.plane{display:none}}`;
  return svg(W, H, "Say hello! Open to freelance work and collaborations. Email sami.bachiti@gmail.com", b, css);
}

// ---------- the live garden ----------
const LANG = {
  TypeScript: "#3178c6", JavaScript: "#e9c93b", Python: "#3572a5", HTML: "#e34c26", CSS: "#8a5cd6",
  "Jupyter Notebook": "#da5b0b", MATLAB: "#e16737", Solidity: "#aa6746", PHP: "#4f5d95", Java: "#b07219",
  "C++": "#f34b7d", C: "#888888", Dart: "#00b4ab", Vue: "#41b883",
};
async function loadRepos() {
  try {
    const headers = { "User-Agent": "profile-garden" };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com/users/${USER}/repos?per_page=100&sort=pushed`, { headers, signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    const ures = await fetch(`https://api.github.com/users/${USER}`, { headers, signal: AbortSignal.timeout(10000) });
    if (ures.ok) fs.writeFileSync(path.join(__dirname, "profile.json"), JSON.stringify({ public_repos: (await ures.json()).public_repos }) + "\n");
    fs.writeFileSync(path.join(__dirname, "repos.json"), JSON.stringify(
      data.filter((r) => !r.fork && !r.private && r.name.toLowerCase() !== USER.toLowerCase())
        .map(({ name, language, size, stargazers_count, pushed_at }) => ({ name, language, size, stargazers_count, pushed_at })), null, 1));
  } catch (e) {
    console.log(`using saved repos.json (${e.message})`);
  }
  return JSON.parse(fs.readFileSync(path.join(__dirname, "repos.json"), "utf8"));
}
const publicCount = (repos) => {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, "profile.json"), "utf8")).public_repos; } catch { return repos.length; }
};

function garden(t, repos, stamp, total) {
  const r = sketcher(131), W = 1200, H = 560, GROUND = 330;
  const list = [...repos].sort((a, b) => b.pushed_at.localeCompare(a.pushed_at)).slice(0, 24);
  const step = (W - 80) / list.length;
  let b = "";
  b += `<g class="sun" style="${at(1110, 60)}">` + r.circle(1110, 60, 54, { stroke: t.yellow, fill: t.yellow, fillStyle: "hachure", hachureGap: 5 });
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    b += r.line(1110 + 38 * Math.cos(a), 60 + 38 * Math.sin(a), 1110 + 52 * Math.cos(a), 60 + 52 * Math.sin(a), { stroke: t.yellow, strokeWidth: 2 });
  }
  b += `</g>`;
  b += text(NOTE, `last watered ${stamp}`, 1040, 66, 28, t.muted, "end");
  b += text(NOTE, `${total} public repos · the ${list.length} freshest drawn, newest on the left`, 40, 50, 28, t.muted);
  list.forEach((repo, i) => {
    const x = 40 + step * (i + 0.5);
    const h = 70 + 46 * Math.log10((repo.size || 1) + 1);
    const top = GROUND - h;
    const color = LANG[repo.language] || t.soft;
    const sway = (i % 2 ? 1 : -1) * 6;
    b += `<g class="grow" style="${at(x, GROUND)};animation-delay:${(i * 0.07).toFixed(2)}s"><g class="sway" style="${at(x, GROUND)};animation-delay:${(-i * 0.37).toFixed(2)}s">`;
    b += r.curve([[x, GROUND], [x + sway, GROUND - h / 2], [x, top]], { stroke: t.green, strokeWidth: 2 });
    const leaves = Math.min(1 + (repo.stargazers_count || 0), 3);
    for (let k = 0; k < leaves; k++) {
      const ly = GROUND - (h * (k + 1)) / (leaves + 1.5), side = k % 2 ? 1 : -1;
      b += `<ellipse cx="${n1(x + side * 11)}" cy="${n1(ly)}" rx="10" ry="4.5" fill="${t.green}" transform="rotate(${side * -20} ${n1(x + side * 11)} ${n1(ly)})"/>`;
    }
    const pr = 9 + Math.min(repo.stargazers_count || 0, 3) * 1.5;
    b += `<g class="bloom" style="${at(x, top)};animation-delay:${(0.6 + i * 0.07).toFixed(2)}s">`;
    for (let k = 0; k < 5; k++) {
      const a = (k * 2 * Math.PI) / 5 - Math.PI / 2;
      b += `<circle cx="${n1(x + pr * Math.cos(a))}" cy="${n1(top + pr * Math.sin(a))}" r="${n1(pr * 0.62)}" fill="${color}"/>`;
    }
    b += `<circle cx="${n1(x)}" cy="${n1(top)}" r="${n1(pr * 0.45)}" fill="${t.yellow}" stroke="${t.ink}" stroke-width="1.2"/></g>`;
    b += `</g></g>`;
    const name = repo.name.length > 22 ? repo.name.slice(0, 20) + ".." : repo.name;
    b += `<g transform="translate(${n1(x + 4)} ${GROUND + 16}) rotate(52)">${text(BODY, name, 0, 0, 17, t.muted)}</g>`;
  });
  b += r.curve([[20, GROUND + 2], [300, GROUND - 4], [700, GROUND + 5], [1180, GROUND - 2]], { stroke: t.ink, strokeWidth: 2.4 });
  // a bee that wanders over the flowers
  b += `<g class="bee"><g class="buzzy"><ellipse cx="0" cy="0" rx="9" ry="6.5" fill="${t.yellow}" stroke="${t.ink}" stroke-width="1.6"/>` +
    `<path d="M-2 -6 V6 M3 -5 V5" stroke="${t.ink}" stroke-width="1.8"/>` +
    `<ellipse class="wing" cx="-1" cy="-10" rx="6" ry="4" fill="none" stroke="${t.muted}" stroke-width="1.4"/></g></g>`;
  const used = [...new Set(list.map((x) => x.language).filter((l) => LANG[l]))];
  let lx = 40;
  used.forEach((l) => {
    b += `<circle cx="${lx + 8}" cy="${H - 26}" r="7" fill="${LANG[l]}"/>` + text(BODY, l, lx + 22, H - 19, 20, t.muted);
    lx += 40 + width(BODY, l, 20);
  });
  const css = `
@keyframes grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes bloom{0%{transform:scale(0) rotate(-90deg)}70%{transform:scale(1.25) rotate(10deg)}100%{transform:none}}
@keyframes plantSway{from{transform:rotate(-2.2deg)}to{transform:rotate(2.2deg)}}
@keyframes buzz{0%{transform:translate(60px,150px)}20%{transform:translate(330px,95px)}40%{transform:translate(560px,180px)}60%{transform:translate(820px,70px)}80%{transform:translate(1000px,160px)}100%{transform:translate(60px,150px)}}
@keyframes jitter{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes flap{0%,100%{opacity:1}50%{opacity:.2}}
.grow{animation:grow 1s cubic-bezier(.2,.8,.3,1) both}
.sway{animation:plantSway 3.6s ease-in-out infinite alternate}
.bloom{animation:bloom .7s ease-out both}
.sun{animation:spin 30s linear infinite}
.bee{animation:buzz 22s ease-in-out infinite}
.buzzy{animation:jitter .3s ease-in-out infinite}
.wing{animation:flap .12s linear infinite}
@media (prefers-reduced-motion: reduce){.bee{display:none}}`;
  return svg(W, H, `Samuel's ${list.length} most recently pushed public repos, each drawn as a plant: taller for bigger repos, flower color by language`, b, css);
}

// ---------- content ----------
const PROJECTS = [
  { key: "aurea", doodle: "ring", private: true, title: "Aurea Gold", desc: "A cinematic, scroll-driven experience for a luxury gold jewelry brand.", tags: ["Next.js", "GSAP"] },
  { key: "abyssinia", doodle: "ticket", private: true, title: "Abyssinia Events", desc: "Event staffing platform: ushers, assignments, attendance and payroll.", tags: ["Next.js", "NestJS"] },
  { key: "yencomad", doodle: "building", private: true, title: "Yencomad Construction", desc: "Company website, admin dashboard and API for a construction firm.", tags: ["Next.js", "NestJS"] },
  { key: "web3", doodle: "chain", title: "Web3 Crowdfunding", desc: "Crowdfunding where pledges and payouts live on-chain.", tags: ["Solidity", "Web3"] },
  { key: "rsa", doodle: "lock", title: "RSA Encryption", desc: "RSA key generation, encryption and decryption from scratch.", tags: ["Python", "Crypto"] },
];

(async () => {
  const repos = await loadRepos();
  const stamp = new Date().toISOString().slice(0, 10);
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode];
    save("header", mode, header(t));
    save("button-website", mode, button(t, "capechu.vercel.app", 21, "red", 0));
    save("button-linkedin", mode, button(t, "LinkedIn", 22, "red", 1));
    save("button-x", mode, button(t, "X / Twitter", 23, "red", 2));
    save("button-instagram", mode, button(t, "Instagram", 24, "red", 3));
    save("heading-bloom", mode, heading(t, "01", "in bloom", "a few projects I'm proud of", 31));
    save("heading-garden", mode, heading(t, "02", "the garden, live", "every public repo as a plant, regrown each Monday", 32));
    save("heading-shed", mode, heading(t, "03", "the shed", "tools I reach for", 33));
    save("heading-seasons", mode, heading(t, "04", "how I grow a project", "four steps, every time", 34));
    PROJECTS.forEach((p, i) => save(`card-${p.key}`, mode, card(t, p, 41 + i * 3)));
    save("toolbox", mode, toolbox(t));
    save("process", mode, processArt(t));
    save("footer", mode, footer(t));
    save("garden", mode, garden(t, repos, stamp, publicCount(repos)));
  }
  console.log("drew", fs.readdirSync(OUT).length, "files");
})();
