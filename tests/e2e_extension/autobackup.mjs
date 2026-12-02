// Personal auto-backup build: with a C.ai-like chat open, the extension saves what it collected to
// Downloads/localCAI-backup on a timer (big chats too), only when something new arrived, and again
// when new messages come in. Usage: python tools/package_extension.py --auto, then
// NODE_PATH=$(npm root -g) node tests/e2e_extension/autobackup.mjs
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(here, "../../dist/extractor-auto-chrome");
const fail = (m) => { console.error("FAIL:", m); process.exit(1); };

const N = 3000;  // a long chat: the backup is several MB
const turn = (i) => ({ turn_key: { chat_id: "chat-7", turn_id: "t" + i },
  create_time: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
  author: i % 2 ? { name: "Me", is_human: true } : { name: "Mira" },
  candidates: [{ candidate_id: "c" + i, raw_content: `message ${i} ` + "ke ke ke~ ".repeat(80) }], primary_candidate_id: "c" + i });
const all = []; for (let i = N - 1; i >= 0; i--) all.push(turn(i));
const HTML = `<!doctype html><html><body>chat<script>
  fetch("https://neo.character.ai/turns/chat-7/").then(r => r.json());
  window.more = () => fetch("https://neo.character.ai/turns/chat-7/?new=1").then(r => r.json());
</script></body></html>`;

const ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), "lcai-")), {
  headless: true, channel: "chromium", acceptDownloads: true,
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`] });
await ctx.route("https://character.ai/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: HTML }));
await ctx.route("https://neo.character.ai/turns/**", (r) => {
  const extra = new URL(r.request().url()).searchParams.get("new");
  const turns = extra ? [turn(N), turn(N + 1)] : all;
  r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
              body: JSON.stringify({ turns, meta: {} }) });
});
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
const extId = sw.url().split("/")[2];
const popup = await ctx.newPage();
await popup.goto(`chrome-extension://${extId}/popup/popup.html`);
await popup.evaluate(() => chrome.storage.local.set({ autoOn: true, autoEvery: 0.1 }));  // every 6 s for the test
const tab = await ctx.newPage();
await tab.goto("https://character.ai/chat/x");

const backups = () => popup.evaluate(() => new Promise((ok) =>
  chrome.downloads.search({ state: "complete" }, ok)));   // (Playwright keeps downloads under its own names)
const waitFor = async (n, ms) => {
  for (let t = 0; t < ms; t += 2000) { const d = await backups(); if (d.length >= n) return d; await tab.waitForTimeout(2000); }
  return backups();
};
let d = await waitFor(1, 40000);
if (d.length !== 1) fail(`expected one backup, got ${d.length}`);
const doc = JSON.parse(readFileSync(d[0].filename, "utf-8"));
if (doc.chats[0].turns.length !== N) fail(`backup has ${doc.chats[0].turns.length} messages, not ${N}`);
const first = await popup.evaluate(() => chrome.storage.local.get("lastBackup"));
if (!/^Mira chat-7 \d{4}-\d\d-\d\d-\d\d-\d\d\.lcai\.json$/.test(first.lastBackup.file)) fail("file name: " + first.lastBackup.file);
const mb = (d[0].totalBytes / 1048576).toFixed(1);
await tab.waitForTimeout(15000);
if ((await backups()).length !== 1) fail("nothing new arrived: no second backup");
await tab.evaluate(() => window.more());                  // two new messages
d = await waitFor(2, 30000);
if (d.length !== 2) fail("new messages should make a new backup");
const last = await popup.evaluate(() => chrome.storage.local.get("lastBackup"));
if (last.lastBackup.turns !== N + 2) fail("last backup: " + JSON.stringify(last));
await ctx.close();
console.log(`AUTO-BACKUP PASS — ${N} messages (${mb} MB), no backup without news, a new one after new messages`);
