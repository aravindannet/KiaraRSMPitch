// My Wild Diary
// All entries live in localStorage so they stay after you close the page.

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
const views = { contents: $("viewContents"), page: $("viewPage"), windows: $("viewWindows") };

let state = load();
let current = 0;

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

function show(name) {
  for (const k in views) views[k].classList.toggle("hidden", k !== name);
}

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

// ----- contents -----
function drawTopics() {
  $("topics").innerHTML = "";
  TOPICS.forEach(t => {
    const b = document.createElement("button");
    b.className = "topic";
    b.innerHTML = '<span class="icon"></span><span class="n"></span>';
    b.querySelector(".icon").textContent = t.icon;
    b.querySelector(".n").textContent = t.name;
    b.onclick = () => newPage(t.name, t.prompt);
    $("topics").appendChild(b);
  });
}

function newPage(topic, prompt) {
  state.pages.push({ text: "", topic: topic || "", prompt: prompt || "", mood: "", forReader: false });
  persist();
  openPage(state.pages.length - 1);
}

// ----- page view -----
function openPage(i) {
  if (i < 0 || i >= state.pages.length) return;
  current = i;
  const p = state.pages[i];
  $("pageLabel").textContent = "Page " + (i + 1) + " of " + state.pages.length;
  $("prompt").textContent = p.prompt ? (p.topic + ": " + p.prompt) : "Write anything you want.";
  $("text").value = p.text;
  $("forReader").checked = !!p.forReader;
  $("message").textContent = "";
  applyMood(p.mood, false);
  show("page");
}

function applyMood(mood, animate) {
  const paper = $("paper");
  paper.classList.remove("crumpling", "crumpled");
  $("heart").classList.add("hidden");
  $("smooth").classList.add("hidden");
  if (mood === "love") {
    // restart the pop animation
    $("heart").classList.remove("hidden");
    $("heart").style.animation = "none";
    void $("heart").offsetWidth;
    $("heart").style.animation = "";
    if (animate) $("message").textContent = "You love this one! A heart for your page.";
  } else if (mood === "harsh") {
    if (animate) {
      paper.classList.add("crumpling");
      $("message").textContent = "Ouch. That one got crumpled up.";
      setTimeout(() => {
        paper.classList.remove("crumpling");
        paper.classList.add("crumpled");
        $("smooth").classList.remove("hidden");
      }, 900);
    } else {
      paper.classList.add("crumpled");
      $("smooth").classList.remove("hidden");
      $("message").textContent = "This page is crumpled up.";
    }
  }
}

function savePage() {
  const p = state.pages[current];
  p.text = $("text").value;
  p.forReader = $("forReader").checked;
  p.mood = moodOf(p.text);
  persist();
  if (!p.mood) $("message").textContent = "Saved!";
  applyMood(p.mood, true);
}

$("save").onclick = savePage;
$("smooth").onclick = () => {
  const p = state.pages[current];
  p.mood = "";
  persist();
  applyMood("", false);
  $("message").textContent = "Smoothed out. Fresh paper!";
};
let deleteArmed = false;
$("delete").onclick = () => {
  if (!deleteArmed) {
    deleteArmed = true;
    $("delete").textContent = "Tap again to delete";
    setTimeout(() => { deleteArmed = false; $("delete").textContent = "Delete page"; }, 3000);
    return;
  }
  deleteArmed = false;
  $("delete").textContent = "Delete page";
  state.pages.splice(current, 1);
  persist();
  if (state.pages.length === 0) { show("contents"); return; }
  openPage(Math.min(current, state.pages.length - 1));
};
$("prev").onclick = () => openPage(current - 1);
$("next").onclick = () => openPage(current + 1);

// ----- windows -----
function drawWindows() {
  const shelf = $("shelf");
  shelf.innerHTML = "";
  $("windowReader").classList.add("hidden");
  let count = 0;
  state.pages.forEach((p, i) => {
    if (!p.forReader) return;
    count++;
    const w = document.createElement("div");
    w.className = "win";
    w.innerHTML = "<span></span>";
    w.firstChild.textContent = "Page " + (i + 1);
    w.onclick = () => {
      $("windowTitle").textContent = "Page " + (i + 1) + (p.topic ? " - " + p.topic : "");
      $("windowText").textContent = p.text || "(empty page)";
      $("windowReader").classList.remove("hidden");
    };
    shelf.appendChild(w);
  });
  if (!count) shelf.textContent = "No windows yet. Tick \"Someone should read this\" on a page.";
}
$("navWindows").onclick = () => { drawWindows(); show("windows"); };
$("closeWindow").onclick = () => $("windowReader").classList.add("hidden");

// ----- nav -----
$("navContents").onclick = () => show("contents");
$("newBlank").onclick = () => newPage("", "");
$("goForm").onsubmit = e => {
  e.preventDefault();
  const n = parseInt($("goInput").value, 10);
  if (!n || n < 1 || n > state.pages.length) {
    const msg = state.pages.length ? "Pick a page from 1 to " + state.pages.length : "Your diary has no pages yet. Write one first!";
    $("goMessage").textContent = msg;
    setTimeout(() => { $("goMessage").textContent = ""; }, 3500);
    return;
  }
  $("goMessage").textContent = "";
  openPage(n - 1);
  $("goInput").value = "";
};

$("theme").onchange = () => {
  state.theme = $("theme").value;
  document.body.dataset.theme = state.theme;
  persist();
};

// ----- start -----
document.body.dataset.theme = state.theme || "rainbow";
$("theme").value = state.theme || "rainbow";
drawTopics();
show("contents");
