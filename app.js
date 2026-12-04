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

// ----- mood stickers -----
const STICKERS = [
  { e: "😀", name: "Happy" }, { e: "😍", name: "Love" }, { e: "😎", name: "Cool" },
  { e: "🤪", name: "Silly" }, { e: "😴", name: "Sleepy" }, { e: "😢", name: "Sad" },
  { e: "😡", name: "Angry" }, { e: "😱", name: "Scared" }, { e: "🥳", name: "Party" },
  { e: "⭐", name: "Star" }, { e: "🌈", name: "Rainbow" }, { e: "🍕", name: "Pizza" }
];
const MAX_STICKERS = 30;

// Draws the stickers on a page. On a live page you can drag them and tap one to remove it.
function drawStickers(layer, paper, p, ro, state_) {
  layer.replaceChildren();
  (p.stickers || []).forEach((st, i) => {
    const s = el("div", "sticker", st.e);
    s.style.left = (st.x * 100).toFixed(2) + "%";
    s.style.top = (st.y * 100).toFixed(2) + "%";
    s.style.setProperty("--r", (st.r || 0) + "deg");
    if (state_ && state_.fresh === i) s.classList.add("fresh");
    if (!ro) {
      if (state_.sel === i) {
        s.classList.add("sel");
        const x = el("button", "stickerX", "✕");
        x.setAttribute("aria-label", "Remove sticker");
        x.onpointerdown = ev => ev.stopPropagation();
        x.onclick = ev => {
          ev.stopPropagation();
          p.stickers.splice(i, 1);
          state_.sel = -1; state_.fresh = -1;
          persist();
          drawStickers(layer, paper, p, ro, state_);
        };
        s.append(x);
      }
      s.onpointerdown = ev => {
        if (ev.button > 0) return;
        ev.preventDefault();
        s.setPointerCapture(ev.pointerId);
        const keepSel = state_.sel === i;
        state_.sel = i; state_.fresh = -1;
        if (!keepSel) drawStickers(layer, paper, p, ro, state_);
        const cur = layer.children[i];
        cur.setPointerCapture(ev.pointerId);
        const move = e2 => {
          const r = paper.getBoundingClientRect();
          // keep the whole sticker on the paper (it is about 58px wide)
          const mx = Math.min(0.5, 32 / r.width), my = Math.min(0.5, 32 / r.height);
          st.x = Math.max(mx, Math.min(1 - mx, (e2.clientX - r.left) / r.width));
          st.y = Math.max(my, Math.min(1 - my, (e2.clientY - r.top) / r.height));
          cur.style.left = (st.x * 100).toFixed(2) + "%";
          cur.style.top = (st.y * 100).toFixed(2) + "%";
        };
        const up = () => {
          cur.removeEventListener("pointermove", move);
          cur.removeEventListener("pointerup", up);
          cur.removeEventListener("pointercancel", up);
          persist();
        };
        cur.addEventListener("pointermove", move);
        cur.addEventListener("pointerup", up);
        cur.addEventListener("pointercancel", up);
      };
    }
    layer.append(s);
  });
}

// ----- the emoji palette -----
// Tabs for Mood stickers, Recent and every emoji group, plus a search box.
const emojiOK = {};
let emojiProbe = null;
// Some phones and computers are older than the emoji list. This checks that an emoji
// draws as one picture, so the palette does not fill up with empty boxes.
function emojiShows(e) {
  if (e in emojiOK) return emojiOK[e];
  if (!emojiProbe) {
    const cv = document.createElement("canvas");
    const cx = cv.getContext("2d");
    cx.font = "32px sans-serif";
    emojiProbe = { cx, base: cx.measureText("😀").width, tofu: cx.measureText("􏿽").width };
  }
  let ok = true;
  try {
    const w = emojiProbe.cx.measureText(e).width;
    ok = w > 0 && Math.abs(w - emojiProbe.tofu) > 0.5 && w < emojiProbe.base * 1.6;
  } catch (err) { ok = true; }
  emojiOK[e] = ok;
  return ok;
}

