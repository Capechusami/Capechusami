// Draws every hand-sketched SVG used by the profile README, in light and dark.
// Run: node scripts/draw.js   (GITHUB_TOKEN optional; without network it uses scripts/repos.json)
const fs = require("fs");
const path = require("path");
const rough = require("roughjs");
const opentype = require("opentype.js");

const USER = "Capechusami";
const OUT = path.resolve(__dirname, "..", "assets");
fs.mkdirSync(OUT, { recursive: true });

// ---------- fonts (text is turned into paths, so GitHub shows it exactly) ----------
function loadFont(pkg, file) {
  const dir = path.dirname(require.resolve(`${pkg}/package.json`));
  const b = fs.readFileSync(path.join(dir, "files", file));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
const HAND = loadFont("@fontsource/caveat", "caveat-latin-700-normal.woff");
const NOTE = loadFont("@fontsource/caveat", "caveat-latin-400-normal.woff");
const BODY = loadFont("@fontsource/patrick-hand", "patrick-hand-latin-400-normal.woff");

const round = (d) => d.replace(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi, (n) => String(Math.round(+n * 10) / 10));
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
function sketcher(seed) {
  const g = rough.generator();
  let s = seed;
  const opts = (o) => ({ roughness: 1.3, bowing: 1.1, strokeWidth: 2.2, curveStepCount: 7, seed: ++s, ...o });
  const out = (drawable) =>
    g.toPaths(drawable).map((p) =>
      `<path d="${p.d.replace(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi, (n) => String(Math.round(+n)))}" stroke="${p.stroke}" stroke-width="${(+p.strokeWidth).toFixed(1)}" fill="${p.fill || "none"}" stroke-linecap="round" stroke-linejoin="round"/>`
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
// a highlighter swipe behind text
function swipe(t, x, y, w, h = 26, seed = 1) {
  const j = (n) => ((Math.sin(seed * 9.7 + n) + 1) / 2) * 4 - 2;
  return `<path d="M${x} ${y + j(1)} C ${x + w * 0.3} ${y - 3 + j(2)}, ${x + w * 0.7} ${y + 3 + j(3)}, ${x + w} ${y + j(4)}" stroke="${t.hl}" stroke-opacity="${t.hlOp}" stroke-width="${h}" stroke-linecap="round" fill="none"/>`;
}
function arrowHead(r, x, y, angle, color, size = 14) {
  const a1 = angle + Math.PI * 0.82, a2 = angle - Math.PI * 0.82;
  return r.line(x, y, x + size * Math.cos(a1), y + size * Math.sin(a1), { stroke: color, roughness: 0.8 }) +
         r.line(x, y, x + size * Math.cos(a2), y + size * Math.sin(a2), { stroke: color, roughness: 0.8 });
}
function svg(w, h, label, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label.replace(/"/g, "&quot;")}"><title>${label.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</title>${body}</svg>`;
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
      r.poly([[x - 25, y + 130], [x + 235, y + 130], [x + 255, y + 152], [x - 45, y + 152]], { stroke: t.ink }) +
      text(HAND, "</>", x + 105, y + 82, 54, t.green, "middle") +
      DOODLES.sprout(r, t, x + 160, y + 2, 0.9);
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
    return s + r.line(x + 15, y + 88, x + 118, y + 12, { stroke: t.red, strokeLineDash: [6, 6] });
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
  magnifier(r, t, x, y) {
    return r.circle(x - 8, y - 8, 40, { stroke: t.ink }) + r.line(x + 6, y + 6, x + 24, y + 24, { stroke: t.ink, strokeWidth: 4 });
  },
  pencil(r, t, x, y) {
    return r.poly([[x - 22, y + 22], [x + 14, y - 14], [x + 24, y - 4], [x - 12, y + 32]], { stroke: t.ink, fill: t.yellow, fillStyle: "hachure", hachureGap: 4 }) +
      r.line(x - 22, y + 22, x - 28, y + 38, { stroke: t.ink }) + r.line(x - 12, y + 32, x - 28, y + 38, { stroke: t.ink });
  },
  code(r, t, x, y) { return text(HAND, "{ }", x, y + 16, 50, t.green, "middle"); },
  envelope(r, t, x, y) {
    return r.rect(x, y, 120, 80, { stroke: t.ink }) + r.linear([[x, y], [x + 60, y + 45], [x + 120, y]], { stroke: t.red }) +
      r.circle(x + 120, y, 26, { stroke: t.green, fill: t.green, fillStyle: "solid" });
  },
};

// ---------- pieces ----------
function header(t) {
  const r = sketcher(11), W = 1200, H = 340;
  let b = "";
  b += text(NOTE, "hi there, I'm", 70, 92, 42, t.muted);
  b += swipe(t, 62, 165, width(HAND, "Samuel Tesfachew", 100) + 10, 34, 2);
  b += text(HAND, "Samuel Tesfachew", 66, 182, 100, t.ink);
  b += text(BODY, "full stack developer · UI/UX designer · WordPress builder", 70, 236, 30, t.ink);
  b += text(BODY, "I design the screen first, then build it fast, responsive and ready for search.", 70, 276, 23, t.muted);
  b += r.curve([[70, 296], [300, 304], [560, 294], [780, 300]], { stroke: t.green, strokeWidth: 2 });
  b += DOODLES.laptop(r, t, 900, 70);
  b += text(NOTE, "Addis Ababa, Ethiopia", 1150, 300, 30, t.red, "end");
  b += r.curve([[1005, 285], [960, 268], [945, 236]], { stroke: t.red, strokeWidth: 1.8 }) + arrowHead(r, t, 945, 236, -Math.PI / 2 - 0.3, t.red, 12);
  for (const [sx, sy] of [[850, 70], [1160, 120], [870, 250]])
    b += r.line(sx - 7, sy, sx + 7, sy, { stroke: t.yellow, strokeWidth: 2.4 }) + r.line(sx, sy - 7, sx, sy + 7, { stroke: t.yellow, strokeWidth: 2.4 });
  return svg(W, H, "Samuel Tesfachew, full stack developer, UI/UX designer and WordPress builder in Addis Ababa", b);
}

function button(t, label, seed, color) {
  const r = sketcher(seed), W = 300, H = 92;
  const size = fitSize(HAND, label, 42, W - 50);
  return svg(W, H, label,
    r.rect(8, 8, W - 16, H - 16, { stroke: t[color], strokeWidth: 2.6 }) +
    r.rect(12, 12, W - 24, H - 24, { stroke: t[color], strokeWidth: 1.2, roughness: 1.8 }) +
    text(HAND, label, W / 2, H / 2 + size * 0.32, size, t[color], "middle"));
}

function heading(t, num, title, note, seed) {
  const r = sketcher(seed), W = 1200, H = 120;
  const tw = width(HAND, title, 54);
  let b = text(HAND, num, 30, 82, 70, t.green);
  b += text(HAND, title, 120, 80, 54, t.ink);
  b += r.curve([[120, 96], [120 + tw * 0.5, 102], [120 + tw, 94]], { stroke: t.red, strokeWidth: 2.4 });
  b += text(BODY, note, 140 + tw, 78, 26, t.muted);
  return svg(W, H, `${num} ${title}: ${note}`, b);
}

function card(t, p, seed) {
  const r = sketcher(seed), W = 600, H = 340;
  let b = r.rect(10, 10, W - 20, H - 20, { stroke: t.ink, strokeWidth: 2 });
  b += DOODLES[p.doodle](r, t, 40, 34);
  let tx = W - 34;
  for (const tag of [...p.tags].reverse()) {
    const tw = width(BODY, tag, 21) + 26;
    tx -= tw;
    b += r.rect(tx, 40, tw, 36, { stroke: t.green, strokeWidth: 1.6 }) + text(BODY, tag, tx + tw / 2, 65, 21, t.green, "middle");
    tx -= 10;
  }
  const ts = fitSize(HAND, p.title, 48, W - 80);
  b += text(HAND, p.title, 40, 196, ts, t.ink);
  wrap(BODY, p.desc, 23, W - 80).slice(0, 2).forEach((l, i) => (b += text(BODY, l, 40, 236 + i * 30, 23, t.muted)));
  b += text(NOTE, "have a look", W - 80, 308, 28, t.red, "end");
  b += r.line(W - 72, 300, W - 38, 300, { stroke: t.red, strokeWidth: 2 }) + arrowHead(r, t, W - 38, 300, 0, t.red, 11);
  return svg(W, H, `${p.title}: ${p.desc}`, b);
}

function toolbox(t) {
  const r = sketcher(71), W = 1200, H = 480;
  const groups = [
    ["frontend", "green", ["React", "Next.js", "Angular", "TypeScript", "Tailwind", "Bootstrap"]],
    ["backend", "red", ["Node.js", "Express", "PHP", "Python", "WordPress"]],
    ["data & AI", "yellow", ["Pandas", "NumPy", "scikit-learn", "PyTorch", "TensorFlow", "Jupyter"]],
    ["databases", "green", ["MongoDB", "MySQL", "PostgreSQL", "SQL Server"]],
    ["design & ship", "red", ["Figma", "Adobe XD", "Photoshop", "Docker", "AWS", "Solidity", "Git"]],
  ];
  const BW = 360, BH = 200, GAP = 30, X0 = 30;
  let b = "";
  groups.forEach(([label, color, items], i) => {
    const x = X0 + (i % 3) * (BW + GAP), y = 20 + Math.floor(i / 3) * (BH + GAP + 10);
    b += r.rect(x, y, BW, BH, { stroke: t.ink, strokeWidth: 1.8 });
    b += swipe(t, x + 22, y + 44, width(HAND, label, 40) + 8, 20, i + 3);
    b += text(HAND, label, x + 24, y + 56, 40, t[color === "yellow" ? "ink" : color]);
    wrap(BODY, items.join("  ·  "), 24, BW - 48).forEach((l, k) => (b += text(BODY, l, x + 24, y + 104 + k * 34, 24, t.ink)));
  });
  // a little toolbox in the empty slot
  const x = X0 + 2 * (BW + GAP) + 80, y = 300;
  b += r.arc(x + 100, y + 20, 90, 70, Math.PI, Math.PI * 2, false, { stroke: t.ink, strokeWidth: 3 });
  b += r.rect(x, y + 20, 200, 110, { stroke: t.ink, fill: t.red, fillStyle: "hachure", hachureGap: 7 });
  b += r.line(x, y + 55, x + 200, y + 55, { stroke: t.ink });
  b += r.rect(x + 85, y + 45, 30, 20, { stroke: t.ink, fill: t.yellow, fillStyle: "solid" });
  b += text(NOTE, "and whatever the job needs", x + 100, y + 172, 28, t.muted, "middle");
  return svg(W, H, "Frontend: React, Next.js, Angular, TypeScript, Tailwind, Bootstrap. Backend: Node.js, Express, PHP, Python, WordPress. Data and AI: Pandas, NumPy, scikit-learn, PyTorch, TensorFlow, Jupyter. Databases: MongoDB, MySQL, PostgreSQL, SQL Server. Design and ship: Figma, Adobe XD, Photoshop, Docker, AWS, Solidity, Git.", b);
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
    b += r.circle(cx, cy, 130, { stroke: t.ink, strokeWidth: 2.2 });
    b += text(HAND, String(i + 1), cx - 52, cy - 40, 34, t.red, "middle");
    b += icon === "sprout" ? DOODLES.sprout(r, t, cx, cy + 30, 0.9) : DOODLES[icon](r, t, cx, cy);
    b += text(HAND, label, cx, cy + 110, 40, t.ink, "middle");
    b += text(BODY, note, cx, cy + 148, 23, t.muted, "middle");
    if (i < 3) {
      const x1 = cx + 76, x2 = cx + 222;
      b += r.curve([[x1, cy - 6], [(x1 + x2) / 2, cy - 34], [x2, cy - 6]], { stroke: t.green, strokeWidth: 2 });
      b += arrowHead(r, t, x2, cy - 6, 0.5, t.green, 14);
    }
  });
  return svg(W, H, "Listen and research, then sketch and design, then build and test, then launch and tend", b);
}

function footer(t) {
  const r = sketcher(111), W = 1200, H = 220;
  let b = r.rect(12, 12, W - 24, H - 24, { stroke: t.ink, strokeWidth: 1.8, strokeLineDash: [10, 8] });
  b += DOODLES.envelope(r, t, 70, 70);
  b += swipe(t, 236, 92, width(HAND, "say hello!", 70) + 10, 30, 7);
  b += text(HAND, "say hello!", 240, 112, 70, t.ink);
  b += text(BODY, "open to freelance work and collaborations, from landing pages to full products.", 242, 152, 26, t.ink);
  b += text(NOTE, "capechu.vercel.app", 242, 186, 30, t.red);
  return svg(W, H, "Say hello! Open to freelance work and collaborations at capechu.vercel.app", b);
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
    fs.writeFileSync(path.join(__dirname, "repos.json"), JSON.stringify(
      data.filter((r) => !r.fork && !r.private && r.name.toLowerCase() !== USER.toLowerCase())
        .map(({ name, language, size, stargazers_count, pushed_at }) => ({ name, language, size, stargazers_count, pushed_at })), null, 1));
  } catch (e) {
    console.log(`using saved repos.json (${e.message})`);
  }
  return JSON.parse(fs.readFileSync(path.join(__dirname, "repos.json"), "utf8"));
}

function garden(t, repos, stamp) {
  const r = sketcher(131), W = 1200, H = 560, GROUND = 330;
  const list = [...repos].sort((a, b) => b.pushed_at.localeCompare(a.pushed_at)).slice(0, 24);
  const step = (W - 80) / list.length;
  let b = "";
  // sun and stamp
  b += r.circle(1110, 60, 54, { stroke: t.yellow, fill: t.yellow, fillStyle: "hachure", hachureGap: 5 });
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    b += r.line(1110 + 38 * Math.cos(a), 60 + 38 * Math.sin(a), 1110 + 52 * Math.cos(a), 60 + 52 * Math.sin(a), { stroke: t.yellow, strokeWidth: 2 });
  }
  b += text(NOTE, `last watered ${stamp}`, 1040, 66, 28, t.muted, "end");
  b += text(NOTE, `${repos.length} public repos, newest on the left`, 40, 50, 28, t.muted);
  list.forEach((repo, i) => {
    const x = 40 + step * (i + 0.5);
    const h = 70 + 46 * Math.log10((repo.size || 1) + 1);
    const top = GROUND - h;
    const color = LANG[repo.language] || t.soft;
    const sway = (i % 2 ? 1 : -1) * 6;
    b += r.curve([[x, GROUND], [x + sway, GROUND - h / 2], [x, top]], { stroke: t.green, strokeWidth: 2 });
    const leaves = Math.min(1 + (repo.stargazers_count || 0), 3);
    for (let k = 0; k < leaves; k++) {
      const ly = GROUND - (h * (k + 1)) / (leaves + 1.5), side = k % 2 ? 1 : -1;
      b += `<ellipse cx="${(x + side * 11).toFixed(1)}" cy="${ly.toFixed(1)}" rx="10" ry="4.5" fill="${t.green}" transform="rotate(${side * -20} ${(x + side * 11).toFixed(1)} ${ly.toFixed(1)})"/>`;
    }
    const pr = 9 + Math.min(repo.stargazers_count || 0, 3) * 1.5;
    for (let k = 0; k < 5; k++) {
      const a = (k * 2 * Math.PI) / 5 - Math.PI / 2;
      b += `<circle cx="${(x + pr * Math.cos(a)).toFixed(1)}" cy="${(top + pr * Math.sin(a)).toFixed(1)}" r="${(pr * 0.62).toFixed(1)}" fill="${color}"/>`;
    }
    b += r.circle(x, top, pr * 0.9, { stroke: t.ink, fill: t.yellow, fillStyle: "solid", strokeWidth: 1.2, roughness: 0.8 });
    const name = repo.name.length > 22 ? repo.name.slice(0, 20) + ".." : repo.name;
    b += `<g transform="translate(${(x + 4).toFixed(1)} ${GROUND + 16}) rotate(52)">${text(BODY, name, 0, 0, 17, t.muted)}</g>`;
  });
  b += r.curve([[20, GROUND + 2], [300, GROUND - 4], [700, GROUND + 5], [1180, GROUND - 2]], { stroke: t.ink, strokeWidth: 2.4 });
  // legend
  const used = [...new Set(list.map((x) => x.language).filter((l) => LANG[l]))];
  let lx = 40;
  used.forEach((l) => {
    b += r.circle(lx + 8, H - 26, 14, { stroke: LANG[l], fill: LANG[l], fillStyle: "solid" }) + text(BODY, l, lx + 22, H - 19, 20, t.muted);
    lx += 40 + width(BODY, l, 20);
  });
  return svg(W, H, `Samuel's ${list.length} most recently pushed public repos, each drawn as a plant: taller for bigger repos, flower color by language`, b);
}

// ---------- content ----------
const PROJECTS = [
  { key: "web3", doodle: "chain", title: "Web3 Crowdfunding", desc: "Crowdfunding where pledges and payouts live on-chain.", tags: ["Solidity", "Web3"] },
  { key: "lms", doodle: "dashboard", title: "LMS Dashboard", desc: "Admin dashboard for a learning platform, built in Next.js.", tags: ["Next.js", "Tailwind"] },
  { key: "yencomad", doodle: "building", title: "Yencomad Construction", desc: "Company website for a construction firm, fast and SEO-ready.", tags: ["Web", "SEO"] },
  { key: "zindi", doodle: "scatter", title: "Financial Inclusion ML", desc: "Zindi challenge: predicting who has a bank account.", tags: ["Python", "ML"] },
  { key: "sales", doodle: "cart", title: "Superstore Sales", desc: "Sales analysis with charts that point at what to fix.", tags: ["Pandas", "Data"] },
  { key: "rsa", doodle: "lock", title: "RSA Encryption", desc: "RSA key generation, encryption and decryption from scratch.", tags: ["Python", "Crypto"] },
];

(async () => {
  const repos = await loadRepos();
  const stamp = new Date().toISOString().slice(0, 10);
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode];
    save("header", mode, header(t));
    save("button-website", mode, button(t, "capechu.vercel.app", 21, "red"));
    save("button-linkedin", mode, button(t, "LinkedIn", 22, "red"));
    save("button-x", mode, button(t, "X / Twitter", 23, "red"));
    save("button-instagram", mode, button(t, "Instagram", 24, "red"));
    save("heading-bloom", mode, heading(t, "01", "in bloom", "a few projects I'm proud of", 31));
    save("heading-garden", mode, heading(t, "02", "the garden, live", "every public repo as a plant, regrown each Monday", 32));
    save("heading-shed", mode, heading(t, "03", "the shed", "tools I reach for", 33));
    save("heading-seasons", mode, heading(t, "04", "how I grow a project", "four steps, every time", 34));
    PROJECTS.forEach((p, i) => save(`card-${p.key}`, mode, card(t, p, 41 + i * 3)));
    save("toolbox", mode, toolbox(t));
    save("process", mode, processArt(t));
    save("footer", mode, footer(t));
    save("garden", mode, garden(t, repos, stamp));
  }
  console.log("drew", fs.readdirSync(OUT).length, "files");
})();
