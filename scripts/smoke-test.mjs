import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
let failures = 0;
const check = (cond, label) => {
  if (cond) console.log("✓ " + label);
  else { failures++; console.error("✗ " + label); }
};

const dom = new JSDOM(html, {
  url: "https://haidara-code.github.io/hama-agri-platform/",
  runScripts: "dangerously",
  pretendToBeVisual: true,
});
const { window } = dom;
const { document } = window;

// 1) Home renders 6 subject cards
const cards = document.querySelectorAll("#subjects-grid .card");
check(cards.length === 6, `home shows 6 subject cards (got ${cards.length})`);

// 2) Badge + status text derived from data
const badge = document.getElementById("badge-botany-sessions");
check(badge && badge.textContent.includes("1–9"), "botany badge shows sessions 1–9 from data");
check(document.body.textContent.includes("● العملي جاهز (9 جلسات)"), "ready status shows session count");

// 3) Cards are keyboard accessible
check(cards[0].getAttribute("role") === "button" && cards[0].getAttribute("tabindex") === "0", "cards have role=button + tabindex");

// 4) Progress derived from data (1 of 12 sections done possible)
check(document.getElementById("overall-progress").textContent === "0%", "progress starts at 0%");

// 5) Open botany subject
cards[0].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
check(!document.getElementById("subject-view").classList.contains("hidden"), "subject view opens on card click");
const sessionCards = document.querySelectorAll(".session-card");
check(sessionCards.length === 9, `9 session cards rendered (got ${sessionCards.length})`);

// 6) Session head is a11y-enabled and toggles
const head = document.querySelector(".session-head");
check(head.getAttribute("role") === "button" && head.getAttribute("tabindex") === "0", "session head keyboard-accessible");
const bodyBefore = head.nextElementSibling.classList.contains("hidden");
head.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
check(head.nextElementSibling.classList.contains("hidden") !== bodyBefore, "session head click toggles body");

// 7) Arabic search normalization: search "الدفلة" with hamza/ta-marbuta variants
const search = document.querySelector(".search-input");
search.value = "دفلة"; // should match الدفلة
search.dispatchEvent(new window.Event("input", { bubbles: true }));
let visible = [...document.querySelectorAll(".session-card")].filter(c => !c.classList.contains("hidden"));
check(visible.length >= 1, `arabic search "دفلة" matches sessions (got ${visible.length})`);
search.value = "كاسبار"; // appears in session 5 points
search.dispatchEvent(new window.Event("input", { bubbles: true }));
visible = [...document.querySelectorAll(".session-card")].filter(c => !c.classList.contains("hidden"));
check(visible.length >= 1, `search "كاسبار" matches sessions (got ${visible.length})`);
search.value = "";
search.dispatchEvent(new window.Event("input", { bubbles: true }));

// 8) Quiz: answer correctly
const quizTab = [...document.querySelectorAll(".tab-btn")].find(b => b.textContent.includes("الكويزات"));
quizTab.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
let opts = document.querySelectorAll(".quiz-opts")[0].querySelectorAll(".opt-btn");
opts[1].dispatchEvent(new window.MouseEvent("click", { bubbles: true })); // Q1 ans = 1
check(opts[1].classList.contains("correct"), "quiz correct answer marked correct");
check(!document.getElementById("exp-0").classList.contains("hidden"), "quiz explanation revealed");

// 9) Exam: submitting empty is rejected
const examTab = [...document.querySelectorAll(".tab-btn")].find(b => b.textContent.includes("الامتحان"));
examTab.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
check(!!document.getElementById("exam-form"), "exam form rendered");
check(document.getElementById("exam-timer").textContent === "05:00", "exam timer starts at 05:00");
window.submitExam(false);
check(document.getElementById("exam-result").textContent === "", "empty exam submission rejected");
check(!document.getElementById("toast").classList.contains("hidden"), "toast warns unanswered question");

