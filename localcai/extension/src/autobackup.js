// Auto backup (personal build only, not in the store version): while a character.ai chat is open in this
// tab, save what has been collected to Downloads/localCAI-backup every few minutes, and when you leave the
// tab, if something new arrived since the last save. The first time a chat is seen it runs Load full history
// once (as if you'd pressed it) and saves the whole chat; after that only what the page loads (new messages
// arrive live) is saved. Import the files into localCAI: they merge by message id, so overlapping backups
// never duplicate anything.
(() => {
  const B = () => globalThis.LocalCAIBridge;
  const MIN_GAP_MS = 5 * 60 * 1000;     // leaving the tab saves too, but not more often than this
  let settings = { autoOn: true, autoEvery: 30, autoFull: true, autoRemote: true };
  let savedCount = 0, savedAt = Date.now(), busy = false;
  let fullFor = null;                 // the chat whose full history is loading now
  const tried = new Set();            // chats tried in this page visit (a stopped or failed load isn't retried)

  chrome.storage.local.get(settings).then((s) => (settings = s)).catch(() => {});
  chrome.storage.onChanged.addListener((ch) => {
    for (const k of Object.keys(ch)) if (k in settings) settings[k] = ch[k].newValue;
  });

  async function backup(reason) {
    const b = B();
    if (!b || busy || !settings.autoOn || b.job().running) return false;
    const n = b.count();
    if (n === savedCount) return;                       // nothing new since the last save
    const doc = b.doc();
    if (!(doc.chats || []).some((c) => (c.turns || []).length)) return;
    busy = true;
    try {
      const r = await chrome.runtime.sendMessage({ type: "autobackup", doc, reason });
      if (r && r.ok) { savedCount = n; savedAt = Date.now(); return true; }
    } catch { /* extension reloaded: the page needs a refresh; try again next time */ }
    finally { busy = false; }
    return false;
  }

  // The first time a chat is seen: Load full history once, then save it all.
  async function fullOnce() {
    const b = B();
    if (!b || !settings.autoOn || !settings.autoFull) return;
    if (fullFor) {
      if (b.job().running) return;                      // still loading
      const id = fullFor;
      fullFor = null;
      if (b.complete() && await backup("full history")) {
        const { fullDone = {} } = await chrome.storage.local.get("fullDone");
        fullDone[id] = Date.now();
        await chrome.storage.local.set({ fullDone });
      }
      return;
    }
    const id = b.chatId();
    if (!id || tried.has(id) || b.job().running) return;
    const { fullDone = {} } = await chrome.storage.local.get("fullDone");
    if (fullDone[id]) return;                           // already saved in full once
    tried.add(id);
    fullFor = id;
    b.startFull();
  }

  // A load that stops making progress must not hold up backups: after 10 minutes without a new message, stop it.
  let watch = { turns: -1, since: Date.now() };
  function watchdog() {
    const b = B();
    if (!b) return;
    const j = b.job();
    if (!j.running) { watch = { turns: -1, since: Date.now() }; return; }
    if (j.turns !== watch.turns) { watch = { turns: j.turns, since: Date.now() }; return; }
    if (Date.now() - watch.since > 10 * 60 * 1000) b.stop();
  }

  let checking = false;
  async function tick() {
    watchdog();
    try { await fullOnce(); } catch { /* extension reloaded */ }
    if (fullFor || checking || !settings.autoOn || Date.now() - savedAt < settings.autoEvery * 60 * 1000) return;
    checking = true;
    try {
      // messages sent from the phone or another computer don't reach this tab: fetch the newest ones first
      if (settings.autoRemote && B()) await B().catchUp();
      if (!(await backup("timer"))) savedAt = Date.now();   // nothing new: check again after the next interval
    } finally { checking = false; }
  }
  setTimeout(tick, 3000);
  setInterval(tick, 10 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && Date.now() - savedAt >= MIN_GAP_MS) backup("left the tab");
  });
})();
