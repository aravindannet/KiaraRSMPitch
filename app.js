// My Wild Diary (book version)
// Items in the book, in order:
//   0 = Contents, 1 = Windows, 2.. = your pages, then one fresh page at the end.
// A big screen shows two items at once (a spread). A small screen shows one.
// Entries live in localStorage so they stay after you close the page.

const HARSH = ["hate", "hated", "ugly", "stupid", "dumb", "worst", "awful", "terrible", "horrible",
  "yuck", "gross", "mean", "boring", "annoying", "idiot", "shut up", "sucks", "angry", "mad at"];
const LOVE = ["love", "loved", "favorite", "favourite", "best", "happy", "amazing", "awesome",
  "adore", "yummy", "wonderful", "fun", "great", "sweet", "cute", "excited", "proud"];

const TOPICS = [
  { icon: "⭐", name: "Favorites", prompt: "Write down your favorite things. Color, animal, song, anything." },
  { icon: "🍕", name: "Food", prompt: "What food do you love or hate the most? Describe it." },
  { icon: "📚", name: "Make a book", prompt: "Make a book! Write the title and the first chapter." },
  { icon: "👫", name: "Friends", prompt: "Write about a friend. What makes them cool?" },
  { icon: "🌙", name: "Dreams", prompt: "What was the wildest dream you ever had?" },
  { icon: "🚀", name: "Wild ideas", prompt: "Invent something crazy. What does it do?" }
];

const $ = id => document.getElementById(id);
const stage = $("stage"), book = $("book");
const slotEl = { L: $("slotL"), R: $("slotR") };
const slotIdx = { L: -1, R: -1 };

let state = load();
let single = false;
let pos = 0;          // first item on show
let busy = false;     // true while a page is flipping
let openWin = -1;     // which window is open on the Windows page
let lockStep = null;  // the step the secret-code box is on, or null when it is closed
let lockBuf = "";     // the digits typed so far

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem("wildDiary"));
    if (saved && Array.isArray(saved.pages)) return saved;
  } catch (e) { /* start fresh */ }
  return { pages: [], theme: "rainbow" };
}
function persist() {
  try { localStorage.setItem("wildDiary", JSON.stringify(state)); } catch (e) { /* storage blocked, keep going */ }
}

const total = () => state.pages.length + 3;
const step = () => (single ? 1 : 2);
const isOpen = () => !stage.classList.contains("closed");
const posFor = idx => (single ? idx : idx - (idx % 2));

