// Auto backup (personal build only, not in the store version): while a character.ai chat is open in this
// tab, save what has been collected to Downloads/localCAI-backup every few minutes, and when you leave the
// tab, if something new arrived since the last save. Nothing is fetched from character.ai for this: it saves
// what the page already loaded (new messages arrive live). Import the files into localCAI: they merge by
// message id, so overlapping backups never duplicate anything.
(() => {
  const B = () => globalThis.LocalCAIBridge;
  const MIN_GAP_MS = 5 * 60 * 1000;     // leaving the tab saves too, but not more often than this
  let settings = { autoOn: true, autoEvery: 30 };
  let savedCount = 0, savedAt = Date.now(), busy = false;

  chrome.storage.local.get(settings).then((s) => (settings = s)).catch(() => {});
  chrome.storage.onChanged.addListener((ch) => {
    for (const k of Object.keys(ch)) if (k in settings) settings[k] = ch[k].newValue;
  });

  async function backup(reason) {
    const b = B();
    if (!b || busy || !settings.autoOn) return;
    const n = b.count();
    if (n === savedCount) return;                       // nothing new since the last save
    const doc = b.doc();
    if (!(doc.chats || []).some((c) => (c.turns || []).length)) return;
    busy = true;
    try {
      const r = await chrome.runtime.sendMessage({ type: "autobackup", doc, reason });
      if (r && r.ok) { savedCount = n; savedAt = Date.now(); }
    } catch { /* extension reloaded: the page needs a refresh; try again next time */ }
    finally { busy = false; }
  }

  setInterval(() => {
    if (Date.now() - savedAt >= settings.autoEvery * 60 * 1000) backup("timer");
  }, 10 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && Date.now() - savedAt >= MIN_GAP_MS) backup("left the tab");
  });
})();
