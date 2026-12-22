#!/usr/bin/env node
/**
 * فحص سلامة المنصة: صياغة الـ JavaScript + بنية بيانات PLATFORM_DATA
 * التشغيل: node scripts/validate-data.mjs   (أو: npm test)
 * يخرج بكود 1 عند وجود أي مشكلة — مناسب لتشغيله في CI.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(path.join(root, "index.html"), "utf8");

let failures = 0;
const fail = (msg) => { failures++; console.error(`✗ ${msg}`); };
const ok = (msg) => console.log(`✓ ${msg}`);

/* ---------- 1) صياغة الـ <script> المضمن ---------- */
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
if (!scriptMatch) {
  fail("index.html: no inline <script> block found");
} else {
  try {
    new Function(scriptMatch[1]);
    ok("inline <script> compiles (syntax valid)");
  } catch (e) {
    fail(`inline <script> syntax error: ${e.message}`);
  }
}

/* ---------- 2) استخراج وتحليل PLATFORM_DATA ---------- */
let data = null;
if (scriptMatch) {
  const src = scriptMatch[1];
  const startMarker = "const PLATFORM_DATA =";
  const endMarker = "let currentSubjectKey";
  const start = src.indexOf(startMarker);
  const end = src.indexOf(endMarker);
  if (start === -1 || end === -1 || end <= start) {
    fail("PLATFORM_DATA literal not found between expected markers");
  } else {
    const literal = src.slice(start + startMarker.length, end).trim().replace(/;$/, "");
    try {
      data = new Function(`return (${literal});`)();
      ok("PLATFORM_DATA parses as a JS object");
    } catch (e) {
      fail(`PLATFORM_DATA failed to parse: ${e.message}`);
    }
  }
}

/* ---------- 3) فحوصات مساعدة ---------- */
const isFilled = (s) => typeof s === "string" && s.trim().length > 0;

function validateOptions(q, at) {
  if (!Array.isArray(q.opts) || q.opts.length < 2) {
    fail(`${at}: needs an opts array with at least 2 options`);
    return false;
  }
  q.opts.forEach((o, i) => { if (!isFilled(o)) fail(`${at}: opts[${i}] is empty`); });
  return true;
}

function validateAnswer(q, at) {
  if (!Number.isInteger(q.ans) || q.ans < 0 || q.ans >= q.opts.length) {
    fail(`${at}: ans=${JSON.stringify(q.ans)} out of range 0..${q.opts.length - 1}`);
  }
}

function validateQuizzes(list, label, requireExp) {
  if (!Array.isArray(list) || list.length === 0) { fail(`${label}: missing or empty`); return; }
  list.forEach((q, i) => {
    const at = `${label}[${i}]`;
    if (!isFilled(q.q)) fail(`${at}: empty question text`);
    if (validateOptions(q, at)) {
      validateAnswer(q, at);
      if (requireExp && !isFilled(q.exp)) fail(`${at}: missing explanation (exp)`);
    }
  });
}

function validateSection(section, label) {
  if (!section || typeof section !== "object") { fail(`${label}: section object missing`); return; }

  if (section.sessions !== undefined) {
    if (!Array.isArray(section.sessions) || !section.sessions.length) fail(`${label}.sessions: missing/empty`);
    else section.sessions.forEach((s, i) => {
      const at = `${label}.sessions[${i}]`;
      if (!isFilled(s.title)) fail(`${at}: empty title`);
      if (!isFilled(s.summary)) fail(`${at}: empty summary`);
      if (!Array.isArray(s.points) || !s.points.length) fail(`${at}: points must be a non-empty array`);
      else s.points.forEach((p, j) => { if (!isFilled(p)) fail(`${at}.points[${j}] is empty`); });
    });
  }

  if (section.slides !== undefined) {
    if (!Array.isArray(section.slides)) fail(`${label}.slides: must be an array`);
    else section.slides.forEach((s, i) => {
      const at = `${label}.slides[${i}]`;
      if (!isFilled(s.title)) fail(`${at}: empty title`);
      if (!isFilled(s.body)) fail(`${at}: empty body`);
    });
  }

  if (section.drawings !== undefined) {
    if (!Array.isArray(section.drawings)) fail(`${label}.drawings: must be an array`);
    else section.drawings.forEach((d, i) => {
      const at = `${label}.drawings[${i}]`;
      if (!isFilled(d.title)) fail(`${at}: empty title`);
      if (!isFilled(d.desc)) fail(`${at}: empty desc`);
      if (!isFilled(d.svg) || !d.svg.includes("<svg")) fail(`${at}: missing inline <svg>`);
    });
  }

  if (section.summary !== undefined) {
    if (!Array.isArray(section.summary)) fail(`${label}.summary: must be an array`);
    else section.summary.forEach((t, i) => {
      const at = `${label}.summary[${i}]`;
      if (!isFilled(t.title)) fail(`${at}: empty title`);
      if (!Array.isArray(t.headers) || t.headers.length === 0) fail(`${at}: headers must be a non-empty array`);
      if (!Array.isArray(t.rows) || !t.rows.length) fail(`${at}: rows must be a non-empty array`);
      else t.rows.forEach((r, j) => {
        if (!Array.isArray(r) || r.length !== (t.headers || []).length) {
          fail(`${at}.rows[${j}]: row length must match headers length`);
        }
      });
    });
  }

  if (section.calc !== undefined) {
    const c = section.calc;
    const at = `${label}.calc`;
    if (!isFilled(c.title)) fail(`${at}: empty title`);
    if (!["product", "sum"].includes(c.op)) fail(`${at}: op must be "product" or "sum"`);
    if (!isFilled(c.resultLabel)) fail(`${at}: empty resultLabel`);
    if (!Array.isArray(c.fields) || !c.fields.length) fail(`${at}: fields must be a non-empty array`);
    else c.fields.forEach((f, i) => {
      const fat = `${at}.fields[${i}]`;
      if (!isFilled(f.id)) fail(`${fat}: empty id`);
      if (!isFilled(f.label)) fail(`${fat}: empty label`);
      if (!Array.isArray(f.options) || f.options.length < 2) fail(`${fat}: needs ≥2 options`);
      else if (!f.options.some(o => o.value === f.value)) fail(`${fat}: default value "${f.value}" not in options`);
    });
  }

  if (section.quizzes !== undefined) validateQuizzes(section.quizzes, `${label}.quizzes`, true);
  if (section.exam !== undefined) validateQuizzes(section.exam, `${label}.exam`, false);
}

