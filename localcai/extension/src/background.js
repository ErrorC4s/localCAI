// Auto backup (personal build only): saves the backups the content script sends to Downloads/localCAI-backup.
const safe = (s) => String(s || "chat").replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_").trim().slice(0, 60) || "chat";
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");

function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== "autobackup") return false;
  const doc = msg.doc || {};
  const chat = (doc.chats || []).find((c) => (c.turns || []).length) || {};
  const turns = (doc.chats || []).reduce((n, c) => n + (c.turns || []).length, 0);
  const name = `${safe(chat.character_name)} ${String(chat.id || "").slice(0, 8)} ${stamp()}.lcai.json`;
  chrome.downloads.download({
    url: "data:application/json;base64," + toBase64(JSON.stringify(doc)),
    filename: `localCAI-backup/${name}`, conflictAction: "uniquify", saveAs: false,
  }).then(() => {
    chrome.storage.local.set({ lastBackup: { at: Date.now(), file: name, turns, reason: msg.reason } });
    reply({ ok: true });
  }, (e) => reply({ ok: false, error: String(e) }));
  return true;  // answered asynchronously
});