// 10) Answer all questions correctly (Q1:1, Q2:0, Q3:1, Q4:2, Q5:1) and submit
const answers = [1, 0, 1, 2, 1];
answers.forEach((a, qi) => {
  const radio = document.querySelector(`input[name="eq${qi}"][value="${a}"]`);
  radio.checked = true;
});
window.submitExam(false);
const result = document.getElementById("exam-result").textContent;
check(result.includes("5 من 5"), `full-score exam graded (got: "${result}")`);
check(document.getElementById("exam-submit").disabled, "submit button disabled after grading");
window.submitExam(false); // double submit must be a no-op
check(document.getElementById("exam-result").textContent === result, "double submit is a no-op");

// 11) Progress: 1 of 1 available (ready) section completed = 100%
check(document.getElementById("overall-progress").textContent === "100%",
  `progress = 100% after completing the only ready section (got ${document.getElementById("overall-progress").textContent})`);

// 12) State persisted; corrupted state must NOT break the page
const raw = window.localStorage.getItem("hama_agri_state");
check(!!raw && JSON.parse(raw).completed.includes("botany_practical"), "state saved to localStorage");

const dom3 = new JSDOM(html, {
  url: "https://haidara-code.github.io/hama-agri-platform/",
  runScripts: "dangerously",
  pretendToBeVisual: true,
  beforeParse(w) { w.localStorage.setItem("hama_agri_state", "{corrupted!!"); },
});
check(dom3.window.document.querySelectorAll("#subjects-grid .card").length === 6,
  "corrupted localStorage does NOT break rendering");

// 13) Theme toggle persists and sets aria-pressed
document.getElementById("theme-toggle").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
check(document.body.classList.contains("dark"), "theme toggles to dark");
check(document.getElementById("theme-toggle").getAttribute("aria-pressed") === "true", "theme button aria-pressed updated");
check(window.localStorage.getItem("hama_theme") === "dark", "theme persisted");

// 14) Slides navigate with wrap-around
const slidesTab = [...document.querySelectorAll(".tab-btn")].find(b => b.textContent.includes("السلايدات"));
slidesTab.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
check(document.querySelector(".slide-box").textContent.includes("سلايد 1 من 6"), "first slide shown");
window.moveSlide(-1);
check(document.querySelector(".slide-box").textContent.includes("سلايد 6 من 6"), "slide wraps backwards to 6");

// 15) Back home clears exam timer
examTab.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
window.goHome();
check(!window.eval("examTimer"), "exam timer cleared on goHome");

// 16) Decorative bugs layer
const bugLayer = document.getElementById("bug-layer");
check(!!bugLayer, "bug layer exists");
const bugs = bugLayer ? [...bugLayer.querySelectorAll(".bug")] : [];
check(bugs.length === 6, `6 bugs spawned (got ${bugs.length})`);
const bugTypes = new Set(bugs.map(b => (b.className.match(/bug--\w+/) || [""])[0]));
check(bugTypes.size === 6, `6 distinct bug types (got ${[...bugTypes].join(", ")})`);
check(bugs.every(b => b.querySelector(".bug__icon")), "each bug has an animated icon span");

const bugBtn = document.getElementById("bugs-toggle");
check(!!bugBtn && bugBtn.getAttribute("aria-pressed") === "true", "bugs toggle present and ON by default");
bugBtn.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
check(bugLayer.classList.contains("hidden"), "bugs toggle hides the layer");
check(window.localStorage.getItem("hama_bugs") === "off", "bugs preference persisted");
bugBtn.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
check(!bugLayer.classList.contains("hidden"), "bugs toggle shows the layer again");
check(bugBtn.getAttribute("aria-pressed") === "true", "aria-pressed restored after re-enabling");

// 17) Button ripple interactivity
const anyBtn = document.querySelector(".sem-btn");
anyBtn.dispatchEvent(new window.MouseEvent("click", { bubbles: true, clientX: 30, clientY: 10 }));
check(!!anyBtn.querySelector(".ripple"), "ripple effect added on button click");

console.log(failures === 0 ? "\nSMOKE TEST: ALL PASSED" : `\nSMOKE TEST: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