/* ---------- 4) فحص كل المواد ---------- */
if (data && typeof data === "object") {
  const keys = Object.keys(data);
  if (keys.length === 0) fail("PLATFORM_DATA has no subjects");
  ok(`PLATFORM_DATA has ${keys.length} subject(s)`);

  keys.forEach((key) => {
    const subj = data[key];
    const at = `subject "${key}"`;
    if (!isFilled(subj.name)) fail(`${at}: missing name`);
    if (!isFilled(subj.icon)) fail(`${at}: missing icon`);
    if (!isFilled(subj.desc)) fail(`${at}: missing desc`);
    if (typeof subj.practicalReady !== "boolean") fail(`${at}: practicalReady must be boolean`);
    if (typeof subj.theoryReady !== "boolean") fail(`${at}: theoryReady must be boolean`);

    if (subj.practicalReady) {
      if (!subj.practical) fail(`${at}: practicalReady=true but no "practical" data`);
      else {
        validateSection(subj.practical, `${at}.practical`);
        if (!Array.isArray(subj.practical.sessions) || !subj.practical.sessions.length)
          fail(`${at}.practical: ready section needs ≥1 session`);
        if (!Array.isArray(subj.practical.quizzes) || !subj.practical.quizzes.length)
          fail(`${at}.practical: ready section needs ≥1 quiz`);
        if (!Array.isArray(subj.practical.exam) || !subj.practical.exam.length)
          fail(`${at}.practical: ready section needs ≥1 exam`);
      }
    }
    if (subj.theoryReady) {
      if (!subj.theory) fail(`${at}: theoryReady=true but no "theory" data`);
      else validateSection(subj.theory, `${at}.theory`);
    }
    if (!subj.practicalReady && subj.practical) console.log(`  • note: "${key}" has practical data but practicalReady=false`);
    if (!subj.theoryReady && subj.theory) console.log(`  • note: "${key}" has theory data but theoryReady=false`);
  });
}

/* ---------- 5) كل معالجات الأحداث inline لها دالة معرّفة ---------- */
if (scriptMatch) {
  const src = scriptMatch[1];
  const handlerRe = /on(?:click|change|input|submit)="([A-Za-z_$][\w$]*)\s*\(/g;
  const names = new Set();
  let m;
  while ((m = handlerRe.exec(html)) !== null) names.add(m[1]);
  if (names.size === 0) fail("no inline event handlers found (unexpected)");
  names.forEach((name) => {
    const def = new RegExp(`(?:function\\s+${name}\\b|(?:const|let|var)\\s+${name}\\s*=)`);
    if (!def.test(src)) fail(`inline handler references undefined function: ${name}()`);
  });
  ok(`${names.size} inline event handler(s) all reference defined functions`);
}

/* ---------- 6) عناصر أساسية في الصفحة ---------- */
const requiredSnippets = [
  ['<html lang="ar" dir="rtl">', "RTL Arabic document setup"],
  ['name="viewport"', "viewport meta tag"],
  ['<noscript>', "noscript fallback"],
  ['rel="icon"', "favicon"],
  ['id="toast"', "toast element"],
];
requiredSnippets.forEach(([snippet, label]) => {
  if (!html.includes(snippet)) fail(`index.html: missing ${label} (${snippet})`);
});

/* ---------- النتيجة ---------- */
if (failures > 0) {
  console.error(`\n${failures} problem(s) found.`);
  process.exit(1);
}
console.log("\nAll checks passed.");