// ----- words check -----
function hasWord(text, list) {
  const t = " " + text.toLowerCase().replace(/[^a-z' ]/g, " ") + " ";
  return list.some(w => t.includes(" " + w + " ") || t.includes(" " + w + "s ") || t.includes(" " + w + "ed "));
}
function moodOf(text) {
  if (hasWord(text, HARSH)) return "harsh";
  if (hasWord(text, LOVE)) return "love";
  return "";
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// ----- building the items -----
function buildItem(idx, ro) {
  const n = state.pages.length;
  if (idx === 0) return buildContents(ro);
  if (idx === 1) return buildWindows(ro);
  if (idx >= 2 && idx < 2 + n) return buildPage(idx, ro);
  if (idx === 2 + n) return buildFresh(ro);
  return el("div", "inner blankPage");
}

function buildContents(ro) {
  const w = el("div", "inner");
  w.append(el("h2", "", "Contents"));
  w.append(el("p", "hint", "Pick a topic and i will give you something to write."));
  const grid = el("div", "topics");
  TOPICS.forEach(t => {
    const b = el("button", "topic");
    b.append(el("span", "icon", t.icon), el("span", "", t.name));
    if (!ro) b.onclick = () => newPage(t.name, t.prompt);
    grid.append(b);
  });
  w.append(grid);
  if (!ro) {
    const any = el("button", "", "Write anything");
    any.onclick = () => newPage("", "");
    w.append(any);
  }
  return w;
}

function buildFresh(ro) {
  const w = el("div", "inner");
  w.append(el("h2", "", "A fresh page"));
  w.append(el("p", "hint", "Empty and waiting for you."));
  if (!ro) {
    const any = el("button", "", "Write anything");
    any.onclick = () => newPage("", "");
    w.append(any);
    w.append(el("p", "hint", "Or open the Contents for ideas."));
  }
  return w;
}

function buildWindows(ro) {
  const w = el("div", "inner");
  w.append(el("h2", "", "Windows"));
  w.append(el("p", "hint", "Pages you want someone to read. Open a window to see the page."));
  const p = state.pages[openWin];
  if (!ro && p) {
    const r = el("div", "windowReader");
    const close = el("button", "", "Close window");
    close.onclick = () => { openWin = -1; renderSlotOf(1); };
    r.append(close, el("h3", "", "Page " + (openWin + 1) + (p.topic ? " - " + p.topic : "")), el("p", "", p.text || "(empty page)"));
    w.append(r);
    return w;
  }
  const shelf = el("div", "shelf");
  let count = 0;
  state.pages.forEach((pg, i) => {
    if (!pg.forReader) return;
    count++;
    const win = el("div", "win");
    win.append(el("span", "", "Page " + (i + 1)));
    if (!ro) win.onclick = () => { openWin = i; renderSlotOf(1); };
    shelf.append(win);
  });
  if (count) w.append(shelf);
  else w.append(el("p", "hint", "No windows yet. Tick \"Someone should read this\" on a page."));
  return w;
}

function buildPage(idx, ro) {
  const p = state.pages[idx - 2];
  const w = el("div", "inner");
  w.dataset.seed = String(idx);
  w.append(el("div", "pnum", "Page " + (idx - 1)));
  w.append(el("div", "prompt", p.prompt ? p.topic + ": " + p.prompt : "Write anything you want."));

  const wrap = el("div", "paperWrap");
  const paper = el("div", "paper");
  const heart = el("span", "heart hidden", "❤");
  paper.append(heart);
  let ta;
  if (ro) {
    ta = el("div", "ro", p.text);
    heart.classList.add("still");
  } else {
    ta = el("textarea");
    ta.placeholder = "Write here...";
    ta.value = p.text;
    ta.oninput = () => { p.text = ta.value; persist(); };
  }
  paper.append(ta);
  wrap.append(paper);
  w.append(wrap);
  const msg = el("div", "pmsg");
  w.append(msg);

  if (!ro) {
    const actions = el("div", "actions");
    const save = el("button", "", "Save page");
    const smooth = el("button", "smooth hidden", "Smooth it out");
    const label = el("label", "check");
    const cb = el("input"); cb.type = "checkbox"; cb.className = "forReader"; cb.checked = !!p.forReader;
    label.append(cb, document.createTextNode(" Someone should read this"));
    const del = el("button", "danger", "Delete page");
    actions.append(save, smooth, label, del);
    w.append(actions);

    save.onclick = () => {
      p.text = ta.value;
      p.mood = moodOf(p.text);
      p.checked = p.text;
      persist();
      if (!p.mood) msg.textContent = "Saved!";
      applyMood(w, p.mood, true);
    };
    smooth.onclick = () => {
      p.mood = "";
      p.checked = p.text;
      persist();
      applyMood(w, "", false);
      msg.textContent = "A fresh page, good as new!";
    };
    cb.onchange = () => { p.forReader = cb.checked; persist(); };
    let armed = false;
    del.onclick = () => {
      if (!armed) {
        armed = true; del.textContent = "Tap again to delete";
        setTimeout(() => { armed = false; del.textContent = "Delete page"; }, 3000);
        return;
      }
      state.pages.splice(idx - 2, 1);
      openWin = -1;
      persist();
      pos = Math.min(pos, Math.max(0, posFor(total() - 1)));
      renderBoth();
      updateLabel();
    };
  }
  w.append(el("div", "footnum", String(idx - 1)));
  applyMood(w, p.mood, false);
  return w;
}

// A pile of ash with a few glowing embers. The same seed always gives the same pile.
function makeAshSVG(seed) {
  let s = (seed * 7919 + 12345) % 233280;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  let flakes = "";
  for (let i = 0; i < 16; i++) {
    const x = 30 + rnd() * 140, y = 70 + rnd() * 34, w = 6 + rnd() * 16, h = 3 + rnd() * 7;
    const g = 40 + Math.floor(rnd() * 60);
    flakes += '<polygon points="' + [
      [x, y], [x + w * 0.6, y - h], [x + w, y + h * 0.3], [x + w * 0.4, y + h]
    ].map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ") + '" fill="rgb(' + g + "," + g + "," + (g + 4) + ')"/>';
  }
  let embers = "";
  for (let i = 0; i < 6; i++) {
    const x = 45 + rnd() * 110, y = 78 + rnd() * 22;
    embers += '<circle class="ember" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (1.2 + rnd() * 1.6).toFixed(1) + '" style="animation-delay:-' + (rnd() * 2).toFixed(2) + 's"/>';
  }
  const wrap = document.createElement("div");
  wrap.className = "ash";
  wrap.innerHTML =
    '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-label="A pile of ash">' +
    '<ellipse cx="100" cy="100" rx="78" ry="12" fill="rgba(0,0,0,.28)"/>' +
    '<path d="M24 100 Q40 66 70 72 Q92 52 120 70 Q150 62 176 100 Z" fill="#3b3836"/>' +
    '<path d="M44 100 Q60 78 84 80 Q104 66 126 80 Q148 76 160 100 Z" fill="#524e4b"/>' +
    flakes + embers +
    '<g class="smoke"><circle cx="90" cy="60" r="7"/><circle cx="108" cy="52" r="9"/><circle cx="98" cy="40" r="6"/></g>' +
    '</svg>';
  return wrap;
}

// The page burns from the bottom up. One fire stays connected from the bottom
// of the page to the flames at the front, and it grows taller as it climbs.
function burnPaper(paper, done) {
  const wrap = paper.parentElement;
  const fire = el("div", "fire");
  fire.append(el("div", "fireBody"), el("div", "fireTop"));
  wrap.append(fire);
  const sparks = [];
  for (let i = 0; i < 14; i++) {
    const sp = el("span", "spark");
    sp.style.left = (6 + Math.random() * 88) + "%";
    sp.style.animationDelay = (Math.random() * 1.8).toFixed(2) + "s";
    sp.style.animationDuration = (0.9 + Math.random() * 0.9).toFixed(2) + "s";
    wrap.append(sp);
    sparks.push(sp);
  }
  const t0 = performance.now(), D = 2400, TIP = 48;
  function tick(t) {
    const k = Math.min(1, (t - t0) / D);
    const b = k * 115;
    paper.style.setProperty("--burn", b + "%");
    // the fire reaches from the bottom up to the burn line, plus the flame tips above it
    let h = Math.min(b, 100);
    const dying = k > 0.88 ? 1 - (k - 0.88) / 0.12 : 1;   // at the end it dies down from the top
    fire.style.height = "calc(" + (h * dying).toFixed(2) + "% + " + (TIP * dying).toFixed(1) + "px)";
    fire.style.opacity = k > 0.95 ? String(1 - (k - 0.95) / 0.05) : "1";
    if (k < 1) requestAnimationFrame(tick);
    else {
      fire.remove();
      sparks.forEach(sp => sp.remove());
      paper.style.removeProperty("--burn");
      done();
    }
  }
  requestAnimationFrame(tick);
}

function applyMood(w, mood, animate) {
  const paper = w.querySelector(".paper");
  const heart = w.querySelector(".heart");
  const smooth = w.querySelector(".smooth");
  const msg = w.querySelector(".pmsg");
  const seed = parseInt(w.dataset.seed, 10) || 1;
  if (paper.classList.contains("burning")) return;   // already on fire
  paper.classList.remove("burnt");
  const oldAsh = paper.querySelector(".ash");
  if (oldAsh) oldAsh.remove();
  heart.classList.add("hidden");
  if (smooth) smooth.classList.add("hidden");
  if (mood === "love") {
    heart.classList.remove("hidden");
    heart.style.animation = "none"; void heart.offsetWidth; heart.style.animation = "";
    if (animate) msg.textContent = "You love this one! A heart for your page.";
  } else if (mood === "harsh") {
    const finish = () => {
      paper.classList.remove("burning");
      paper.classList.add("burnt");
      paper.append(makeAshSVG(seed));
      if (smooth) smooth.classList.remove("hidden");
    };
    if (animate) {
      paper.classList.add("burning");
      msg.textContent = "Burn it! Gone.";
      burnPaper(paper, () => { finish(); msg.textContent = "All that is left is ash."; });
    } else {
      finish();
      if (msg) msg.textContent = "This page burned up.";
    }
  }
}

// ----- slots -----
function renderSlot(key, idx) {
  slotIdx[key] = idx;
  slotEl[key].replaceChildren(buildItem(idx, false));
}
function renderSlotOf(idx) {
  const key = slotIdx.L === idx ? "L" : slotIdx.R === idx ? "R" : null;
  if (key) renderSlot(key, idx);
}
function clearSlots() {
  slotIdx.L = -1; slotIdx.R = -1;
  slotEl.L.replaceChildren(); slotEl.R.replaceChildren();
}
function renderBoth() {
  // a locked, closed book keeps its pages out of the page until it is opened
  if (!isOpen() && state.code) { clearSlots(); return; }
  renderSlot("L", pos);
  if (single) { slotIdx.R = -1; slotEl.R.replaceChildren(); }
  else renderSlot("R", pos + 1);
}

// save what is typed on the pages in view
function commit() {
  ["L", "R"].forEach(k => {
    const i = slotIdx[k];
    if (i < 2 || i >= 2 + state.pages.length) return;
    const p = state.pages[i - 2];
    const ta = slotEl[k].querySelector("textarea");
    if (!ta) return;
    p.text = ta.value;
    if (p.text !== p.checked) { p.mood = moodOf(p.text); p.checked = p.text; }
  });
  persist();
}

function updateLabel() {
  let t;
  if (single) {
    t = pos === 0 ? "Contents" : pos === 1 ? "Windows" : pos === 2 + state.pages.length ? "Fresh page" : "Page " + (pos - 1);
  } else if (pos === 0) {
    t = "Contents and Windows";
  } else {
    const nums = [pos - 1, pos].filter(n => n >= 1 && n <= state.pages.length);
    t = nums.length ? "Page" + (nums.length > 1 ? "s " : " ") + nums.join(" and ") : "Fresh page";
  }
  $("pageLabel").textContent = t;
  $("prev").style.visibility = pos > 0 ? "visible" : "hidden";
  $("next").style.visibility = pos + step() < total() ? "visible" : "hidden";
}

// ----- opening, closing, flipping -----
function openBook() {
  stage.classList.remove("closed");
  $("closeBook").classList.remove("hidden");
  $("pager").classList.remove("hidden");
  busy = true;
  setTimeout(() => { busy = false; }, 1000);
}
$("cover").onclick = () => unlockThen(() => { openBook(); renderBoth(); updateLabel(); });
$("cover").onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("cover").click(); } };
$("closeBook").onclick = () => {
  if (busy) return;
  commit();
  stage.classList.add("closed");
  $("closeBook").classList.add("hidden");
  $("pager").classList.add("hidden");
  if (state.code) setTimeout(() => { if (!isOpen()) clearSlots(); }, 1100);
};

function goPos(target) {
  if (busy) return;
  target = Math.max(0, Math.min(target, posFor(total() - 1)));
  if (!isOpen()) {
    unlockThen(() => { pos = target; openBook(); renderBoth(); updateLabel(); });
    return;
  }
  commit();
  if (target === pos) { renderBoth(); updateLabel(); return; }
  turnPage(target);
}

// A page turn that bends like real paper.
// The turning leaf is cut into thin vertical strips nested inside each other.
// Each strip is turned a little less than the one before it, so the page curls.
// Shading on the strips and a shadow on the page underneath finish the look.
const STRIPS = 14;
const BEND = 4.2;      // degrees of curl per strip at the middle of the turn
const TURN_MS = 1050;

const SEAM = 2;   // each strip reaches this many px under its neighbour, so no gap shows between them

function pageCopy(idx, side, offset, W, extra) {
  const d = el("div", "slot pcopy " + side);
  d.style.width = W + "px";
  d.style.left = (-offset + extra) + "px";
  if (idx !== null && idx !== undefined) d.append(buildItem(idx, true));
  return d;
}

function turnPage(newPos) {
  busy = true;
  const fwd = newPos > pos;
  const W = slotEl.L.offsetWidth;          // one page wide
  const w = W / STRIPS;
  let hingeLeft, leafX, frontIdx, backIdx, frontSide, backSide, from, to;

  if (single) {
    hingeLeft = true; leafX = 0; frontSide = ""; backSide = ""; backIdx = null;
    if (fwd) { frontIdx = slotIdx.L; from = 0; to = 180; renderSlot("L", newPos); }
    else { frontIdx = newPos; from = 180; to = 0; }
  } else if (fwd) {
    hingeLeft = true; leafX = W; frontSide = "sideR"; backSide = "sideL"; from = 0; to = 180;
    frontIdx = slotIdx.R; backIdx = newPos;
    renderSlot("R", newPos + 1);
  } else {
    hingeLeft = false; leafX = W - w; frontSide = "sideL"; backSide = "sideR"; from = 0; to = 180;
    frontIdx = slotIdx.L; backIdx = newPos + 1;
    renderSlot("L", newPos);
  }

  const shadow = el("div", "flipShadow");
  book.append(shadow);

  const strips = [];
  let parent = book;
  for (let i = 0; i < STRIPS; i++) {
    const s = el("div", "strip");
    s.style.width = w + "px";
    s.style.left = (i === 0 ? leafX : (hingeLeft ? w : -w)) + "px";
    s.style.transformOrigin = hingeLeft ? "left center" : "right center";
    if (i === 0) s.style.zIndex = "6";
    const sf = el("div", "sf"), sb = el("div", "sb");
    // the overlap goes on the side away from the hinge
    const extra = hingeLeft ? 0 : SEAM;
    sf.style.left = hingeLeft ? "0" : (-SEAM) + "px";
    sf.style.right = hingeLeft ? (-SEAM) + "px" : "0";
    sb.style.left = sf.style.left; sb.style.right = sf.style.right;
    sf.append(pageCopy(frontIdx, frontSide, hingeLeft ? i * w : (STRIPS - 1 - i) * w, W, extra));
    sb.append(pageCopy(backIdx, backSide, hingeLeft ? (STRIPS - 1 - i) * w : i * w, W, extra));
    s.append(sf, sb);
    parent.append(s);
    parent = s;
    strips.push(s);
  }

  const sgn = hingeLeft ? -1 : 1;          // which way the leaf swings
  const m = to > from ? 1 : -1;            // turning away (1) or landing (-1)
  const t0 = performance.now();

  function frame(now) {
    const p = Math.min(1, (now - t0) / TURN_MS);
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const th = from + (to - from) * e;
    const bend = Math.sin(Math.PI * p) * BEND;
    // shade at the fold lines between strips, so the dark and light blend smoothly
    const shadeAt = k => 0.4 * Math.abs(Math.sin((th - m * Math.max(0, k - 0.5) * bend) * Math.PI / 180));
    strips.forEach((s, i) => {
      s.style.transform = "rotateY(" + (i === 0 ? sgn * th : -sgn * m * bend).toFixed(2) + "deg)";
      const near = shadeAt(i).toFixed(3), far = shadeAt(i + 1).toFixed(3);   // hinge side, free side
      s.style.setProperty("--fa", hingeLeft ? near : far);
      s.style.setProperty("--fb", hingeLeft ? far : near);
      s.style.setProperty("--ba", hingeLeft ? far : near);
      s.style.setProperty("--bb", hingeLeft ? near : far);
    });

    // the shadow the leaf throws on the page next to its free edge
    const c = Math.cos(th * Math.PI / 180);
    const sw = 0.45 * W;
    let left, toward, visible = 1;
    if (single) { left = c * W; toward = "right"; if (th >= 90) visible = 0; }
    else if (hingeLeft) { const edge = W + c * W; toward = c >= 0 ? "right" : "left"; left = c >= 0 ? edge : edge - sw; }
    else { const edge = W - c * W; toward = c >= 0 ? "left" : "right"; left = c >= 0 ? edge - sw : edge; }
    shadow.style.left = left + "px";
    shadow.style.width = sw + "px";
    shadow.style.opacity = (0.8 * Math.sin(th * Math.PI / 180) * visible).toFixed(3);
    shadow.style.background = "linear-gradient(to " + toward + ", rgba(0,0,0,.34), rgba(0,0,0,0))";

    if (p < 1) { requestAnimationFrame(frame); return; }
    if (single) {
      if (!fwd) renderSlot("L", newPos);
    } else if (fwd) renderSlot("L", newPos);
    else renderSlot("R", newPos + 1);
    strips[0].remove();
    shadow.remove();
    pos = newPos;
    busy = false;
    updateLabel();
  }
  requestAnimationFrame(frame);
}

$("next").onclick = () => goPos(pos + step());
$("prev").onclick = () => goPos(pos - step());
document.addEventListener("keydown", e => {
  if (!isOpen() || lockStep || /^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === "ArrowRight") goPos(pos + step());
  if (e.key === "ArrowLeft") goPos(pos - step());
});

function newPage(topic, prompt) {
  if (busy) return;
  commit();
  state.pages.push({ text: "", topic: topic || "", prompt: prompt || "", mood: "", checked: "", forReader: false });
  persist();
  const idx = state.pages.length + 1;
  goPos(posFor(idx));
}

// ----- top buttons -----
$("navContents").onclick = () => goPos(0);
$("navWindows").onclick = () => { openWin = -1; goPos(single ? 1 : 0); if (isOpen() && pos === (single ? 1 : 0)) renderBoth(); };
$("goForm").onsubmit = e => {
  e.preventDefault();
  const n = parseInt($("goInput").value, 10);
  if (!n || n < 1 || n > state.pages.length) {
    $("goMessage").textContent = state.pages.length
      ? "Pick a page from 1 to " + state.pages.length
      : "Your diary has no pages yet. Write one first!";
    setTimeout(() => { $("goMessage").textContent = ""; }, 3500);
    return;
  }
  $("goMessage").textContent = "";
  $("goInput").value = "";
  goPos(posFor(n + 1));
};
$("theme").onchange = () => {
  state.theme = $("theme").value;
  document.body.dataset.theme = state.theme;
  persist();
};

// ----- small or big screen -----
function checkSize() {
  const s = window.innerWidth < 760;
  if (s === single && slotIdx.L !== -1) return;
  single = s;
  document.body.classList.toggle("single", single);
  pos = posFor(pos);
  renderBoth();
  updateLabel();
}
window.addEventListener("resize", checkSize);

// ----- secret lock -----
// A 4 digit code. It is a toy lock for a diary, so the code is saved on this device as it is.
function say(text) {
  $("goMessage").textContent = text;
  setTimeout(() => { if ($("goMessage").textContent === text) $("goMessage").textContent = ""; }, 4000);
}

function updateLockUI() {
  const on = !!state.code;
  $("navLock").textContent = on ? "Change lock" : "Secret lock";
  $("cover").classList.toggle("locked", on);
  $("cover").querySelector(".coverArt p").textContent = on ? "Locked. Tap to type your code." : "Tap to open";
  $("cover").setAttribute("aria-label", on ? "Unlock the diary" : "Open the diary");
}

function lockOpen(step) {
  lockStep = step;
  lockBuf = "";
  $("lockModal").classList.remove("hidden");
  lockRender();
}
function lockClose() {
  lockStep = null;
  lockBuf = "";
  $("lockModal").classList.add("hidden");
}
function lockRender() {
  $("lockTitle").textContent = lockStep.title;
  $("lockSub").textContent = lockStep.sub || "";
  $("lockMsg").textContent = lockStep.msg || "";
  const choices = lockStep.choices;
  $("lockPad").classList.toggle("hidden", !!choices);
  $("lockDots").classList.toggle("hidden", !!choices);
  $("lockChoices").classList.toggle("hidden", !choices);
  $("lockChoices").replaceChildren();
  if (choices) {
    choices.forEach(c => {
      const b = el("button", "", c.label);
      b.onclick = c.action;
      $("lockChoices").append(b);
    });
  }
  lockDots();
}
function lockDots() {
  const d = $("lockDots");
  d.replaceChildren();
  for (let i = 0; i < 4; i++) d.append(el("span", i < lockBuf.length ? "dot on" : "dot"));
}
function lockPress(digit) {
  if (!lockStep || !lockStep.handler || lockBuf.length >= 4) return;
  lockBuf += digit;
  lockDots();
  if (lockBuf.length === 4) setTimeout(lockSubmit, 150);
}
function lockBack() {
  if (!lockStep || !lockStep.handler) return;
  lockBuf = lockBuf.slice(0, -1);
  lockDots();
}
function lockSubmit() {
  if (!lockStep || !lockStep.handler) return;
  const code = lockBuf;
  lockBuf = "";
  const r = lockStep.handler(code);
  if (r === true || r === undefined) { lockClose(); return; }
  if (typeof r === "string") {          // wrong: shake and try again
    $("lockMsg").textContent = r;
    lockDots();
    const card = $("lockCard");
    card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
    return;
  }
  lockStep = r;                         // right: go to the next step
  lockRender();
}

// build the number pad
(function () {
  const pad = $("lockPad");
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].forEach(k => {
    if (k === "") { pad.append(el("span")); return; }
    const b = el("button", "key", k);
    b.type = "button";
    b.onclick = () => (k === "⌫" ? lockBack() : lockPress(k));
    pad.append(b);
  });
})();
$("lockCancel").onclick = lockClose;
document.addEventListener("keydown", e => {
  if (!lockStep) return;
  if (e.key === "Escape") lockClose();
  else if (/^[0-9]$/.test(e.key)) lockPress(e.key);
  else if (e.key === "Backspace") lockBack();
});