function buildPalette(tray, onPick) {
  const tabs = el("div", "trayTabs");
  const search = el("input", "traySearch");
  search.type = "search";
  search.placeholder = "Search all emojis (pizza, cat, heart...)";
  search.setAttribute("aria-label", "Search emojis");
  const grid = el("div", "trayGrid");
  tray.append(tabs, search, grid);

  const cats = [
    { id: "mood", icon: "🎭", name: "Mood" },
    { id: "recent", icon: "🕘", name: "Recent" }
  ].concat(EMOJI_DATA.map(g => ({ id: g.id, icon: g.icon, name: g.name })));
  let cur = "mood";

  const fill = list => {
    grid.replaceChildren();
    list.forEach(item => {
      const e = item[0], name = item[1];
      if (!emojiShows(e)) return;
      const b = el("button", "", e);
      b.type = "button";
      b.title = name;
      b.setAttribute("aria-label", "Add a " + name + " sticker");
      b.onclick = () => onPick(e);
      grid.append(b);
    });
    if (!grid.firstChild) grid.append(el("p", "trayNone", "Nothing here yet."));
    grid.scrollTop = 0;
  };
  const listFor = id => {
    if (id === "mood") return STICKERS.map(s => [s.e, s.name]);
    if (id === "recent") return (state.recent || []).map(e => [e, "recent"]);
    return EMOJI_DATA.find(g => g.id === id).list;
  };
  const show = id => {
    cur = id;
    search.value = "";
    tabs.querySelectorAll("button").forEach(t => t.classList.toggle("on", t.dataset.id === id));
    fill(listFor(id));
  };
  cats.forEach(c => {
    const t = el("button", "tab", c.icon);
    t.type = "button";
    t.dataset.id = c.id;
    t.title = c.name;
    t.setAttribute("aria-label", c.name);
    t.onclick = () => show(c.id);
    tabs.append(t);
  });
  search.oninput = () => {
    const q = search.value.trim().toLowerCase();
    if (!q) { fill(listFor(cur)); return; }
    const hits = [];
    for (const g of EMOJI_DATA) {
      for (const item of g.list) {
        if (item[1].includes(q)) hits.push(item);
        if (hits.length >= 200) break;
      }
      if (hits.length >= 200) break;
    }
    fill(hits);
  };
  show("mood");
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
  const layer = el("div", "stickerLayer");
  paper.append(layer);
  const stickerState = { sel: -1, fresh: -1 };
  drawStickers(layer, paper, p, ro, ro ? null : stickerState);
  if (!ro) ta.onfocus = () => { if (stickerState.sel !== -1) { stickerState.sel = -1; drawStickers(layer, paper, p, ro, stickerState); } };
  wrap.append(paper);
  w.append(wrap);
  let tray = null;
  if (!ro) {
    tray = el("div", "tray hidden");
    w.append(tray);
  }
  // put one sticker on the page
  const addSticker = e => {
    p.stickers = p.stickers || [];
    if (p.stickers.length >= MAX_STICKERS) { msg.textContent = "That page is full of stickers!"; return; }
    p.stickers.push({ e, x: 0.2 + Math.random() * 0.6, y: 0.15 + Math.random() * 0.6, r: Math.round(Math.random() * 30 - 15) });
    stickerState.sel = p.stickers.length - 1;
    stickerState.fresh = stickerState.sel;
    state.recent = [e].concat((state.recent || []).filter(x => x !== e)).slice(0, 18);
    persist();
    drawStickers(layer, paper, p, ro, stickerState);
  };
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
    const stBtn = el("button", "", "Stickers");
    stBtn.onclick = () => {
      if (!tray.firstChild) buildPalette(tray, addSticker);   // built the first time it is opened
      tray.classList.toggle("hidden");
      stBtn.textContent = tray.classList.contains("hidden") ? "Stickers" : "Done";
    };
    actions.append(save, smooth, stBtn, label, del);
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

// ===== page turn =====
// The turning page is drawn on a canvas. Each page is photographed once, then the
// photo is drawn in thin slices along a smooth curve, so the paper really curves in 3D
// with no seams and no pulled corners. If the photo can't be made, a flat 3D leaf is used.
const TURN_MS = 1600;
const PERSP = 2000;     // how strong the 3D depth is
const BEND_DEG = 34;    // how much the free edge trails behind at the middle of the turn
const COL = 2;          // slice width in px

function pageCopy(idx, side, W) {
  const d = el("div", "slot pcopy " + side);
  d.style.width = W + "px";
  d.style.left = "0";
  if (idx !== null && idx !== undefined) d.append(buildItem(idx, true));
  return d;
}

// work out what is turning and what is under it
function planTurn(newPos) {
  const fwd = newPos > pos;
  const W = slotEl.L.offsetWidth;          // one page wide
  const P = { fwd, W, newPos, from: 0, to: 180, backIdx: null, frontSide: "", backSide: "" };
  if (single) {
    P.hingeLeft = true;
    if (fwd) { P.frontIdx = slotIdx.L; P.prep = () => renderSlot("L", newPos); P.finish = () => {}; }
    else { P.frontIdx = newPos; P.from = 180; P.to = 0; P.prep = () => {}; P.finish = () => renderSlot("L", newPos); }
  } else if (fwd) {
    P.hingeLeft = true; P.frontSide = "sideR"; P.backSide = "sideL";
    P.frontIdx = slotIdx.R; P.backIdx = newPos;
    P.prep = () => renderSlot("R", newPos + 1);
    P.finish = () => renderSlot("L", newPos);
  } else {
    P.hingeLeft = false; P.frontSide = "sideL"; P.backSide = "sideR";
    P.frontIdx = slotIdx.L; P.backIdx = newPos + 1;
    P.prep = () => renderSlot("L", newPos);
    P.finish = () => renderSlot("R", newPos + 1);
  }
  return P;
}

function endTurn(P, parts) {
  P.finish();
  parts.forEach(x => x.remove());
  pos = P.newPos;
  busy = false;
  updateLabel();
}

// ----- take a photo of a page -----
function inlineStyles(src, dst) {
  const cs = getComputedStyle(src);
  let css = "";
  for (let i = 0; i < cs.length; i++) css += cs[i] + ":" + cs.getPropertyValue(cs[i]) + ";";
  dst.setAttribute("style", css);
  for (let i = 0; i < src.children.length; i++) inlineStyles(src.children[i], dst.children[i]);
}

function photo(idx, side, W, H, dpr) {
  return new Promise((resolve, reject) => {
    const holder = el("div");
    holder.style.cssText = "position:fixed;left:-20000px;top:0;width:" + W + "px;height:" + H + "px;";
    const copy = pageCopy(idx, side, W);
    holder.append(copy);
    document.body.append(holder);
    let svg;
    try {
      const clone = copy.cloneNode(true);
      inlineStyles(copy, clone);
      clone.style.position = "absolute";
      clone.style.left = "0px"; clone.style.top = "0px";
      clone.style.width = W + "px"; clone.style.height = H + "px";
      clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
      svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '">' +
            '<foreignObject x="0" y="0" width="' + W + '" height="' + H + '">' +
            new XMLSerializer().serializeToString(clone) + '</foreignObject></svg>';
    } catch (e) { holder.remove(); reject(e); return; }
    holder.remove();
    const img = new Image();
    const timer = setTimeout(() => reject(new Error("photo timed out")), 2000);
    img.onload = () => {
      clearTimeout(timer);
      try {
        const cv = document.createElement("canvas");
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        const cx = cv.getContext("2d");
        cx.scale(dpr, dpr);
        cx.drawImage(img, 0, 0, W, H);
        resolve(cv);
      } catch (e) { reject(e); }
    };
    img.onerror = () => { clearTimeout(timer); reject(new Error("photo failed")); };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}

// ----- the curved turn, drawn on a canvas -----
async function turnCanvas(P) {
  const W = P.W, H = book.offsetHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const [front, back] = await Promise.all([
    photo(P.frontIdx, P.frontSide, W, H, dpr),
    photo(P.backIdx, P.backSide, W, H, dpr)
  ]);
  P.prep();

  const bw = book.offsetWidth;
  const mx = single ? W : W * 0.45, my = H * 0.22;       // room around the book for the page to swing
  const hx = mx + (single ? 0 : bw / 2);                  // where the spine is on the canvas
  const cy = my + H / 2;
  const cv = el("canvas", "flipCanvas");
  cv.width = Math.round((bw + 2 * mx) * dpr);
  cv.height = Math.round((H + 2 * my) * dpr);
  cv.style.left = (-mx) + "px"; cv.style.top = (-my) + "px";
  cv.style.width = (bw + 2 * mx) + "px"; cv.style.height = (H + 2 * my) + "px";
  const ctx = cv.getContext("2d");
  const shadow = el("div", "flipShadow");
  book.append(shadow, cv);

  const N = Math.max(40, Math.ceil(W / COL)), du = W / N;
  const dir = P.hingeLeft ? 1 : -1;
  const m = P.to > P.from ? 1 : -1;
  const xs = new Float64Array(N + 1), zs = new Float64Array(N + 1);
  const sc = new Float64Array(N + 1), sx = new Float64Array(N + 1), am = new Float64Array(N);
  const order = Array.from({ length: N }, (_, i) => i);
  const rad = Math.PI / 180;
  const t0 = performance.now();

  function frame(now) {
    const p = Math.min(1, (now - t0) / TURN_MS);
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const th = P.from + (P.to - P.from) * e;
    const B = BEND_DEG * Math.sin(Math.PI * p);

    // follow the curve of the paper from the spine to the free edge
    let X = 0, Z = 0;
    xs[0] = 0; zs[0] = 0;
    for (let j = 0; j < N; j++) {
      const a = (th - m * B * ((j + 0.5) * du / W)) * rad;
      am[j] = a;
      X += du * Math.cos(a); Z += du * Math.sin(a);
      xs[j + 1] = X; zs[j + 1] = Z;
    }
    for (let j = 0; j <= N; j++) {
      sc[j] = PERSP / Math.max(300, PERSP - zs[j]);
      sx[j] = hx + dir * xs[j] * sc[j];
    }
    order.sort((i, k) => (zs[i] + zs[i + 1]) - (zs[k] + zs[k + 1]));   // far slices first

    // Slices are placed on exact device pixels: neighbours share an edge, so they never
    // overlap (no doubled shading) and never leave a gap (no lines).
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const sinTh = Math.sin(th * rad);
    const hlCenter = 0.25 + 0.55 * (th / 180);
    for (let k = 0; k < N; k++) {
      const j = order[k];
      const xa = Math.round(sx[j] * dpr), xb = Math.round(sx[j + 1] * dpr);
      const w = Math.abs(xb - xa);
      if (w < 1) continue;
      const x0 = Math.min(xa, xb);
      const a = am[j];
      const s = (sc[j] + sc[j + 1]) / 2;
      const dh = H * s * dpr, dy = cy * dpr - dh / 2;   // heights stay smooth: only the sides must sit on whole pixels
      const u0 = j * du, u1 = (j + 1) * du, uc = (u0 + u1) / 2 / W;
      const isFront = Math.cos(a) >= 0;
      const srcX = isFront ? (P.hingeLeft ? u0 : W - u1) : (P.hingeLeft ? W - u1 : u0);
      ctx.drawImage(isFront ? front : back, srcX * dpr, 0, du * dpr, H * dpr, x0, dy, w, dh);
      // light: darker where the paper turns away, and a bright band sliding across it
      const dark = 0.45 * Math.abs(Math.sin(a)) * (0.3 + 0.7 * uc);
      if (dark > 0.005) { ctx.fillStyle = "rgba(0,0,0," + dark.toFixed(3) + ")"; ctx.fillRect(x0, dy, w, dh); }
      const hl = 0.34 * sinTh * Math.exp(-Math.pow((uc - hlCenter) / 0.12, 2));
      if (hl > 0.01) { ctx.fillStyle = "rgba(255,255,255," + hl.toFixed(3) + ")"; ctx.fillRect(x0, dy, w, dh); }
    }

    // the shadow the page throws on the paper next to its free edge
    const edge = sx[N] - mx;
    const hinge = hx - mx;
    const sw = 0.45 * W;
    const toward = edge >= hinge ? "right" : "left";
    const visible = single && edge <= 0 ? 0 : 1;
    const sl = Math.max(0, toward === "right" ? edge : edge - sw);      // keep the shadow on the book
    const sr = Math.min(bw, (toward === "right" ? edge : edge - sw) + sw);
    shadow.style.left = sl + "px";
    shadow.style.width = Math.max(0, sr - sl) + "px";
    shadow.style.opacity = (0.8 * sinTh * visible).toFixed(3);
    shadow.style.background = "linear-gradient(to " + toward + ", rgba(0,0,0,.34), rgba(0,0,0,0))";

    if (p < 1) requestAnimationFrame(frame);
    else endTurn(P, [cv, shadow]);
  }
  requestAnimationFrame(frame);
}

// ----- fallback: a flat leaf turned with CSS 3D -----
function turnFlat(P) {
  const W = P.W;
  P.prep();
  const shadow = el("div", "flipShadow");
  const leaf = el("div", P.hingeLeft ? "leaf" : "leaf rev");
  leaf.style.left = (P.hingeLeft && !single ? W : 0) + "px";
  leaf.style.width = W + "px";
  const sf = el("div", "sf"), sb = el("div", "sb");
  sf.append(pageCopy(P.frontIdx, P.frontSide, W));
  sb.append(pageCopy(P.backIdx, P.backSide, W));
  leaf.append(sf, sb);
  book.append(shadow, leaf);
  const sgn = P.hingeLeft ? -1 : 1;
  const t0 = performance.now();
  function frame(now) {
    const p = Math.min(1, (now - t0) / TURN_MS);
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const th = P.from + (P.to - P.from) * e;
    const s = Math.sin(th * Math.PI / 180), c = Math.cos(th * Math.PI / 180);
    leaf.style.transform = "rotateY(" + (sgn * th).toFixed(2) + "deg)";
    leaf.style.setProperty("--da", (0.42 * s).toFixed(3));
    leaf.style.setProperty("--hh", (0.38 * s).toFixed(3));
    leaf.style.setProperty("--hl", (25 + 55 * (th / 180)).toFixed(1) + "%");
    const sw = 0.45 * W;
    let left, toward, visible = 1;
    if (single) { left = c * W; toward = "right"; if (th >= 90) visible = 0; }
    else if (P.hingeLeft) { const edge = W + c * W; toward = c >= 0 ? "right" : "left"; left = c >= 0 ? edge : edge - sw; }
    else { const edge = W - c * W; toward = c >= 0 ? "left" : "right"; left = c >= 0 ? edge - sw : edge; }
    shadow.style.left = left + "px";
    shadow.style.width = sw + "px";
    shadow.style.opacity = (0.8 * s * visible).toFixed(3);
    shadow.style.background = "linear-gradient(to " + toward + ", rgba(0,0,0,.34), rgba(0,0,0,0))";
    if (p < 1) requestAnimationFrame(frame);
    else endTurn(P, [leaf, shadow]);
  }
  requestAnimationFrame(frame);
}

function turnPage(newPos) {
  busy = true;
  const P = planTurn(newPos);
  turnCanvas(P).catch(() => turnFlat(P));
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
