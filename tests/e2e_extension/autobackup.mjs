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

// The page only loads the newest page; the first time the chat is seen, the full history is loaded once and
// saved whole. Opening the chat again doesn't load it all again.
async function fullHistoryOnce() {
  const PAGES = 5, PER = 40;
  const pg = (n) => { const hi = PAGES * PER - n * PER, t = []; for (let i = hi - 1; i >= hi - PER; i--) t.push(turn(i));
    return { turns: t, meta: n < PAGES - 1 ? { next_token: "p" + (n + 1) } : {} }; };
  const page2 = `<!doctype html><html><body>chat<script>
    fetch("https://neo.character.ai/turns/chat-7/", { headers: { "x-from-page": "1" } }).then(r => r.json());
  </script></body></html>`;
  const c2 = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), "lcai-")), {
    headless: true, channel: "chromium", acceptDownloads: true,
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`] });
  await c2.route("https://character.ai/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: page2 }));
  let older = 0;
  await c2.route("https://neo.character.ai/turns/**", (r) => {
    const req = r.request();
    const headers = { "Access-Control-Allow-Origin": "https://character.ai", "Access-Control-Allow-Credentials": "true",
                      "Access-Control-Allow-Headers": "x-from-page" };
    if (req.method() === "OPTIONS") return r.fulfill({ status: 204, headers });
    const tok = new URL(req.url()).searchParams.get("next_token");
    if (tok) older++;
    r.fulfill({ status: 200, contentType: "application/json", headers, body: JSON.stringify(pg(tok ? +tok.slice(1) : 0)) });
  });
  const w = c2.serviceWorkers()[0] || await c2.waitForEvent("serviceworker");
  const p2 = await c2.newPage();
  await p2.goto(`chrome-extension://${w.url().split("/")[2]}/popup/popup.html`);
  await p2.evaluate(() => chrome.storage.local.set({ autoOn: true, autoEvery: 60, autoFull: true }));
  const t2 = await c2.newPage();
  await t2.goto("https://character.ai/chat/x");
  let got;
  for (let i = 0; i < 20; i++) {
    await t2.waitForTimeout(2000);
    got = await p2.evaluate(() => chrome.storage.local.get(["lastBackup", "fullDone"]));
    if (got.lastBackup && got.fullDone) break;   // (fullDone is written right after the backup is saved)
  }
  if (!got.lastBackup || got.lastBackup.turns !== PAGES * PER || got.lastBackup.reason !== "full history")
    fail("first visit should save the whole chat: " + JSON.stringify(got.lastBackup));
  if (!got.fullDone || !got.fullDone["chat-7"]) fail("the chat should be marked as saved in full");
  const before = older;
  await t2.reload();
  await t2.waitForTimeout(16000);
  if (older !== before) fail(`opening the chat again loaded the full history again (${older - before} pages)`);
  await c2.close();
  return PAGES * PER;
}
const full = await fullHistoryOnce();

// Messages written on the phone never reach the open tab: at each backup the newest messages are fetched,
// and a backup is made only when something new came in.
async function fromThePhone() {
  let serverTurns = [turn(1), turn(0)];   // newest first
  const page3 = `<!doctype html><html><body>chat<script>
    fetch("https://neo.character.ai/turns/chat-7/", { headers: { "x-from-page": "1" } }).then(r => r.json());
  </script></body></html>`;
  const c3 = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), "lcai-")), {
    headless: true, channel: "chromium", acceptDownloads: true,
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`] });
  await c3.route("https://character.ai/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: page3 }));
  let checks = 0;
  await c3.route("https://neo.character.ai/turns/**", (r) => {
    const req = r.request();
    const headers = { "Access-Control-Allow-Origin": "https://character.ai", "Access-Control-Allow-Credentials": "true",
                      "Access-Control-Allow-Headers": "x-from-page" };
    if (req.method() === "OPTIONS") return r.fulfill({ status: 204, headers });
    if (!req.headers()["x-from-page"]) checks++;
    r.fulfill({ status: 200, contentType: "application/json", headers, body: JSON.stringify({ turns: serverTurns, meta: {} }) });
  });
  const w = c3.serviceWorkers()[0] || await c3.waitForEvent("serviceworker");
  const p3 = await c3.newPage();
  await p3.goto(`chrome-extension://${w.url().split("/")[2]}/popup/popup.html`);
  await p3.evaluate(() => chrome.storage.local.set({ autoOn: true, autoEvery: 0.1, autoFull: false, autoRemote: true }));
  const t3 = await c3.newPage();
  await t3.goto("https://character.ai/chat/x");
  const last = async () => (await p3.evaluate(() => chrome.storage.local.get("lastBackup"))).lastBackup;
  const waitTurns = async (n, ms) => { for (let t = 0; t < ms; t += 2000) { const l = await last(); if (l && l.turns === n) return l; await t3.waitForTimeout(2000); } return last(); };
  let l = await waitTurns(2, 40000);
  if (!l || l.turns !== 2) fail("first backup: " + JSON.stringify(l));
  const firstAt = l.at;
  await t3.waitForTimeout(20000);                              // nothing new on the server: checked, not saved
  if ((await last()).at !== firstAt) fail("saved again with nothing new");
  if (!checks) fail("never checked for new messages");
  serverTurns = [turn(3), turn(2), ...serverTurns];            // two messages written on the phone
  l = await waitTurns(4, 40000);
  if (!l || l.turns !== 4) fail("messages from the phone weren't picked up: " + JSON.stringify(l));
  await c3.close();
}
await fromThePhone();
console.log(`AUTO-BACKUP PASS — ${N} messages (${mb} MB), no backup without news, a new one after new messages; `
            + `first visit loads and saves the full history (${full} messages) once; messages from the phone are picked up`);
