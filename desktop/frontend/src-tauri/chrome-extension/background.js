// lpm's agents in this Chrome profile. lpm (the desktop app) runs a WebSocket on
// this computer and writes its port and a secret into lpm.json next to this
// file. Agents drive only the tabs lpm opened for them, each project's in a
// window and tab group of its own; the person's other tabs are never touched.

const VERSION = chrome.runtime.getManifest().version;
const KEEPALIVE_MS = 20_000;
const LONGEST_RETRY_MS = 30_000;

const ours = new Map(); // tabId → project tab group title
const attached = new Set();
const reattaching = new Map(); // tabId → promise, while the debugger goes back on
const windows = new Map(); // group title → windowId
const shown = new Set(); // tabs opened for the person to sign in on themselves
let socket = null;
let connecting = false;
let retryMs = 1000;
let keepalive = null;

chrome.runtime.onInstalled.addListener(connect);
chrome.runtime.onStartup.addListener(connect);
chrome.alarms.onAlarm.addListener(connect);
chrome.alarms.create("connect", { periodInMinutes: 0.5 });
connect();

async function connect() {
  if (socket || connecting) return;
  connecting = true;
  let settings;
  try {
    const answer = await fetch(chrome.runtime.getURL("lpm.json"), { cache: "no-store" });
    settings = await answer.json();
  } catch {
    connecting = false;
    show("not set up: run `lpm browser use my-chrome` in a project");
    return;
  }
  const ws = new WebSocket(`ws://127.0.0.1:${settings.port}/extension`);
  ws.onopen = () => {
    ws.send(JSON.stringify({ event: "hello", token: settings.token, userAgent: navigator.userAgent, version: VERSION }));
  };
  ws.onmessage = (message) => receive(ws, JSON.parse(message.data));
  ws.onclose = () => {
    connecting = false;
    if (socket === ws) disconnected();
    setTimeout(connect, retryMs);
    retryMs = Math.min(retryMs * 2, LONGEST_RETRY_MS);
  };
}

function receive(ws, message) {
  if (message.event === "welcome") {
    if (message.version && message.version !== VERSION) {
      chrome.runtime.reload();
      return;
    }
    socket = ws;
    connecting = false;
    retryMs = 1000;
    keepalive = setInterval(() => send({ event: "alive" }), KEEPALIVE_MS);
    show("connected");
    return;
  }
  if (message.event === "busy") {
    retryMs = LONGEST_RETRY_MS;
    show("another Chrome profile is connected to lpm");
    return;
  }
  if (message.id === undefined) return;
  const run = Object.hasOwn(methods, message.method) ? methods[message.method] : undefined;
  Promise.resolve()
    .then(() => (run ? run(message.params ?? {}) : Promise.reject(new Error(`unknown method ${message.method}`))))
    .then(
      (result) => send({ id: message.id, result: result ?? {} }),
      (error) => send({ id: message.id, error: cdpError(error) }),
    );
}

function disconnected() {
  socket = null;
  clearInterval(keepalive);
  for (const tabId of attached) chrome.debugger.detach({ tabId }).catch(() => {});
  attached.clear();
  ours.clear();
  windows.clear();
  show("waiting for lpm");
}

