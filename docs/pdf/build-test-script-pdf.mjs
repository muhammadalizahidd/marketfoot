// Builds docs/MarketFoot_Test_Script_A-Z.pdf from docs/FULL_PLATFORM_TEST_SCRIPT.md (Part A → end) with headless Chrome. No dependencies.
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const src = readFileSync("docs/FULL_PLATFORM_TEST_SCRIPT.md", "utf8").split(/\r?\n/);
const start = src.findIndex((l) => l.startsWith("## PART A"));
const lines = src.slice(start);
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (t) => esc(t).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\[ \]/g, '<span class="box"></span>').replace(/\[x\]/gi, '<span class="box">✔</span>');
const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

let html = "", i = 0;
while (i < lines.length) {
  const l = lines[i];
  if (!l.trim() || /^---+$/.test(l.trim())) { i++; continue; }
  if (l.startsWith("## ")) { html += `<h2>${inline(l.slice(3))}</h2>`; i++; continue; }
  if (l.startsWith("### ")) { html += `<h3>${inline(l.slice(4))}</h3>`; i++; continue; }
  if (l.startsWith("|")) {
    const head = cells(l); i += 2; let body = "";
    while (i < lines.length && lines[i].startsWith("|")) { body += `<tr>${cells(lines[i]).map((c, k) => `<td class="c${k}">${inline(c)}</td>`).join("")}</tr>`; i++; }
    html += `<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table>`; continue;
  }
  if (/^\s*[-*] /.test(l)) { let items = ""; while (i < lines.length && /^\s*[-*] /.test(lines[i])) { items += `<li>${inline(lines[i].replace(/^\s*[-*] /, ""))}</li>`; i++; } html += `<ul>${items}</ul>`; continue; }
  let p = l; i++; while (i < lines.length && lines[i].trim() && !/^(#|\||\s*[-*] )/.test(lines[i])) p += " " + lines[i++];
  html += `<p>${inline(p)}</p>`;
}

const doc = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>MarketFoot — Test script A–Z</title><style>
@page { size: A4 landscape; margin: 14mm 12mm 16mm; }
* { box-sizing: border-box; }
body { font: 9.5pt/1.4 "Segoe UI", Arial, sans-serif; color: #1b2333; margin: 0; }
.cover { height: 170mm; display: flex; flex-direction: column; justify-content: center; padding-left: 14mm; border-left: 6mm solid #1266ff; page-break-after: always; }
.cover small { color: #1266ff; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
.cover h1 { font-size: 30pt; margin: 6mm 0 3mm; line-height: 1.1; }
.cover p { font-size: 11pt; color: #556; max-width: 190mm; margin: 2mm 0; }
h2 { font-size: 13pt; color: #fff; background: #1266ff; padding: 2.2mm 4mm; margin: 7mm 0 3mm; border-radius: 2mm; break-after: avoid; }
h2:first-of-type { margin-top: 0; }
table { width: 100%; border-collapse: collapse; margin: 0 0 3mm; table-layout: fixed; }
th { background: #eaf1ff; color: #0d3a99; text-align: left; font-size: 8.5pt; padding: 1.6mm 2mm; border: .3mm solid #c9d7f5; }
td { vertical-align: top; padding: 1.6mm 2mm; border: .3mm solid #d9e0ee; word-wrap: break-word; }
tr { break-inside: avoid; } thead { display: table-header-group; }
tbody tr:nth-child(even) td { background: #f8faff; }
td.c0 { font-weight: 700; color: #0d3a99; white-space: nowrap; }
th:first-child { width: 11mm; } th:last-child { width: 12mm; }
code { font: 8.5pt Consolas, monospace; background: #eef1f6; padding: .2mm 1mm; border-radius: .8mm; }
.box { display: inline-block; width: 4mm; height: 4mm; border: .4mm solid #51607d; border-radius: .8mm; vertical-align: middle; text-align: center; line-height: 3.4mm; font-size: 8pt; }
td:last-child { text-align: center; }
ul { margin: 0 0 3mm 5mm; padding: 0; } li { margin: 1mm 0; }
p { margin: 0 0 2.5mm; }
</style></head><body>
<section class="cover"><small>MarketFoot · QA</small><h1>Full platform test script<br>Parts A → Z</h1>
<p>Admin → gameplay, step by step. Every button is written <b>Français / English</b>: the French is exactly what the app shows, the English is only a translation.</p>
<p>Do a step, tick the box, note what you saw if it differs from “Expected”. Stop at the first failing step: later steps depend on it. Steps marked <b>(neg)</b> are deliberately wrong inputs.</p>
<p>Version of 8 December 2026 · Part 0 (preparation) is in the source file <code>docs/FULL_PLATFORM_TEST_SCRIPT.md</code>.</p></section>
${html}</body></html>`;
writeFileSync("docs/pdf/test-script.html", doc);
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${resolve("docs/MarketFoot_Test_Script_A-Z.pdf")}`, pathToFileURL(resolve("docs/pdf/test-script.html")).href], { stdio: "ignore", timeout: 120000 });
console.log("done");