// run something only after the right code, or straight away when there is no lock
function unlockThen(fn) {
  if (!state.code) { fn(); return; }
  lockOpen({
    title: "Secret code",
    sub: "Type your 4 numbers to open the diary.",
    handler: c => (c === state.code ? (fn(), true) : "Wrong code. Try again.")
  });
}

// make a new code: type it twice
function makeCodeFlow() {
  lockOpen({
    title: "Make a secret code",
    sub: "Pick 4 numbers. Write them down so you remember. Nobody can get them back for you.",
    handler: makeCodeFirst
  });
}
function makeCodeFirst(first) {
  return {
    title: "Type it again",
    sub: "Just to be sure.",
    handler: second => {
      if (second !== first) {
        return { title: "Make a secret code", sub: "Pick 4 numbers.", msg: "Those did not match. Start again.", handler: makeCodeFirst };
      }
      state.code = first;
      persist();
      if (!isOpen()) clearSlots();
      updateLockUI();
      say("Your diary has a lock now. Nobody gets in without your code.");
      return true;
    }
  };
}

$("navLock").onclick = () => {
  if (!state.code) { makeCodeFlow(); return; }
  lockOpen({
    title: "Change the lock",
    sub: "Type your current code first.",
    handler: c => c !== state.code ? "Wrong code. Try again." : {
      title: "What do you want to do?",
      choices: [
        { label: "Make a new code", action: () => makeCodeFlow() },
        { label: "Take the lock off", action: () => { state.code = ""; persist(); updateLockUI(); lockClose(); say("The lock is off."); } }
      ]
    }
  });
};

// ----- start -----
document.body.dataset.theme = state.theme || "rainbow";
$("theme").value = state.theme || "rainbow";
updateLockUI();
checkSize();