const methods = {
  async cdp({ tabId, sessionId, method, params }) {
    owned(tabId);
    await reattaching.get(tabId);
    const target = sessionId ? { tabId, sessionId } : { tabId };
    return chrome.debugger.sendCommand(target, method, params);
  },

  async open({ url, group, focus }) {
    url = url || "about:blank";
    let windowId = windows.get(group);
    if (windowId !== undefined && !(await chrome.windows.get(windowId).catch(() => null))) windowId = undefined;
    let tab;
    if (windowId === undefined) {
      const created = await chrome.windows.create({ url: "about:blank", focused: !!focus });
      windowId = created.id;
      windows.set(group, windowId);
      tab = created.tabs[0];
    } else {
      tab = await chrome.tabs.create({ windowId, url: "about:blank", active: true });
      if (focus) await chrome.windows.update(windowId, { focused: true });
    }
    ours.set(tab.id, group);
    await addToGroup(tab.id, windowId, group).catch(() => {});
    // Chrome replaces a new tab's page when its first site loads, which cuts
    // off a debugger attached meanwhile: attach to the blank page, then go.
    const described = await methods.attach({ tabId: tab.id });
    if (url !== "about:blank") await chrome.tabs.update(tab.id, { url });
    return { ...described, url };
  },

  async attach({ tabId }) {
    owned(tabId);
    if (!attached.has(tabId)) {
      await chrome.debugger.attach({ tabId }, "1.3");
      attached.add(tabId);
    }
    return describe(tabId);
  },

  async detach({ tabId }) {
    if (attached.delete(tabId)) await chrome.debugger.detach({ tabId }).catch(() => {});
  },

  // For the person: an ordinary tab in the window they last used, to sign in
  // with their own password manager. Agents can't use it.
  async show({ url }) {
    let tab = await chrome.tabs.create({ url, active: true }).catch(() => null);
    if (tab) await chrome.windows.update(tab.windowId, { focused: true });
    else tab = (await chrome.windows.create({ url, focused: true })).tabs[0];
    shown.add(tab.id);
    return { tabId: tab.id };
  },

  // That tab again, wherever the person left it.
  async front({ tabId }) {
    const tab = shown.has(tabId) && (await chrome.tabs.update(tabId, { active: true }).catch(() => null));
    if (!tab) return { shown: false };
    const { state } = await chrome.windows.get(tab.windowId);
    await chrome.windows.update(tab.windowId, { focused: true, ...(state === "minimized" && { state: "normal" }) });
    return { shown: true };
  },

  async close({ tabId }) {
    owned(tabId);
    await chrome.tabs.remove(tabId);
  },

  async activate({ tabId }) {
    owned(tabId);
    const tab = await chrome.tabs.update(tabId, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  },
};

chrome.debugger.onEvent.addListener((source, method, params) => {
  if (ours.has(source.tabId)) send({ event: "cdp", tabId: source.tabId, sessionId: source.sessionId, method, params });
});

chrome.debugger.onDetach.addListener((source, reason) => {
  const { tabId } = source;
  attached.delete(tabId);
  if (!ours.has(tabId)) return;
  // Cancel on Chrome's "started debugging" bar takes the tab back from agents.
  if (reason !== "target_closed") {
    ours.delete(tabId);
    send({ event: "detached", tabId, reason });
    return;
  }
  // Chrome also cuts the debugger off when another extension puts a frame in
  // the page (a password manager's fill menu): attach again if the tab stays.
  const again = chrome.tabs
    .get(tabId)
    .then(() => methods.attach({ tabId }))
    .then(
      () => true,
      () => false,
    );
  reattaching.set(tabId, again);
  again.then((ok) => {
    if (reattaching.get(tabId) === again) reattaching.delete(tabId);
    send(ok ? { event: "reattached", tabId } : { event: "detached", tabId, reason });
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  attached.delete(tabId);
  shown.delete(tabId);
  if (ours.delete(tabId)) send({ event: "closed", tabId });
});

// A page in an agent's tab opened another (a link with target=_blank, a
// sign-in popup): it belongs to the same agent.
chrome.tabs.onCreated.addListener(async (tab) => {
  const group = tab.openerTabId === undefined ? undefined : ours.get(tab.openerTabId);
  if (!group || ours.has(tab.id)) return;
  ours.set(tab.id, group);
  addToGroup(tab.id, tab.windowId, group).catch(() => {});
  try {
    send({ event: "popup", openerTabId: tab.openerTabId, ...(await describe(tab.id)) });
  } catch {}
});

function owned(tabId) {
  if (!ours.has(tabId)) throw new Error("not a tab lpm opened for agents");
}

async function describe(tabId) {
  const target = (await chrome.debugger.getTargets()).find((t) => t.tabId === tabId && t.type === "page");
  if (!target) throw new Error("that tab is gone");
  return { tabId, targetId: target.id, url: target.url, title: target.title };
}

async function addToGroup(tabId, windowId, title) {
  const [existing] = await chrome.tabGroups.query({ windowId, title });
  if (existing) {
    await chrome.tabs.group({ tabIds: [tabId], groupId: existing.id });
    return;
  }
  const groupId = await chrome.tabs.group({ tabIds: [tabId], createProperties: { windowId } });
  await chrome.tabGroups.update(groupId, { title, color: "blue" });
}

function send(message) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

// Chrome lets no extension control a page while another extension has a frame
// in it, such as a password manager's fill menu.
const BLOCKED = "Cannot access a chrome-extension:// URL of different extension";
const BLOCKED_SAYS =
  "Chrome won't let lpm control this page while another extension has something open in it, " +
  "most likely a password manager's fill menu on a sign-in field. Ask the person to close it, " +
  "and use `lpm signin` to sign in instead of typing in the form.";

// chrome.debugger rejects with the protocol's own error as JSON text.
function cdpError(error) {
  const text = String(error?.message ?? error);
  if (text.includes(BLOCKED)) return { code: -32000, message: BLOCKED_SAYS };
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed?.message === "string") return { code: parsed.code ?? -32000, message: parsed.message };
  } catch {}
  return { code: -32000, message: text };
}

function show(state) {
  chrome.action.setTitle({ title: `lpm: ${state}` }).catch(() => {});
}
