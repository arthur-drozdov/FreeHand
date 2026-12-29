// The page of `freehand web` and of the desktop app. No dependencies: it talks to server.py with fetch and one
// EventSource per open session, and draws what control.py reports. md.js turns text into markup.
"use strict";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const ICONS = {
  filter: "M3 6h18M6 12h12M9 18h6",
  menu: "M4 7h16M4 12h16M4 17h16", more: "M5 12h.01M12 12h.01M19 12h.01", send: "M12 19V5M5 12l7-7 7 7",
  moreVertical: "M12 5h.01M12 12h.01M12 19h.01", overview: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  stop: "M8.5 8.5h7v7h-7z", close: "M6 6l12 12M18 6L6 18", check: "M5 12.5l4.5 4.5L19 7.5",
  plus: "M12 5v14M5 12h14", search: "M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM20 20l-4.4-4.4",
  chev: "M9 6l6 6-6 6", down: "M7 10l5 5 5-5", up: "M7 14l5-5 5 5", back: "M15 6l-6 6 6 6",
  external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  phone: "M8.5 3h7A1.5 1.5 0 0 1 17 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3z"
    + "M11 18h2",
  monitor: "M4 5h16v11H4zM9 20h6M12 16v4",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M4.6 4.6L6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2"
    + "M4.6 19.4L6 18M18 6l1.4-1.4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 9h17M3.5 15h17M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9"
    + "c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3z",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  pencil: "M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20zM14 7l3 3",
  copy: "M9 9h10v10H9zM5 15V5h10",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  rewind: "M4.5 9.5A8 8 0 1 1 6 16.5M4 4.5v5h5",
  branch: "M6 4v10M6 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 9.5c0 5-6 4-11 7",
  pin: "M9 4h6M10 4v5.5L7 13h10l-3-3.5V4M12 13v7",
  side: "M4 5h16v14H4zM9.5 5v14",
  file: "M7 3h7l4 4v14H7zM14 3v4h4",
  folder: "M3 7V5h6l2 2h10v13H3z", folderOpen: "M3 20V5h6l2 2h8v3M3 20l3-10h15l-3 10z", refresh: "M20 5v5h-5M20 10a8 8 0 1 0-1 7",
  terminal: "M3 5h18v14H3zM6 9l3 3-3 3M12 15h5",
  play: "M8 5.5v13l10.5-6.5z", panel: "M4 5h16v14H4zM14.5 5v14", code: "M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5",
  gitbranch: "M6.5 3.5v10.5M6.5 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"
    + "M17.5 8.5a8.5 8.5 0 0 1-8.6 8.4",
  gear: "M10.2 5.3L10.6 2.9h2.8l.4 2.4L15.5 6l1.9-1.4 2 2L18 8.5l.7 1.7 2.4.4v2.8l-2.4.4-.7 1.7 1.4 1.9-2 2L15.5 18"
    + "l-1.7.7-.4 2.4h-2.8l-.4-2.4L8.5 18l-1.9 1.4-2-2L6 15.5l-.7-1.7-2.4-.4v-2.8l2.4-.4.7-1.7-1.4-1.9 2-2L8.5 6z"
    + "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  star: "M12 3.8l2.5 5.1 5.6.8-4.05 3.95.95 5.6L12 16.6l-5 2.65.95-5.6L3.9 9.7l5.6-.8z",
  git: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 12h6M15 12h6",
  inbox: "M4 13h4.5l1.5 2.5h4l1.5-2.5H20M4 13l2.5-8h11L20 13v6H4z",
  activity: "M3 12h4l3-7 4 14 3-7h4",
  prompt: "M5 7.5l4.5 4.5L5 16.5M12 17h7", columns: "M4 5h16v14H4zM12 5v14",
  wrap: "M4 6h16M4 12h12.5a3 3 0 0 1 0 6H13M15 16l-2 2 2 2M4 18h5",
  questionCircle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.4 9.4a2.7 2.5 0 1 1 4 2.2Q12 12.4 12 13.7M12 17h.01",
  checkCircle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 12.5l2.5 2.5 4.5-5",
  alert: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5v5.5M12 16.5h.01",
};
const icon = (name) => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "i");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name]);
  if (name === "more" || name === "moreVertical") path.setAttribute("stroke-width", "2.6");
  svg.append(path);
  return svg;
};
// Activity's trace, and the logo's colours it takes while something works: drawn twice over its width, mirrored,
// and slid along by that much so the loop has no seam
const activityGlyph = () => {
  const ns = "http://www.w3.org/2000/svg", svg = icon("activity");
  const node = (name, attrs) => {
    const n = document.createElementNS(ns, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const grad = node("linearGradient", { id: "activity-flow", gradientUnits: "userSpaceOnUse", spreadMethod: "reflect",
                                        x1: "3", y1: "0", x2: "21", y2: "0" });
  const colors = ["#ffc42e", "#ff8a2a", "#ff4a4a", "#ff4d8d", "#d43dd0", "#7a4dff", "#3a78ff", "#22c3f3"];
  colors.forEach((c, n) => grad.append(node("stop", { offset: String(n / (colors.length - 1)), "stop-color": c })));
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    grad.append(node("animateTransform", { attributeName: "gradientTransform", type: "translate", from: "0 0",
                                           to: "36 0", dur: "4s", repeatCount: "indefinite" }));
  }
  const defs = node("defs", {});
  defs.append(grad);
  svg.prepend(defs);
  return svg;
};
const desktop = window.freehandDesktop || null;
const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
const view = {
  cwd: undefined, overview: null, session: null, state: null, stream: null, text: null, tool: null,
  group: null, working: null, pendingRender: false, paced: new Set(), waiting: [], images: [], turnStart: 0,
  phase: "Thinking", filter: "",
  editing: null, popupItems: [], popupAt: 0, popupPick: null, drawer: null,
  userMessages: new Set(), sending: false, diag: [], sent: [], files: [], commands: [], sidebar: null,
  asks: new Map(),                 // what each request that did not wait asked, by its id: see lateReply
  busyIds: null, changes: null, retry: null, retryTimer: null, retrySettle: null, callNodes: new Set(),
  assetTicket: "", assetTimer: null,
};
// What only this browser needs to remember (which projects are folded): gone in a private window, and that is fine.
const recall = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const keep = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not kept */ } };
view.folded = new Set(recall("folded", []));
view.sectionsFolded = new Set(recall("sectionsFolded", []));   // Pinned, Conversations or Projects, folded
view.next = recall("next", null);                     // the model and effort picked before there is a session

// One fetch's answer, as api() and the group fetches both read one: a 401/403 is the page outliving its server
// (STALE), anything else not-ok raises the server's message. The group fetches share this so they cannot show
// "The request failed." where api() would say the page is stale. Not named "answer": tests assign that global.
const readResponse = async (response) => {
  const data = await response.json().catch(() => ({ error: `The server answered ${response.status}.` }));
  if (response.status === 401 || response.status === 403) throw Object.assign(new Error(STALE), { code: "stale" });
  if (!response.ok) {
    throw Object.assign(new Error(data.error || "The request failed."), data, { httpStatus: response.status });
  }
  return data;
};

async function api(path, body, signal) {
  const headers = { ...window.freehandAuthHeaders() };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const options = body === undefined ? { headers, signal } : { method: "POST", headers, body: JSON.stringify(body) };
  let response;
  try {
    response = await fetch(path, { ...options, signal });
  } catch {                                           // the browser's "Failed to fetch" says nothing to act on
    throw Object.assign(new Error(GONE), { code: "gone" });
  }
  return readResponse(response);
}
const GONE = "Freehand's server cannot be reached. Is `freehand web` still running? What you typed is kept.";
const STALE = "This page is from a server that has since restarted. Open the address `freehand web` printed "
  + "(running it again prints it); what you typed is kept.";
const at = (path) => `/api/sessions/${view.session}/${path}`;
const withTicket = (path, ticket) => `${path}${path.includes("?") ? "&" : "?"}ticket=${encodeURIComponent(ticket)}`;
const authURL = (path) => {
  if (!view.assetTicket) throw new Error("This conversation has no asset ticket; reopen it.");
  return withTicket(path, view.assetTicket);
};
const scheduleAssetTicket = (id, expiresIn) => {
  clearTimeout(view.assetTimer);
  view.assetTimer = null;
  if (!(Number(expiresIn) > 0)) return;
  view.assetTimer = setTimeout(() => { if (view.session === id) void refreshAssetTicket(id); },
                               Math.max(250, Number(expiresIn) * 500));
};
// The ticket the page holds is given more time, not replaced: the URLs already built with it (an image not loaded
// yet, the event stream when it reconnects) carry it, and a new one would leave them refused once the old ran out.
const refreshAssetTicket = async (id) => {
  const held = view.assetTicket;
  const current = () => view.session === id && view.assetTicket === held;
  try {
    const scope = encodeURIComponent(`/api/sessions/${id}/`);
    const data = await api(`/api/ticket?scope=${scope}&held=${encodeURIComponent(held)}`);
    if (!current()) return;
    view.assetTicket = data.ticket;
    scheduleAssetTicket(id, data.expires_in);
    // It had run out all the same (the computer slept past it): what the page built with it is refused now, so
    // the session is loaded again, as it is after a lost connection.
    if (data.ticket !== held && !historyRequest) guard(openSession)(id);
  } catch {
    if (current()) view.assetTimer = setTimeout(() => { void refreshAssetTicket(id); }, 30000);
  }
};
const exportSession = async (id, format = "") => {
  try {
    const blob = await fetchBlob(`/api/sessions/${id}/export${format ? `?format=${format}` : ""}`);
    saveBlob(blob, `freehand-${id}.${format || "html"}`);
  } catch (err) {
    notice(err.message);
  }
};
const downloadFile = async (sid, path, name) => {
  try {
    saveBlob(await fetchBlob(`/api/sessions/${sid}/download?path=${encodeURIComponent(path)}`), name);
  } catch (err) {
    notice(err.message);
  }
};
const fetchBlob = async (path) => {
  let response;
  try {
    response = await fetch(path, { headers: window.freehandAuthHeaders() });
  } catch {
    throw Object.assign(new Error(GONE), { code: "gone" });
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Object.assign(new Error(data.error || `The server answered ${response.status}.`), data,
                          { httpStatus: response.status });
  }
  return response.blob();
};
const saveURL = (url, name) => {
  const a = el("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
};
const saveBlob = (blob, name) => {
  const url = URL.createObjectURL(blob);
  saveURL(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
// Where the page is. A project is the place from the moment it is chosen, before its sessions and state have come
// (view.cwd follows when they do). A service that took seconds to answer left the page naming the project before,
// as if the click had not been taken.
const place = () => view.going ? view.going.cwd : view.cwd;
const locationBody = () => view.cwd === null ? { project: null } : { cwd: view.cwd };
const withCwd = (path) => view.cwd === undefined ? path
  : `${path}${path.includes("?") ? "&" : "?"}${view.cwd === null ? "no_project=1"
    : `cwd=${encodeURIComponent(view.cwd)}`}`;
const fetchConnectionModels = async (id) => {
  const saving = modelListSaves.get(id);
  if (saving) await saving;
  let response;
  try {
    response = await fetch(withCwd(`/api/models?connection=${encodeURIComponent(id)}`),
                           { headers: window.freehandAuthHeaders() });
  } catch {
    throw Object.assign(new Error(GONE), { code: "gone" });
  }
  return readResponse(response);
};

// ---- small things -------------------------------------------------------------------------------------------------
const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// A popover shares the browser's top layer with modal dialogs; z-index alone cannot put a notice above them.
const toastHost = $("toasts");
let toastObserver = null;
function placeToasts() {
  const host = toastHost;
  const parent = host.childElementCount
    ? [...document.querySelectorAll("dialog[open]")].at(-1) || document.body : document.body;
  const popover = typeof host.showPopover === "function";
  if (popover) host.setAttribute("popover", "manual");
  if (host.parentElement !== parent || !host.childElementCount) {
    if (popover && host.matches(":popover-open")) host.hidePopover();
    if (host.parentElement !== parent) parent.append(host);
  }
  // Keeping the host inside the active dialog also keeps Undo buttons out of the modal's inert subtree.
  if (popover && host.childElementCount && !host.matches(":popover-open")) host.showPopover();
  clearOfComposer(parent === document.body);
}

// Over the page itself a notice is centred on the conversation, not the window, and stands above the composer when
// that is at the foot: what the person is typing, and the keys under it, stay in sight. Over a dialog, the foot.
function clearOfComposer(page) {
  const host = toastHost, dock = $("dock").getBoundingClientRect(), field = $("composer").getBoundingClientRect();
  host.style.removeProperty("--toast-x");
  host.style.removeProperty("--toast-bottom");
  if (!page || !host.childElementCount || !dock.width) return;
  host.style.setProperty("--toast-x", `${Math.round(field.left + field.width / 2)}px`);
  const foot = host.getBoundingClientRect();
  if (dock.bottom <= foot.top - 8) return;            // the welcome page: the composer is mid-window, the foot free
  const latest = $("latest"), top = latest.hidden ? dock.top : latest.getBoundingClientRect().top;
  host.style.setProperty("--toast-bottom", `${Math.round(innerHeight - top + 10)}px`);
}

// *mark* "done": a finished session's notice, led by the same check as its notification
function toast(text, action = null, mark = null) {
  const host = toastHost, node = el("div", "toast");
  if (mark === "done") {
    const badge = el("span", "toast-mark");
    badge.setAttribute("aria-hidden", "true");
    badge.append(icon("check"));
    node.append(badge);
  }
  node.append(el("span", "toast-message", cap(text)));
  let timer;
  const pause = () => clearTimeout(timer);
  const leave = () => {
    if (!node.isConnected) return;
    node.classList.add("out");
    setTimeout(() => node.remove(), 200);
  };
  const arm = () => { pause(); timer = setTimeout(leave, action ? 6000 : 3000); };
  node.addEventListener("pointerenter", pause);
  node.addEventListener("pointerleave", arm);
  node.addEventListener("focusin", pause);
  node.addEventListener("focusout", (event) => { if (!node.contains(event.relatedTarget)) arm(); });
  if (action) {
    const button = el("button", "", action[0]);
    button.type = "button";
    button.addEventListener("click", () => { pause(); node.remove(); action[1](); });
    node.append(button);
  }
  if (!toastObserver) {
    toastObserver = new MutationObserver((records) => {
      if (records.some((r) => r.target === host || r.target instanceof HTMLDialogElement
        || [...r.addedNodes, ...r.removedNodes].some((n) => n instanceof HTMLDialogElement))) placeToasts();
    });
    toastObserver.observe(document.body, { childList: true, subtree: true, attributes: true,
      attributeFilter: ["open"] });
    // while a notice is up the composer grows as the person types, the window is resized, "Back to latest" comes
    new ResizeObserver(() => placeToasts()).observe($("dock"));
    new MutationObserver(() => placeToasts()).observe($("latest"), { attributes: true, attributeFilter: ["hidden"] });
    addEventListener("resize", () => placeToasts());
  }
  host.append(node);
  placeToasts();
  arm();
  return node;
}

// For a screen reader: said once, politely (the conversation itself is not a live region, or every word of a
// streaming reply would be read out as it comes).
function announce(text) {
  const box = $("announce");
  box.textContent = "";
  setTimeout(() => { box.textContent = text; }, 50);
}

function recordDiag(where, detail) {
  view.diag.push({ at: new Date().toISOString(), where, detail: String(detail || "").slice(0, 500) });
  if (view.diag.length > 30) view.diag.shift();
}

function notice(text, { copyDiag = false } = {}) {
  const box = $("notice");
  box.replaceChildren();
  if (!text) { box.hidden = true; return; }
  const mark = el("span", "mark");                     // drawn before the words; they stay the box's first child
  mark.setAttribute("aria-hidden", "true");
  mark.append(icon("alert"));
  box.append(el("span", "", text), mark);
  const close = el("button", "icon close");
  close.type = "button";
  close.setAttribute("aria-label", "Dismiss");
  close.append(icon("close"));
  close.addEventListener("click", () => { notice(""); input.focus(); });
  if (copyDiag && view.diag.length) {
    const btn = el("button", "btn", "Copy diagnostics");
    btn.type = "button";
    btn.addEventListener("click", () => {
      const payload = { version: view.overview?.version, platform: desktop?.platform || "web",
                        session: view.session, errors: view.diag };
      copy(JSON.stringify(payload, null, 2), "diagnostics copied");
    });
    box.append(btn);
  }
  box.append(close);
  box.hidden = false;
}

const guard = (fn, scoped = false) => async (...args) => {
  const load = sessionLoad;
  try {
    return await fn(...args);
  } catch (err) {
    recordDiag("ui", err?.stack || err?.message || err);
    if (!scoped || load === sessionLoad) {
      notice(err?.message || "Something went wrong.", { copyDiag: !(err && err.code) });
    }
    return undefined;
  }
};

window.addEventListener("error", (event) => {
  recordDiag("error", event.error?.stack || event.message);
  notice(`Unexpected interface error: ${event.message || "unknown"}`, { copyDiag: true });
});
// A site icon that does not load (offline, blocked, no icon) becomes the local globe, now and in later renders.
document.addEventListener("error", (event) => {
  const img = event.target;
  if (!(img instanceof HTMLImageElement) || !img.classList.contains("web-favicon")) return;
  faviconFailed.add(img.dataset.host);
  img.outerHTML = glyph("globe", "i web-icon");
}, true);
window.addEventListener("unhandledrejection", (event) => {
  const msg = event.reason?.message || String(event.reason || "unhandled promise rejection");
  recordDiag("rejection", event.reason?.stack || msg);
  notice(`Unexpected error: ${msg}`, { copyDiag: true });
});

async function copy(text, said = "copied", button = null) {
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      if (!button._copyOriginal) button._copyOriginal = [button.innerHTML, button.title,
                                                        button.getAttribute("aria-label")];
      clearTimeout(button._copyTimer);
      button.replaceChildren(icon("check"));
      button.classList.add("copied");
      if (button.matches(".web-copy")) {
        button.removeAttribute("title");
        button.setAttribute("aria-label", said);
        showLinkConfirmation(button, said);
      } else {
        button.title = "Copied";
        button.setAttribute("aria-label", "Copied");
      }
      button._copyTimer = setTimeout(() => {
        const [html, title, label] = button._copyOriginal;
        button.innerHTML = html;
        button.title = title;
        if (label === null) button.removeAttribute("aria-label"); else button.setAttribute("aria-label", label);
        button.classList.remove("copied");
        button._copyOriginal = null;
      }, 1600);
      announce(said);
    } else toast(said);
  } catch {
    toast("could not reach the clipboard");
  }
}

const tokens = (n) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n >= 1e5 ? 0 : 1)}K`
  : String(n || 0);
const short = (path) => path === null ? "No project" : view.overview && path.startsWith(view.overview.home)
  ? "~" + path.slice(view.overview.home.length) : path;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function duration(s) {
  s = Math.round(s);
  return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
    : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
}

const when = (ts) => {
  const s = Math.max(Date.now() / 1000 - ts, 0);
  return s < 60 ? "now" : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h`
    : s < 7 * 86400 ? `${Math.floor(s / 86400)}d`
      : new Date(ts * 1000).toLocaleDateString(freehandI18n.dateLocale(), { month: "short", day: "numeric" });
};
// Paths come from the server, not the browser's OS. A backslash in a POSIX filename is literal.
const windowsPath = (path) => /^(?:[a-z]:[\\/]|\\\\)/i.test(path);
const pathKey = (path) => windowsPath(path) ? path.replaceAll("\\", "/") : path;
const baseName = (path) => pathKey(path).split("/").filter(Boolean).pop() || "/";
function joinPath(root, relative) {
  if (!relative) return root;
  const sep = windowsPath(root) && root.includes("\\") ? "\\" : "/";
  return root + (root.endsWith(sep) ? "" : sep) + relative.replaceAll("/", sep);
}
// "none" is thinking off; a model that only turns thinking on or off is offered ["none", "high"]: off and on.
const effortName = (effort, offered) => (effort === "none" ? "Off"
  : effort === "high" && offered?.length === 2 && offered[0] === "none" ? "On"
  : ({ xhigh: "Extra high" })[effort] || cap(effort));
// The levels in order, as the server has them (session.fit_effort): the nearest offered one, a higher one on a tie,
// and thinking is never turned off in place of a level.
const LEVELS = ["none", "low", "medium", "high", "xhigh", "max"];
function fitEffort(effort, offered) {
  if (!offered?.length || offered.includes(effort)) return effort;
  const at = LEVELS.includes(effort) ? LEVELS.indexOf(effort) : LEVELS.indexOf("high");
  const choices = offered.filter((e) => e !== "none" && e !== "persistent");
  if (!choices.length) return offered.includes("none") ? "none" : effort;
  const far = (e) => Math.abs(LEVELS.indexOf(e) - at);
  return choices.reduce((best, e) => (far(e) < far(best) || (far(e) === far(best)
    && LEVELS.indexOf(e) > LEVELS.indexOf(best)) ? e : best));
}

function applyTheme(theme = "dark") {
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  syncTitleBar();
}

// The desktop app on Windows has no title bar: the window's three buttons are drawn over the page's top right
// corner, in the colour of the page's text.
function syncTitleBar() {
  if (desktop?.platform !== "win32" || !desktop.setTitleBar) return;
  desktop.setTitleBar(getComputedStyle(document.documentElement).getPropertyValue("--ink").trim());
}

// Menu rows: [label, action, cls, shortcut], "-" for a rule, a bare string for a heading.
function closeMenus() {
  document.querySelectorAll(".pop").forEach((p) => { if (p._cleanup) p._cleanup(); p.remove(); });
  document.querySelectorAll("[data-menu].open").forEach((b) => b.classList.remove("open"));
  view.menuFrom?.setAttribute("aria-expanded", "false");
  view.menuFrom = null;
}

function sameMenu(anchor) {
  return view.menuFrom === anchor
    || Boolean(anchor.dataset.menu && anchor.dataset.menu === view.menuFrom?.dataset.menu);
}

function toggleMenuClosed(anchor) {
  if (!document.querySelector(".pop") || !sameMenu(anchor)) return false;
  leaveMenu();
  return true;
}

// Esc out of a menu: back to the button that opened it (or the one drawn in its place since), else the input.
function leaveMenu() {
  const from = view.menuFrom;
  closeMenus();
  const again = from && !from.isConnected && from.dataset.menu
    ? document.querySelector(`[data-menu="${CSS.escape(from.dataset.menu)}"]`) : from;
  // a row's button shows only while the row is hovered or focused: shown for the focus to land, then kept by it
  if (again && again.isConnected) again.classList.add("open");
  if (again && again.isConnected && again.offsetParent !== null) again.focus(); else input.focus();
  if (again) again.classList.remove("open");
}

function watchMenu(pop, anchor) {
  const away = (event) => {
    const trigger = event.target.closest?.("[data-menu]");
    if (pop.contains(event.target) || anchor?.contains(event.target) || (trigger && sameMenu(trigger))) return;
    closeMenus();
  };
  const resized = () => {
    if (pop.contains(document.activeElement)) leaveMenu(); else closeMenus();
  };
  pop._cleanup = () => {
    document.removeEventListener("pointerdown", away, true);
    document.removeEventListener("focusin", away);
    removeEventListener("resize", resized);
  };
  document.addEventListener("pointerdown", away, true);
  document.addEventListener("focusin", away);
  addEventListener("resize", resized);
}

// A menu grows out of its control: from the side it opened on, at the control's middle.
function growFrom(pop, box, left, below) {
  const x = Math.min(Math.max(box.left + box.width / 2 - left, 0), pop.offsetWidth);
  pop.style.transformOrigin = `${Math.round(x)}px ${below ? "top" : "bottom"}`;
}

function popMenu(anchor, rows, cls = "", point = null) {
  if (!point && toggleMenuClosed(anchor)) return;
  closeMenus();
  view.menuFrom = anchor;
  anchor.setAttribute("aria-expanded", "true");
  if (anchor.dataset.menu) anchor.classList.add("open");      // its row's button stays in sight while it is open
  const pop = el("div", `pop ${cls}`.trim());
  for (const row of rows) {
    if (row === "-") { pop.append(el("hr")); continue; }
    if (typeof row === "string") { pop.append(el("div", "sub", row)); continue; }
    // a fifth value makes the row one of a choice: every menu marks the chosen one the same way, a tick at its end
    const [label, action, cls, shortcut, chosen] = row;
    const button = el("button", cls || "");
    button.append(label);
    if (shortcut) button.append(el("kbd", "", shortcut));
    if (typeof chosen === "boolean") {
      button.setAttribute("role", "menuitemradio");
      button.setAttribute("aria-checked", String(chosen));
      const tick = el("span", "menu-tick");
      if (chosen) tick.append(icon("check"));
      button.append(tick);
    }
    button.type = "button";
    button.addEventListener("click", () => {
      if (point) leaveMenu(); else closeMenus();
      action();
    });
    pop.append(button);
  }
  pop.tabIndex = -1;
  pop.setAttribute("role", "menu");
  pop.querySelectorAll("button:not([role])").forEach((b) => b.setAttribute("role", "menuitem"));
  let prefix = "", typedAt = 0;
  pop.addEventListener("keydown", (event) => {
    if (composing(event) || event.ctrlKey || event.metaKey || event.altKey) return;
    // Let the browser move from the trigger to its next/previous control after dismissing the menu.
    if (event.key === "Tab") { leaveMenu(); return; }
    const items = [...pop.querySelectorAll('button:not(:disabled)')];
    const at = items.indexOf(document.activeElement);
    if (event.key.length === 1 && event.key.trim()) {
      event.preventDefault();
      const letter = event.key.toLocaleLowerCase(), now = Date.now();
      prefix = now - typedAt < 700 ? prefix + letter : letter;
      typedAt = now;
      if ([...prefix].every((c) => c === letter)) prefix = letter;
      [...items.slice(at + 1), ...items.slice(0, at + 1)].find((b) =>
        (b.querySelector(".menu-label") || b).textContent.trim().toLocaleLowerCase().startsWith(prefix))?.focus();
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
        : (at + (event.key === "ArrowDown" ? 1 : items.length - 1)
           + (at < 0 && event.key === "ArrowUp" ? 1 : 0)) % items.length;
      items[next]?.focus();
    }
  });
  // A context menu must live inside its modal; the rest of the page is inert.
  const parent = point && anchor.closest("dialog");
  (parent || document.body).append(pop);
  setTimeout(() => { if (pop.isConnected) pop.focus({ preventScroll: true }); });
  watchMenu(pop, point ? null : anchor);
  if (point) {
    pop.style.left = `${Math.max(8, Math.min(point.clientX, innerWidth - pop.offsetWidth - 8))}px`;
    pop.style.top = `${Math.max(8, Math.min(point.clientY, innerHeight - pop.offsetHeight - 8))}px`;
    pop.style.transformOrigin = "top left";
    return pop;
  }
  const box = anchor.getBoundingClientRect();
  const left = Math.min(Math.max(box.right - pop.offsetWidth, 8), innerWidth - pop.offsetWidth - 8);
  const below = box.bottom + 6 + pop.offsetHeight < innerHeight;
  pop.style.left = `${left}px`;
  pop.style.top = `${below ? box.bottom + 6 : Math.max(box.top - pop.offsetHeight - 6, 8)}px`;
  growFrom(pop, box, left, below);
  return pop;
}

// ---- dialogs ------------------------------------------------------------------------------------------------------
const dialog = $("dialog");
let dialogResolve = null;
// A dismissal is a click on the backdrop, not a drag that happens to end there.
function dismissOnOutside(box, done) {
  let down = null;
  const outside = (event) => {
    if (!box.open || [...document.querySelectorAll("dialog[open]")].at(-1) !== box) return false;
    if (box.classList.contains("picture")) {
      return !event.target.closest("img,button,a,input,select,textarea,.picture-controls,.pop");
    }
    if (event.target !== box) return false;
    const r = box.getBoundingClientRect();
    return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
  };
  const start = (event) => {
    down = event.button === 0 && outside(event) ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  };
  const finish = (event) => {
    const dismiss = down && down.id === event.pointerId && outside(event)
      && Math.hypot(event.clientX - down.x, event.clientY - down.y) < 6;
    down = null;
    if (dismiss) { event.preventDefault(); event.stopPropagation(); done(null); }
  };
  const cancel = () => { down = null; };
  box.addEventListener("pointerdown", start);
  box.addEventListener("pointerup", finish);
  box.addEventListener("pointercancel", cancel);
  return () => {
    box.removeEventListener("pointerdown", start);
    box.removeEventListener("pointerup", finish);
    box.removeEventListener("pointercancel", cancel);
  };
}

function openDialog(build, cls = "") {
  if (document.querySelector(".pop")) leaveMenu();
  // Settings stays open under a question it asks (remove this? which name?): that one gets a dialog of its own,
  // on top, and the settings page is there as it was when it is answered.
  if (dialog.open && dialog.classList.contains("settings") && !cls.includes("settings")) {
    return stackedDialog(build, cls);
  }
  if (dialog.open) {                                  // never throw InvalidStateError on nested/repeated open
    const prev = dialogResolve;
    dialogResolve = null;
    dialog.close();
    if (prev) prev(null);
  }
  return new Promise((resolve) => {
    dialog.className = cls;
    dialog.onkeydown = null;
    dialog.removeAttribute("aria-label");
    dialog.removeAttribute("aria-labelledby");
    dialog.replaceChildren();
    let settled = false, cleanOutside = () => {};
    const done = (value) => {
      if (settled) return;
      settled = true;
      cleanOutside();
      dialog.removeEventListener("close", closed);
      if (dialogResolve === done) dialogResolve = null;
      document.querySelectorAll("dialog.stacked[open]").forEach(box => box.close());
      if (dialog.open) dialog.close();
      resolve(value);
      setTimeout(() => {                              // back to the message, unless what was chosen moved it
        if (!dialog.open && (!document.activeElement || document.activeElement === document.body)) input.focus();
      });
    };
    // Native menu commands and callers can close the element without using this dialog's buttons.
    const closed = () => { if (!dialog.open) done(null); };
    dialog.addEventListener("close", closed);
    dialogResolve = done;
    build(dialog, done);
    dialog.oncancel = cancelling(dialog, done);
    cleanOutside = dismissOnOutside(dialog, done);
    dialog.showModal();
    dialog.focus();                                   // not its first button: nothing is chosen until the person does
  });
}

function cancelling(box, done) {
  return (event) => {
    event.preventDefault();
    const field = document.activeElement;
    // a key half pasted into a field: Esc leaves the field, a second Esc the dialog
    if (field && box.contains(field) && field.tagName === "INPUT" && field.value
        && ["text", "password", "search", "email", "url", "tel", "number"].includes(field.type)) {
      field.blur(); return;
    }
    done(null);
  };
}

function stackedDialog(build, cls) {
  document.querySelector("dialog.stacked")?.close();
  const box = el("dialog", `${cls} stacked`.trim());
  box.tabIndex = -1;
  document.body.append(box);
  return new Promise((resolve) => {
    let settled = false, cleanOutside = () => {};
    const done = (value) => {
      if (settled) return;
      settled = true;
      cleanOutside();
      if (box.open) box.close();
      box.remove();
      resolve(value);
    };
    box.addEventListener("close", () => done(null));
    build(box, done);
    box.oncancel = cancelling(box, done);
    cleanOutside = dismissOnOutside(box, done);
    box.showModal();
    box.focus();
  });
}

function choose(title, text, options) {
  return openDialog((box, done) => {
    box.append(el("h2", "", title));
    if (text) box.append(typeof text === "string" ? el("p", "", text) : text);
    const list = el("div", "choices");
    for (const option of options) {
      const button = el("button", option.current ? "current" : "", option.label);
      button.type = "button";
      if (option.detail) button.append(el("small", "", option.detail));
      button.addEventListener("click", () => done(option.value));
      list.append(button);
    }
    box.append(list);
  });
}

function askText(title, text, value = "", { secret = false, action = "OK" } = {}) {
  return openDialog((box, done) => {
    const form = el("form");
    const input = el("input");
    input.type = secret ? "password" : "text";
    input.value = value;
    input.autocomplete = "off";
    input.spellcheck = false;
    const row = el("div", "row");
    const cancel = el("button", "btn", "Cancel"), ok = el("button", "btn ink", action);
    cancel.type = "button";
    cancel.addEventListener("click", () => done(null));
    row.append(cancel, ok);
    form.append(el("h2", "", title), el("p", "", text), input, row);
    form.addEventListener("submit", (event) => { event.preventDefault(); done(input.value.trim() || null); });
    box.append(form);
    setTimeout(() => input.select());
  });
}

function confirmDialog(title, text, action, { danger = false, extra = null } = {}) {
  return openDialog((box, done) => {
    box.append(el("h2", "", title), el("p", "", text));
    if (extra) box.append(extra);
    const row = el("div", "row");
    const cancel = el("button", "btn", "Cancel"), ok = el("button", danger ? "btn danger" : "btn ink", action);
    cancel.addEventListener("click", () => done(false));
    ok.addEventListener("click", () => done(true));
    row.append(cancel, ok);
    box.append(row);
  });
}

// ---- the conversation ---------------------------------------------------------------------------------------------
const log = $("log");
// Following the newest lines until the person scrolls up, by any amount; back at the bottom, following again.
const fromBottom = () => log.scrollHeight - log.scrollTop - log.clientHeight;
const nearBottom = () => view.stuck !== false;
const syncLatest = () => {
  const b = $("latest");
  if (b) {
    b.hidden = (nearBottom() && fromBottom() < 140) || !view.session;
    b.textContent = view.unseenContent ? "New content · Back to latest ↓" : "Back to latest ↓";
  }
};
let lastScrollTop = 0;                                // where the page last put it, or the person did
const toBottom = () => {
  if (view.replaying) return;                       // measuring every appended step forces layout of the growing log
  view.stuck = true;
  view.unseenContent = false;
  log.scrollTop = log.scrollHeight;
  lastScrollTop = log.scrollTop;
  syncLatest();
};
function followScroll() {
  if (log.scrollTop < lastScrollTop && log.scrollTop < 100) log.querySelector(".earlier")?.loadPage();
  if (log.scrollTop < lastScrollTop - 1) view.stuck = fromBottom() < 8;      // up: let go, unless at the bottom
  else if (fromBottom() < 24) { view.stuck = true; view.unseenContent = false; }
  lastScrollTop = log.scrollTop;
  syncLatest();
}

function add(node, where) {
  if (!node.dataset.seq) node.dataset.seq = String(view.seq = (view.seq || 0) + 1);   // the order things came in
  const stick = nearBottom();
  const parent = where || view.replayRoot || log;
  // while the model works its line stays last, at the foot of the turn: what comes in goes in above it
  const line = parent === log ? view.working || (log.lastElementChild?.matches(".turn.live") ? log.lastElementChild
    : null) : null;
  if (line && line !== node) log.insertBefore(node, line); else parent.appendChild(node);
  if (!view.replaying) {
    if (stick) toBottom(); else syncLatest();
  }
  return node;
}

// A first line as a title, as the server makes one (session.clip_title): ended at a word, with an ellipsis, instead
// of cut in the middle of one until the server's comes.
function clipTitle(text, limit = 80) {
  const line = String(text || "").trim().split("\n")[0];
  if (line.length <= limit) return line;
  const cut = line.slice(0, limit - 1), space = cut.lastIndexOf(" ");
  return (space > limit / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:!?-]+$/, "") + "…";
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// what just came in settles into place, once; history read back is simply there
function freshly(node) {
  node.classList.add("fresh");
  setTimeout(() => node.classList.remove("fresh"), 450);
}

function scheduleRender() {
  if (view.pendingRender) return;
  view.pendingRender = true;
  requestAnimationFrame(() => {
    view.pendingRender = false;
    const stick = nearBottom();
    if (stick) toBottom(); else syncLatest();
  });
}

// Smooth live bursts, but never make a person wait for text that was already there when they arrived.
const PACE = { min: 45, catchup: 1.5 };              // characters a second; seconds per burst
let pacer = 0, pacedAt = 0;

function paced(node, draw, end) {
  const p = { node, draw, end, raw: "", shown: 0, drawn: 0, due: 0, budget: 0, rate: 0, closed: false };
  view.paced.add(p);
  return p;
}

function feed(p, delta, buffered = false) {
  p.closed = false;
  view.paced.add(p);
  if (p.shown === p.raw.length) p.rate = 0;
  p.raw += delta;
  if (buffered || view.replaying || calm()) p.shown = p.raw.length;
  pace();
}

function finishPaced(p) {
  if (!view.paced.delete(p)) return;                 // the block may have finished before the turn
  p.shown = p.drawn = p.raw.length;
  p.end();
}

function closePaced(p) {
  p.closed = true;
  if (view.replaying || calm()) finishPaced(p);
  else pace();
}

function catchUpReplies() {
  // A tool or changes receipt may have closed a block that is still flowing, no longer in view.text.
  for (const p of view.paced) {
    if (!p.node.isConnected) view.paced.delete(p);
    else if (p.closed) finishPaced(p);
    else {                                          // show the backlog next frame, then pace new text
      p.shown = p.raw.length;
      p.due = 0;
    }
  }
}

function pace() {
  if (!pacer) pacer = requestAnimationFrame(paceFrame);
}

function paceFrame(now) {
  pacer = 0;
  const dt = pacedAt ? now - pacedAt : 1000 / 60;
  pacedAt = now;
  const stick = nearBottom();
  const picked = getSelection();
  let more = false;
  for (const p of [...view.paced]) {
    if (!p.node.isConnected) { view.paced.delete(p); continue; }
    const behind = p.raw.length - p.shown;
    if (!picked.isCollapsed && p.node.contains(picked.anchorNode)) {
      more ||= p.drawn < p.raw.length || p.closed;
      continue;
    }
    if (behind > 0 && (view.replaying || calm() || p.node.closest("details:not([open])"))) p.shown = p.raw.length;
    else if (behind > 0) {
      // Keep the burst's speed until caught up. Slowing as the gap shrinks leaves a long tail.
      p.rate = Math.max(p.rate, PACE.min, behind / PACE.catchup);
      p.budget += p.rate * dt / 1000;
      const step = Math.floor(p.budget);
      p.budget -= step;
      let next = Math.min(p.shown + step, p.raw.length);
      if (next < p.raw.length && /[\uD800-\uDBFF]/.test(p.raw[next - 1])) next += 1;   // not half a character
      p.shown = next;
    }
    if (p.shown >= p.raw.length && p.closed) {
      finishPaced(p);
      continue;
    }
    if (p.shown !== p.drawn && now >= p.due) {
      const began = performance.now();
      p.drawn = p.shown;
      p.draw(p.raw.slice(0, p.shown));
      // A draw goes over all of the text so far, so on a long reply or a slow machine it would fill every frame and
      // leave none for scrolling or typing: it waits three times as long as it took, a quarter of the time at most.
      const ended = performance.now();
      p.due = ended + 3 * (ended - began);
    }
    more ||= p.shown < p.raw.length || p.shown !== p.drawn;
  }
  if (stick) toBottom(); else syncLatest();
  if (more) pace(); else pacedAt = 0;
}

function closeBlocks() {
  if (view.text) {
    view.text.node.dataset.raw = view.text.raw;       // its copy button has it all while the rest flows in
    closePaced(view.text);
  }
  view.text = null;
}

// Group related commands for the work thread, without another disclosure row between the turn and its steps.
function group() {
  if (!view.group) {
    const box = el("details", "work live");
    box.open = true;
    box.append(el("summary"));
    view.group = add(box);
  }
  return view.group;
}

function endGroup() {
  const box = view.group;
  view.group = null;
  if (!box) return;
  box.classList.remove("live");
  const plain = !box.classList.contains("cmds") || box.classList.contains("mine");
  box.classList.toggle("plain", plain);
  if (plain) box.open = true;                         // else it stays as the person left it
}

function step(kind, cls) {
  const box = el("details", `step ${cls || ""}`);
  box.dataset.kind = kind;
  return add(box, group());
}

function toolDescription(args) {
  return typeof args?.description === "string" ? args.description.replace(/\s+/g, " ").trim().slice(0, 120) : "";
}

function waitingForAnswer() {
  return Boolean(view.state?.questions?.some((q) => q.wait));
}

// Tool descriptions are the model's words, not interface labels. Only a running step owns the line.
function liveIsModelText() {
  return Boolean(!view.state?.stopping && !waitingForAnswer() && toolDescription(view.tool?.args));
}

function liveLabel() {
  if (view.state?.stopping) return "Stopping…";
  if (waitingForAnswer()) return "Waiting for your answer";
  if (view.tool) return toolDescription(view.tool.args) || "Working";
  return view.phase;
}

function addTool(name, args) {
  const box = step("tool", "running");
  const run = box.parentNode;
  if (!run.classList.contains("cmds")) {
    run.classList.add("cmds");
    run.open = true;
  }
  const summary = el("summary");
  const description = name === "bash" ? toolDescription(args) : "";
  const asked = name === "request_user_input";
  // Waiting by ID carries no new questions. Use the original titles here and in a later skip.
  if (asked && args?.request_id && view.asks.has(args.request_id)) {
    args = { ...args, questions: view.asks.get(args.request_id).map((title) => ({ title })) };
  }
  const cmd = el("span", description || asked ? "cmd description" : "cmd");
  if (description) cmd.textContent = description;
  else if (name === "bash") cmd.append(icon("prompt"), String(args.command ?? ""));
  else if (asked) {
    // The questions are sentences, not a command: the line says how many, and they are listed below it.
    const count = Array.isArray(args?.questions) ? args.questions.length : 0;
    cmd.textContent = count > 1 ? `Asked ${count} questions` : "Asked 1 question";
  } else cmd.textContent = `${name} ${JSON.stringify(args)}`;
  const status = el("span", "status", asked ? "Waiting" : "running");
  summary.append(cmd, status);
  box.append(summary);
  if (asked) {
    // Until the person answers, the step lists what was asked. Their answer is not drawn here: see settleAsked.
    box.classList.add("asked");
    const list = el("div", "asked-list");
    for (const q of Array.isArray(args?.questions) ? args.questions : []) {
      list.append(el("div", "asked-question raw", String(q?.title ?? "")));
    }
    box.append(list);
  }
  if (description) {
    box.dataset.description = description;
    summary.title = description;
    // Keep the executed source separate from its human-facing title, never replace or abbreviate it.
    const source = el("pre", "raw-command", String(args.command ?? ""));
    source.tabIndex = 0;
    source.setAttribute("aria-label", "Bash command");
    box.append(source);
  }
  const output = el("pre", "tool-output");
  output.tabIndex = 0;
  output.setAttribute("aria-label", "Command output");
  box.append(output);
  box.open = !description && !asked;       // the questions wait above the composer, not in this line
  const tool = { box, output, status, args, asked, command: String(args.command ?? name), started: Date.now(),
    at: view.clock, live: "" };
  return tool;
}

function endTool(tool, data) {
  tool.box.classList.remove("running");
  const stopped = data.status === "stopped";
  tool.box.classList.toggle("stopped", stopped);
  tool.box.classList.toggle("failed", data.ok === false && !stopped);
  if (tool.asked) {
    // Answers and a skip have become the person's reply by now. What ends here is a question sent on without
    // waiting ("Asked" would repeat the line's own words), one that was stopped or refused, and one from a service
    // older than answers as pairs, which sends them as text.
    const sentOn = data.status === "Asked";
    tool.status.textContent = sentOn ? "" : data.status || "";
    tool.output.textContent = sentOn ? "" : data.output || "";
    tool.box.open = data.ok === false;
    return;
  }
  tool.status.textContent = data.status || "";
  tool.output.textContent = data.output || (data.done === false ? "" : "(no output)");
  tool.box.open = data.ok === false;
}

// What the person answered is theirs to read back, not a step of the model's work: one bubble on their side, as
// they answered in one go, with each question in small print over what they said to it.
function replyBubble(pairs, skipped) {
  const bubble = el("div", "text asked-reply" + (skipped ? " skipped" : ""));
  for (const pair of pairs) {
    const item = el("div", "asked-pair");
    // Two lines of a long question are enough to say which one this is; the rest is a click away.
    const q = el("div", "asked-question", pair.question);
    q.title = pair.question;
    q.addEventListener("click", () => q.classList.toggle("full"));
    item.append(q);
    if (pair.answer) item.append(el("div", "asked-answer", pair.answer));
    bubble.append(item);
  }
  if (skipped) bubble.append(el("div", "asked-skipped", "Skipped"));
  return bubble;
}

// The questions of a finished request_user_input with what came back, or null while there is nothing from the
// person to show (still waiting, sent on without waiting, stopped).
function askedReply(tool, data) {
  const answers = Array.isArray(data.answers) ? data.answers.filter((a) => a && a.answer) : [];
  const skipped = data.status === "Skipped";
  if (!tool.asked || !answers.length && !skipped) return null;
  const questions = Array.isArray(tool.args?.questions) ? tool.args.questions : [];
  return { skipped, pairs: skipped ? questions.map((q) => ({ question: String(q?.title ?? ""), answer: "" }))
    : answers.map((a) => ({ question: String(a.question ?? ""), answer: String(a.answer) })) };
}

// The answer stays in sight like a message sent while the model worked, with the work folded in a stretch on
// each side of it. The stretch before it ends when the question was asked: waiting for the person is not work.
function settleAsked(tool, reply, askedAt) {
  const asked = askedAt || tool.at;
  const run = tool.box.parentNode;
  tool.box.remove();
  if (run?.matches(".work") && !run.querySelector(".step")) {
    if (view.group === run) view.group = null;
    run.remove();
  }
  closeBlocks();
  endGroup();
  foldPart(asked);
  const mine = el("div", "you reply");
  mine.append(replyBubble(reply.pairs, reply.skipped));
  add(mine);
  mine.dataset.at = view.clock;
  mine.dataset.asked = asked;
  if (!view.replaying) {
    mine.classList.add("fresh");
    setTimeout(() => mine.classList.remove("fresh"), 400);
  }
}

// A question that did not wait is answered later in a message the app writes for the model ("Reply to <id>:", then
// each question over its answer). The model reads it as written; the person sees their answers.
function lateReply(text) {
  const found = /^Reply to ([0-9a-f]{12}):\n([\s\S]+)$/.exec(String(text || ""));
  if (!found) return null;
  const titles = view.asks.get(found[1]) || [], body = found[2];
  if (body === "Skipped.") return { pairs: titles.map((question) => ({ question, answer: "" })), skipped: true };
  // The questions say where each answer starts and ends, so a question or an answer of several lines stays whole.
  const known = [];
  let rest = body;
  for (let i = 0; i < titles.length; i++) {
    const from = titles[i].length + 1;
    const end = i + 1 < titles.length ? rest.indexOf("\n" + titles[i + 1] + "\n", from) : rest.length;
    if (!rest.startsWith(titles[i] + "\n") || end <= from) break;
    known.push({ question: titles[i], answer: rest.slice(from, end) });
    rest = rest.slice(end + 1);
  }
  if (titles.length && known.length === titles.length) return { pairs: known, skipped: false };
  // The step that asked is not on the page (an old or cut-down conversation): a line each is the best reading.
  const lines = body.split("\n");
  if (lines.length % 2) return null;
  const pairs = [];
  for (let i = 0; i < lines.length; i += 2) pairs.push({ question: lines[i], answer: lines[i + 1] });
  return { pairs, skipped: false };
}

// A request that went on without waiting: what it asked, kept under its id for the reply that names it.
function noteAsked(tool, data) {
  const questions = Array.isArray(tool.args?.questions) ? tool.args.questions : [];
  if (data.request && questions.length) view.asks.set(data.request, questions.map((q) => String(q?.title ?? "")));
}

// A turn that is over keeps its answer in sight. Its commands and context edits fold into one line above the
// answer, which opens on a click. A message the person sent while
// the model worked stays in sight too, so the turn folds in a stretch on each side of it.
const WORK = ".work.cmds:not(.mine), .ctx.own, .ctx.live, .note.viewed, .note.logline";

// *live*: the turn is still going. Its work (commands, context edits) folds into the Working line as it
// comes; what the model says on the way stays in sight above that line, and what it writes after its last command
// below it (it may be the answer). Once the turn is over, everything before the answer folds, in the order it came.
// Notes and questions for the person stay out of the fold.
const seqOf = (n) => Number(n.dataset.seq || Number.MAX_SAFE_INTEGER);

function workBody() {
  const body = el("div", "body");
  body.tabIndex = 0;
  body.setAttribute("role", "region");
  body.setAttribute("aria-label", "Work details");
  return body;
}

function foldRun(nodes, took, live = false) {
  let box = nodes.find((n) => n.matches(".turn.live, .turn.part")) || null;
  const all = [...(box ? box.lastChild.children : []), ...nodes.filter((n) => n !== box)]
    .sort((a, b) => seqOf(a) - seqOf(b));
  const lastOf = (selector) => all.reduce((at, node, i) => (node.matches(selector) ? i : at), -1);
  const work = lastOf(WORK);
  const answer = lastOf(".say:not(.think)");
  const inside = live ? all.filter((n) => n.matches(WORK) || n.parentNode === box?.lastChild)
    : work < 0 ? [] : all.slice(0, answer > work ? answer : work + 1)
      .filter((n) => !n.matches(".note:not(.viewed):not(.logline)"));
  if (!live && !inside.length) { box?.remove(); return; }   // a reply and nothing else
  if (!box) {
    box = el("details", "turn");
    box.append(el("summary"), workBody());
  }
  // While the model works, its line stays at the foot of the turn, and what the model says goes in above it as it
  // comes (add). The line used to move below each thing said once a command followed it: a sentence came in under
  // the live status and a moment later jumped above it. Once the turn is over the line heads it, over its answer.
  const first = nodes.find((n) => n !== box);
  if (live) { if (!box.isConnected || box.nextElementSibling) log.append(box); }
  else if (first && first !== box) first.before(box);
  if (inside.some((node, i) => box.lastChild.children[i] !== node)) box.lastChild.append(...inside);
  // The turn is the only group disclosure; its steps remain individually inspectable.
  for (const run of box.lastChild.children) if (run.matches(".work.cmds")) run.open = true;
  box.classList.toggle("live", live);
  box.classList.remove("part");
  const head = box.firstChild;
  const label = el("span", live ? "shimmer" : "", live ? liveLabel()
    : took >= 1 ? `Worked for ${duration(took)}` : "Worked");
  if (live) {
    label.dataset.label = liveLabel();
    label.classList.toggle("model-status", liveIsModelText());
  }
  head.replaceChildren(label);
  // cut short when it is long: the whole sentence stays within reach (on the line, which outlives each redraw)
  head.title = live && liveIsModelText() ? liveLabel() : "";
  const failed = box.querySelectorAll('[data-kind="tool"].failed').length;
  const stopped = box.querySelectorAll('[data-kind="tool"].stopped').length;
  // Failed checks are steps along the way: keep the aggregate quiet until the turn is over.
  if (failed && !live) head.append(el("span", "n", `${failed} failed`));
  if (stopped) head.append(el("span", "n", `${stopped} stopped`));
  if (live) head.append(el("span", "took", view.turnStart ? duration((Date.now() - view.turnStart) / 1000) : ""));
  return box;
}

// While the model works: the stretch since the person's latest message folds as it grows.
function foldLive() {
  if (view.replaying) return;
  const nodes = [];
  for (let n = log.lastElementChild; n && !n.matches(".you"); n = n.previousElementSibling) {
    if (n.matches(".turn:not(.live)")) return;
    if (n !== view.working) nodes.unshift(n);
  }
  const stick = nearBottom();
  foldRun(nodes, 0, true);
  if (stick) toBottom();
}

// A manual retry continues the same turn without another user message. Restore the folds that turn_end
// closed, keeping the stretches before a follow-up or an answer to a question in the past.
function resumeTurn() {
  const root = view.replayRoot || log;
  root.querySelector(".receipt .again")?.closest(".receipt").remove();
  let latest = true;
  for (let n = root.lastElementChild; n; n = n.previousElementSibling) {
    if (n.matches(".turn")) n.classList.add(latest ? "live" : "part");
    if (!n.matches(".you")) continue;
    if (!n.matches(".queued") && !n.dataset.asked) break;
    latest = false;
  }
  view.phase = "Retrying…";
  if (view.replaying) return;
  if (view.state && !view.state.busy) setState({ ...view.state, busy: true, stopping: false });
  foldLive();
  announce(freehandI18n.translate("Retrying…"));
}

// A message sent while the model worked comes in: the stretch before it is over, though the turn is not (part). It
// folds above the message as it will once the turn is over: what the model said on the way and its commands, in order.
function foldPart(end = view.clock) {
  const nodes = [];
  let n = (view.replayRoot || log).lastElementChild;
  for (; n && !n.matches(".you"); n = n.previousElementSibling) {
    if (n.matches(".turn:not(.live)")) return;
    if (n !== view.working) nodes.unshift(n);
  }
  foldRun(nodes, n ? (end - Number(n.dataset.at)) / 1000 : 0)?.classList.add("part");
}

// The line a turn's work folds into, there from the moment the model starts: it says the model is working and for
// how long, so nothing else needs to.
function ensureLive() {
  if (view.replaying) return;
  for (let n = log.lastElementChild; n && !n.matches(".you"); n = n.previousElementSibling) {
    if (n.matches(".turn")) return;                   // there already, or the turn is over
  }
  const box = el("details", "turn live");
  box.append(el("summary"), workBody());
  log.appendChild(box);
  foldRun([box], 0, true);
}

// Keep diagnostics outside the folded work so an outage never looks like silent thinking.
// A retried request that answers and fails again at once (a stream that opens, then reports the provider is
// overloaded) used to take the box away and bring a new one back each time, too briefly to read. The box now
// stays where it is until what the model says arrives, the turn ends, or this long passes without another failure.
const RETRY_SETTLE_MS = 2000;

function drawRetry() {
  clearTimeout(view.retryTimer);
  let box = log.querySelector(".retry-status");
  if (!view.retry) { box?.remove(); return; }
  const r = view.retry;
  // rounded, not rounded up: a wait of a fraction of a second is "now", not "in 1s"
  const left = Math.max(0, Math.round((r.until - Date.now()) / 1000));
  const label = r.waiting_for_network ? "Waiting for network" : r.layer === "request" ? "Retrying request"
    : r.layer === "empty" ? "Retrying empty reply" : "Reconnecting";
  const count = r.max_retries == null ? "" : ` ${r.attempt}/${r.max_retries}`;
  if (!box) {
    box = el("div", "retry-status");
    const title = el("div", "retry-title");
    const label = el("span", "retry-label");
    label.setAttribute("role", "status");
    const mark = el("span", "mark");
    mark.append(icon("alert"));
    title.append(mark, label, el("span", "retry-count"), el("span", "retry-countdown"));
    const stopButton = el("button", "link", "Stop");
    stopButton.type = "button";
    stopButton.addEventListener("click", () => stop());
    title.append(stopButton);
    box.append(title, el("div", "diagnostic"));
    add(box);
  }
  // Written only when it changes: the same words again would be announced again and would drop a selection.
  // What was written is remembered, since the text in the page may be its translation.
  const write = (cls, text) => {
    const node = box.querySelector(cls);
    if (node._written !== text) { node._written = text; node.textContent = text; }
  };
  const reason = r.status ? `HTTP ${r.status}` : r.reason || "";
  write(".retry-label", label);
  write(".retry-count", count);
  write(".retry-countdown", left ? `Retrying in ${left}s` : "Retrying now");
  write(".diagnostic", reason + (r.detail && r.detail !== reason ? `: ${r.detail}` : ""));
  if (left) view.retryTimer = setTimeout(() => { if (view.retry === r) drawRetry(); }, 1000);
}

function clearRetry() {
  clearTimeout(view.retrySettle);
  view.retry = null;
  drawRetry();
}

// The retried request has answered, with nothing said yet: keep the box, in case it fails the same way at once.
function settleRetry() {
  const r = view.retry;
  clearTimeout(view.retrySettle);
  view.retrySettle = setTimeout(() => { if (view.retry === r) clearRetry(); }, RETRY_SETTLE_MS);
}

function rollbackCall() {
  // Nodes may already be closed and moved into a folded turn; retain their identities until the call succeeds.
  for (const node of view.callNodes || []) { clearTimeout(node._renderTimer); node.remove(); }
  view.callNodes = new Set();
  if (view.text) view.text.node.remove();
  view.text = null;
}

function retryState(ev) {
  clearTimeout(view.retrySettle);
  view.retry = { ...ev, attempt: ev.attempt || 1,
    until: ev.retry_at ? ev.retry_at * 1000 : Date.now() + (ev.wait_s || 0) * 1000 };
  ensureLive();
  drawRetry();
}

function transportNotice(ev) {
  if (!log.querySelector(".transport-warning")) {
    const note = el("div", "note transport-warning");
    note.append(el("span", "", ev.message), el("div", "diagnostic", ev.detail || ""));
    add(note);
  }
}



// A turn that ends settles instead of jumping: what the model said on the way folds into the turn's line, and what
// stays in sight (the answer, a note under it) glides up to where it now is. Positions are taken before the change
// and after it, and each is moved from the old to the new (the FLIP way).
function settle(change) {
  if (view.replaying || document.hidden || calm()) {
    change();
    return;
  }
  const kept = [...log.children].slice(-12).filter((n) => !n.matches(".you"));
  const before = new Map(kept.map((n) => [n, n.getBoundingClientRect().top]));
  change();
  for (const [node, top] of before) {
    if (node.parentNode !== log) continue;            // folded away into the turn's line
    const dy = top - node.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) continue;
    // the turn's line goes from the foot of the turn to its head: it fades in there, instead of sliding up past the
    // answer; what stays in sight moves to its place
    if (node.matches(".turn")) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
    else node.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }],
                      { duration: 340, easing: "cubic-bezier(.2, .8, .2, 1)" });
  }
}

// *end*: when the turn's last event happened.
function foldTurn(end = view.clock) {
  const root = view.replayRoot || log;
  const stick = nearBottom();
  let anchor, top;
  const finished = end;
  let nodes = [];
  let last = null;                                    // the nodes after the turn's last message from the person
  let start = null;                                   // the message that started the turn
  for (let n = root.lastElementChild; n && !n.matches(".turn:not(.live, .part)"); n = n.previousElementSibling) {
    if (n === view.working) continue;
    if (!n.matches(".you")) { nodes.unshift(n); continue; }
    // The trailing Working line moves or disappears. Anchor only a visible answer that survives the fold.
    if (!last && !stick && !view.replaying) {
      const reply = [...nodes].reverse().find((x) => x.matches(".say:not(.think)"));
      if (reply) {
        const rect = reply.getBoundingClientRect(), viewport = log.getBoundingClientRect();
        if (rect.bottom > viewport.top && rect.top < viewport.bottom) { anchor = reply; top = rect.top; }
      }
    }
    last = last || nodes;
    foldRun(nodes, (end - Number(n.dataset.at)) / 1000);
    if (!n.matches(".queued") && !n.dataset.asked) { start = n; break; }
    end = Number(n.dataset.asked || n.dataset.at);    // a question's stretch ends when it was asked
    nodes = [];
  }
  // the turn's answer is what it said last, if nothing came after it (not folded away with the work)
  const answer = start && last && [...last].reverse()
    .find((x) => x.parentNode === root && x.matches(".say:not(.think)"));
  if (answer && !answer.querySelector(".foot")) {
    answerFoot(answer, Number(start.dataset.n), finished);
    // what the turn changed is part of its answer: above the answer's copy and time, not under them
    const changed = answer.nextElementSibling;
    if (changed?.matches(".note") && changed.querySelector(":scope > .chip.files")) {
      changed.classList.add("changed");
      answer.querySelector(":scope > .foot").before(changed);
    }
  }
  if (stick) toBottom();                              // else what the person is reading stays where it is
  else if (anchor && anchor.parentNode === root) log.scrollTop += anchor.getBoundingClientRect().top - top;
}

function setWorking(on) {
  if (on) view.turnStart = view.turnStart || Date.now();
  else view.turnStart = 0;
  tick();
}

function tick() {
  const titles = log.querySelectorAll(".turn.live > summary > .shimmer");
  const title = titles[titles.length - 1];
  if (title && (title.dataset.label !== liveLabel() ||
      title.classList.contains("model-status") !== liveIsModelText())) {
    title.dataset.label = liveLabel();
    title.classList.toggle("model-status", liveIsModelText());
    title.textContent = liveLabel();
    title.parentNode.title = liveIsModelText() ? liveLabel() : "";
  }
  const boxes = log.querySelectorAll(".turn.live > summary > .took");
  const took = boxes[boxes.length - 1];
  if (took && view.turnStart) took.textContent = duration((Date.now() - view.turnStart) / 1000);
  // a question is not running: it waits, however long the person takes
  if (view.tool && !view.tool.asked) {
    view.tool.status.textContent = `running · ${duration((Date.now() - view.tool.started) / 1000)}`;
  }
}
setInterval(tick, 1000);
const working = (phase) => { view.phase = phase; tick(); };

const ENDINGS = {
  interrupted: "Stopped",
  stopped_refusal: "The provider's safety classifier stopped this response; nothing from it was kept.",
  context_full: "The conversation no longer fits the model's context window.",
  stopped_usage_limit: "Usage limit reached.",
  stopped_max_turns: "Stopped at the limit of model calls for one turn.",
  stopped_max_cost: "Stopped at this session's cost limit.",
};

function filesChip(ev) {
  const added = ev.files.reduce((n, f) => n + (f.added || 0), 0);
  const deleted = ev.files.reduce((n, f) => n + (f.deleted || 0), 0);
  const chip = el("button", "chip files");
  chip.type = "button";
  chip.append(icon("pencil"), el("span", "", plural(ev.files.length, "file") + " changed"),
              el("span", "plus", `+${added}`), el("span", "minus", `−${deleted}`));
  chip.addEventListener("click", () => showChanges(ev.commit, ev.to));
  return chip;
}

// Recognize the standalone references already stored in conversations, so old messages and other windows
// render identically without changing the model transcript. Prose, commands and code blocks stay verbatim.
function messageFile(token) {
  let path = token;
  if (token.startsWith('"')) {
    try { path = JSON.parse(token); } catch { return null; }
  } else if (/[\s"'`|<>;$]/.test(token)) return null;
  if (typeof path !== "string" || /[\x00-\x1f\x7f]/.test(path)
    || !/^(?:\/(?!\/)|[a-z]:[\\/]|\\\\[^\\]+\\[^\\]+\\)/i.test(path)) return null;
  const name = path.startsWith("/") ? path.split("/").pop() : path.split(/[\\/]/).pop();
  if (!name || !/\.[a-z0-9]{1,12}$/i.test(name)) return null;
  return { name, path };
}
function splitMessageFiles(text) {
  const chunks = String(text || "").split(/(\r?\n[ \t]*\r?\n)/), files = [];
  let fence = null;
  for (let i = 0; i < chunks.length; i += 2) {
    const block = chunks[i], inCode = Boolean(fence);
    for (const line of block.split(/\r?\n/)) {
      const m = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if (!m) continue;
      if (!fence) fence = m[1];
      else if (m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) fence = null;
    }
    if (inCode || fence || /^(?: {4}|\t)/m.test(block)) continue;
    const source = block.trim(), tokens = [];
    // Sticky matching requires whitespace between complete tokens, without touching spaces inside JSON quotes.
    const token = /(?:"(?:[^"\\]|\\.)*"|[^\s"]+)(?:\s+|$)/gy;
    let match, end = 0;
    while ((match = token.exec(source))) { tokens.push(match[0].trim()); end = token.lastIndex; }
    if (!tokens.length || end !== source.length) continue;
    const refs = tokens.map(messageFile);
    if (refs.some((f) => !f)) continue;
    files.push(...refs);
    chunks[i] = "";
    if (i) chunks[i - 1] = "";
    else if (i + 1 < chunks.length) chunks[i + 1] = "";
  }
  return { text: files.length ? chunks.join("").trim() : String(text || ""), files };
}
function sentFileList(files, remove) {
  const list = el("div", "sent-files");
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Attached files");
  for (const [i, file] of files.entries()) {
    const pill = el(remove ? "span" : "button", "sent-file");
    if (!remove) { pill.type = "button"; pill.dataset.file = file.path; }
    pill.title = file.path;
    const type = el("span", "sent-file-type");
    type.innerHTML = fileIcon(file.name);
    pill.append(type, el("span", "sent-file-name file-name", file.name));
    if (remove) {
      const button = el("button", "icon sent-file-remove");
      button.type = "button";
      button.title = "Remove";
      button.setAttribute("aria-label", `Remove ${file.name}`);
      button.append(icon("close"));
      button.addEventListener("click", () => remove(i));
      pill.append(button);
    }
    list.append(pill);
  }
  return list;
}
// The server supplies this text for the model when only images were sent.
const IMAGE_ONLY_TEXT = "(see the image)";
function userNode(ev) {
  const node = el("div", "you" + (ev.queued ? " queued" : ""));
  if (ev.queued) node.append(el("span", "tag", "Sent while the model worked"));
  const message = splitMessageFiles(ev.text);
  const hasImages = ev.pics?.length || ev.pictures?.length || ev.images;
  if (message.files.length || hasImages) node.classList.add("has-attachments");
  if (ev.pics && ev.pics.length) {
    const pics = el("div", "pics");
    for (const url of ev.pics) { const img = el("img"); img.src = url; img.alt = "attached image"; pics.append(img); }
    pics.addEventListener("click", viewPicture);
    node.append(pics);
  } else if (ev.pictures && ev.pictures.length && view.session) {
    const pics = el("div", "pics");
    for (const name of ev.pictures) {
      const img = el("img");
      img.src = authURL(`/api/sessions/${view.session}/images/${name}`);
      img.alt = "attached image";
      img.loading = "lazy";
      pics.append(img);
    }
    pics.addEventListener("click", viewPicture);
    node.append(pics);
  } else if (ev.images) {
    node.append(el("span", "tag", cap(plural(ev.images, "image")) + " attached"));
  }
  if (message.files.length) node.append(sentFileList(message.files));
  if (message.text && !(hasImages && ev.text === IMAGE_ONLY_TEXT)) {
    const late = lateReply(message.text);
    if (late) node.classList.add("reply");
    node.append(late ? replyBubble(late.pairs, late.skipped) : el("span", "text", message.text));
  }
  // under the message, when the pointer is over it: copy it, or rewind to before it
  const actions = el("div", "acts");
  const action = (name, title, act, cls = "") => {
    const b = el("button", "act " + cls);
    b.type = "button";
    b.title = title;
    b.setAttribute("aria-label", title);
    b.append(icon(name));
    b.addEventListener("click", act);
    actions.append(b);
  };
  action("copy", "Copy", (e) => copy(ev.text, "message copied", e.currentTarget));
  if (ev.n !== undefined) {
    node.dataset.n = ev.n;
    action("rewind", "Go back to before this message", () => rewind(ev.n, ev.text), "back");
  }
  node.append(actions);
  return node;
}

// Keep the session with the click: opening a menu or waiting for the OS must not follow a later session switch.
async function fileAction(sid, path, action) {
  try {
    await api(`/api/sessions/${sid}/file-action`, { path, action,
      ...(action === "editor" ? { editor: recall("freehand.editor", "code") } : {}) });
  }
  catch (err) { toast(err.message); }
}

async function fileMenu(anchor, sid, path, extra = []) {
  let info;
  try {
    info = await api(`/api/sessions/${sid}/file-info?path=${encodeURIComponent(path)}`);
  } catch (err) {
    if (!err.location) return toast(err.message);
    info = { ...err.location, locationOnly: true };
  }
  if (view.session !== sid || !anchor.isConnected) return;
  const reveal = [info.reveal_label, () => fileAction(sid, path, "reveal")];
  const copyPath = ["Copy path", () => copy(info.path, "file path copied")];
  popMenu(anchor, info.locationOnly ? [info.name, reveal, copyPath] : [
    info.name,
    [isImagePath(info.name) || anchor.matches("img.md-img") ? "Preview image" : "Preview in sidebar", () => {
      if (anchor.matches("img.md-img")) viewPicture({ target: anchor });
      else previewFile(sid, path);
    }],
    ...(info.can_browse ? [["Open in browser", () => fileAction(sid, path, "browser")]] : []),
    ...(info.can_edit ? [["Open in editor", () => fileAction(sid, path, "editor")]] : []),
    ...(info.can_open ? [["Open with default app", () => fileAction(sid, path, "open")]] : []),
    ...(info.can_preview ? [["Open in Preview", () => fileAction(sid, path, "preview")]] : []),
    reveal,
    ...extra,
    "-",
    ["Download", () => { void downloadFile(sid, path, info.name); }],
    copyPath,
  ]);
}

function fileClick(event) {
  const target = event.target.closest("[data-file], img.md-img[role=button]");
  if (!target) return;
  event.preventDefault();
  if (!view.session) { toast("Open a session to use this file."); return; }
  const sid = view.session, path = target.dataset.file || target.dataset.path;
  if (event.type === "contextmenu" || target.classList.contains("file-more")) void fileMenu(target, sid, path);
  else if (target.matches("img.md-img")) viewPicture({ target });
  else previewFile(sid, path);
}

// Every image entry point shares the same fitted, zoomable viewer; documents keep their side-panel tabs.
const isImagePath = (path) => /\.(png|jpe?g|gif|webp)$/i.test(path);
// Pictures shown together are stepped through together: one message's attachments, the composer's, one reply's.
const PICTURES = ".pics > img, .image-preview > img, img.md-img[src]";
function viewPicture(event) {
  const source = event.target.closest(".image-preview")?.querySelector("img")
    || (event.target.tagName === "IMG" ? event.target : null);
  if (!source) return;
  let shown = [...(source.closest(".pics, #thumbs, .say")?.querySelectorAll(PICTURES) || [])];
  if (!shown.includes(source)) shown = [source];
  showPictures(shown.map((img) => ({ url: img.currentSrc || img.src, title: img.alt, path: img.dataset.path })),
               shown.indexOf(source));
}

async function copyPicture(img) {
  try {
    // Use the decoded image, not its scaled or cropped viewport. ClipboardItem accepts PNG across browsers.
    const canvas = el("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d").drawImage(img, 0, 0);
    const png = new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    toast("Image copied");
  } catch { toast("Could not reach the clipboard"); }
}

async function savePicture({ url, title, path }) {
  const name = path ? path.split(/[\\/]/).pop() : title;
  const filename = isImagePath(name) ? name : "image";
  // Attachments already have a download URL. Keep session tickets out of the download history.
  if (/^(blob|data):/.test(url)) { saveURL(url, filename); return; }
  try { saveBlob(await fetchBlob(url), filename); }
  catch { toast("Could not save this image."); }
}

const showPicture = (url, title, path) => showPictures([{ url, title, path }], 0);
function showPictures(pictures, at) {
  let cleanup = () => {};
  const sid = view.session;
  return openDialog((box, done) => {
    box.setAttribute("aria-label", "Image preview");
    const header = el("div", "picture-header");
    const heading = el("div", "picture-title");
    const name = el("span", "picture-name file-name");
    const count = el("span", "picture-count");
    heading.append(name);
    const controls = el("div", "picture-controls");
    const button = (cls, text, label, action) => {
      const b = el("button", `picture-control ${cls}`, text);
      b.type = "button";
      b.title = label;
      b.setAttribute("aria-label", label);
      b.addEventListener("click", action);
      return b;
    };
    const less = button("picture-zoom-out", "−", "Zoom out", () => zoom(scale / 1.25));
    const more = button("picture-zoom-in", "+", "Zoom in", () => zoom(scale * 1.25));
    const percent = el("span", "picture-scale", "—");
    percent.setAttribute("aria-label", "Zoom level");
    const actual = button("picture-actual", "100%", "Actual size", () => zoom(1));
    const fit = button("picture-fit", "Fit", "Fit to window", () => { fitted = true; x = y = 0; paint(); });
    controls.append(less, percent, more, actual, fit);
    const actions = el("div", "picture-actions");
    const copyImage = button("icon picture-copy", "", "Copy image", () => copyPicture(img));
    const save = button("icon picture-save", "", "Download image", () => savePicture(pictures[at]));
    copyImage.append(icon("copy"));
    save.append(icon("download"));
    actions.append(copyImage, save);
    const close = button("icon picture-close", "", "Close", () => done(null));
    close.append(icon("close"));
    header.append(heading, controls, actions, close);
    const stage = el("div", "picture-stage");
    stage.title = "Scroll to zoom · Drag to pan · Double-click to fit";
    box.append(header, stage);
    const step = (cls, glyph, label, by) => {
      const b = button(`icon picture-step ${cls}`, "", label, () => show(at + by));
      b.append(icon(glyph));
      return b;
    };
    const earlier = step("picture-previous", "back", "Previous image", -1);
    const later = step("picture-next", "chev", "Next image", 1);
    if (pictures.length > 1) { heading.append(count); box.append(earlier, later); }

    let img = null;
    let scale = 1, x = 0, y = 0, fitted = true, loaded = false, alive = true, pinched = false, swipe = null;
    const pointers = new Map();
    // The picture follows the finger toward a neighbour; past either end there is none, so it only gives a little.
    const pull = () => !swipe ? 0 : pictures[at - Math.sign(swipe.dx)] ? swipe.dx : swipe.dx / 3;
    const fitScale = () => Math.min(1, stage.clientWidth / img.naturalWidth, stage.clientHeight / img.naturalHeight);
    const minScale = () => Math.min(.05, fitScale());
    const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
    const paint = () => {
      for (const b of [less, more, actual, fit, copyImage, save]) b.disabled = !loaded;
      if (!loaded || !alive || !stage.clientWidth || !stage.clientHeight) return;
      if (fitted) scale = fitScale();
      const width = img.naturalWidth * scale, height = img.naturalHeight * scale;
      const maxX = Math.max(0, (width - stage.clientWidth) / 2);
      const maxY = Math.max(0, (height - stage.clientHeight) / 2);
      x = clamp(x, -maxX, maxX); y = clamp(y, -maxY, maxY);
      img.style.maxWidth = img.style.maxHeight = "none";
      img.style.width = `${width}px`;
      img.style.height = `${height}px`;
      img.style.transform = `translate(${x + pull()}px, ${y}px)`;
      stage.classList.toggle("pannable", maxX > 0 || maxY > 0);
      percent.textContent = `${Math.max(1, Math.round(scale * 100))}%`;
      less.disabled = scale <= minScale();
      more.disabled = scale >= 8;
    };
    // Keep the image point under the pointer fixed, including a moving two-finger pinch centre.
    const zoom = (next, cx, cy, dx = 0, dy = 0) => {
      if (!loaded) return;
      const r = stage.getBoundingClientRect();
      const px = cx === undefined ? 0 : cx - r.left - r.width / 2;
      const py = cy === undefined ? 0 : cy - r.top - r.height / 2;
      next = clamp(next, minScale(), 8);
      x = px - (px - x) * next / scale + dx;
      y = py - (py - y) * next / scale + dy;
      scale = next; fitted = false;
      paint();
    };
    stage.addEventListener("wheel", (event) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
      const delta = clamp(event.deltaY * unit, -300, 300);
      zoom(scale * Math.exp(-delta * (event.ctrlKey ? .01 : .002)), event.clientX, event.clientY);
    }, { passive: false });
    stage.addEventListener("dblclick", (event) => {
      if (event.target !== img && !stage.classList.contains("pannable")) return;
      event.preventDefault();
      if (fitted) zoom(Math.max(1, scale * 2), event.clientX, event.clientY);
      else { fitted = true; x = y = 0; paint(); }
    });
    const gesture = () => {
      const [a, b = a] = [...pointers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    stage.addEventListener("pointerdown", (event) => {
      const touch = event.pointerType === "touch", pannable = stage.classList.contains("pannable");
      // A finger can still swipe past a picture that is loading or failed to; a mouse has the keys and buttons.
      if (event.button !== 0 || (touch ? !loaded && pictures.length < 2 : !pannable)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      // One finger on a picture that fits has nothing to pan, so it steps instead. A second finger makes it a pinch.
      const swiping = touch && pointers.size === 1 && pictures.length > 1 && !pannable;
      if (swipe && !swiping) { swipe = null; paint(); }
      if (swiping) swipe = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
      stage.setPointerCapture(event.pointerId);
      stage.classList.add("dragging");
      if (pointers.size > 1) { pinched = true; event.stopPropagation(); }
    });
    stage.addEventListener("pointermove", (event) => {
      if (!pointers.has(event.pointerId)) return;
      const before = gesture();
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const after = gesture(), dx = after.x - before.x, dy = after.y - before.y;
      if (pointers.size > 1 && before.distance > 0) {
        zoom(scale * after.distance / before.distance, before.x, before.y, dx, dy);
      } else if (swipe) {
        swipe.dx = event.clientX - swipe.x; swipe.dy = event.clientY - swipe.y;
        paint();
      } else { x += dx; y += dy; paint(); }
    });
    const release = (event) => {
      if (!pointers.delete(event.pointerId)) return;
      if (pinched) event.stopPropagation();
      if (!pointers.size) { stage.classList.remove("dragging"); pinched = false; }
      const swiped = swipe;
      swipe = null;
      if (!swiped) return;
      // A swipe is a deliberate sideways stroke that ends on the screen; a cancelled or short one springs back.
      const by = event.type === "pointerup" && Math.abs(swiped.dx) >= 48 && Math.abs(swiped.dx) > Math.abs(swiped.dy)
        ? -Math.sign(swiped.dx) : 0;
      if (by && pictures[at + by]) show(at + by);
      else paint();
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) stage.addEventListener(type, release);
    // Browsers already offer an image menu. Electron leaves the right-click to the page.
    if (desktop) stage.addEventListener("contextmenu", async (event) => {
      if (!loaded || event.target !== img) return;
      event.preventDefault();
      const picture = img, current = pictures[at], { path } = current;
      const rows = [
        ["Copy image", () => copyPicture(picture), "", `${MOD}C`],
        ["Save image as…", () => savePicture(current), "", `${MOD}S`],
      ];
      if (sid && path) {
        try {
          const info = await api(`/api/sessions/${sid}/file-info?path=${encodeURIComponent(path)}`);
          rows.push("-");
          if (info.can_preview) rows.push(["Open in Preview", () => fileAction(sid, path, "preview")]);
          else if (info.can_open) rows.push(["Open with default app", () => fileAction(sid, path, "open")]);
          rows.push([info.reveal_label, () => fileAction(sid, path, "reveal")],
                    ["Copy path", () => copy(info.path, "file path copied")]);
        } catch { /* The displayed pixels are still copyable if the file is gone. */ }
      }
      if (alive && img === picture) {
        picture.tabIndex = -1;
        popMenu(picture, rows, "picture-menu", event);
      }
    });
    const show = (next) => {
      if (next < 0 || next >= pictures.length) return;
      if (box.querySelector(".picture-menu")) closeMenus();
      at = next;
      const { url, title } = pictures[at], held = document.activeElement;
      name.textContent = name.title = title;
      count.textContent = `${at + 1} / ${pictures.length}`;
      earlier.disabled = at === 0;
      later.disabled = at === pictures.length - 1;
      // A disabled button swallows the keys pressed on it, so focus moves to the one that still steps.
      if (held === earlier && earlier.disabled) later.focus();
      if (held === later && later.disabled) earlier.focus();
      loaded = false; fitted = true; scale = 1; x = y = 0; swipe = null;
      pointers.clear();
      stage.classList.remove("pannable", "dragging");
      percent.textContent = "—";
      const picture = img = el("img");
      picture.alt = title;
      picture.draggable = false;
      // A picture stepped past must not answer for the one now shown.
      picture.addEventListener("load", () => {
        if (!alive || img !== picture) return;
        loaded = true; paint();
      }, { once: true });
      picture.addEventListener("error", () => {
        if (alive && img === picture) stage.replaceChildren(el("p", "picture-error", "Could not load this image."));
      }, { once: true });
      stage.replaceChildren(picture);
      paint();
      picture.src = url;
    };
    box.onkeydown = (event) => {
      if (composing(event) || event.altKey || event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        if (!event.shiftKey && (key === "c" || key === "s")) {
          event.preventDefault(); event.stopPropagation();
          if (box.querySelector(".picture-menu")) leaveMenu();
          if (loaded && !event.repeat) (key === "c" ? copyImage : save).click();
        }
        return;
      }
      if (box.querySelector(".picture-menu")) {
        if (event.key === "Escape") { event.preventDefault(); leaveMenu(); }
        return;
      }
      const sideways = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      // Left and right pan a picture larger than the window; one that fits has nowhere to go but its neighbours,
      // and those stay reachable past a picture that is still loading or failed to.
      if (sideways && pictures.length > 1 && !stage.classList.contains("pannable")) show(at + sideways);
      else if (!loaded) return;
      else if (["+", "="].includes(event.key)) zoom(scale * 1.25);
      else if (event.key === "-") zoom(scale / 1.25);
      else if (event.key === "0") { fitted = true; x = y = 0; paint(); }
      else if (event.key === "1") zoom(1);
      else if (event.key.startsWith("Arrow") && stage.classList.contains("pannable")) {
        x += event.key === "ArrowLeft" ? 40 : event.key === "ArrowRight" ? -40 : 0;
        y += event.key === "ArrowUp" ? 40 : event.key === "ArrowDown" ? -40 : 0;
        paint();
      } else return;
      event.preventDefault(); event.stopPropagation();
    };
    const resize = new ResizeObserver(paint);
    resize.observe(stage);
    cleanup = () => {
      alive = false; resize.disconnect(); pointers.clear();
      if (box.querySelector(".picture-menu")) closeMenus();
    };
    show(at);
  }, "picture").finally(() => cleanup());
}

function showLinkConfirmation(button, text) {
  const badge = el("span", "link-confirmation");
  badge.dataset.label = text;
  badge.setAttribute("aria-hidden", "true");
  badge.append(icon("check"));
  button.append(badge);
  // Short links at the start of a line may not have enough room to expand to the left.
  const viewport = button.closest(".table, #log, #drawer-body");
  if (!viewport) return;
  const bounds = viewport.getBoundingClientRect();
  const left = badge.getBoundingClientRect().left;
  if (left < bounds.left) badge.style.right = `${left - bounds.left}px`;
}

function bindMarkdown(node) {
  // Keep the button outside the anchor so copying never follows the link, even for a linked image.
  for (const link of node.querySelectorAll("a.web-link")) {
    const wrap = el("span", "web-ref"), button = el("button", "web-copy");
    button.type = "button";
    button.title = "Copy link address";
    button.setAttribute("aria-label", button.title);
    button.append(icon("copy"));
    button.addEventListener("click", () => {
      copy(link.getAttribute("href"), freehandI18n.translate("Link copied"), button);
    });
    link.replaceWith(wrap);
    wrap.append(link, button);
  }
  bindReplyImages(node);
}

function bindReplyImages(node) {
  for (const img of node.querySelectorAll("img.md-img")) {
    if (!view.session) { img.replaceWith(img.alt || img.dataset.path); continue; }
    // A streamed link can finish around an already loaded picture. Only standalone pictures own a preview action.
    if (img.closest("a, button")) {
      for (const attr of ["title", "tabindex", "role", "aria-label"]) img.removeAttribute(attr);
    } else if (!img.hasAttribute("role")) {
      img.title = img.dataset.path;
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.setAttribute("aria-label", `Preview ${img.alt || baseName(img.dataset.path)}`);
    }
    if (img.hasAttribute("src")) continue;
    img.loading = "lazy";
    img.addEventListener("keydown", (event) => {
      if (img.getAttribute("role") === "button" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        img.click();
      }
    });
    img.addEventListener("error", () => {
      const fallback = el("code", "md-img-error", img.dataset.path);
      fallback.dataset.path = img.dataset.path;
      fallback.dataset.alt = img.alt;
      img.replaceWith(fallback);
    }, { once: true });
    const reply = Number.isSafeInteger(node.replyTurn) ? `&reply=${node.replyTurn}` : "";
    img.src = authURL(`/api/sessions/${view.session}/file?path=${encodeURIComponent(img.dataset.path)}${reply}`);
  }
}

function fillSay(node, text) {
  renderMarkdown(node, text);
  node.dataset.raw = text;
  node.querySelector(":scope > .copy-all")?.remove();
  const button = el("button", "copy-all act");
  button.type = "button";
  button.title = "Copy reply";
  button.setAttribute("aria-label", "Copy reply");
  button.append(icon("copy"));
  button.addEventListener("click", () => copy(text, "reply copied", button));
  node.prepend(button);
  return node;
}
function sayNode(text, cls = "say", turn) {
  const node = el("div", cls);
  node.replyTurn = turn;
  return fillSay(node, text);
}

function clockTime(ms) {
  const d = new Date(ms);
  const options = { hour: "2-digit", minute: "2-digit" };
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(freehandI18n.dateLocale(), options)
    : d.toLocaleString(freehandI18n.dateLocale(), { month: "short", day: "numeric", ...options });
}

// Under a turn's answer: copy it, branch the conversation from here into a new chat, and when the turn ended.
function answerFoot(node, n, ended) {
  node.classList.add("final");
  const foot = el("div", "foot");
  const button = (name, title, act) => {
    const b = el("button", "act");
    b.type = "button";
    b.title = title;
    b.setAttribute("aria-label", title);
    b.append(icon(name));
    b.addEventListener("click", act);
    foot.append(b);
  };
  button("copy", "Copy", (e) => copy(node.dataset.raw || "", "reply copied", e.currentTarget));
  if (Number.isInteger(n) && n >= 0) button("branch", "Branch in new chat", () => branch(n));
  if (ended > 0) {
    const time = el("time", "", clockTime(ended));
    time.dateTime = new Date(ended).toISOString();
    time.title = new Date(ended).toLocaleString(freehandI18n.dateLocale());
    foot.append(time);
  }
  node.append(foot);
}

function contextLine(what, note, cls = "") {
  const live = cls === "live";
  const line = el("div", `ctx ${cls}`);
  const words = el("span", "what");
  words.append(el("span", live ? "shimmer" : "", what));
  if (note) words.append(el("span", "n", note));
  line.append(words);
  return line;
}

// Whether the model works on this session: here, or in another Freehand process (the terminal, another window).
const atWork = (state) => Boolean(state && (state.busy || state.elsewhere));

const FOLDS_LIVE = new Set(["model_call", "tool_start", "tool_end", "context_edit"]);

const CALL_THROUGH = new Set(["reasoning", "text", "tool_start", "assistant", "context_edit", "turn_end", "interrupt",
  "retry_end", "transport_fallback"]);

function show(ev) {
  // A live stream can change the log independently of the last journal snapshot.
  if (!view.replaying && !["external", "hello", "idle", "flags", "suggestion"].includes(ev.type)) view.replayed = null;
  if (ev.type === "user") {
    // History and a live echo can name the same message; identical text in another turn is still a new one.
    const key = !ev.queued && Number.isSafeInteger(ev.n) ? `turn:${ev.n}`
      : Number.isSafeInteger(ev.seq) ? `event:${ev.seq}` : null;
    if (key !== null) {
      if (view.userMessages.has(key)) return;
      view.userMessages.add(key);
    }
  }
  if (!view.replaying && !nearBottom() && (ev.delta || ev.text || ev.type.startsWith("tool_"))
      && ["text", "assistant", "user", "tool_start", "tool_end", "tool_output", "reasoning"].includes(ev.type)) {
    view.unseenContent = true;
    syncLatest();
  }
  if (view.retry && CALL_THROUGH.has(ev.type)) {
    if (ev.type === "retry_end" && !view.replaying) settleRetry(); else clearRetry();
  }
  showEvent(ev);
  const busy = atWork(view.state);
  if ((ev.type === "user" || ev.type === "model_call") && (busy || ev.type === "model_call")) ensureLive();
  if (FOLDS_LIVE.has(ev.type) && busy) foldLive();
}

function showEvent(ev) {
  if (view.editing && !["tool_output", "tool_end", "context_edit"].includes(ev.type)) {
    view.editing.remove();                            // the command did not edit the context after all
    view.editing = null;
  }
  const before = view.clock;                        // when the turn before a message from the person ended
  // when this happened: now, or, for a session read back from its journal, when the journal says
  if (ev.at) view.clock = ev.at * 1000; else if (!view.replaying) view.clock = Date.now();
  switch (ev.type) {
    case "deleted":                                   // in another tab or window
      if (view.deleting === view.session) break;
      toast("this session was deleted (moved to Freehand's trash folder)");
      clearSession();
      pollOverview(true);
      break;
    case "suggestion":
      if (!view.replaying) window.freehandSuggestions?.display(ev);
      break;
    case "hello":
    case "idle":
      setState(ev.state);
      if (!ev.state?.retry) clearRetry();
      if (ev.state?.retry && atWork(ev.state)) {
        retryState(ev.state.retry);
        working("Retrying…");
      }
      if (ev.state?.transport_notice && atWork(ev.state)) transportNotice(ev.state.transport_notice);
      if (ev.type === "idle") { pollOverview(true); refreshChanged(); }
      if (ev.problem) notice(ev.problem);           // a model chosen mid-turn that could not be set
      break;
    case "user":
      if (!view.replaying) log.querySelector(".welcome")?.remove();
      const preview = !view.replaying && !ev.queued && log.querySelector(".you.pending-first");
      if (preview) preview.remove();
      closeBlocks();
      endGroup();
      if (!view.replaying) removeWaiting(ev);
      if (view.sentPics && !ev.queued && !ev.pics) { ev = { ...ev, pics: view.sentPics }; view.sentPics = null; }
      if (ev.queued) foldPart(); else foldTurn(before);
      view.phase = "Thinking";
      if (!ev.queued && !view.replaying && view.state && !view.state.busy) {   // sent from another tab
        view.turnStart = Date.now();
        setState({ ...view.state, busy: true, stopping: false });
      }
      if (!ev.queued) {
        (view.replayRoot || log).querySelectorAll(".again").forEach((b) => b.remove());
        if (!view.replaying) setChanges(null);        // a new message: nothing has changed since it yet
      }
      view.sent.push(ev.text);
      const mine = add(userNode(ev));
      mine.dataset.at = view.clock;
      if (!view.replaying && !preview) {              // the first message is already in place
        mine.classList.add("fresh");
        setTimeout(() => mine.classList.remove("fresh"), 400);
      }
      if (view.state && !view.state.title && !$("title").isContentEditable) {
        $("title").textContent = clipTitle(ev.text);
      }
      toBottom();
      break;
    case "returned": {
      if (view.replaying) break;
      restoreFollowups([ev]);
      for (const text of ev.texts) {
        const i = view.waiting.findIndex((n) => n.dataset.text === text);
        if (i !== -1) view.waiting.splice(i, 1)[0].remove();
      }
      syncOutbox();
      break;
    }
    case "questions_changed":
    case "queue_changed":
      if (!view.replaying) setState(ev.state);
      break;
    case "unqueued":
      if (ev.state) setState(ev.state); else removeWaiting(ev);
      break;
    case "shared":
      closeBlocks();
      endGroup();
      add(el("div", "note", "Shared with the model: " + (ev.text.split("\n")[1] || ev.text.split("\n")[0])));
      break;
    case "title":                                     // named after its first exchange
      if (document.activeElement !== $("title")) setState({ ...view.state, title: ev.title });
      pollOverview(true);
      break;
    case "shell_start":
      if (view.replaying) break;
      view.shelling = ev.command;
      notice(`Running ${ev.command.split("\n")[0].slice(0, 80)} in your shell · Esc stops it`);
      break;
    case "shell": {
      if (view.shelling) { view.shelling = null; notice(""); }
      closeBlocks();
      const tool = addTool("bash", { command: ev.command });
      tool.box.classList.add("shell");
      endTool(tool, { ok: ev.rc === 0, status: ev.rc === 0 ? "you ran this" : `you ran this · exit ${ev.rc}`,
                      output: ev.output });
      tool.box.open = true;
      tool.box.append(el("div", "shared", ev.shared ? "The model sees this with your next message"
        : "Not shared with the model"));
      view.group.classList.add("mine");               // the person's own command: no summary line over it
      endGroup();
      toBottom();
      break;
    }
    case "turn_resume":
      resumeTurn();
      break;
    case "model_call":
      view.replyTurn = ev.turn;
      view.callNodes = new Set();
      clearRetry();
      // the message is on disk by now (the request is being made), so the sidebar can list and order it
      if (view.relist) { view.relist = false; pollOverview(true); }
      closeBlocks();
      // Starting the request is not the same as hearing back from the model.
      if (view.phase !== "Retrying…") working("Thinking");
      break;
    case "text":
      if (!view.text) {
        endGroup();
        const node = add(el("div", "say"));
        node.replyTurn = view.replyTurn;
        view.text = paced(node, (raw) => renderMarkdown(node, raw), () => fillSay(node, node.dataset.raw));
        view.callNodes?.add(node);
        if (!view.replaying && !ev.buffered) freshly(node);
      }
      feed(view.text, ev.delta, ev.buffered);
      working("Writing");
      break;
    case "assistant":
      view.phase = "Thinking";
      closeBlocks();
      endGroup();
      add(sayNode(ev.text, ev.cut ? "say cut" : "say", ev.turn));
      break;
    case "reasoning":
      if (view.phase !== "Thinking") working("Thinking");
      break;
    case "thought":
      // Work is described by tool titles; keep reasoning in session data, not in the conversation UI.
      break;
    case "block_end":
      // Providers can split one reply across text items, even inside a Markdown fence.
      // Finish the pacing, but let the next text item resume the same Markdown source and node.
      if (view.text) {
        view.text.node.dataset.raw = view.text.raw;
        closePaced(view.text);
      }
      break;
    case "tool_start":
      view.callNodes = new Set();
      closeBlocks();
      view.tool = addTool(ev.name, ev.args);
      working("Thinking");
      // The model edits its context with a command like any other, and the edit is only known once the command
      // has ended. A command that names the transcript is the best sign of one under way; if it was only a look,
      // the line goes away again.
      if (/transcript\.json/.test(view.tool.command)) {
        endGroup();
        view.editing = add(contextLine("The model is editing its context", "", "live"));
      }
      break;
    case "tool_output":
      if (view.tool) {
        const output = view.tool.output;
        const follow = output.scrollHeight - output.clientHeight - output.scrollTop < 24;
        view.tool.live = (view.tool.live + ev.delta).slice(-6000);
        output.textContent = view.tool.live;
        if (follow) output.scrollTop = output.scrollHeight;
      }
      break;
    case "tool_end": {
      if (view.tool) noteAsked(view.tool, ev);
      const reply = view.tool ? askedReply(view.tool, ev) : null;
      if (reply) settleAsked(view.tool, reply);
      else if (view.tool) endTool(view.tool, ev);
      view.tool = null;
      if (reply && atWork(view.state)) ensureLive();   // the turn goes on under the answer
      working("Thinking");
      if (!view.replaying) refreshChangedSoon();      // workspace overview follows files changed by commands
      break;
    }
    case "tool":
      closeBlocks();
      view.phase = "Thinking";
      {
        const tool = addTool(ev.name, ev.args);
        noteAsked(tool, ev);
        const reply = askedReply(tool, ev);
        if (reply) settleAsked(tool, reply, ev.asked_at ? ev.asked_at * 1000 : 0);
        else endTool(tool, ev);
      }
      break;
    case "compaction_start":
      closeBlocks();
      add(el("div", "note", "Compacting context…"));
      break;
    case "compaction":
      closeBlocks();
      endGroup();
      add(el("div", "note", ev.note));
      if (ev.state) setState(ev.state);
      break;
    case "context_edit": {
      closeBlocks();
      endGroup();
      if (ev.viewed) {
        add(el("div", "note viewed", `The model looked at ${ev.note}`));
      } else {
        const line = ev.you ? contextLine("You edited the context", ev.note)
          : contextLine("The model edited its context", ev.note, "own");
        if (view.editing) {                           // in its place, and in its place in the order of things
          line.dataset.seq = view.editing.dataset.seq;
          view.editing.replaceWith(line);
        } else add(line);
      }
      if (view.editing) view.editing.remove();
      view.editing = null;
      if (ev.state) setState(ev.state);
      break;
    }
    case "finish":
      closeBlocks();
      endGroup();
      if (ev.summary.trim()) add(sayNode(ev.summary, "say finish"));
      break;
    case "changes":
      closeBlocks();
      endGroup();
      add(el("div", "note")).append(filesChip(ev));
      if (!view.replaying) refreshChangedSoon();      // idle normally follows and refreshes immediately
      break;
    case "external": {                                // another Freehand process works on this session
      if (view.replaying) break;
      followHistory(ev.history, atWork(ev.state));
      setState(ev.state);
      // "send it once that turn is done": it is done, and the note would stay to say otherwise
      if (!ev.state.elsewhere && $("notice").textContent.includes("another Freehand window or terminal")) notice("");
      refreshChanged();
      pollOverview(true);
      if (ev.done) {
        announce("The model is done.");
        ended(view.session, view.state && view.state.title, "The model is done.");
      }
      break;
    }
    case "flags":                                     // shared preferences or sidebar flags changed
      setState(ev.state);
      break;
    case "interrupt":
      closeBlocks();
      endGroup();
      add(el("div", "receipt", "Stopped"));
      break;
    case "stopping":
      setStopping(true);
      break;
    case "retry":
      rollbackCall();
      retryState(ev);
      working("Retrying…");
      break;
    case "retry_end":
      working("Thinking");
      break;
    case "transport_fallback":
      rollbackCall();
      transportNotice(ev);
      working("Thinking");
      break;
    case "turn_end": {
      if (ev.state && !view.replaying) setState(ev.state);
      if (["error", "stopped_usage_limit", "stopped_refusal", "context_full"].includes(ev.status)) rollbackCall();
      view.callNodes = new Set();
      const cut = ev.status === "interrupted" && view.text && !view.replaying ? view.text.node : null;
      closeBlocks();
      if (!view.replaying) catchUpReplies();
      if (cut) {                                      // what it had written stays in the conversation, for it too
        cut.classList.add("cut");
        cut.after(el("div", "note", ev.kept ? "Stopped mid-reply: the model has what it wrote so far."
          : "Stopped mid-reply: the model does not keep this part, and it is gone on a reload."));
      }
      if (view.tool) { endTool(view.tool, { ok: false, status: "stopped", output: view.tool.live }); view.tool = null; }
      endGroup();
      const good = ev.status === "replied" || ev.status === "done";
      if (!view.replaying && !Array.isArray(view.state?.queued_messages)) {
        view.waiting = view.waiting.filter((note) => {
          if (good && note.dataset.mode === "queue") return true;
          note.remove();
          return false;
        });
      }
      if (!view.replaying) syncOutbox();
      settle(foldTurn);
      if (ev.snapshot_warning) add(el("div", "note", ev.snapshot_warning));
      view.phase = "Thinking";
      const text = good ? "" : ev.summary || ENDINGS[ev.status] || "The turn failed.";
      if (text) {
        const failed = ev.status !== "interrupted";
        const receipt = add(el("div", "receipt " + (failed ? "err" : "")));
        if (failed) {                                   // the mark alone is red: a paragraph of red is hard to read
          const mark = el("span", "mark");
          mark.append(icon("alert"));
          receipt.append(mark, withLinks(el("span", ev.summary ? "said" : "said builtin"), text));
        } else withLinks(receipt, text);
        if (ev.status === "error" && Number.isSafeInteger(ev.turn)) {
          const again = el("button", "again", "Try again");
          again.type = "button";
          again.title = "Continue from the last saved step";
          again.addEventListener("click", () => tryAgain(ev.turn, again));
          receipt.append(again);
        }
      }
      if (ev.not_sent && ev.not_sent.length) {
        const back = !view.replaying && ev.give_back && ev.give_back.length;
        add(el("div", "note", "Not sent: " + ev.not_sent.join(" / ") + (back ? " · back in the input" : "")));
        if (back) {
          if (ev.return_id) {
            restoreFollowups([{
              return_id: ev.return_id,
              texts: ev.give_back,
              images: ev.returned_images || [],
            }]);
          } else {
            restoreUserMessage(ev.give_back.join("\n\n"));
            view.images.push(...(ev.returned_images || []));
            drawThumbs();
          }
        }
      }
      if (!view.replaying) {
        announce(good ? "The model is done." : text);
        ended(view.session, view.state && view.state.title, good ? "The model is done." : text);
      }
      break;
    }
    default:
      break;
  }
}

function replyNotificationsEnabled(mode) {
  // Only a loaded, unset preference defaults on. Do not notify before the saved preference arrives.
  return mode === "system" || (mode === null && Boolean(desktop?.notify));
}

// A turn ended in session *id*: while the person is elsewhere the Dock (or taskbar) says so, and with notifications
// on, the system does; a click on it brings the window up on that session.
function ended(id, title, body) {
  const away = document.hidden || !document.hasFocus();
  if (away && desktop && desktop.attention) desktop.attention();
  if (!replyNotificationsEnabled(view.notify)) return;
  if (!away) {                                        // in sight: only one the person is not looking at is said
    if (id !== view.session) {
      toast(`“${title || "a session"}” is done`, ["Open", () => guard(openSession)(id)], "done");
    }
    return;
  }
  if (desktop && desktop.notify) {                    // the app's own card (desktop/notice.js), in the page's look
    desktop.notify(title || "Freehand", body, id, { ok: body === "The model is done.",
      dark: getComputedStyle(document.documentElement).colorScheme === "dark", lang: document.documentElement.lang });
    return;
  }
  if (!window.Notification || Notification.permission !== "granted") return;
  try {
    const note = new Notification(title || "Freehand", { body, tag: `freehand-${id}` });
    note.onclick = () => {
      window.focus();
      if (desktop && desktop.focus) desktop.focus();
      note.close();
      if (id && id !== view.session) guard(openSession)(id);
    };
  } catch { /* a browser that only shows them from a service worker */ }
}

// An error often names the page that fixes it (credits, keys, status): its links can be followed.
function withLinks(node, text) {
  for (const [i, part] of text.split(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)])/).entries()) {
    if (i % 2 === 0) { if (part) node.append(part); continue; }
    const a = el("a", "", part);
    a.href = part;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    node.append(a);
  }
  return node;
}

function replay(history, busy, root) {
  if (root !== log) {
    Object.assign(view, { retry: null, callNodes: new Set(), text: null, tool: null, group: null, editing: null,
      phase: "Thinking", paced: new Set(), userMessages: new Set(), sent: [], clock: 0,
      asks: new Map() });
  }
  view.replayRoot = root;
  view.replaying = true;
  const last = history.at(-1);
  const running = busy && last?.type === "tool" && !last.done;   // opened mid-turn: this command is still going
  try {
    for (const ev of running ? history.slice(0, -1) : history) show(ev);
    closeBlocks();
    if (running) view.tool = addTool(last.name, last.args);
    if (!busy) { endGroup(); foldTurn(); }
  } finally {
    view.replaying = false;
    view.replayRoot = null;
  }
}

function earlierButton(cursor, previews) {
  const button = el("button", "earlier", "Load earlier messages");
  button.type = "button";
  button.previews = previews;
  button.cursor = cursor;
  button.addEventListener("click", () => button.loadPage());
  let pending;
  const load = sessionLoad;
  const current = () => load === sessionLoad && button.isConnected;
  button.loadPage = () => current() && (pending ||= fetchPage());
  async function fetchPage() {
    button.disabled = true;
    button.textContent = "Loading…";
    try {
      const page = await api(`/api/sessions/${view.session}?history=recent&before=${encodeURIComponent(cursor)}`);
      if (!current()) return false;
      const fragment = olderFragment(page.history);
      if (view.replayed) view.replayed = page.history.concat(view.replayed);
      if (page.older) fragment.prepend(earlierButton(page.older, previews.slice(0, page.history[0].n)));
      const anchor = button.nextElementSibling, top = anchor.getBoundingClientRect().top;
      button.replaceWith(fragment);
      const shift = anchor.getBoundingClientRect().top - top;
      log.scrollTop += shift;
      lastScrollTop = log.scrollTop;
      view.stuck = fromBottom() < 8;
      syncLatest();
      return true;
    } catch (err) {
      if (current()) {
        pending = null;
        button.disabled = false;
        button.textContent = "Load earlier messages";
        toast(err.message);
      }
      return false;
    }
  }
  return button;
}

// A stream may still be writing into the last turn. Replay only the older turns offscreen, without replacing
// live nodes, their selection, images, expanded details, or the pending reply's state.
function olderFragment(history) {
  const fragment = document.createDocumentFragment(), live = { ...view };
  try {
    view.state = view.sentPics = null;
    replay(history, false, fragment);
    fragment.querySelectorAll(".again").forEach((b) => b.remove());
    live.sent = view.sent.concat(live.sent);
    for (const key of view.userMessages) live.userMessages.add(key);
  } finally {
    Object.assign(view, live);
  }
  return fragment;
}

// Search and rail jumps can need more than one page. Share an in-flight scroll request, even on repeated clicks.
async function loadThrough(n, wanted = () => true) {
  const load = sessionLoad;
  while (load === sessionLoad && wanted()) {
    const earlier = log.querySelector(".earlier");
    if (!earlier || earlier.previews.length <= n) return true;
    if (!await earlier.loadPage()) break;
  }
  return false;
}

// The watcher sends the whole journal, even when only the last command has finished. Keep the loaded page,
// including its open disclosures, images and selection, as long as the events behind it still match.
function appendHistory(history, busy) {
  const previous = view.replayed;
  if (!previous?.length) return false;
  if (log.querySelector(".earlier")) {
    const start = history.findIndex((ev) => ev.type === "user" && ev.n === previous[0].n);
    if (start < 0) return false;
    history = history.slice(start);
  }
  if (history.length < previous.length) return false;
  const count = previous.length - (view.tool ? 1 : 0);
  for (let i = 0; i < count; i++) {
    if (JSON.stringify(previous[i]) !== JSON.stringify(history[i])) return false;
  }
  if (view.tool) {
    const result = history[count];
    if (result.type !== "tool" || result.name !== previous[count].name ||
        JSON.stringify(result.args) !== JSON.stringify(view.tool.args)) return false;
    if (!result.done && busy && history.length === previous.length) return true;
    const open = view.tool.box.open;
    endTool(view.tool, result);
    view.tool.box.open ||= open;
    view.tool = null;
    view.phase = "Thinking";
    if (result.at) view.clock = result.at * 1000;
  }
  replay(history.slice(previous.length), busy, log);
  view.replayed = history;
  if (busy) { ensureLive(); foldLive(); }
  return true;
}

function followHistory(history, busy) {
  const top = log.scrollTop, stick = nearBottom();
  const position = readingPosition();
  if (appendHistory(history, busy)) {
    restoreReading(position);
    syncLatest();
    if (!$("findbar").hidden) findMatches(false);
  } else {
    drawHistory(history, busy, null, [], false);
    if (!stick) { view.stuck = false; log.scrollTop = lastScrollTop = top; syncLatest(); }
  }
}

function drawHistory(history, busy = false, older = null, previews = [], arriving = true) {
  view.replayed = history;
  backlog.at = -1;
  clearTimeout(view.retryTimer);
  clearTimeout(view.retrySettle);
  view.waiting = [];
  syncOutbox();
  setWorking(false);
  const fragment = document.createDocumentFragment();
  replay(history, busy, fragment);
  if (older) fragment.prepend(earlierButton(older, previews));
  // Opening the newly created session must not flash its empty welcome over the first message.
  if (!history.length && view.session && log.querySelector(".you.pending-first")?.dataset.session === view.session) {
    return;
  }
  log.replaceChildren(fragment);
  if (!history.length) { log.append(welcome()); toBottom(); findAgain(); return; }
  if (busy) { ensureLive(); foldLive(); }             // opened while the model works
  if (busy) view.clock = Date.now();
  toBottom();
  log.classList.toggle("arriving", arriving);
  clearTimeout(view.arriving);
  if (arriving) view.arriving = setTimeout(() => log.classList.remove("arriving"), 260);
  findAgain();
}

// Toolbars and images have state of their own: keep focus, loaded pixels and pending requests as tokens arrive.
function renderMarkdown(node, text) {
  const selected = getSelection();
  if (!selected.isCollapsed && node.contains(selected.anchorNode)) {
    clearTimeout(node._renderTimer);
    node._renderTimer = setTimeout(() => { if (node.isConnected) renderMarkdown(node, text); }, 200);
    return;
  }
  clearTimeout(node._renderTimer);
  const template = document.createElement("template");
  template.innerHTML = markdown(text);
  // Moving a live image into a template's inert document restarts its load, even if its src is unchanged.
  const content = document.adoptNode(template.content);
  const focus = node.contains(document.activeElement) ? document.activeElement : null;
  const images = new Map();
  const imageKey = (img) => JSON.stringify([img.dataset.path, img.alt ?? img.dataset.alt]);
  for (const img of node.querySelectorAll("img.md-img, code.md-img-error")) {
    const key = imageKey(img), matches = images.get(key) || [];
    matches.push(img);
    images.set(key, matches);
  }
  content.querySelectorAll("img.md-img").forEach((img) => {
    // Each occurrence owns a node, including failed loads so each token cannot start another failing request.
    const previous = images.get(imageKey(img))?.shift();
    if (previous) img.replaceWith(previous);
  });
  const old = [...node.querySelectorAll(".code")];
  const scrolls = old.map((block) => block.querySelector("pre").scrollLeft);
  content.querySelectorAll(".code").forEach((block, i) => {
    const previous = old[i];
    if (!previous) return;
    const preview = block.querySelector(":scope > .md-preview");
    const oldPreview = previous.querySelector(":scope > .md-preview");
    if (!!preview !== !!oldPreview) return;  // The language may still be arriving.
    if (preview) {
      preview.hidden = oldPreview.hidden;
      oldPreview.replaceWith(preview);
    }
    const code = previous.querySelector("pre > code"), next = block.querySelector("pre > code");
    if (code.innerHTML !== next.innerHTML) code.innerHTML = next.innerHTML;
    previous.querySelector(".code-bar > span").textContent = block.querySelector(".code-bar > span").textContent;
    block.replaceWith(previous);
  });
  const foot = node.querySelector(":scope > .foot"), copyButton = node.querySelector(":scope > .copy-all");
  const changed = node.querySelector(":scope > .note.changed");   // folded in by foldTurn while it still flowed
  node.replaceChildren(content);
  old.forEach((block, i) => { block.querySelector("pre").scrollLeft = scrolls[i]; });
  if (copyButton) node.prepend(copyButton);
  if (changed) node.append(changed);
  if (foot) node.append(foot);
  if (focus?.isConnected) focus.focus({ preventScroll: true });
  bindMarkdown(node);
}

// Keep a character at the same screen height when wrapping changes, not merely the old scrollTop in pixels.
function readingPosition() {
  if (nearBottom()) return { bottom: true };
  const bounds = log.getBoundingClientRect();
  const x = Math.min(bounds.right - 28, bounds.left + Math.max(50, bounds.width * .4));
  const y = bounds.top + 32;
  const range = document.caretRangeFromPoint?.(x, y);
  if (range && log.contains(range.startContainer) && range.startContainer.nodeType === Node.TEXT_NODE) {
    const count = range.startContainer.length;
    if (count) {
      const at = Math.min(range.startOffset, count - 1);
      range.setStart(range.startContainer, at);
      range.setEnd(range.startContainer, at + 1);
      return { range, top: range.getBoundingClientRect().top };
    }
  }
  const element = [...log.children].find((n) => n.getBoundingClientRect().bottom > bounds.top + 4);
  return element ? { element, top: element.getBoundingClientRect().top } : null;
}
function restoreReading(position) {
  if (!position) return;
  if (position.bottom) { if (nearBottom()) toBottom(); return; }
  const target = position.range || position.element;
  const connected = position.range ? log.contains(position.range.startContainer) : position.element.isConnected;
  if (!connected) return;
  const rect = target.getBoundingClientRect();
  if (!rect.height) return;                           // its fold was intentionally closed
  log.scrollTop += rect.top - position.top;
  lastScrollTop = log.scrollTop;
}

let drawerRequest = 0;
const fileTabs = [];
let activeFile = null, fileTabSequence = 0;
const savePreviewScroll = () => {
  if (activeFile?.panel && !activeFile.panelLoading && !activeFile.panel.hidden) {
    activeFile.scroll = activeFile.panel.scrollTop;
  }
};
function refreshFile(tab) {
  if (tab.sid !== view.session) return;
  if (activeFile === tab) savePreviewScroll();
  tab.panel?.remove();
  tab.panel = null;
  delete tab.data;
  delete tab.error;
  tab.requested = false;
  tab.loading = true;
  previewFile(tab.sid, tab.path);
}
function previewIcon(name, label, action) {
  const button = el("button", "icon");
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.append(icon(name));
  button.addEventListener("click", action);
  return button;
}
function previewFile(sid, path) {
  if (sid !== view.session) return;
  if (isImagePath(path)) {
    void showPicture(authURL(`/api/sessions/${sid}/file?path=${encodeURIComponent(path)}`), baseName(path), path);
    return;
  }
  drawerRequest++;
  let tab = fileTabs.find((t) => t.sid === sid && t.path === path);
  if (!tab) {
    tab = { sid, path, loading: true, source: false, scroll: 0, id: ++fileTabSequence };
    fileTabs.push(tab);
    if (fileTabs.length > 12) fileTabs.shift().panel?.remove();
  }
  if (activeFile === tab && view.drawer === "files" && tab.panel?.isConnected && !tab.loading) return;
  if (view.drawer === "files") savePreviewScroll();
  activeFile = tab;
  drawFilePreview();
  if (tab.data || tab.error || tab.requested) return;
  tab.requested = true;
  api(`/api/sessions/${sid}/file-preview?path=${encodeURIComponent(path)}`).then((data) => {
    tab.data = tab.info = data;
  }).catch((err) => { tab.error = err.message; tab.info = err.file; }).finally(() => {
    tab.loading = false;
    if (view.session === sid && view.drawer === "files" && activeFile === tab) drawFilePreview();
  });
}
function drawFilePreview() {
  const tab = activeFile;
  if (!tab || tab.sid !== view.session) return;
  // A document-looking symlink can resolve to an image; the server's classification takes precedence.
  if (tab.data?.kind === "image") {
    fileTabs.splice(fileTabs.indexOf(tab), 1);
    tab.panel?.remove();
    activeFile = fileTabs.filter((t) => t.sid === tab.sid).at(-1) || null;
    if (activeFile) drawFilePreview(); else closeDrawer();
    const { path, name } = tab.data;
    void showPicture(authURL(`/api/sessions/${tab.sid}/file?path=${encodeURIComponent(path)}`), name, path);
    return;
  }
  const focusTabs = $("drawer-tools").contains(document.activeElement);
  const previewKey = `${tab.sid}:${tab.path}`;
  if (view.drawer === "files" && $("drawer-body").dataset.previewKey === previewKey) {
    savePreviewScroll();
  }
  const tabs = el("div", "file-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Previewed files");
  const available = fileTabs.filter((t) => t.sid === tab.sid);
  available.forEach((t, i) => {
    const item = el("span", "file-tab" + (t === tab ? " current" : ""));
    const select = el("button", "tab-name");
    select.innerHTML = fileIcon(t.path);
    select.append(el("span", "file-name", baseName(t.path)));
    select.type = "button";
    select.title = t.path;
    select.setAttribute("role", "tab");
    select.id = `file-tab-${t.id}`;
    select.setAttribute("aria-controls", `file-preview-panel-${t.id}`);
    select.setAttribute("aria-selected", String(t === tab));
    select.tabIndex = t === tab ? 0 : -1;
    select.addEventListener("click", () => previewFile(t.sid, t.path));
    select.addEventListener("contextmenu", (event) => {
      event.preventDefault(); void fileMenu(select, t.sid, t.path);
    });
    select.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const n = event.key === "Home" ? 0 : event.key === "End" ? available.length - 1
        : (i + (event.key === "ArrowLeft" ? available.length - 1 : 1)) % available.length;
      previewFile(available[n].sid, available[n].path);
      $("drawer-tools").querySelector('[role="tab"][aria-selected="true"]')?.focus();
    });
    const close = el("button", "icon", "×");
    close.type = "button";
    close.setAttribute("aria-label", `Close ${baseName(t.path)}`);
    close.addEventListener("click", () => {
      savePreviewScroll();
      fileTabs.splice(fileTabs.indexOf(t), 1);
      t.panel?.remove();
      if (t === activeFile) activeFile = available[i + 1] || available[i - 1] || null;
      if (activeFile) {
        drawFilePreview();
        $("drawer-tools").querySelector('[role="tab"][aria-selected="true"]')?.focus();
      } else closeDrawer();
    });
    item.append(select, close);
    tabs.append(item);
  });
  const toolbar = el("div", "preview-toolbar");
  const files = previewIcon("folder", "Browse files", () => window.freehandWorkbench?.open("files"));
  const breadcrumb = el("div", "preview-breadcrumb");
  const fullPath = tab.info?.path || tab.path;
  breadcrumb.title = fullPath;
  const parent = baseName(fullPath.replaceAll("\\", "/").split("/").slice(0, -1).join("/"));
  if (parent && parent !== "/") breadcrumb.append(el("span", "preview-parent file-name", parent),
    el("span", "preview-separator", "›"));
  const filename = el("span", "preview-filename file-name", baseName(tab.path));
  breadcrumb.append(filename);
  breadcrumb.addEventListener("contextmenu", (event) => {
    event.preventDefault(); void fileMenu(breadcrumb, tab.sid, tab.path);
  });
  const tools = el("div", "preview-tools");
  const refresh = previewIcon("refresh", "Refresh", () => refreshFile(tab));
  refresh.disabled = tab.loading;
  const more = previewIcon("more", "File actions", () => {
    const extra = tab.data?.kind === "pdf" ? ["-", [tab.pdfControls ? "Hide PDF controls" : "Show PDF controls", () => {
      tab.pdfControls = !tab.pdfControls;
      tab.panel?.remove();
      tab.panel = null;
      drawFilePreview();
    }]] : [];
    void fileMenu(more, tab.sid, tab.path, extra);
  });
  more.setAttribute("aria-haspopup", "menu");
  if (tab.info?.can_browse) {
    tools.append(previewIcon("external", "Open in browser", () => fileAction(tab.sid, tab.path, "browser")));
  }
  tools.append(refresh, more);
  toolbar.append(files, breadcrumb, tools);
  if (!tab.panel || tab.panelLoading !== tab.loading) {
    tab.panelLoading = tab.loading;
    tab.panel?.remove();
    const panel = tab.panel = el("div", "file-preview");
    panel.id = `file-preview-panel-${tab.id}`;
    panel.setAttribute("aria-labelledby", `file-tab-${tab.id}`);
    panel.setAttribute("role", "tabpanel");
    panel.tabIndex = 0;
    panel.setAttribute("aria-label", baseName(tab.path));
    panel.setAttribute("aria-busy", String(tab.loading));
    if (tab.loading) panel.append(el("p", "lede", "Loading file…"));
    else if (tab.error) {
      const empty = el("div", "preview-unavailable");
      const type = el("span", "preview-file-icon");
      type.innerHTML = fileIcon(tab.path);
      empty.append(type, el("h3", "", "Preview unavailable"), el("p", "preview-error", tab.error));
      const actions = el("div", "preview-fallback-actions");
      if (tab.info?.can_open || tab.info?.can_browse) {
        const open = el("button", "btn", tab.info.can_browse ? "Open in browser" : "Open with default app");
        open.type = "button";
        open.addEventListener("click", () => fileAction(tab.sid, tab.path, tab.info.can_browse ? "browser" : "open"));
        actions.append(open);
      }
      if (tab.info) {
        const download = el("button", "btn", "Download");
        download.type = "button";
        download.addEventListener("click", () => { void downloadFile(tab.sid, tab.path, tab.info.name); });
        actions.append(download);
      }
      empty.append(actions);
      panel.append(empty);
    } else if (tab.data.kind === "html" && !tab.source) {
      const frame = el("iframe", "preview-html");
      frame.title = tab.data.name;
      frame.setAttribute("sandbox", "allow-scripts");
      frame.referrerPolicy = "no-referrer";
      frame.src = tab.data.preview_url;
      panel.classList.add("html-document");
      panel.append(frame);
    } else if (tab.data.kind === "pdf") {
      const frame = el("iframe", "preview-pdf");
      frame.title = tab.data.name;
      // Keep Chromium's native, selectable PDF renderer; its navigation chrome is opt-in, not another nested app.
      frame.src = authURL(`/api/sessions/${tab.sid}/pdf?path=${encodeURIComponent(tab.path)}`)
        + `#toolbar=${tab.pdfControls ? 1 : 0}&navpanes=0&pagemode=none&view=FitH`;
      panel.classList.add("pdf-document");
      panel.append(frame);
    } else if (tab.data.kind === "csv") {
      const table = el("table", "data-table");
      for (const [i, row] of tab.data.rows.entries()) {
        const tr = el("tr");
        tr.append(el("th", "", i + 1), ...row.map((cell) => el(i === 0 ? "th" : "td", "", cell)));
        table.append(tr);
      }
      panel.append(el("p", "lede", "Read only · first 1,000 rows / 100 columns"), table);
      if (tab.data.cut) panel.append(el("p", "lede", "More rows available in the downloaded file."));
    } else {
      const md = /\.(md|markdown)$/i.test(tab.data.name);
      const body = el("div", md && !tab.source ? "say preview-markdown" : "preview-source");
      if (md && !tab.source) {
        body.innerHTML = markdown(tab.data.text);
        bindMarkdown(body);
      } else body.innerHTML = codeBlock(tab.data.text, tab.data.name.split(".").pop());
      panel.append(el("p", "lede", `Read only · ${fileSize(tab.data.size)}`), body);
    }
  }
  if (tab.data?.kind === "html" || (tab.data?.kind === "text" && /\.(md|markdown)$/i.test(tab.data.name))) {
    const mode = el("button", "preview-mode", tab.source ? "Rendered" : "Source");
    mode.type = "button";
    const language = tab.data.kind === "html" ? "HTML" : "Markdown";
    mode.setAttribute("aria-label", tab.source ? `Show rendered ${language}` : `Show ${language} source`);
    mode.addEventListener("click", () => {
      savePreviewScroll();
      tab.source = !tab.source;
      tab.panel?.remove();
      tab.panel = null;
      drawFilePreview();
    });
    tools.prepend(mode);
  }
  // Inactive documents stay mounted: detaching a PDF iframe loses its page, selection and zoom.
  const host = $("drawer-body").querySelector(".preview-content") || el("div", "preview-content");
  for (const t of fileTabs) {
    if (!t.panel || t.sid !== tab.sid) { t.panel?.remove(); continue; }
    if (t.panel.parentNode !== host) host.append(t.panel);
    t.panel.hidden = t !== tab;
  }
  openDrawer("files", "File preview", [tabs], [toolbar, host]);
  tab.panel.scrollTop = tab.scroll;
  $("drawer-body").dataset.previewKey = previewKey;
  const selectedTab = tabs.querySelector('[aria-selected="true"]');
  if (focusTabs) selectedTab?.focus({ preventScroll: true });
  selectedTab?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

// The line a search found, cut so the match is in view however long the line, and the match marked. *before* is
// how much leads up to the match: less in the narrow sidebar than in Go anywhere.
function hitLine(line, q, before = 24) {
  let at = q ? line.toLowerCase().indexOf(q) : -1;
  if (at > before) { line = "…" + line.slice(at - before); at = before + 1; }
  const node = el("span", "line");
  if (at < 0) { node.textContent = line; return node; }
  node.append(line.slice(0, at), el("mark", "", line.slice(at, at + q.length)), line.slice(at + q.length));
  return node;
}

function commandPalette() {
  closeMenus();
  let timer, request;
  const cancel = () => { clearTimeout(timer); request?.abort(); };
  openDialog((box, done) => {
    box.setAttribute("aria-label", "Quick switcher");
    box.append(el("h2", "", "Go anywhere"));
    const search = el("input", "palette-search");
    search.type = "search";
    search.placeholder = "Search sessions, projects and actions…";
    search.setAttribute("aria-label", search.placeholder);
    search.setAttribute("role", "combobox");
    search.setAttribute("aria-expanded", "true");
    search.setAttribute("aria-autocomplete", "list");
    search.setAttribute("aria-controls", "palette-results");
    search.autocomplete = "off";
    const results = el("div", "palette-results");
    results.id = "palette-results";
    results.setAttribute("role", "listbox");
    results.setAttribute("aria-label", "Quick switcher results");
    const status = el("p", "lede");
    status.setAttribute("role", "status");
    let choices = [], at = 0, generation = 0;
    let pressing = false, redraw = false, pendingFound = null;
    results.addEventListener("pointerdown", () => { pressing = true; });
    const release = () => {
      pressing = false;
      // Preserve the pressed row until its click fires, even if a search finishes between down and up.
      setTimeout(() => {
        if (redraw && box.open && search.isConnected) draw(pendingFound);
        redraw = false; pendingFound = null;
      });
    };
    box.addEventListener("pointerup", release);
    box.addEventListener("pointercancel", release);
    const run = (item) => { done(null); item.run(); };
    const mark = () => {
      results.querySelectorAll('[role="option"]').forEach((row, i) => {
        row.classList.toggle("on", i === at);
        row.setAttribute("aria-selected", String(i === at));
        if (i === at) {
          search.setAttribute("aria-activedescendant", row.id);
          row.scrollIntoView({ block: "nearest" });
        }
      });
      if (!choices.length) search.removeAttribute("aria-activedescendant");
    };
    const draw = (found = null) => {
      if (pressing) { redraw = true; pendingFound = found; return; }
      const q = search.value.trim().toLowerCase();
      const matches = (text) => text.toLowerCase().includes(q);
      const projects = view.overview?.projects || [];
      const sessions = found ? found.hits : sessionGroups(view.overview).flatMap((p) => p.sessions || [])
        .sort((a, b) => (b.updated || 0) - (a.updated || 0));
      const groups = [
        ["Sessions", sessions.filter((s) => found || matches(s.title || "")).slice(0, 40).map((s) => ({
          label: s.title || "(no title)", detail: s.project || "No project", line: found ? s.line : "",
          run: () => guard(openSession)(s.id),
        }))],
        ["Projects", (found ? found.projects : projects.filter((p) => projectMatches(p, q))).filter((p) => !p.missing)
          .slice(0, 20).map((p) => ({ label: p.name, detail: short(p.path), run: () => guard(openFolder)(p.path) }))],
        ["Actions", [
          ...(matches("Filter sessions") ? [{ label: "Filter sessions", detail: "Search in the sidebar",
            run: filterSessions }] : []),
          ...(view.overview?.no_project?.archived && matches("Archived conversations")
            ? [{ label: "Archived conversations", detail: String(view.overview.no_project.archived),
              run: () => showArchived(view.overview.no_project) }] : []),
          ...(matches("New conversation Start without a project") ? [{ label: "New conversation",
            detail: "Start without a project", run: () => newConversation() }] : []),
          ...(window.freehandWorkbench?.actions() || []).filter((a) => matches(a.label + " " + a.detail)),
          ...COMMANDS.filter(([name, desc]) => matches(name + " " + desc)).map(([name, detail]) => ({
            label: name, detail, hint: name === "/new" ? `${MOD}N` : "", run: () => runCommand(name),
          })),
        ]],
      ];
      choices = [];
      results.replaceChildren();
      for (const [title, items] of groups) {
        if (!items.length) continue;
        results.append(el("h3", "model-heading", title));
        for (const item of items) {
          const i = choices.length;
          choices.push(item);
          const button = el("button", "palette-option");
          button.type = "button";
          button.tabIndex = -1;
          button.id = `palette-option-${i}`;
          button.setAttribute("role", "option");
          // a row's own shortcut is always shown; the Enter mark only on the row Enter would open
          const name = el("span", "name", item.label);
          // found in the conversation, not the title: the line it is in tells two sessions with like titles apart
          const main = item.line ? el("span", "main") : name;
          if (item.line) { button.classList.add("hit"); main.append(name, hitLine(item.line, q)); }
          button.append(main, el("small", "", item.detail), el("kbd", item.hint ? "" : "enter", item.hint || "↵"));
          button.addEventListener("click", () => run(item));
          button.addEventListener("pointermove", () => { at = i; mark(); });
          results.append(button);
        }
      }
      at = 0;
      status.textContent = choices.length ? "↑ ↓ to choose · Enter to open · Esc to close" : "No matches";
      mark();
    };
    search.addEventListener("input", () => {
      const mine = ++generation, q = search.value.trim();
      cancel();
      draw();
      if (!q) return;
      status.textContent = "Searching conversations…";
      timer = setTimeout(async () => {
        try {
          request = new AbortController();
          const found = await api(withCwd(`/api/search?q=${encodeURIComponent(q)}`), undefined, request.signal);
          if (mine === generation && box.open && search.isConnected) draw(found);
        } catch (err) { if (mine === generation && search.isConnected) status.textContent = err.message; }
      }, 160);
    });
    search.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      if (["ArrowDown", "ArrowUp"].includes(event.key)) {
        event.preventDefault();
        at = (at + (event.key === "ArrowDown" ? 1 : choices.length - 1)) % Math.max(1, choices.length);
        mark();
      } else if (event.key === "Enter") { event.preventDefault(); if (choices[at]) run(choices[at]); }
      else if (event.key === "Escape") { event.preventDefault(); done(null); }
    });
    box.append(search, results, status);
    draw();
    setTimeout(() => search.focus());
  }, "palette").finally(cancel);
}

function initPanelResize() {
  for (const [id, prop, min, max, direction] of [
    ["side", "--sidebar-width", 210, 420, 1], ["drawer", "--drawer-width", 340, 900, -1],
  ]) {
    const panel = $(id), handle = el("div", `resize-handle resize-${id}`);
    handle.tabIndex = 0;
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-label", `Resize ${id === "side" ? "sessions sidebar" : "details panel"}`);
    handle.setAttribute("aria-orientation", "vertical");
    const set = (size, save = true) => {
      const reading = readingPosition();
      const limit = id === "drawer" ? Math.min(max, innerWidth - 350) : max;
      size = Math.round(Math.max(min, Math.min(limit, size)));
      $("app").style.setProperty(prop, `${size}px`);
      handle.setAttribute("aria-valuemin", String(min));
      handle.setAttribute("aria-valuemax", String(Math.max(min, limit)));
      handle.setAttribute("aria-valuenow", String(size));
      if (save) keep(`freehand.${id}Width`, size);
      restoreReading(reading);
    };
    const stored = recall(`freehand.${id}Width`, null);
    if (typeof stored === "number") set(stored, false);
    else {
      handle.setAttribute("aria-valuemin", String(min));
      handle.setAttribute("aria-valuemax", String(max));
      handle.setAttribute("aria-valuenow", String(id === "side" ? 264 : 500));
    }
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const start = event.clientX, width = panel.getBoundingClientRect().width;
      handle.setPointerCapture(event.pointerId);
      document.body.classList.add("resizing");
      const move = (e) => set(width + direction * (e.clientX - start));
      const end = () => {
        document.body.classList.remove("resizing");
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("lostpointercapture", end);
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("lostpointercapture", end);
    });
    handle.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      set(event.key === "Home" ? min : event.key === "End" ? max
        : panel.getBoundingClientRect().width + (event.key === "ArrowLeft" ? -20 : 20) * direction);
    });
    handle.addEventListener("dblclick", () => {
      const reading = readingPosition();
      $("app").style.removeProperty(prop);
      keep(`freehand.${id}Width`, null);
      handle.setAttribute("aria-valuenow", String(Math.round(panel.getBoundingClientRect().width)));
      restoreReading(reading);
    });
    panel.append(handle);
  }
  let reading = null;
  log.addEventListener("scroll", () => { reading = readingPosition(); }, { passive: true });
  log.addEventListener("load", () => restoreReading(reading), true);
  log.addEventListener("click", (event) => {
    const summary = event.target.closest("summary");
    if (summary) {
      const before = readingPosition(), fold = summary.parentElement;
      requestAnimationFrame(() => {
        restoreReading(before); reading = readingPosition();
        if (fold.open) {                              // only what the person opened: live work is never animated
          fold.classList.add("unfolding");
          setTimeout(() => fold.classList.remove("unfolding"), 260);
        }
      });
    }
  }, true);
  const resized = new ResizeObserver(() => { restoreReading(reading); reading = readingPosition(); });
  resized.observe(log);
}

// ---- state: the header, the composer's bar ------------------------------------------------------------------------
// One button: send; while the model works and the input is empty, stop. With something typed it sends that to the
// model as it works (steering it where the service can, else for its next step).
function drawSendButton() {
  const busy = Boolean(view.state && view.state.busy);
  const stopping = Boolean(busy && view.state && view.state.stopping);
  const typed = Boolean($("input").value.trim() || view.images.length || view.files.length
                        || pendingAttachments().length);
  const stop = busy && !typed;
  const send = $("send");
  send.disabled = (stop && stopping) || Boolean(pendingAttachments().length);
  send.classList.toggle("stopping", stop && stopping);
  send.classList.toggle("empty", !busy && !typed);
  if (send.classList.contains("stop") !== stop || !send.firstChild) {
    send.classList.toggle("stop", stop);
    send.replaceChildren(icon(stop ? "stop" : "send"));
  }
  send.title = stop ? (stopping ? "Stopping…" : "Stop (Esc)")
    : busy ? "Steer (Enter)"
      : view.state && view.state.elsewhere ? "The model works on this session elsewhere; send once it is done"
        : "Send (Enter)";
  send.setAttribute("aria-label", stop ? (stopping ? "Stopping…" : "Stop") : "Send");
}
function drawStopping() {
  // State refreshes must use the same label path as tool events, not overwrite a model-provided description.
  tick();
  drawSendButton();
  hint();
}
function setStopping(on) {
  if (!view.state) return;
  view.state = { ...view.state, stopping: Boolean(on && view.state.busy) };
  drawStopping();
}
function questionPage(q, index, draft) {
  const body = el("fieldset", "question-body"), options = q.options || [];
  const custom = el("input", "custom-answer");
  body.append(el("legend", "sr raw", q.title));
  const radios = options.map((text, i) => {
    const label = el("label", "answer-choice raw"), radio = el("input", "sr");
    radio.type = "radio";
    radio.name = `question-${index}`;
    radio.value = text;
    radio.onchange = () => { custom.value = ""; };
    label.title = text;
    // Its number until it is chosen, a check after: one mark says both which it is and that it is the pick.
    const mark = el("span", "answer-number", i + 1);
    mark.append(icon("check"));
    label.append(radio, mark, el("span", "answer-text", text));
    body.append(label);
    return radio;
  });
  const other = el("label", "answer-choice custom");
  custom.placeholder = options.length ? "Something else…" : "Type your answer…";
  custom.setAttribute("aria-label", custom.placeholder);
  const pen = el("span", "answer-number");
  pen.append(icon("pencil"), icon("check"));
  other.append(pen, custom);
  body.append(other);
  custom.oninput = () => { for (const radio of radios) radio.checked = false; };
  // An answer taken back before the model read it: the question opens again as it was answered.
  const picked = draft && radios.find((radio) => radio.value === draft);
  if (picked) picked.checked = true;
  else if (draft) custom.value = draft;
  const read = () => radios.find((radio) => radio.checked)?.value || custom.value.trim();
  return { body, read, title: q.title };
}

function questionForm() {
  const form = el("form", "question-card"), bar = el("div", "question-actions");
  form.autocomplete = "off";
  const groups = new Map();
  // Open, the question is a heading over its answers and the fold mark is a small button beside the pager: a
  // question drawn as one wide button took the focus ring of a text field. Folded, one line says what is asked
  // and what is picked so far.
  const header = el("div", "question-head"), toggle = el("button", "question-toggle");
  const title = el("h3", "question-title raw"), brief = el("span", "question-brief raw");
  const preview = el("span", "answer-preview raw"), kicker = el("span", "question-kicker", "Question");
  title.tabIndex = -1;
  toggle.type = "button";
  toggle.append(el("span", "answer-mark"), brief, preview, icon("down"));
  const pager = el("div", "question-pager"), position = el("span");
  const prev = el("button", "icon"), next = el("button", "icon");
  for (const [button, step, label] of [[prev, -1, "Previous question"], [next, 1, "Go to next question"]]) {
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.append(icon(step < 0 ? "back" : "chev"));
    button.onclick = () => move(step);
  }
  pager.append(position, prev, next);
  const note = el("span", "question-label"), skip = el("button", "quiet");
  const submit = el("button", "btn ink"), advance = el("span", "", "Next"), sendLabel = el("span");
  advance.append(icon("chev"));
  submit.append(advance, sendLabel);
  skip.type = "button";
  submit.type = "submit";
  header.append(kicker, pager, note, toggle);
  bar.append(skip, submit);
  form.append(header, title, bar);
  let pages, current, open = !matchMedia("(max-width: 600px)").matches;
  function range(group) {
    const start = pages.indexOf(group.pages[0]) + 1;
    return `${start}–${start + group.pages.length - 1}`;
  }
  function update() {
    const group = current.group, index = pages.indexOf(current), last = current === group.pages.at(-1);
    const many = group.pages.length > 1, separate = groups.size > 1;
    form.dataset.id = group.id;
    form.classList.toggle("collapsed", !open);
    bar.hidden = note.hidden = kicker.hidden = title.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.title = open ? "Hide question" : current.title;
    toggle.setAttribute("aria-label", open ? "Hide question" : "Show question");
    if (title.textContent !== current.title) title.textContent = brief.textContent = current.title;
    const value = open ? "" : current.read();
    if (preview.textContent !== value) preview.textContent = value;
    pages.forEach((p) => { p.body.hidden = !open || p !== current; });
    pager.hidden = !open || pages.length === 1;
    position.textContent = `${index + 1} / ${pages.length}`;
    prev.disabled = group.sending || index === 0;
    next.disabled = group.sending || index === pages.length - 1;
    skip.disabled = group.sending;
    skip.textContent = !many ? "Skip" : separate ? "Skip group" : "Skip all";
    sendLabel.textContent = !many ? "Send answer" : separate ? "Send group" : "Send answers";
    advance.hidden = last;
    sendLabel.hidden = !last;
    submit.disabled = group.sending || !(last ? group.pages.every((p) => p.read()) : current.read());
    // The person can be editing a different group from the one holding up the turn.
    const waiting = pages.find((p) => p.group.wait)?.group;
    if (group.wait) {
      note.textContent = separate && many ? `Waiting for answers ${range(group)}` : "Waiting for your answer.";
    } else {
      const prefix = separate && many ? [`Questions ${range(group)}`, " · "] : [];
      if (!waiting) {
        const status = view.state?.busy ? "Still working. Answer when you can." : "Answer to continue from here.";
        note.replaceChildren(...prefix, status);
      } else if (waiting.pages.length > 1) {
        note.replaceChildren(...prefix, `Waiting for answers ${range(waiting)}`);
      } else {
        const number = pages.indexOf(waiting.pages[0]) + 1;
        note.replaceChildren(...prefix, "Waiting for your answer", ` (${number} / ${pages.length})`);
      }
    }
  }
  function move(step) {
    const target = pages[pages.indexOf(current) + step];
    if (skip.disabled || !target) return;
    current = target;
    update();
    // Never focus an answer field on arrival or open the phone keyboard just to turn a page: the new question
    // takes the focus, so it is read out and Tab goes on to its answers.
    title.focus({ preventScroll: true });
    header.scrollIntoView({ block: "nearest" });
  }
  toggle.onclick = () => { open = !open; update(); };
  form.onkeydown = (event) => {
    if (composing(event) || !open) return;
    if (event.key === "Enter" && event.target.matches("input")) {
      event.preventDefault();
      if (!submit.disabled) form.requestSubmit(submit);
    } else if (event.key === "Escape") {
      event.preventDefault();
      toggle.click();
      toggle.focus();
    }
  };
  // The server lists blocking requests first. Keep the person's page, controls and order across SSE updates.
  form.refreshQuestions = (requests) => {
    for (const [id, group] of groups) {
      if (requests.some((r) => r.id === id)) continue;
      group.pages.forEach((p) => p.body.remove());
      groups.delete(id);
    }
    for (const request of requests) {
      const id = request.id;
      if (!groups.has(id)) {
        const group = { id, sending: false };
        group.pages = request.questions.map((q, i) => ({
          ...questionPage(q, `${id}-${i}`, request.draft?.[i]), group,
        }));
        bar.before(...group.pages.map((p) => p.body));
        groups.set(id, group);
      }
      groups.get(id).wait = request.wait;
    }
    pages = [...groups.values()].flatMap((group) => group.pages);
    if (!pages.includes(current)) current = pages[0];
    update();
  };
  form.reopen = (id) => {
    current = groups.get(id).pages[0];
    open = true;
    update();
    title.focus({ preventScroll: true });
  };
  form.oninput = update;
  form.drafted = () => [...groups.values()].filter((g) => g.sending || g.pages.some((p) => p.read())).map((g) => g.id);
  async function respond(values) {
    const group = current.group, sid = view.session;
    if (group.sending) return;
    group.sending = true;
    update();
    try {
      await api(at("answer"), { id: group.id, answers: values });
    } catch (err) {
      group.sending = false;
      update();
      if (view.session === sid) notice(err.message);
    }
  }
  skip.onclick = () => respond(null);
  form.onsubmit = (event) => {
    event.preventDefault();
    if (submit.disabled || !open) return;
    if (current !== current.group.pages.at(-1)) move(1);
    else respond(current.group.pages.map((p) => p.read()));
  };
  return form;
}

function syncQuestions(state) {
  const box = $("questions"), requests = state?.questions || [];
  box.hidden = !requests.length;
  if (!requests.length) {
    if (box.firstElementChild) box.replaceChildren();
    return;
  }
  if (!box.firstElementChild) box.append(questionForm());
  box.firstElementChild.refreshQuestions(requests);
}

function setState(state) {
  const previous = view.state;
  view.state = state;
  if (syncModels() && state) prefetchModels();
  syncWaiting(state);
  syncQuestions(state);
  queueMicrotask(() => dispatchEvent(new Event("freehand-state")));   // workspace tools follow the current session
  const busy = atWork(state);
  // Opening a different conversation already redraws the list with its selection.
  if (previous && state && state.id === view.session && busy !== atWork(previous) && view.overview) drawSessions();
  else if (view.overview && Boolean(state?.questions?.length) !== Boolean(previous?.questions?.length)) drawActivity();
  if (!$("title").isContentEditable) {                // being renamed: what the person types stays
    $("title").textContent = state?.title || window.freehandI18n.translate("New conversation");
  }
  $("title").classList.toggle("archived", Boolean(state && state.archived));
  drawTitle();
  drawStopping();
  // how long the turn has run, from when it started (the server knows; a page opened mid-turn does not)
  if (busy && state.since) view.turnStart = state.since * 1000;
  setWorking(busy);
  $("composer").classList.toggle("busy", busy);
  drawProjectName();
  drawModel();
  $("more").disabled = !state;
  if (state) $("new").removeAttribute("aria-current"); else $("new").setAttribute("aria-current", "page");
  if (!state) { setChanges(null); hint(); return; }
  hint();
}

function projectName(path) {
  const overview = view.overview;
  if (overview?.project_name && path === overview.cwd) return overview.project_name;
  return overview?.projects?.find((p) => p.path === path)?.name || baseName(path);
}

function projectMatches(p, q) {
  return p.name.toLowerCase().includes(q) || Boolean(p.path && baseName(p.path).toLowerCase().includes(q));
}

function drawProjectName() {
  const state = view.state, crumb = $("crumb");
  crumb.classList.toggle("raw", Boolean(state && state.project !== null));
  crumb.textContent = state ? (state.project === null ? "No project" : projectName(state.project || state.cwd)) : "";
  crumb.title = state?.cwd || "";
  const label = !view.session && log.querySelector(".welcome .where b");
  if (label && place()) label.textContent = projectName(place());
}

// The tab's title: the session's, after a mark while a session works (● ) or one finished unseen (✓ ).
function drawTitle() {
  const st = view.state;
  const rows = sessionGroups(view.overview).flatMap((p) => p.sessions);
  // the open session by its live state: its row is only as fresh as the last overview
  const busy = atWork(st) || rows.some((r) => r.busy && r.id !== view.session);
  const unseen = rows.some(unreadRow);
  document.title = (busy ? "● " : unseen ? "✓ " : "") + (st && st.title ? `${st.title} · Freehand` : "Freehand");
}

// The model and the effort of this session. Before there is one: those a session started here would get, or those
// chosen for it (kept here, and set once the first message makes the session).
// A model's name as people say it: "claude-opus-5-5" is Claude Opus 5.5, a gateway's prefix ("acme-dev-anthropic-")
// and a date suffix dropped. The full name stays in the chip's tooltip and in the picker.
function modelLabel(id) {
  let name = String(id || "").split("/").pop();
  if (/^o\d/i.test(name)) return name;                                   // o3, o4-mini: their own spelling
  const family = name.match(/(claude|gpt|gemini|deepseek|qwen|kimi|grok|llama|mistral|glm|o\d)(?=[-.\d]|$)/i);
  if (family) name = name.slice(family.index);
  name = name.replace(/-(\d{8}|\d{4}-\d{2}-\d{2}|latest|preview)$/i, "");
  const words = name.split("-").filter(Boolean);
  const out = [];
  for (const word of words) {
    const prev = out[out.length - 1];
    if (/^\d{1,2}$/.test(word) && prev && /(^|\D)\d{1,2}$/.test(prev) && !/^gpt$/i.test(prev)) {
      out[out.length - 1] += "." + word;                                   // opus-4-1 is 4.1, k2-0905 a date
    } else out.push(word);
  }
  const brand = { gpt: "GPT", glm: "GLM", deepseek: "DeepSeek", qwen: "Qwen" };
  const label = out.map((w, i) => i === 0 && /^o\d/i.test(w) ? w.toLowerCase()
    : i === 0 && brand[w.toLowerCase()] ? brand[w.toLowerCase()]
    : /^gpt$/i.test(out[i - 1] || "") && /^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
    .replace(/^GPT (\d)/, "GPT-$1");
  return label || String(id || "");
}

// where a model's name comes from, when a gateway puts its own word before it: "acme" for
// acme-gpt-6.1-sol. Two services offering a model of one name are told apart by it.
function modelSource(id) {
  const name = String(id || "").split("/").pop();
  const family = name.match(/(claude|gpt|gemini|deepseek|qwen|kimi|grok|llama|mistral|glm|o\d)(?=[-.\d]|$)/i);
  const prefix = family ? name.slice(0, family.index).replace(/[-_.]+$/, "") : "";
  return prefix.split(/[-_.]/)[0] || (id.includes("/") ? id.split("/")[0] : "");
}

// Discovery replaces the list as a whole. Count once per list, never on a filtered subset of its rows.
const multipleSources = new WeakMap();
function hasMultipleSources(models) {
  if (!models?.length) return false;
  if (!multipleSources.has(models)) {
    const sources = new Set(models.map((id) => modelSource(id).toLowerCase()).filter(Boolean));
    multipleSources.set(models, sources.size > 1);
  }
  return multipleSources.get(models);
}

// Search the full origin even when a single source makes the prefix redundant on screen.
function modelOrigin(id, connection, showPrefix = true) {
  const prefix = showPrefix ? modelSource(id) : "";
  return prefix && connection && prefix.toLowerCase() !== connection.toLowerCase()
    ? `${connection} › ${prefix}` : connection || prefix;
}

// A model's brand icon before its name: Claude's spark, OpenAI's mark. The server works out which (modelicons.py,
// from public catalogs, not a list here); names are asked for in one batch and kept for the page's life.
const modelIcons = new Map();                         // name -> icon ("" for none), once answered
const iconsWanted = new Set(), iconWaiters = new Set();
let iconsAsking = false;
function wantIcons(names, redraw) {
  names.forEach((n) => { if (n && !modelIcons.has(n)) iconsWanted.add(n); });
  if (!iconsWanted.size) return;
  if (redraw) iconWaiters.add(redraw);
  if (iconsAsking) return;
  iconsAsking = true;
  queueMicrotask(async () => {
    const asked = [...iconsWanted];
    iconsWanted.clear();
    const data = await api("/api/model-icons", { models: asked }).catch(() => ({}));
    asked.forEach((n) => modelIcons.set(n, (data.icons && data.icons[n]) || ""));
    iconsAsking = false;
    const waiting = [...iconWaiters];
    iconWaiters.clear();
    waiting.forEach((f) => f());
    wantIcons([]);                                    // what was asked for meanwhile
  });
}

function modelLogo(name, redraw) {
  if (!modelIcons.has(name)) { wantIcons([name], redraw); return null; }
  const slug = modelIcons.get(name);
  if (!slug) return null;
  // a one-colour mark takes the text's colour (light and dark themes); a coloured one keeps its own
  const logo = el("span", slug.endsWith("-color") ? "model-logo" : "model-logo mono");
  logo.style.setProperty("--logo", `url("/api/model-icons/${encodeURIComponent(slug)}.svg")`);
  logo.setAttribute("aria-hidden", "true");
  return logo;
}

function modelName(name, text) {
  const span = el("span", "name");
  const logo = name ? modelLogo(name, () => { if (span.isConnected) span.prepend(modelLogo(name) || ""); }) : null;
  if (logo) span.append(logo);
  span.append(text);
  return span;
}

// The service beside Settings. Where it reports what is left of a plan (/api/workbench/limits), a ring shows its
// shortest limit and hovering lists them all; a service that reports nothing is a name only.
const serviceLimits = { name: null, item: null, at: 0, asking: false, drawn: "" };
function limitName(w) {
  return w.minutes >= 10080 ? "Weekly limit" : w.minutes >= 1440 ? `${Math.round(w.minutes / 1440)}-day limit`
    : w.minutes ? `${Math.round(w.minutes / 60)}h limit` : "Limit";
}
function resetsIn(t) {
  const mins = Math.max(0, Math.round((t * 1000 - Date.now()) / 60000)), d = Math.floor(mins / 1440);
  const h = Math.floor(mins % 1440 / 60), m = mins % 60;
  return `Resets in ${d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`}`;
}
function paintService() {
  const name = serviceLimits.name, item = serviceLimits.item, node = $("service"), card = $("service-card");
  // The quota belongs to the service, even when the connection has a custom display name.
  const label = pickerName() || name;
  const windows = item && item.state === "ok" ? item.windows : [];
  const left = (w) => Math.round(100 - w.used_percent);
  const ring = (n) => {
    const mark = el("span", "quota-ring" + (n <= 10 ? " low" : ""));
    mark.style.setProperty("--left", String(n));
    return mark;
  };
  // the button is rebuilt only when what it shows changed: one rebuilt under the pointer loses the click in progress
  const drawn = JSON.stringify([name, label, windows.map(left)]);
  if (drawn !== serviceLimits.drawn) {
    serviceLimits.drawn = drawn;
    $("service-wrap").hidden = !name;
    node.replaceChildren(el("span", "name raw", label || ""));
    node.title = windows.length ? "" : label !== name ? `${label} · ${name}` : "The service this conversation uses";
    // the shortest window is the one a long task runs into first: of five hours and a week, the five hours
    const first = [...windows].sort((a, b) => (a.minutes || Infinity) - (b.minutes || Infinity))[0];
    if (first) node.prepend(ring(left(first)));
  }
  card.hidden = !windows.length;
  if (!windows.length) return;
  card.replaceChildren(el("b", "", item.plan ? `${name} · ${item.plan}` : name));
  for (const w of windows) {
    const row = el("span", "row");
    row.append(ring(left(w)), el("span", "what", limitName(w)), el("span", "left", `${left(w)}% left`));
    card.append(row);
    if (w.resets_at) card.append(el("span", "when", resetsIn(w.resets_at)));
  }
}
async function drawService(name, fresh = false) {
  const changed = name !== serviceLimits.name;
  if (changed) Object.assign(serviceLimits, { name, item: null, at: 0 });
  paintService();
  // asked when the service changes and again when looked at, at most once a minute (the server keeps it that long)
  if (!name || serviceLimits.asking || !(changed || (fresh && Date.now() - serviceLimits.at > 60000))) return;
  serviceLimits.asking = true;
  try {
    const found = await api("/api/workbench/limits");
    if (name !== serviceLimits.name) return;
    serviceLimits.item = (found.items || []).find((item) => item.service === name) || null;
    serviceLimits.at = Date.now();
    paintService();
  } catch { /* the name stays; a ring that cannot be read is not drawn */ } finally { serviceLimits.asking = false; }
}

function drawModel() {
  const from = view.state || (view.overview && view.overview.ready ? view.overview : {});
  const chip = $("model");
  // what was chosen while the model works shows as what the next message gets
  const next = (view.state ? view.state.pending : view.next) || {};
  const model = next.model || from.model || "", effort = effortNow();
  chip.replaceChildren(modelName(model, modelLabel(model)));
  const source = modelOrigin(model, pickerName(modelConnection()), hasMultipleSources(view.models));
  // with one connection saved, its name tells nothing apart; the tooltip still has it
  const shown = severalConnections() ? source
    : hasMultipleSources(view.models) ? modelSource(model) : "";
  if (shown) chip.append(el("span", "source raw", shown));
  const offered = effortsFor(model);
  if (effort && offered.length) {
    const label = el("span", "effort", effortName(effort, offered));
    if (view.state && next.reasoning_effort && (model !== from.model || effort !== from.reasoning_effort)) {
      // A different model can have a different effort scale.
      if (model === from.model && from.reasoning_effort) {
        label.prepend(effortName(from.reasoning_effort, offered), " → ");
      }
      label.classList.add("pending");
      label.append(" (next turn)");
    }
    chip.append(label);
  }
  chip.title = [model, source, !(next.model || next.reasoning_effort) ? "Model and reasoning effort"
    : view.state ? "Set when the model is done, for your next message" : "For the session your message starts",
  view.state?.account || ""].filter(Boolean).join("\n");          // which key and endpoint: asked, not always said
  chip.append(icon("down"));
  // whose plan or key the open conversation uses (or a new one would), beside Settings where it is changed
  drawService(from.service || "");
  chip.hidden = !from.model;
}

function hint() {
  const busy = view.state && view.state.busy;
  const stopping = busy && view.state && view.state.stopping;
  const left = stopping ? "Stopping…"
    : busy ? (view.state && view.state.steer ? `Enter steers · ${MOD}Enter queues · Esc stops`
      : `Enter sends for the next step · ${MOD}Enter queues · Esc stops`)
    : view.state && view.state.elsewhere ? "Working in another Freehand window or terminal: followed here as it goes"
      : `Enter sends · ${MOD}Enter queues · Shift+Enter new line`;
  $("hint").replaceChildren(el("span", "", left));
}

// ---- the sidebar --------------------------------------------------------------------------------------------------
async function loadOverview(cwd, current = () => true, refreshSidebar = true) {
  // Another choice can arrive while a refresh waits. Asking about the old project before the last choice
  // settles would make its answer stale and send the first message to the old project.
  while (cwd === undefined && view.opening) await view.opening.catch(() => {});
  const req = (loadOverview.req = (loadOverview.req || 0) + 1);
  const target = view.sessionProject;
  const folder = target ? target.path : view.cwd;
  const where = (loadOverview.where = cwd === undefined ? folder : cwd);
  const query = new URLSearchParams();
  if (where === null) query.set("no_project", "1");
  else if (where) query.set("cwd", where);
  const waiting = (loadOverview.waiting ||= new Map());
  waiting.set(req, Date.now());
  let data;
  try {
    data = await api("/api/state" + (String(query) ? `?${query}` : ""));
  } finally {
    waiting.delete(req);
    if (loadOverview.again) queueMicrotask(() => {
      if (loadOverview.again) pollOverview(true);
    });
  }
  // An answer is left out when a later one is already shown or the page has since asked about another folder, not
  // because a later request was made: where an overview takes seconds, requests overlap, and waiting for the last
  // of them kept a session off the sidebar long after an answer that listed it had arrived (#1083).
  if (req < (loadOverview.shown || 0) || where !== loadOverview.where || !current()) return data;
  // A live reply can request another refresh while its session's first project lookup is still pending.
  if (cwd === undefined && target && target !== view.sessionProject && where !== view.cwd) return data;
  loadOverview.shown = req;
  noticeFinished(data);
  if (view.cwd !== data.cwd && target?.path !== data.cwd) loadCommands(data.cwd);
  const previousName = pickerName();
  if (view.sidebar && !refreshSidebar) {
    // A changed overview (for example, a turn from a second window) invalidates the open list, not every tick.
    const { kind, group } = view.sidebar;
    const summary = (o) => kind === "projects"
      ? [o.projects_total, o.projects.map((p) => [p.path, p.name, p.count, p.archived, p.missing])]
      : sessionGroups(o).find((p) => p.path === group.path);
    refreshSidebar = JSON.stringify(summary(view.overview)) !== JSON.stringify(summary(data));
  }
  view.overview = data;
  if (view.next?.model && view.next.models_scope !== data.models_scope) {
    delete view.next.model;                          // a draft's model belongs to the connection it was picked on
    delete view.next.models_scope;
    keep("next", view.next);
  }
  syncModels();
  const moved = view.cwd !== data.cwd;
  view.cwd = data.cwd;
  drawProjectName();
  if (moved) queueMicrotask(() => dispatchEvent(new Event("freehand-state")));
  if (!view.models) prefetchModels();               // so the model picker opens with its list
  try { localStorage.setItem("freehand.cwd", data.cwd); } catch { /* not kept */ }
  applyTheme(data.theme);
  if (!view.state || pickerName() !== previousName) drawModel();
  $("about").textContent = "";                        // the version is in Settings, About
  drawSessions();
  if (view.sidebar && refreshSidebar) loadSidebarPage();
  return data;
}

// What the sidebar's timer asks. An answer still on its way is waited for: asking again every three seconds of a
// server that takes longer than that only gives it more to do. Half a minute on, the answer is taken not to be coming.
// Each request is waited for by its own age: one that hangs must not hold the timer back once a later one is answered.
function pollOverview(changed = false) {
  // A burst of session events should leave connections free for typing, saving and opening a session. Unlike
  // a timer tick, a change during a slow request needs one more read after the current answer is shown.
  if (changed) loadOverview.again = true;
  const now = Date.now();
  for (const asked of (loadOverview.waiting || new Map()).values()) if (now - asked < 30000) return;
  const refreshSidebar = Boolean(loadOverview.again);
  loadOverview.again = false;
  loadOverview(undefined, undefined, refreshSidebar).catch(() => {});
}

function sessionGroups(data) {
  return [...(data?.no_project ? [data.no_project] : []), ...(data?.projects || [])];
}

function activityRows(data) {
  return [...sessionGroups(data).flatMap((g) => g.sessions), ...(data?.pinned || []), ...(data?.activity || [])];
}

// Sessions that worked when the sidebar was last drawn and do not now: finished, here or elsewhere. The open one
// says so itself (its turn_end); the others, with notifications on, through the system.
function noticeFinished(data) {
  const rows = activityRows(data);
  const busy = new Set(rows.filter((r) => r.busy).map((r) => r.id));
  const before = view.busyIds;
  view.busyIds = busy;
  if (!before) return;
  for (const id of before) {
    const row = rows.find((r) => r.id === id);
    if (!busy.has(id) && row && id !== view.session) ended(id, row.title, "The model is done.");
  }
}

// The slash commands that are messages (the person's own, the project's, the skills), for the / menu.
let commandRequest = 0;
async function loadCommands(cwd = view.cwd) {
  const request = ++commandRequest;
  const query = new URLSearchParams(cwd === null ? { no_project: "1" } : { cwd: cwd || "" });
  if (view.session) query.set("session", view.session);
  const data = await api(`/api/commands?${query}`).catch(() => null);
  if (request === commandRequest) view.commands = data?.commands || [];
}

// Which sessions the person has seen finished, kept in this browser: a session that ends while they are elsewhere
// gets a green dot until they open it. One met for the first time counts as seen as it is.
const seen = (() => { try { return JSON.parse(localStorage.getItem("freehand.seen") || "{}"); } catch { return {}; } })();
function markSeen(id, at) {
  const updated = Math.max(seen[id] || 0, at || Date.now() / 1000);
  if (seen[id] === updated) return;
  seen[id] = updated;
  // The storage mirror diffs the entire dictionary. Write once for all the rows drawn together.
  if (markSeen.pending) return;
  markSeen.pending = true;
  queueMicrotask(() => {
    markSeen.pending = false;
    keep("freehand.seen", seen);
  });
}

// Undoing "Mark reviewed" in Activity: the time it was seen goes back to what it was (0, never, makes it unread).
function unmarkSeen(id, at) {
  seen[id] = at || 0;
  try { localStorage.setItem("freehand.seen", JSON.stringify(seen)); } catch { /* private mode: in memory only */ }
}

// A manual reminder, unlike a completion in the background, survives redraws of the open session.
// Opening it again or marking it reviewed replaces this sentinel with a timestamp via markSeen.
const MANUAL_UNREAD = -1;
const readingSession = (id) => id === view.session && !document.hidden && seen[id] !== MANUAL_UNREAD;
// A slow overview can arrive on either side of a turn boundary. Only the open session has a live stream.
const liveRow = (s) => s.id === view.session && view.state?.id === s.id;
const rowBusy = (s) => liveRow(s) ? atWork(view.state) : s.busy;

function sessionTime(s) {
  if (!rowBusy(s)) return when(s.asked || s.updated);
  // Tool updates are not new turns. Either the stream or the saved request can have the newer start.
  const since = liveRow(s) ? view.state.since : null;
  return when(Math.max(since || 0, s.asked || 0) || s.updated);
}

const unreadRow = (s) => !rowBusy(s) && s.id in seen && !readingSession(s.id)
  && (seen[s.id] === MANUAL_UNREAD || s.updated > seen[s.id] + 1);

// Something left in a session's input, kept in this browser (the server does not know of it)
function hasDraft(id) {
  return Boolean((drafts[id] || "").trim() || draftImages[id]?.length || draftFiles[id]?.length);
}

function sessionRow(s, meta = sessionTime(s), project = false) {
  if (!(s.id in seen) || readingSession(s.id)) markSeen(s.id, s.updated);
  const busy = rowBusy(s), unread = unreadRow(s);
  const drafted = !busy && !unread && hasDraft(s.id);
  const row = el("div", "row" + (s.id === view.session ? " current" : "") + (busy ? " busy" : "")
    + (s.pinned ? " pinned" : ""));
  row.setAttribute("role", "button");
  if (s.id === view.session) row.setAttribute("aria-current", "page");
  if (s.id === historyRequest?.id) row.setAttribute("aria-busy", "true");
  row.classList.toggle("unread", unread);
  row.tabIndex = 0;
  if (busy || unread) {
    const dot = el("span", "dot " + (busy ? "working" : "unread"));
    // the sidebar is drawn again every few seconds: the flow keeps its phase from the clock, so it never jumps
    if (busy) dot.style.animationDelay = `-${(Date.now() % 5200) / 1000}s`;
    dot.title = busy ? "working" : "Needs review";
    dot.setAttribute("role", "img");
    dot.setAttribute("aria-label", dot.title);
    row.append(dot);
  } else if (drafted) {                              // in the dot's place: the dots say more, and win
    const pen = icon("pencil");
    pen.classList.add("draft");
    pen.setAttribute("role", "img");
    pen.setAttribute("aria-label", "draft in its input");
    pen.removeAttribute("aria-hidden");
    row.append(pen);
  }
  row.classList.toggle("drafted", drafted);
  const more = el("button", "icon x");
  more.type = "button";
  more.setAttribute("aria-label", `Menu of ${s.title || "this session"}`);
  more.dataset.menu = `session:${s.id}`;
  if (document.querySelector(".pop") && view.menuFrom?.dataset.menu === more.dataset.menu) more.classList.add("open");
  more.append(icon("more"));
  more.addEventListener("click", (event) => {
    event.stopPropagation();
    popMenu(more, sessionMenu(s.id, s.title, s, more));
  });
  const name = el("span", s.title ? "name raw" : "name", s.title || "(no title)");
  if (s.pinned) {
    const pin = icon("pin");
    pin.setAttribute("aria-label", "pinned");
    pin.setAttribute("role", "img");
    name.prepend(pin);
  }
  // the dot already says a conversation is working: the row keeps its time rather than repeating it in words
  const info = el("span", "meta", s.archived ? `archived · ${meta}` : meta);
  if (s.question_count && s.id !== view.session) {
    // a label in the time's place: the conversation goes nowhere until its questions are answered
    const many = s.question_count > 1;
    info.textContent = many ? `${s.question_count} to answer` : "To answer";
    info.title = many ? `${s.question_count} questions for you` : "1 question for you";
    info.classList.add("asks");
  } else if (project && meta !== "No project") info.classList.add("raw");
  row.append(name, info, more);
  const open = () => {
    $("app").classList.remove("nav");
    drawSideButtons();
    if (historyRequest?.id !== s.id) guard(openSession)(s.id);
  };
  row.addEventListener("click", open);
  // a right-click (or the keyboard's menu key) opens the row's own menu, where a desktop app has it
  row.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    closeMenus();
    popMenu(more, sessionMenu(s.id, s.title, s, more));
  });
  row.title = s.title || "";                          // the whole name, where the row cuts it
  row.addEventListener("keydown", (event) => {
    if (event.target !== row) return;
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); }
    if (!view.sidebar && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const rows = [...$("sessions").querySelectorAll(".row")];
      const next = rows[rows.indexOf(row) + (event.key === "ArrowDown" ? 1 : -1)];
      if (next) next.focus(); else if (event.key === "ArrowUp" && !find.parentNode.hidden) find.focus();
    }
  });
  return row;
}

// When the rows are out of sight, working takes priority over finished but unread.
function addFoldedDot(label, sessions) {
  const working = sessions.filter(rowBusy).length;
  const fresh = sessions.filter(unreadRow).length;
  if (!working && !fresh) return;
  const dot = el("span", "dot " + (working ? "working" : "unread"));
  if (working) dot.style.animationDelay = `-${(Date.now() % 5200) / 1000}s`;
  dot.title = working ? `${plural(working, "conversation")} working`
    : `${plural(fresh, "conversation")} finished since you last looked`;
  dot.setAttribute("role", "img");
  dot.setAttribute("aria-label", dot.title);
  label.after(dot);
}

function drawConversationDot() {
  const label = $("conversations-heading");
  label.parentElement.querySelector(".dot")?.remove();
  if (view.sectionsFolded.has("conversations")) addFoldedDot(label, view.overview?.no_project?.sessions || []);
}

function renameProject(p) {
  // A sidebar refresh while the menu was open may have replaced its row.
  const head = document.querySelector(`[data-menu="project:${CSS.escape(p.path)}"]`)?.closest(".proj-head");
  const label = head?.querySelector(".name");
  if (!label) return;
  const field = el("input");
  field.setAttribute("aria-label", "Project name");
  field.placeholder = "Use folder name";
  field.value = p.name;
  field.addEventListener("click", (event) => event.stopPropagation());
  field.addEventListener("contextmenu", (event) => event.stopPropagation());
  field.addEventListener("keydown", (event) => {
    if (event.key === "F2") event.preventDefault();  // not the session title while editing a project
    if (composing(event)) return;
    if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault();
      if (event.key === "Escape") field.value = p.name;
      head.focus();
    }
  });
  field.addEventListener("blur", guard(async () => {
    field.replaceWith(label);
    const name = field.value.trim();
    if (name === p.name) return;
    await api("/api/projects/rename", { path: p.path, name });
    await loadOverview();
  }), { once: true });
  label.replaceWith(field);
  field.focus();
  field.select();
}

function projectHead(p, open, browse = false) {
  const head = el("div", "proj-head");
  head.setAttribute("role", "button");
  head.tabIndex = 0;
  head.title = short(p.path) + (p.missing ? " (this folder is gone)" : "");
  const tools = el("span", "tools");
  const tool = (name, label, action) => {
    const button = el("button", "icon");
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.append(icon(name));
    button.addEventListener("click", (event) => { event.stopPropagation(); action(button); });
    tools.append(button);
  };
  tool("more", "Project menu", (button) => popMenu(button, [
    ...(p.missing ? [] : [
      ["New conversation here", () => openFolder(p.path)],
      ["Rename…", () => renameProject(p)],
    ]),
    ["Copy its path", () => copy(p.path, "path copied")],
    ...(p.archived ? [[`Archived sessions (${p.archived})…`, () => showArchived(p)]] : []),
    "-", ["Remove from the sidebar", () => removeProject(p)],
  ]));
  tools.querySelector("button").dataset.menu = `project:${p.path}`;
  if (!p.missing) tool("plus", `New conversation in ${p.name}`, () => openFolder(p.path));
  // a closed folder for a folded project, an open one for a project whose conversations show
  const mark = icon(open ? "folderOpen" : "folder");
  mark.classList.add("fold-mark");
  head.append(mark, el("span", "name raw", p.name), tools);
  if (browse) {
    head.classList.add("row", "folder");
    head.classList.toggle("current", open);
    tools.before(el("span", "meta", plural(p.count, "session")));
  } else if (!open) addFoldedDot(head.querySelector(".name"), p.sessions);
  const fold = () => {
    if (browse) { browseSidebar("sessions", p); return; }
    if (open) view.folded.add(p.path); else view.folded.delete(p.path);
    keep("folded", [...view.folded]);
    drawSessions();
  };
  head.addEventListener("click", fold);
  head.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    closeMenus();
    tools.querySelector("button").click();
  });
  head.addEventListener("keydown", (event) => {
    if (event.target !== head || composing(event)) return;
    if (!p.missing && event.key === "F2") {
      event.preventDefault();
      renameProject(p);
    } else if (event.key === " " || event.key === "Enter") { event.preventDefault(); fold(); }
  });
  return head;
}

// Keep the selected item in a short list without expanding every row before it.
function recent(items, kind, selected) {
  const limit = view.overview?.sidebar_limits?.[kind] ?? 8;
  const rows = items.slice(0, limit);
  const current = items.find(selected);
  if (current && !rows.includes(current)) rows[limit - 1] = current;
  return rows;
}

function appendSessions(box, group) {
  const kind = group.path === null ? "conversations" : "sessions";
  const rows = recent(group.sessions, kind, (s) => s.id === view.session);
  for (const s of rows) box.append(sessionRow(s));
  if (!rows.length) box.append(el("div", "none", group.archived ? `Only archived ${kind}` : `No ${kind} yet`));
  if (group.count > rows.length) box.append(viewAll(kind, group));
}

function viewAll(kind, group) {
  const button = el("button", "all", `View all ${kind}`);
  button.append(icon("chev"));
  button.dataset.browse = group?.path || kind;
  button.addEventListener("click", () => browseSidebar(kind, group));
  return button;
}

// A project reached through All projects goes back to the same filtered list, then to the original sidebar.
function browseSidebar(kind, group) {
  if (!find.parentNode.hidden) search(false);
  const parent = view.sidebar, scroll = $("sessions").scrollTop;
  const total = group?.count ?? view.overview.projects_total;
  // The overview already carries the first page. Show it while checking for edits from another window.
  const rows = kind === "projects" ? view.overview.projects
    : sessionGroups(view.overview).find((p) => p.path === group.path)?.sessions || [];
  if (parent) parent.request = null;
  view.sidebar = { kind, group, parent, scroll, query: "", rows, total, matches: rows.length ? total : undefined };
  showSidebarPage();
  loadSidebarPage();
}

function backSidebar() {
  const { parent, scroll, kind, group } = view.sidebar;
  view.sidebar = parent;
  if (parent) {
    showSidebarPage();
    loadSidebarPage();
  } else {
    drawSessions();
    const target = [...$("sessions").querySelectorAll("[data-browse]")]
      .find((b) => b.dataset.browse === (group?.path || kind));
    target?.focus({ preventScroll: true });
  }
  $("sessions").scrollTop = scroll;
}

function showSidebarPage() {
  const { kind, query } = view.sidebar;
  const field = $("history-find");
  field.value = query;
  field.placeholder = `Search ${kind}`;
  field.setAttribute("aria-label", field.placeholder);
  drawSessions();
  $("sessions").scrollTop = 0;
  $("history-back").focus({ preventScroll: true });
}

async function loadSidebarPage(more = false) {
  const page = view.sidebar;
  // A slow response is still useful. Collapse refreshes into one follow-up rather than discarding every answer.
  if (page.request) {
    page.request.refresh = true;
    return;
  }
  const { kind, group, rows, query } = page;
  const params = new URLSearchParams({ kind, q: query });
  if (group?.path) params.set("path", group.path);
  if (more) params.set("offset", rows.length);
  else if (page.pages) params.set("pages", page.pages);
  const request = page.request = {};
  const retry = page.failed;
  page.failed = false;
  try {
    const path = `/api/sidebar?${params}`;
    const data = await api(kind === "projects" ? withCwd(path) : path);
    if (page !== view.sidebar || page.request !== request) return;
    page.pages = more ? page.pages + 1 : page.pages || 1;
    request.unchanged = !more && !retry && page.total === data.total && page.matches === data.matches
      && JSON.stringify(rows) === JSON.stringify(data.rows);
    page.rows = more ? rows.concat(data.rows) : data.rows;
    page.matches = data.matches;
    page.total = data.total;
  } catch {
    if (page !== view.sidebar || page.request !== request) return;
    page.failed = true;
  }
  page.request = null;
  if (!request.unchanged) drawSessions();
  if (request.refresh) loadSidebarPage();
  if (request.scrolled) loadMoreSidebar();
}

function sidebarPeriod(s, today) {
  if (s.pinned) return "Pinned";
  const days = Math.round((today - new Date(s.asked * 1000).setHours(0, 0, 0, 0)) / 86400000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days <= 7 ? "Previous 7 days" : "Earlier";
}

function drawSidebarPage(page) {
  const { kind, group, rows, total } = page;
  const title = kind === "projects" ? "All projects" : kind === "conversations" ? "Conversations" : group.name;
  const count = kind === "sessions" ? plural(total, "session") : total;
  const name = el("span", kind === "sessions" ? "name raw" : "name", title);
  $("history-back").replaceChildren(icon("back"), name, el("span", "meta", count));
  const list = $("history-list"), today = new Date().setHours(0, 0, 0, 0);
  list.replaceChildren();
  let previous;
  for (const item of rows) {
    const period = kind === "projects" ? "Recently active" : sidebarPeriod(item, today);
    if (period !== previous) list.append(el("div", "period", period));
    previous = period;
    list.append(kind === "projects" ? projectHead(item, item.path === place(), true)
      : sessionRow(item));
  }
  if (page.failed) {
    const retry = el("button", "quiet", "Try again");
    retry.addEventListener("click", () => loadSidebarPage());
    list.append(retry);
  } else if (!rows.length) {
    const empty = page.query ? "No matches" : `No ${kind} yet`;
    list.append(el("div", "empty", page.matches === undefined ? "Loading…" : empty));
  }
}

function drawSessions() {
  const active = document.activeElement, root = $("sessions"), scroll = root.scrollTop;
  if (active?.matches(".proj-head input")) return;  // polling must not discard a name being edited
  const focused = root.contains(active) ? active.closest?.(".row, .proj-head") : null;
  const menu = focused?.querySelector("[data-menu]")?.dataset.menu;
  drawSessionLists();
  if (menu && menu !== view.menuFrom?.dataset.menu) {
    const button = [...root.querySelectorAll("[data-menu]")].find((b) => b.dataset.menu === menu);
    const target = active.tagName === "BUTTON" ? button : button?.closest(".row, .proj-head");
    target?.focus({ preventScroll: true });
    root.scrollTop = scroll;
  }
}

function drawSessionLists() {
  const conversations = $("conversation-list"), list = $("project-list"), results = $("session-search");
  const pinnedList = $("pinned-list");
  pinnedList.replaceChildren();
  conversations.replaceChildren();
  list.replaceChildren();
  results.replaceChildren();
  $("sidebar-history").hidden = !view.sidebar;
  if (view.sidebar) {
    for (const id of SECTIONS) $(id).hidden = true;
    results.hidden = true;
    drawSidebarPage(view.sidebar);
    drawActivity();
    drawTitle();
    return;
  }
  $("history-list").replaceChildren();
  const q = view.filter.trim().toLowerCase();
  // conversations outside a project are listed once there are some: an empty heading is not worth its room
  const loose = view.overview?.no_project;
  const none = !loose || (!loose.sessions.length && !loose.archived);
  const pinned = view.overview?.pinned || [];
  $("pinned").hidden = Boolean(q) || !pinned.length;
  $("conversations").hidden = Boolean(q) || none;
  $("projects").hidden = Boolean(q);
  results.hidden = !q;
  stackHeads();
  const projects = view.overview?.projects || [];
  if (q) {                                            // search spans both lists, including their archived sessions
    const found = view.found && view.found.q === q ? view.found : null;
    const named = found ? found.projects : projects.filter((p) => projectMatches(p, q) && !p.missing);
    for (const p of named) {
      const row = el("div", "row project");
      row.setAttribute("role", "button");
      row.tabIndex = 0;
      row.title = short(p.path);
      row.append(icon("chev"), el("span", "name raw", p.name), el("span", "meta", plural(p.count || 0, "session")));
      const go = () => { search(false); openFolder(p.path); };
      row.addEventListener("click", go);
      row.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); go(); } });
      results.append(row);
    }
    const hits = found ? found.hits.map((s) => [s, s.project])
      : sessionGroups(view.overview).flatMap((p) => p.sessions.filter((s) => (s.title || "").toLowerCase().includes(q)
        || projectMatches(p, q)).map((s) => [s, p.name])).sort((a, b) => b[0].asked - a[0].asked);
    for (const [s, name] of hits) {
      const row = results.appendChild(sessionRow(s, name, true));
      if (s.line) { row.classList.add("hit"); row.querySelector(".name").after(hitLine(s.line, q, 12)); }
    }
    if (!hits.length && !named.length) results.append(el("div", "empty", found ? "No session matches." : "Searching…"));
    drawActivity();
    return;
  }
  for (const s of pinned) pinnedList.append(sessionRow(s, s.project, true));
  if (!none) appendSessions(conversations, loose);
  drawConversationDot();
  const shown = recent(projects, "projects", (p) => p.path === place());
  for (const p of shown) {
    const open = !view.folded.has(p.path);
    const box = el("section", "proj" + (open ? " open" : "") + (p.path === place() ? " here" : ""));
    box.append(projectHead(p, open));
    if (open) appendSessions(box, p);
    list.append(box);
  }
  if (!projects.length) list.append(el("div", "none", "No projects yet"));
  if ((view.overview?.projects_total ?? projects.length) > shown.length) list.append(viewAll("projects"));
  drawActivity();
  drawTitle();
  markStuck();
}

// The sidebar's three headings stay in sight: one whose list is above the fold stacks at the top, one whose list is
// below it at the bottom. Clicked there it scrolls to its list; in its place it folds the list away.
const SECTIONS = ["pinned", "conversations", "projects"];
function stackHeads() {
  const shown = SECTIONS.filter((id) => !$(id).hidden);
  for (const id of SECTIONS) {
    const head = $(id).querySelector(".side-head"), at = shown.indexOf(id);
    head.style.setProperty("--above", String(Math.max(at, 0)));
    head.style.setProperty("--below", String(Math.max(shown.length - 1 - at, 0)));
  }
}

// where a heading is now against where it would be without sticking: "top", "bottom" or ""
function stuck(id) {
  const head = $(id).querySelector(".side-head"), mark = $(id).querySelector(".side-mark");
  if (!mark || $(id).hidden) return "";
  const at = head.getBoundingClientRect().top, natural = mark.getBoundingClientRect().bottom;
  return natural > at + 1 ? "bottom" : natural < at - 1 ? "top" : "";
}

function markStuck() {
  for (const id of SECTIONS) {
    if ($(id).hidden) continue;
    const where = stuck(id), head = $(id).querySelector(".side-head");
    head.classList.toggle("stuck-top", where === "top");
    head.classList.toggle("stuck-bottom", where === "bottom");
  }
}

function setupSection(id) {
  const box = $(id), head = box.querySelector(".side-head"), root = $("sessions");
  head.before(el("div", "side-mark"));
  head.querySelector("h2").after(icon("chev"));    // after the name, as a hint: the name keeps its place
  head.setAttribute("role", "button");
  head.tabIndex = 0;
  const fold = (on) => {
    box.classList.toggle("folded", on);
    head.setAttribute("aria-expanded", String(!on));
    if (on) view.sectionsFolded.add(id); else view.sectionsFolded.delete(id);
    keep("sectionsFolded", [...view.sectionsFolded]);
    if (id === "conversations") drawConversationDot();
  };
  const act = () => {
    const where = stuck(id);
    if (where) {                                      // out of its place: bring its list into sight, unfolded
      if (box.classList.contains("folded")) fold(false);
      const above = Number(head.style.getPropertyValue("--above") || 0);
      const offset = box.querySelector(".side-mark").getBoundingClientRect().bottom - root.getBoundingClientRect().top;
      root.scrollTo({ top: root.scrollTop + offset - above * head.offsetHeight, behavior: "smooth" });
    } else fold(!box.classList.contains("folded"));
    markStuck();
  };
  head.addEventListener("click", (event) => { if (!event.target.closest(".side-tools")) act(); });
  head.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target === head) { event.preventDefault(); act(); }
  });
  box.classList.toggle("folded", view.sectionsFolded.has(id));
  head.setAttribute("aria-expanded", String(!view.sectionsFolded.has(id)));
}

// Pinned sessions can appear both in their group and at the top of the sidebar.
function drawActivity() {
  const counted = new Set();
  let answers = 0, running = 0, unread = 0;
  for (const s of activityRows(view.overview)) {
    if (counted.has(s.id)) continue;
    counted.add(s.id);
    // A conversation can still be working, or have finished with a question draft open.
    if (liveRow(s) ? view.state.questions?.length : s.question_count) answers++;
    if (rowBusy(s)) running++;
    else if (unreadRow(s)) unread++;
  }
  const link = $("inbox");
  link.classList.toggle("quiet-nav", !answers && !running && !unread);
  link.classList.toggle("live", running > 0);
  const badge = (kind, label, count) => {
    const node = link.querySelector(`.badge.${kind}`);
    node.hidden = !count;
    node.textContent = count > 99 ? "99+" : String(count || "");
    if (kind === "asks" && count) node.prepend(icon("questionCircle"));
    node.title = `${label}: ${count}`;
    node.setAttribute("aria-label", node.title);
  };
  badge("asks", freehandI18n.tr("To answer"), answers);
  badge("running", "Running", running);
  badge("unread", "Needs review", unread);
}

// Archived sessions stay out of both lists until restored from their menu.
const showArchived = guard(async (p) => {
  const { hits } = await api(p.path === null ? "/api/archived?no_project=1"
    : `/api/archived?path=${encodeURIComponent(p.path)}`);
  const title = p.path === null ? "Archived conversations" : `Archived in ${p.name}`;
  const id = await choose(title, "Open one, then Unarchive it from its menu to list it again.",
    hits.map((s) => ({ value: s.id, label: s.title || "(no title)", detail: sessionTime(s) })));
  if (id) await openSession(id);
});

function sessionMenu(id, title, flags = {}, anchor = $("more"), extra = []) {
  const markUnread = () => {
    unmarkSeen(id, MANUAL_UNREAD);
    drawSessions();
    dispatchEvent(new Event("freehand-read-change"));
  };
  return [
    ["Rename", () => renameSession(id, title)],
    ...(flags.archived ? [] : [[flags.pinned ? "Unpin" : "Pin to the top", () => flagSession(id, "pinned",
                                                                                         !flags.pinned)]]),
    ...(flags.archived || atWork(flags) || unreadRow(flags) ? [] : [["Mark as unread", markUnread]]),
    [flags.archived ? "Unarchive" : "Archive", () => flagSession(id, "archived", !flags.archived)],
    [extra.length ? "More actions…" : "Export…", () => popMenu(anchor, [
      ...extra,
      ["Export as a web page", () => { void exportSession(id); }],
      ["Export as Markdown", () => { void exportSession(id, "md"); }],
    ])],
    "-",
    ["Delete", () => deleteSession(id, title), "danger"],
  ];
}

const flagSession = guard(async (id, name, on, undone = false) => {
  const data = await api(`/api/sessions/${id}/flag`, { name, on });
  if (id === view.session) setState(data.state);
  await loadOverview();
  if (view.found) find.dispatchEvent(new Event("input"));     // a search showing it: found again, as it now is
  // archiving takes the session out of sight: one click brings it back, without a search for it
  toast(name === "pinned" ? (on ? "pinned to the top of the list" : "unpinned")
    : on ? "archived: out of the list, and found by search" : "back in the list",
  name === "archived" && on && !undone ? ["Undo", () => flagSession(id, name, false, true)] : null);
});

const renameSession = guard(async (id, title) => {
  const name = await askText("Rename", "A title for this session.", title || "", { action: "Rename" });
  if (!name) return;
  const data = await api(`/api/sessions/${id}/title`, { title: name });
  if (id === view.session) setState(data.state);
  await loadOverview();
});

const deleteSession = guard(async (id, title) => {
  const sure = await confirmDialog("Delete this session?", `“${title || id}”\nIt is moved to the trash folder in `
    + "Freehand's home, not erased. The files it changed stay as they are.", "Delete", { danger: true });
  if (!sure) return;
  view.deleting = id;                                 // its "deleted" event is this tab's own doing
  await api(`/api/sessions/${id}/delete`, {});
  const wasOpen = id === view.session;
  if (wasOpen) clearSession();
  await loadOverview();
  toast("moved to the trash", ["Undo", guard(async () => {
    const back = await api("/api/workbench/restore", { session: null, id });
    await loadOverview();
    if (wasOpen && !view.session) await openSession(back.id);
    toast("restored");
  })]);
});

const NEEDS_MODEL = "Connect a model to send this. Your message stays here until you do.";

// *still*: the same page drawn again in place (after Settings changed), not a new session arriving: it does not write
// itself again
let setupSeen = false;
function welcome(still = false) {
  const box = el("div", "welcome");
  const brand = el("div", "welcome-brand");
  for (const theme of ["light", "dark"]) {
    const logo = el("img", `on-${theme}`);
    logo.src = `logo-on-${theme}.svg`;
    logo.alt = "Freehand";
    brand.append(logo);
  }
  box.append(brand);
  const ready = !view.overview || view.overview.ready;
  if (ready && $("notice").querySelector("[data-needs-model]")) notice("");   // connected: said and done
  if (!ready) {
    box.append(el("h2", "welcome-title", "Connect a model to start"));
    // the services as Models offers them, each with its brand; one opens Models on adding it
    const setup = el("div", "setup");
    setup.append(el("p", "setup-lede", "Pick the service you have an account with."));
    const tiles = el("div", "setup-tiles");
    for (const [name, detail, tab] of [
      ["ChatGPT", "Use your ChatGPT plan", "chatgpt"],
      ["OpenAI", "API key", "openai"],
      ["Anthropic", "Claude models", "anthropic"],
      ["More services", "DeepSeek, Gemini, Kimi…", "more"]]) {
      const tile = el("button", "setup-tile");
      tile.type = "button";
      tile.dataset.service = tab;
      let mark;
      if (tab === "more") {
        mark = el("span", "svc-mark");
        mark.append(icon("plus"));
      } else mark = serviceTile(tab, name);
      const words = el("span", "words");
      words.append(el("b", "", name), el("span", "", detail));
      tile.append(mark, words, icon("chev"));
      tile.addEventListener("click", () => connect(tab));
      tiles.append(tile);
    }
    setup.append(tiles, el("p", "setup-note", "Freehand talks to the service directly, with your own account or key."));
    box.append(setup);
    // The page has just been opened and nothing can be sent yet: the cursor does not wait in the message box, though
    // typing still goes there. Whoever then starts or opens a conversation has it there, as ever.
    if (!setupSeen) setTimeout(() => {
      if (box.isConnected && !view.session && document.activeElement === input && !input.value) input.blur();
    });
    setupSeen = true;
    return box;
  }
  const title = el("h2", "welcome-title welcome-tagline");
  const lettering = el("img");
  lettering.src = "welcome-tagline.svg";
  lettering.alt = "Give the model a freehand!";
  title.append(lettering);
  box.append(title);
  if (!still) window.freehandWelcomeMotion?.(box);
  if (view.overview) {                                // the next session's project, or its own persistent folder
    const where = el("button", "chip where");
    where.type = "button";
    const at = place();
    where.title = at === null ? "Each conversation has its own local folder" : short(at);
    // no project is just a conversation, not a place to "work in"
    if (at === null) where.append(icon("folder"), el("b", "", "Conversation"), icon("chev"));
    else where.append(icon("folder"), el("span", "", "Work in"), el("b", "raw", projectName(at)), icon("chev"));
    // chosen, and its sessions and state still on their way: the name is already its own, and shows it is coming
    if (view.going) { where.classList.add("loading"); where.setAttribute("aria-busy", "true"); }
    where.addEventListener("click", () => pickProject(where));
    box.append(where);
  }
  return box;
}

// The welcome page's project picker: a panel of its own, as the model picker is, so that a long list scrolls under
// a search while "Add a project…" stays in reach, and it opens on whichever side of the chip has room.
function pickProject(anchor) {
  if (toggleMenuClosed(anchor)) return;
  closeMenus();
  view.menuFrom = anchor;
  anchor.setAttribute("aria-expanded", "true");
  const projects = sessionGroups(view.overview).filter((p) => !p.missing);
  const pop = el("div", "pop projects-menu");
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Choose a project");
  pop.tabIndex = -1;
  const search = el("input");
  search.type = "search";
  search.placeholder = "Search projects";
  search.setAttribute("aria-label", "Search projects");
  search.autocomplete = "off";
  const list = el("div", "project-list");
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Projects");
  const add = el("button", "project-add");
  add.type = "button";
  add.append(icon("plus"), el("span", "menu-label", "Add a project…"));
  add.addEventListener("click", () => { closeMenus(); addProject(); });
  const folders = el("button", "project-add");
  folders.type = "button";
  folders.append(icon("folder"), el("span", "menu-label", "Additional folders…"));
  folders.addEventListener("click", () => { closeMenus(); additionalDirectories("manage"); });
  let shown = [], at = -1;
  const pick = (p) => { closeMenus(); openFolder(p.path); };
  const mark = () => list.querySelectorAll("button").forEach((b, i) => {
    b.classList.toggle("on", i === at);
    if (i === at) b.scrollIntoView({ block: "nearest" });
  });
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    shown = projects.filter((p) => !q || `${p.name} ${p.path || ""}`.toLowerCase().includes(q));
    list.replaceChildren();
    shown.forEach((p, i) => {
      const current = p.path === place();
      const row = el("button", (current ? "current" : "") + (p.path === null ? " loose" : ""));
      row.type = "button";
      row.tabIndex = -1;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(current));
      row.title = p.path === null ? "Each conversation has its own local folder" : p.path;
      const text = el("span", "project-text");
      const label = p.path === null ? el("span", "menu-label", "Conversation") : el("span", "menu-label raw", p.name);
      text.append(label, el("span", "overview-hint", p.path === null ? "Its own folder" : short(p.path)));
      row.append(icon("folder"), text);
      if (current) row.append(icon("check"));
      row.addEventListener("click", () => pick(p));
      row.addEventListener("pointermove", () => { if (at !== i) { at = i; mark(); } });
      list.append(row);
    });
    if (!shown.length) list.append(el("p", "empty", "No project matches"));
    at = q ? (shown.length ? 0 : -1) : shown.findIndex((p) => p.path === place());
    mark();
  };
  const keys = (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (shown.length) at = (at + (event.key === "ArrowDown" ? 1 : shown.length - 1 + (at < 0 ? 1 : 0)))
        % shown.length;
      mark();
    } else if (event.key === "Enter" && shown[at] && !event.target.closest?.(".project-add")) {
      event.preventDefault();
      pick(shown[at]);
    }
  };
  pop.addEventListener("keydown", keys);
  search.addEventListener("input", draw);
  const searchable = projects.length > 6;             // a handful is read at a glance; a search would only crowd it
  if (searchable) pop.append(search);
  pop.append(list, add);
  if (view.cwd) pop.append(folders);
  draw();
  document.body.append(pop);
  const box = anchor.getBoundingClientRect();
  const chrome = pop.offsetHeight - list.offsetHeight;
  const want = Math.min(list.scrollHeight, 320);
  const roomBelow = innerHeight - box.bottom - 16, roomAbove = box.top - 16;
  // below the chip, as its chevron says, over the composer, when a fair part of the list fits there: above, it
  // would cover the page's title
  const below = roomBelow >= Math.min(want + chrome, 260) || roomBelow >= roomAbove;
  list.style.maxHeight = `${Math.max(96, Math.min(want, (below ? roomBelow : roomAbove) - chrome))}px`;
  const left = Math.min(Math.max(box.left + box.width / 2 - pop.offsetWidth / 2, 8), innerWidth - pop.offsetWidth - 8);
  pop.style.left = `${left}px`;
  pop.style.top = `${below ? box.bottom + 6 : Math.max(box.top - pop.offsetHeight - 6, 8)}px`;
  growFrom(pop, box, left, below);
  mark();
  (searchable ? search : pop).focus({ preventScroll: true });
  watchMenu(pop, anchor);
  return pop;
}

// ---- sessions -----------------------------------------------------------------------------------------------------
let sessionLoad = 0;
let sessionReady = null;
let historyRequest = null;

// Invalidate outstanding work at the click, but keep the visible conversation live until its replacement is ready.
function beginNavigation(reading = null) {
  sessionLoad += 1;
  // Ignoring a stale answer alone leaves a connection occupied on every click through a slow list.
  historyRequest?.controller.abort();
  historyRequest = reading;
  for (const button of $("sessions").querySelectorAll('[data-menu^="session:"]')) {
    const row = button.closest(".row");
    if (reading && button.dataset.menu === `session:${reading.id}`) row.setAttribute("aria-busy", "true");
    else row.removeAttribute("aria-busy");
  }
  clearTimeout(changedTimer);
  if (sessionReady) sessionReady();                   // close() does not settle a wait for the first event
  return sessionLoad;
}

function stopListening() {
  clearTimeout(view.assetTimer);
  clearTimeout(changedTimer);
  view.assetTimer = null;
  view.assetTicket = "";
  notice("");
  if (dialog.open && dialog.classList.contains("rewind-dialog")) dialogResolve?.(null);
  view.reconnecting = false;
  if (view.stream) view.stream.close();
  view.stream = null;
  view.sentPics = null;
  view.sessionProject = null;
}

// What is typed (and the images attached) belongs to the session it was typed in, a new session included: switching
// keeps it there and brings back the other one's.
const drafts = (() => { try { return JSON.parse(localStorage.getItem("freehand.drafts") || "{}"); } catch { return {}; } })();
const draftImages = recall("freehand.draftImages", {}), draftFiles = recall("freehand.draftFiles", {});
function restoreImageURLs(images) {
  for (const image of images) {
    const mime = image.mime || (/\.png$/i.test(image.name) ? "image/png" : "image/jpeg");
    image.url = `data:${mime};base64,${image.data}`;
  }
}
for (const images of Object.values(draftImages)) restoreImageURLs(images);
const draftKey = () => view.session || `new:${place() || ""}`;
let draftTimer = 0;
let firstSendDraft = null;
let draftReady = false;
const draftsTouched = new Set();                      // only these are this tab's to write: another tab has its own
// The same for attachments. Their lists change in place, and a file's preview is added to it later, so what tells is a
// copy of them as this tab last loaded or saved them.
const copyAttachments = (all) => Object.fromEntries(
  Object.entries(all).map(([key, list]) => [key, list.map((item) => ({ ...item }))]));
const attachmentsSaved = { "freehand.draftImages": copyAttachments(draftImages),
                           "freehand.draftFiles": copyAttachments(draftFiles) };
const sameAttachments = (a = [], b = []) => a.length === b.length
  && a.every((item, i) => Object.keys({ ...item, ...b[i] }).every((k) => item[k] === b[i][k]));
function saveAttachments(name, all, accepted) {
  const before = attachmentsSaved[name], now = copyAttachments(all);
  const changed = Object.keys({ ...before, ...now }).filter((key) => !sameAttachments(before[key], now[key]));
  attachmentsSaved[name] = now;
  if (!changed.length) return;
  const stored = recall(name, {});
  for (const key of changed) {
    // Do not remove attachments another tab replaced while the first send was pending.
    if (key === accepted?.key && !sameAttachments(stored[key], before[key])) continue;
    if (now[key]?.length) stored[key] = now[key]; else delete stored[key];
  }
  keep(name, stored);
}
function saveDrafts({ accepted } = {}) {
  clearTimeout(draftTimer);
  try {
    const pending = firstSendDraft;
    const edited = pending && draftsTouched.has(pending.key);
    const stored = JSON.parse(localStorage.getItem("freehand.drafts") || "{}");
    for (const key of draftsTouched) {
      delete stored[key];  // Reinsert edits at the end: the cap below evicts in key order.
      if (key in drafts) stored[key] = drafts[key];
    }
    draftsTouched.clear();
    // Keep an unacknowledged first attachment in the recovery copy, not in the live composer.
    if (pending?.text && (edited || (pending.savedKey !== pending.key && !(pending.key in stored)))) {
      pending.savedKey = pending.key;
      pending.savedText = [pending.text, drafts[pending.key]].filter(Boolean).join("\n\n");
      stored[pending.key] = pending.savedText;
    }
    const keys = Object.keys(stored);
    for (const key of keys.slice(0, Math.max(0, keys.length - 40))) delete stored[key];   // bounded
    localStorage.setItem("freehand.drafts", JSON.stringify(stored));
    const withPending = (all, items) => items?.length
      ? { ...all, [pending.key]: [...items, ...(all[pending.key] || [])] } : all;
    saveAttachments("freehand.draftImages", withPending(draftImages, pending?.images), accepted);
    saveAttachments("freehand.draftFiles", withPending(draftFiles, pending?.files), accepted);
  } catch { /* full or private */ }
}
function syncAttachments(name, before, stored) {
  const all = name === "freehand.draftImages" ? draftImages : draftFiles;
  const saved = attachmentsSaved[name];
  // Only apply changes from this event. Large images can be saved on the server but absent from localStorage.
  for (const key of Object.keys({ ...before, ...stored })) {
    if (key === draftKey() || sameAttachments(before[key], stored[key])) continue;
    // A slow read still owns its arrays, and a local edit may be waiting for the save timer.
    if (attachmentReads.some((r) => r.key === key && !r.error) || !sameAttachments(all[key], saved[key])) continue;
    const list = stored[key];
    if (list?.length) {
      if (all === draftImages) restoreImageURLs(list);
      all[key] = list;
      saved[key] = list.map((item) => ({ ...item }));  // a later save here must not write it back
    } else {
      delete all[key];
      delete saved[key];
    }
  }
}
addEventListener("storage", (event) => {               // edits in another tab: known here, for a switch to it
  if (event.key !== "freehand.drafts" && !Object.hasOwn(attachmentsSaved, event.key)) return;
  try {
    const stored = JSON.parse(event.newValue || "{}");
    if (event.key !== "freehand.drafts") {
      syncAttachments(event.key, JSON.parse(event.oldValue || "{}"), stored);
    } else {
      for (const key of Object.keys(drafts)) {
        if (!(key in stored) && !draftsTouched.has(key)) delete drafts[key];
      }
      for (const [key, text] of Object.entries(stored)) {
        if (!draftsTouched.has(key) && key !== draftKey()) drafts[key] = text;
      }
    }
    if (view.overview) drawSessions();               // a pen may have come or gone
  } catch { /* not ours to read */ }
});
// a reload or a closed window within the wait would lose the last words typed
addEventListener("pagehide", saveDrafts);
function keepDraft() {
  // Opening a session on page load leaves an empty composer behind, not a cleared new conversation draft.
  // Keep edits made while the session is still loading.
  if (!draftReady && !input.value && !view.images.length && !view.files.length) return;
  draftReady = true;
  window.freehandSuggestions?.draftChanged();
  const key = draftKey(), had = hasDraft(key);
  if ((drafts[key] || "") !== input.value) {
    draftsTouched.delete(key);  // Several edits can share a save timer.
    draftsTouched.add(key);
  }
  if (input.value) drafts[key] = input.value; else delete drafts[key];
  if (view.images.length || pendingAttachments().some((r) => r.image)) draftImages[key] = view.images;
  else delete draftImages[key];
  if (view.files.length || pendingAttachments().some((r) => !r.image)) draftFiles[key] = view.files;
  else delete draftFiles[key];
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDrafts, 300);
  // the first character typed, or the last one taken out, moves the session in the sidebar and puts its pen on or off
  if (view.session && view.overview && had !== hasDraft(key)) drawSessions();
}
function bringDraft() {
  draftReady = true;
  hidePopup();
  const key = draftKey();
  backlog.at = -1;
  input.value = drafts[key] || "";
  view.images = draftImages[key] || [];
  view.files = draftFiles[key] || [];
  drawThumbs();
  grow();
}

// Text that comes back to the input (a rewound message, messages a stop left unsent) goes before what is being
// typed there, never in its place.
function putInInput(text) {
  const typed = input.value;
  setInput(text + (typed.trim() ? "\n\n" + typed : ""), text.length);
  backlog.at = -1;
  grow();
}

// *loading*: the page has just loaded, and the input is empty because nothing has been brought to it yet, not
// because the draft of the new session was taken out
// *going*: the project being opened (openFolder). The draft before is kept where it was written, and from here the
// page is on the project: the welcome names it, and its draft is the one brought.
function clearSession(loading = false, going = null) {
  // The visible session can already belong to a different project than the sidebar. New follows the session.
  const target = view.sessionProject;
  if (!going && target && target.path !== view.cwd) return openFolder(target.path, target.loading);
  window.freehandSuggestions?.leave();
  if (!loading) keepDraft();
  if (going) view.going = going;
  keep("freehand.lastSession", "");
  beginNavigation();
  stopListening();
  clearTimeout(view.retryTimer);
  clearTimeout(view.retrySettle);
  Object.assign(view, { retry: null, callNodes: new Set(), session: null, stream: null, replayed: null,
    text: null, tool: null, group: null, waiting: [], userMessages: new Set(), sent: [], phase: "Thinking",
    asks: new Map() });
  bringDraft();
  setWorking(false);
  closeDrawer();
  if (location.hash) history.pushState(null, "", location.pathname);
  log.replaceChildren(welcome());
  toBottom();
  findAgain();
  setState(null);
  window.freehandSuggestions?.resume();
  if (loading && view.cwd && view.overview?.trust === true) {
    api("/api/warm-snapshot", { cwd: view.cwd }).catch(() => {});
  }
  if (view.overview) drawSessions();
  // drawn again under a menu opened meanwhile (a project that has loaded): the menu keeps the focus, and stays open
  if (!document.querySelector(".pop")) $("input").focus();
}

// A quick reopen can see the same return as the live stream while the draft is still saving.
const restoredReturns = new Set();
function restoreFollowups(events, opened = false) {
  const unseen = events.filter((ev) => !restoredReturns.has(ev.return_id));
  if (!unseen.length) return;
  // A live return can coincide with identical text in the active composer. Only a newly opened
  // background draft could have picked up another tab's save through a storage event.
  const source = opened && !draftsTouched.has(view.session) ? view.session : null;
  const imported = (ev, key, value) => window.freehandStorage.importedReturn(ev.return_id, key, source, value);
  const texts = unseen.filter((ev) => !imported(ev, "freehand.drafts", input.value)).flatMap((ev) => ev.texts);
  if (texts.length) restoreUserMessage(texts.join("\n\n"));
  for (const ev of unseen) {
    if (!ev.images?.length || imported(ev, "freehand.draftImages", view.images)) continue;
    for (const image of ev.images) {
      view.images.push({ ...image, url: image.url || `data:image/png;base64,${image.data}` });
    }
  }
  drawThumbs();
  const ids = unseen.map((ev) => ev.return_id).filter(Boolean);  // older services only send the live event
  if (ids.length) {
    for (const id of ids) restoredReturns.add(id);
    saveDrafts();
    window.freehandStorage.ackReturns(view.session, ids, {
      "freehand.drafts": input.value, "freehand.draftImages": view.images,
    });
  }
  notice("Queued messages were not sent; they are back in the input.");
}

function drawOpening(data, opened = false) {
  setState(null);
  drawHistory(data.history, atWork(data.state), data.older, data.previews);
  // The journal records a manual retry but not its first response event.
  if (data.state?.busy && data.state.resuming != null) {
    view.phase = data.state.resuming ? "Retrying…" : "Thinking";
  }
  setState(data.state);
  if (data.returned?.length) restoreFollowups(data.returned, opened);
  view.replyTurn = data.said_turn;
  if (data.said) show({ type: "text", delta: data.said, buffered: true });
}

// carry: the session is being made for what is in the input (picking a model, sending): the text and the images
// stay where they are, instead of the input showing the new session's empty draft
async function openSession(id, carry = false, onOpen) {
  window.freehandSuggestions?.leave();
  const focusStart = typeof document === "undefined" ? null : document.activeElement;
  const controller = new AbortController();
  let load = beginNavigation({ id, controller });
  const current = () => load === sessionLoad;
  const timeout = setTimeout(() => controller.abort(), 30000);
  let data;
  try {
    data = await api(`/api/sessions/${id}?history=recent`, undefined, controller.signal);
    if (!data.asset_ticket) {
      throw new Error("This page is from a server that does not issue session tickets; reload it.");
    }
  } catch (err) {
    if (!current()) return false;
    historyRequest = null;
    drawSessions();
    window.freehandSuggestions?.resume();
    if (controller.signal.aborted) {
      throw Object.assign(new Error("The conversation took too long to open. Try again."), { code: "timeout" });
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
  if (!current()) return false;
  load = ++sessionLoad;   // Also retire work started on the visible conversation during the read.
  historyRequest = null;
  stopListening();
  view.assetTicket = String(data.asset_ticket);
  scheduleAssetTicket(id, data.asset_ticket_expires_in);
  const switching = view.session !== id;
  if (switching) {
    closeDrawer();
    if (carry) {
      const from = draftKey();
      delete drafts[from];
      draftsTouched.add(from);
      delete draftImages[from];
      delete draftFiles[from];
      view.session = id;
      onOpen?.(id);                              // The draft has moved even if navigation interrupts the stream.
      keepDraft();
    } else {
      keepDraft();
      view.session = id;
      bringDraft();
    }
  }
  // Retire the previous project's lookup only after saving its draft under the original key.
  view.going = null;
  view.opening = null;
  markSeen(id);
  keep("freehand.lastSession", id);
  if (location.hash !== `#${id}`) history.pushState(null, "", `#${id}`);    // Back goes to the one before
  drawOpening(data, switching && !carry);
  window.freehandSuggestions?.resume();
  // Focus the loaded conversation now, not after the stream handshake: the person may navigate while it connects.
  if (typeof document === "undefined" || document.activeElement === focusStart
    || document.activeElement === document.body) $("input").focus();
  const project = data.state.project === undefined ? data.state.cwd : data.state.project;
  loadCommands(project);
  drawSessions();  // A slow or missing folder must not delay the selection.
  // A slow project list must not delay the first live reply. Refreshes meanwhile need the new folder too.
  if (project !== view.cwd) {
    const target = view.sessionProject = { path: project };
    // A new conversation in this project can take over the lookup before it finishes.
    target.loading = loadOverview(project, () => view.sessionProject === target || view.opening === target.loading);
    target.loading.catch(() => {}).finally(() => {
      if (view.sessionProject === target) view.sessionProject = null;
    });
  }
  refreshChanged();
  await new Promise((resolve) => {                // the stream is listening before anything is sent to the session
    const stream = new EventSource(authURL(`/api/sessions/${id}/events?after=${data.seq}`));
    view.stream = stream;
    const ready = () => {
      if (sessionReady === ready) sessionReady = null;
      resolve();
    };
    sessionReady = ready;
    let greeted = false, bufferedThrough = 0;
    stream.onmessage = (message) => {
      if (view.session !== id || view.stream !== stream) {
        stream.close();
        ready();
        return;
      }
      const ev = JSON.parse(message.data);
      if (ev.type === "question_drafts") {
        // Only the IDs go back to the host. Unsubmitted answers stay in this window.
        const ids = $("questions").firstElementChild?.drafted() || [];
        api(at("question-draft"), { check: ev.check, ids }).catch((err) => {
          if (view.stream === stream) notice(err.message);
        });
        return;
      }
      if (typeof notice === "function" && view.reconnecting) { view.reconnecting = false; notice(""); }
      if (ev.type === "hello") {
        if (ev.snapshot) drawOpening({ ...ev.snapshot, state: ev.state });
        else if (greeted && !ev.resumed) {             // older servers cannot replace an expired snapshot in place
          if (!historyRequest) guard(openSession)(id);
          return;
        }
        greeted = true;
        bufferedThrough = ev.seq;                    // missed events follow hello, before any live ones
      } else if (ev.type === "text" && ev.seq <= bufferedThrough) ev.buffered = true;
      show(ev);
      ready();
    };
    stream.onerror = () => {
      if (greeted && view.stream === stream && typeof notice === "function") {
        view.reconnecting = true;
        notice("Connection interrupted — reconnecting…");
        // The browser gives up when the server refuses (it restarted with a new address) and keeps trying while it
        // is gone: either way, ask the server, and say what the person can do, or pick up again once it is back.
        if (stream.readyState === EventSource.CLOSED) watchServer(id, stream);
      }
      ready();
    };
  });
  if (!current()) return false;
  return true;
}

function watchServer(id, stream) {
  const check = async () => {
    if (view.stream !== stream || view.session !== id) return;
    try {
      await api("/api/ping");
      if (view.stream !== stream || view.session !== id) return;
      view.reconnecting = false;
      notice("");
      if (!historyRequest) guard(openSession)(id);       // back: the session again, as it now is
    } catch (err) {
      if (view.stream !== stream || view.session !== id) return;
      notice(err.message);
      if (err.code === "gone") setTimeout(check, 3000);
    }
  };
  setTimeout(check, 1000);
}

async function createSession(picker) {
  const extra = window.freehandNewSession?.() || {};      // a worktree of its own, chosen under the message
  const create = () => api("/api/sessions", { ...locationBody(), ...extra, picker });
  const made = (id) => {
    dispatchEvent(new CustomEvent("freehand-session-created", { detail: { id, ...extra } }));
    return id;
  };
  try {
    return made((await create()).id);
  } catch (err) {
    if (err.code !== "needs_trust") throw err;
    // the folder on a line of its own, where it can be read, and what trusting it does and does not mean
    const about = el("div");
    const folder = el("div", "trust-folder");
    folder.title = err.project;
    folder.append(icon("folder"), el("span", "", short(err.project)));
    about.append(folder, el("p", "", "Either way, commands run with your permissions: Freehand has no sandbox. "
      + "Use a container for code you do not trust."));
    const trusted = await choose("Do you trust the files in this folder?", about, [
      { value: true, label: "Yes, I trust this folder", detail: "Its AGENTS.md and project skills are loaded" },
      { value: false, label: "No", detail: "Its AGENTS.md and project skills are left out" }]);
    if (trusted === null) return null;
    await api("/api/trust", { cwd: view.cwd, trusted });
    return made((await create()).id);
  }
}

async function ensureSession(onOpen, selection) {
  if (view.session) return true;
  const load = sessionLoad;
  // the project just chosen, not the one before it; if it does not open the message is given back, not sent there
  if (view.opening && !(await view.opening.then(() => true, () => false))) return false;
  if (load !== sessionLoad) return false;                 // navigation while waiting must not redirect this send
  const id = await createSession(selection?.picker);
  if (!id || load !== sessionLoad) return false;   // Navigation must not carry a different conversation's draft.
  if (!(await openSession(id, true, onOpen))) return false;
  const chosen = selection?.next || view.next || {};
  view.next = null;
  keep("next", null);
  for (const key of ["model", "reasoning_effort"]) {
    if (chosen[key] && chosen[key] !== view.state[key]
        && (key !== "model" || chosen.models_scope === view.state.models_scope)) {
      const { state } = await api(at("config"), { key, value: chosen[key] });
      if (view.session !== id) return false;         // Do not apply settings or send to a different conversation.
      setState(state);
    }
  }
  return true;
}

// ---- the composer -------------------------------------------------------------------------------------------------
const input = $("input");

// ↑ and ↓ go through what you sent, as in a shell and in the terminal: this session's messages first (read back from
// the session, so in any browser), then what this browser sent in other sessions. Past the newest, ↓ brings back
// what you were typing.
const SENT_KEY = "freehand.sent";
let backlog = { at: -1 };
function sentElsewhere() {
  try {
    const all = JSON.parse(localStorage.getItem(SENT_KEY) || "[]");
    return Array.isArray(all) ? all.filter((t) => typeof t === "string") : [];
  } catch {
    return [];
  }
}
function rememberSent(text) {
  const all = sentElsewhere().filter((t) => t !== text);
  all.push(text);
  try { localStorage.setItem(SENT_KEY, JSON.stringify(all.slice(-100))); } catch { /* full or private */ }
}
// Returns whether it moved through the history; when not, the key moves the caret as usual.
function backlogStep(older) {
  const before = input.value.slice(0, input.selectionStart), after = input.value.slice(input.selectionEnd);
  // a draft is left only from its very start (a long line wraps: ↑ first goes up its rows); a recalled message
  // from its first line, as before
  if (older && backlog.at < 0 && before) return false;
  if (older ? before.includes("\n") : backlog.at < 0 || after.includes("\n")) return false;
  if (backlog.at < 0) {
    backlog = { at: -1, draft: input.value, cursor: log.querySelector(".earlier")?.cursor, list: [] };
    appendSent(backlog, view.sent);
  }
  const next = backlog.at + (older ? 1 : -1);
  if (next >= backlog.list.length && !backlog.cursor) return false;
  backlog.at = next;
  if (next < backlog.list.length) showBacklog();
  else if (!backlog.loading) void olderInputs(backlog);
  return true;
}
function appendSent(browse, sent) {
  const fallback = browse.cursor ? [] : sentElsewhere().reverse();
  browse.list = [...new Set([...browse.list, ...sent.slice().reverse(), ...fallback])];
}
function showBacklog() {
  setInput(backlog.at < 0 ? backlog.draft : backlog.list[backlog.at]);
  grow();
}
async function olderInputs(browse) {
  // Repeated arrows move the requested position while one fetch is pending. A new draft or session wins.
  const load = sessionLoad;
  const current = () => load === sessionLoad && backlog === browse && browse.at >= browse.list.length;
  browse.loading = true;
  try {
    while (browse.cursor && current()) {
      const page = await api(`/api/sessions/${view.session}?history=sent&before=${encodeURIComponent(browse.cursor)}`);
      if (!current()) return;
      if (document.activeElement !== input) { browse.at = -1; return; }
      browse.cursor = page.older;
      appendSent(browse, page.sent);
    }
    browse.at = Math.min(browse.at, browse.list.length - 1);
    showBacklog();
  } catch (err) {
    if (current()) { browse.at = browse.list.length - 1; toast(err.message); }
  } finally {
    browse.loading = false;
  }
}
// What the page puts in the input, through the editing commands, so Cmd+Z takes it back.
function setInput(text, caret = text.length) {
  window.freehandSuggestions?.editing();
  view.settingInput = true;
  input.focus();
  input.setSelectionRange(0, input.value.length);
  const done = text ? document.execCommand("insertText", false, text) : document.execCommand("delete");
  if (!done) input.value = text;
  view.settingInput = false;
  input.setSelectionRange(caret, caret);
}

function grow() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, innerHeight * 0.4)}px`;
  $("composer").classList.toggle("shell", input.value.startsWith("!"));
  drawSendButton();
  keepDraft();
}

function revealLastLine() {
  // Leave the bottom padding visible too, but never pull a mid-draft edit to the end.
  if (input.selectionStart === input.value.length) input.scrollTop = input.scrollHeight;
}

// Shift+Enter inside a list: the next line starts with the next marker ("1. " -> "2. ", "- " -> "- "), and on an
// item left empty it ends the list instead, as text editors do. Returns null outside a list.
function continueList(text, at) {
  const start = text.lastIndexOf("\n", at - 1) + 1;
  const end = text.indexOf("\n", at) < 0 ? text.length : text.indexOf("\n", at);
  const m = /^(\s*)(?:(\d{1,3})([.)])|([-*•]))( +)/.exec(text.slice(start, end));
  if (!m || at < start + m[0].length) return null;
  if (!text.slice(start + m[0].length, end).trim()) {
    return { start, end: start + m[0].length, text: "" };
  }
  const marker = m[2] !== undefined ? `${Number(m[2]) + 1}${m[3]}` : m[4];
  const insert = `\n${m[1]}${marker}${m[5]}`;
  return { start: at, end: at, text: insert };
}

function drawThumbs() {
  drawSendButton();
  keepDraft();
  const box = $("thumbs");
  box.replaceChildren();
  box.hidden = !view.images.length && !view.files.length && !attachmentReads.some((r) => r.key === draftKey());
  view.files.forEach((file, i) => {
    if (file.path) { box.append(localFileCard(file, i)); return; }
    const chip = el("span", "file");
    chip.dataset.characters = file.text.length;
    chip.title = fileTip(file.name, file.text.length);
    const type = el("span", "attachment-type");
    type.innerHTML = fileIcon(file.name);
    chip.append(type, el("span", "file-name", file.name),
                el("small", "sub", `Contents · ${file.size ? fileSize(file.size) : file.text.length + " chars"}`));
    const remove = el("button", "icon");
    remove.type = "button";
    remove.title = "Remove";
    remove.setAttribute("aria-label", `Remove ${file.name}`);
    remove.append(icon("close"));
    remove.addEventListener("click", () => { view.files.splice(i, 1); drawThumbs(); input.focus(); });
    chip.append(remove);
    box.append(chip);
  });
  view.images.forEach((image, i) => {
    const figure = el("figure", "image-thumb");
    const preview = el("button", "image-preview");
    preview.type = "button";
    const size = image.originalSize > image.size ? `${fileSize(image.originalSize)} → ${fileSize(image.size)}`
      : image.size ? fileSize(image.size) : "";
    preview.title = image.name + (size ? " · " + size : "");
    preview.setAttribute("aria-haspopup", "dialog");
    const img = el("img");
    img.src = image.url;
    img.alt = image.name;
    preview.append(img);
    preview.addEventListener("click", viewPicture);
    const remove = el("button", "icon image-remove");
    remove.type = "button";
    remove.title = "Remove";
    remove.setAttribute("aria-label", `Remove the image ${image.name}`);
    remove.append(icon("close"));
    remove.addEventListener("click", () => {
      const [gone] = view.images.splice(i, 1);
      if (gone?.url?.startsWith("blob:")) URL.revokeObjectURL(gone.url);
      drawThumbs();
      input.focus();
    });
    figure.append(preview, remove);
    box.append(figure);
  });
  for (const read of attachmentReads.filter((r) => r.key === draftKey())) {
    const chip = el("span", "file" + (read.error ? " bad" : " reading"));
    chip.append(el("span", "file-name", read.name), el("small"));
    function describeRead() {
      const error = read.limit ? freehandI18n.tr("Too large · limit $1", fileSize(read.limit))
        : read.error && freehandI18n.translate(read.error);
      chip.title = read.name + (error ? " · " + error : "");
      chip.querySelector("small").textContent = error || freehandI18n.translate("Reading contents…");
    }
    describeRead();
    chip.describeRead = describeRead;
    const remove = el("button", "icon");
    remove.type = "button";
    remove.title = "Remove";
    remove.setAttribute("aria-label", `Remove ${read.name}`);
    remove.append(icon("close"));
    remove.addEventListener("click", () => {
      read.cancelled = true;
      attachmentReads.splice(attachmentReads.indexOf(read), 1);
      drawThumbs();
    });
    chip.append(remove);
    box.append(chip);
  }
}

function fileTip(name, count) {
  return freehandI18n.tr(count === 1 ? "$1 · $2 character, sent with the message"
    : "$1 · $2 characters, sent with the message", name, count.toLocaleString(document.documentElement.lang));
}

addEventListener("freehand-language", () => {
  if (view.overview) drawSessions();
  for (const time of log.querySelectorAll(".foot time[datetime]")) {
    const date = new Date(time.dateTime);
    time.textContent = clockTime(date.getTime());
    time.title = date.toLocaleString(freehandI18n.dateLocale());
  }
  for (const chip of document.querySelectorAll("#thumbs .file")) {
    if (!chip.hasAttribute("data-characters")) { chip.describeRead?.(); continue; }
    chip.title = fileTip(chip.querySelector(".file-name").textContent, Number(chip.dataset.characters));
  }
});

// Local file cards keep paths out of the editable message. Only the path goes to the model, not the thumbnail;
// images and text keep their existing content-attachment behavior. Shift-drop explicitly inserts editable paths.
const filePreviews = new WeakMap();
function localFileCard(file, index) {
  const card = el("figure", "file-card");
  card.title = file.path;
  const preview = el("img", "file-card-preview");
  preview.alt = "";
  preview.hidden = true;
  const showPreview = (url) => {
    if (!/^data:image\/png;base64,/.test(url || "")) return;
    preview.onload = () => { preview.hidden = false; };
    preview.onerror = () => { preview.hidden = true; };
    preview.src = url;
  };
  showPreview(file.preview);
  filePreviews.get(file)?.then(showPreview);
  const caption = el("figcaption", "file-card-caption");
  const type = el("span", "file-card-type");
  type.innerHTML = fileIcon(file.name);
  const info = el("div", "file-card-info");
  const ext = (file.name.match(/\.([a-z0-9]{1,10})$/i) || [])[1];
  const meta = el("small", "file-card-meta");
  const details = [ext?.toUpperCase(), Number.isFinite(file.size) ? fileSize(file.size) : ""].filter(Boolean);
  meta.append(el("span", "", "Local file"), document.createTextNode(details.length ? " · " + details.join(" · ") : ""));
  info.append(el("span", "file-card-name file-name", file.name), meta);
  const remove = el("button", "icon file-card-remove");
  remove.type = "button";
  remove.title = "Remove";
  remove.setAttribute("aria-label", `Remove ${file.name}`);
  remove.append(icon("close"));
  remove.addEventListener("click", () => { view.files.splice(index, 1); drawThumbs(); input.focus(); });
  caption.append(type, info, remove);
  card.append(preview, caption);
  return card;
}

// A browser cannot tell the page where a binary file lives. Desktop references never read it as text or upload it.
const TEXT_MAX = 200_000;
const TEXTISH = new RegExp("\\.(txt|md|markdown|rst|log|csv|tsv|json|jsonl|ya?ml|toml|ini|cfg|conf|env|xml|html?|css|"
  + "scss|less|js|mjs|cjs|jsx|ts|tsx|py|rb|go|rs|java|kt|kts|swift|c|h|cc|cpp|hpp|cs|m|mm|php|pl|lua|r|sql|sh|bash|"
  + "zsh|fish|ps1|bat|vue|svelte|tex|bib|diff|patch|proto|graphql|gradle|make|mk|cmake|dockerfile|gitignore|lock)$",
                         "i");
// Match text media types, not substrings: Office ZIP containers also have "openxmlformats" in their MIME type.
const TEXT_MIME =
  /^application\/(?:(?:[\w.-]+\+)?(?:json|xml)|(?:x-)?(?:yaml|toml|javascript|typescript|sh|sql))(?:;|$)/i;
const isText = (file) => /^text\//.test(file.type)
  || TEXT_MIME.test(file.type) || TEXTISH.test(file.name)
  || /^(Makefile|Dockerfile|LICENSE|README|Gemfile|Procfile)$/i.test(file.name);
const pathOf = (file) => (desktop && desktop.pathFor ? desktop.pathFor(file) : "");

const quotePath = (path) => /\s/.test(path) ? JSON.stringify(path) : path;
function insertPaths(paths) {
  const at = input.selectionStart, text = paths.map(quotePath).join(" ");
  const before = input.value.slice(0, at), after = input.value.slice(input.selectionEnd);
  const pad = before && !/\s$/.test(before) ? " " : "";
  setInput(before + pad + text + (after.startsWith(" ") ? "" : " ") + after, (before + pad + text).length + 1);
  grow();
}

const attachmentReads = [];
const pendingAttachments = () => attachmentReads.filter((r) => r.key === draftKey() && !r.error);
const fileSize = (n) => n < 1000 ? `${n} B` : n < 1e6 ? `${(n / 1000).toFixed(1)} KB` : `${(n / 1e6).toFixed(1)} MB`;
// Keep the wire payload small even when several Retina screenshots are dropped together. Decode
// large originals one at a time; the preview, draft and message all use the same prepared bytes.
let imageWork = Promise.resolve();
async function fitImage(file, budget) {
  const url = file.url || URL.createObjectURL(file), image = new Image(), canvas = document.createElement("canvas");
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Could not read this image"));
      image.src = url;
    });
    const w = image.naturalWidth, h = image.naturalHeight;
    if (w * h > 40e6) throw new Error("Too many pixels · limit 40 MP");
    const mime = (file.type || file.mime) === "image/jpeg" ? "image/jpeg" : "image/png";
    let scale = Math.min(1, 4096 / Math.max(w, h));
    for (let i = 0; i < 8; i++) {
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const copy = await new Promise(resolve => canvas.toBlob(resolve, mime, 0.9));
      if (!copy) throw new Error("Could not resize this image");
      if (copy.size <= budget) return copy;
      scale *= Math.min(0.9, Math.sqrt(budget / copy.size) * 0.96);
    }
    throw new Error("Too large after resizing");
  } finally {
    canvas.width = canvas.height = 0;
    if (!file.url) URL.revokeObjectURL(url);
  }
}

const imageBudget = () => view.state?.image_max_bytes || view.overview?.image_max_bytes || 4e6;
function readImage(file, read, budget = imageBudget()) {
  // Queue the entire read so a small attachment cannot overtake a screenshot being resized.
  const task = imageWork.then(() => read.cancelled ? null : imageCopy(file, read, budget));
  imageWork = task.then(() => {}, () => {});
  return task;
}

async function imageCopy(file, read, budget) {
  const blob = file.size > budget ? await fitImage(file, budget) : file;
  if (read.cancelled) return;
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Could not read this image"));
    reader.readAsDataURL(blob);
  });
  if (!read.cancelled) return { name: read.name, size: blob.size, originalSize: file.originalSize || file.size,
                                mime: blob.type, data, url: URL.createObjectURL(blob) };
}

function attach(files, asPaths = false) {
  const paths = [], key = draftKey(), texts = view.files, images = view.images;
  // Hold the original draft's arrays, not view: a slow file read must never land in another conversation.
  draftFiles[key] = texts;
  draftImages[key] = images;
  for (const file of files) {
    const path = pathOf(file);
    if (path && asPaths) { paths.push(path); continue; }
    const image = /^image\/(png|jpeg|gif|webp)$/.test(file.type);
    const text = !/^image\//.test(file.type) && isText(file);
    if (!text && !image) {
      if (path) {
        if (texts.some((f) => f.path === path)) continue;
        const attached = { name: file.name, size: file.size, path };
        texts.push(attached);
        if (desktop?.thumbnailFor) {
          // A slow/unavailable system preview must not block sending, move drafts, or resurrect a removed file.
          const preview = Promise.resolve().then(() => desktop.thumbnailFor(file)).catch(() => "").then((url) => {
            if (texts.includes(attached) && /^data:image\/png;base64,/.test(url || "")) {
              attached.preview = url;
              saveDrafts();
            }
            return url;
          });
          filePreviews.set(attached, preview);
        }
        continue;
      }
      attachmentReads.push({ key, name: file.name, error: "Requires a local file path" });
      toast(`${file.name}: only images and text files go with a message here. Put it in the project and mention `
        + "it with @, or attach it as a local file in the desktop app");
      continue;
    }
    const read = { key, name: file.name || "image", image };
    attachmentReads.push(read);
    const limit = image ? (view.overview?.image_input_max || 20e6) : TEXT_MAX;
    if (file.size > limit) { read.limit = limit; read.error = "Too large · limit $1"; continue; }
    if (image && images.length + pendingAttachments().filter((r) => r.image).length > 8) {
      read.error = "Eight images at most";
      continue;
    }
    const promise = text ? file.text() : readImage(file, read);
    promise.then((data) => {
      if (read.cancelled) return;
      if (text && data.includes("\u0000")) throw new Error("Not a text file");
      if (text) texts.push({ name: file.name, size: file.size, text: data });
      else images.push(data);
      draftFiles[key] = texts;
      draftImages[key] = images;
      attachmentReads.splice(attachmentReads.indexOf(read), 1);
    }).catch((err) => { if (!read.cancelled) read.error = err.message || "Could not read this file"; })
      .finally(() => { saveDrafts(); if (draftKey() === key) drawThumbs(); });
  }
  if (paths.length) { insertPaths(paths); toast("Paths inserted only — file contents are not attached"); }
  drawThumbs();
}

// Keep the existing model-facing representation: local paths, or text contents fenced under their name.
function withFiles(text, files) {
  const blocks = files.map((f) => {
    if (f.path) return quotePath(f.path);
    const longest = Math.max(2, ...[...f.text.matchAll(/`+/g)].map((m) => m[0].length));
    const fence = "`".repeat(longest + 1);
    const lang = (f.name.match(/\.(\w+)$/) || [])[1] || "";
    return `${f.name}:\n${fence}${lang.toLowerCase()}\n${f.text.replace(/\n$/, "")}\n${fence}`;
  });
  return [text, ...blocks].filter(Boolean).join("\n\n");
}

// Images kept with the session (a message's, given back by a rewind) into the input again.
async function attachStored(names) {
  const sid = view.session, key = draftKey(), images = view.images;
  const reads = (names || []).map((name) => ({ name, key, image: true }));
  attachmentReads.push(...reads);
  draftImages[key] = images;
  drawThumbs();
  for (const read of reads) {
    try {
      const response = await fetch(`/api/sessions/${sid}/images/${read.name}`,
                                   { headers: window.freehandAuthHeaders() });
      if (!response.ok) throw new Error("This image could not be read back");
      const blob = await response.blob();
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      if (!read.cancelled) {
        images.push({ name: read.name, data, size: blob.size, url: URL.createObjectURL(blob) });
        draftImages[key] = images;
        attachmentReads.splice(attachmentReads.indexOf(read), 1);
      }
    } catch { if (!read.cancelled) read.error = "This image could not be read back"; }
    if (draftKey() === key) drawThumbs();
  }
}

function syncOutbox() {
  const box = $("outbox");
  // Keep focused controls and expanded details attached across routine state refreshes.
  for (const node of [...box.children]) if (!view.waiting.includes(node)) node.remove();
  view.waiting.forEach((node, i) => { if (box.children[i] !== node) box.insertBefore(node, box.children[i] || null); });
  box.hidden = !view.waiting.length;
}

function removeWaiting(ev) {
  const i = view.waiting.findIndex((n) => ev.queue_id ? n.dataset.id === ev.queue_id
    : n.dataset.text === ev.text && (!ev.queued || n.dataset.mode !== "queue"));
  if (i !== -1) {
    const note = view.waiting.splice(i, 1)[0];
    note.remove();
    if (view.state) {
      const queued = [...(view.state.queued || [])], at = queued.indexOf(ev.text);
      if (at !== -1) queued.splice(at, 1);
      view.state = { ...view.state, queued };
      if (view.state.queued_messages) {
        view.state.queued_messages = view.state.queued_messages.filter((e) => e.id !== note.dataset.id);
      }
    }
  }
  syncOutbox();
}

async function readQueuedImages(sid, entry) {
  return Promise.all((entry.images || []).map(async (image) => {
    if (image.data) return image;
    const response = await fetch(`/api/sessions/${sid}/queued-images/${image.picture}`,
                                 { headers: window.freehandAuthHeaders() });
    if (!response.ok) throw new Error("This image could not be read back");
    const blob = await response.blob();
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return { name: image.name, data: url.split(",")[1], url, size: blob.size };
  }));
}

function restoreQueuedToDraft(sid, entry, message, images) {
  if (view.session === sid) {
    restoreUserMessage(entry.text);
    view.images.push(...images);
    drawThumbs();
    keepDraft();
    input.focus();
  } else {
    // A navigation during the request must return input to its own conversation, not discard it.
    drafts[sid] = message.text + (drafts[sid] ? "\n\n" + drafts[sid] : "");
    draftFiles[sid] = [...(draftFiles[sid] || []), ...message.files];
    draftImages[sid] = [...(draftImages[sid] || []), ...images];
    draftsTouched.add(sid);
    saveDrafts();
  }
}

function waitForIdle(sid, timeoutMs = 15000) {
  if (view.session !== sid || !atWork(view.state)) return Promise.resolve(view.session === sid);
  return new Promise((resolve, reject) => {
    const done = (ok, err) => {
      removeEventListener("freehand-state", check);
      clearTimeout(timer);
      if (err) reject(err); else resolve(ok);
    };
    const check = () => {
      if (view.session !== sid) done(false);
      else if (!atWork(view.state)) done(true);
    };
    const timer = setTimeout(() => done(false, new Error("Timed out waiting for the current turn to stop.")), timeoutMs);
    addEventListener("freehand-state", check);
  });
}

function waitingNode(entry) {
  const sid = view.session;
  const deferred = entry.mode === "queue";
  const steerStatus = entry.steer_status || "";
  const node = el("div", "note queued");
  node.dataset.text = entry.text;
  node.dataset.mode = entry.mode || "";
  node.dataset.steerStatus = steerStatus;
  if (entry.id) node.dataset.id = entry.id;
  const details = el("details"), summary = el("summary");
  const how = deferred ? "Queued for after this turn"
    : steerStatus === "accepted" ? "Steering the model now"
    : steerStatus === "pending" ? "Sending to the model"
    : "Waiting to be sent";
  const message = splitMessageFiles(entry.text);
  // An answer to a question of the model's reads as the answer, here as in the conversation.
  const late = lateReply(message.text);
  const said = late && (late.skipped ? "Skipped" : late.pairs.map((pair) => pair.answer.split("\n")[0]).join(" · "));
  const preview = said || message.text.split("\n")[0]
    || [...message.files, ...(entry.images || [])].map((file) => file.name).join(", ") || "Attached files";
  summary.append(el("span", "queue-preview", preview));
  summary.setAttribute("aria-label", how + ": " + preview);
  details.addEventListener("toggle", () => {
    summary.setAttribute("aria-label", details.open ? "Collapse queued message" : how + ": " + preview);
  });
  details.append(summary);
  const body = el("div", "queue-body", late ? "" : message.text);
  if (late) body.append(replyBubble(late.pairs, late.skipped));
  if (message.files.length) body.append(sentFileList(message.files));
  if (entry.images?.length) {
    const pics = el("div", "pics");
    for (const image of entry.images) {
      const img = el("img");
      img.src = image.url || authURL(`/api/sessions/${sid}/queued-images/${image.picture}`);
      img.alt = image.name;
      pics.append(img);
    }
    pics.addEventListener("click", viewPicture);
    body.append(pics);
  }
  details.append(body);
  const actions = el("span", "queue-actions");
  if (steerStatus === "pending" || steerStatus === "accepted") {
    const statusEl = el("span", "queue-status", steerStatus === "accepted" ? "Steering" : "Sending…");
    statusEl.title = steerStatus === "accepted"
      ? "Accepted by the model mid-turn — it is reading this now"
      : "Sent to the running model call";
    actions.append(statusEl);
    node.append(details, actions);
    return node;
  }
  // An answer to a question the model left open is not a message to edit: taken back, its question opens again.
  const answered = /^Reply to ([0-9a-f]{12}):\n/.exec(entry.text)?.[1];
  const canQueue = !answered && Boolean(view.overview?.message_modes?.includes("queue"));
  const sendNow = !answered ? el("button", "queue-action", "Send now") : null;
  if (sendNow) {
    sendNow.type = "button";
    sendNow.title = "Stop the current turn and send this message now";
  }
  const modeBtn = canQueue ? el("button", "queue-action queue-mode" + (deferred ? " deferred" : ""),
    deferred ? "Queued" : "Queue") : null;
  if (modeBtn) {
    modeBtn.type = "button";
    modeBtn.title = deferred ? "Queued for after this turn — click to send sooner"
      : "Queue for after this turn";
  }
  const back = el("button", "link", "take back");
  back.type = "button";
  back.title = answered ? "Back to the question, before the model reads it"
    : "Back into the input, before the model reads it";
  const setButtonsDisabled = (busy) => {
    if (modeBtn) modeBtn.disabled = busy;
    if (sendNow) sendNow.disabled = busy;
    back.disabled = busy;
  };
  const isAlreadyRead = (err) => /read it already/i.test(err?.message || "");
  modeBtn?.addEventListener("click", guard(async () => {
    setButtonsDisabled(true);
    try {
      const images = await readQueuedImages(sid, entry);
      let unqueued;
      try {
        unqueued = await api(`/api/sessions/${sid}/unqueue`, { text: entry.text, queue_id: entry.id });
      } catch (err) {
        if (isAlreadyRead(err)) {
          if (view.session === sid) removeWaiting({ text: entry.text, queue_id: entry.id });
          toast("Already sent to the model");
          return;
        }
        throw err;
      }
      const nextMode = deferred ? "steer" : "queue";
      try {
        const body = { mode: nextMode, text: entry.text, images: images.map(({ name, data }) => ({ name, data })) };
        const { result } = await api(`/api/sessions/${sid}/message`, body);
        if (view.session === sid) {
          if (result === "queued" && !Array.isArray(view.state?.queued_messages)) {
            removeWaiting({ text: entry.text, queue_id: entry.id });
            view.waiting.push(waitingNode({ text: entry.text, mode: nextMode, images }));
            syncOutbox();
          } else if (result !== "queued") {
            view.turnStart = Date.now();
            if (unqueued.state && view.state === unqueued.state) setState({ ...view.state, busy: true, stopping: false });
          }
        }
      } catch (err) {
        restoreQueuedToDraft(sid, entry, message, images);
        throw err;
      }
    } finally { setButtonsDisabled(false); }
  }));
  sendNow?.addEventListener("click", guard(async () => {
    setButtonsDisabled(true);
    try {
      const images = await readQueuedImages(sid, entry);
      let unqueued;
      try {
        unqueued = await api(`/api/sessions/${sid}/unqueue`, { text: entry.text, queue_id: entry.id });
      } catch (err) {
        if (isAlreadyRead(err)) {
          if (view.session === sid) removeWaiting({ text: entry.text, queue_id: entry.id });
          toast("Already sent to the model");
          return;
        }
        throw err;
      }
      if (view.session === sid) {
        if (unqueued.state) setState(unqueued.state); else removeWaiting({ text: entry.text, queue_id: entry.id });
      }
      try {
        if (view.session === sid && view.state?.busy) {
          if (!view.state.stopping) {
            setStopping(true);
            await api(`/api/sessions/${sid}/interrupt`, {});
          }
          const ready = await waitForIdle(sid);
          if (!ready) { restoreQueuedToDraft(sid, entry, message, images); return; }
        } else if (view.session !== sid) {
          restoreQueuedToDraft(sid, entry, message, images);
          return;
        }
        view.sentPics = images.length ? images.map((i) => i.url) : null;
        const sentState = view.state;
        const body = { mode: "steer", text: entry.text, images: images.map(({ name, data }) => ({ name, data })) };
        const { result } = await api(`/api/sessions/${sid}/message`, body);
        if (view.session !== sid) return;
        if (result === "queued") {
          view.sentPics = null;
          if (!Array.isArray(view.state?.queued_messages)) {
            view.waiting.push(waitingNode({ text: entry.text, mode: "steer", images }));
            syncOutbox();
          }
        } else {
          view.turnStart = Date.now();
          if (view.state === sentState) setState({ ...view.state, busy: true, stopping: false });
          loadOverview().catch(() => {});
          view.relist = true;
        }
      } catch (err) {
        view.sentPics = null;
        restoreQueuedToDraft(sid, entry, message, images);
        throw err;
      }
    } finally { setButtonsDisabled(false); }
  }));
  back.addEventListener("click", guard(async () => {
    setButtonsDisabled(true);
    try {
      // Read attachments before withdrawing: a failed read must leave the message safely in the queue.
      const images = await readQueuedImages(sid, entry);
      let result;
      try {
        result = await api(`/api/sessions/${sid}/unqueue`, { text: entry.text, queue_id: entry.id });
      } catch (err) {
        if (isAlreadyRead(err)) {
          if (view.session === sid) removeWaiting({ text: entry.text, queue_id: entry.id });
          toast("Already sent to the model");
          return;
        }
        throw err;
      }
      const reopened = Boolean(answered) && (result.state?.questions || []).some((q) => q.id === answered);
      if (view.session === sid) {
        if (result.state) setState(result.state); else removeWaiting({ text: entry.text, queue_id: entry.id });
        if (reopened) {
          $("questions").firstElementChild.reopen(answered);
          return;
        }
        restoreQueuedToDraft(sid, entry, message, images);
      } else if (!reopened) {
        restoreQueuedToDraft(sid, entry, message, images);
      }
    } finally { setButtonsDisabled(false); }
  }));
  actions.append(...(sendNow ? [sendNow] : []), ...(modeBtn ? [modeBtn] : []), back);
  node.append(details, actions);
  return node;
}

function syncWaiting(state) {
  if (state && !Array.isArray(state.queued_messages) && !Array.isArray(state.queued)) return;
  const entries = state?.queued_messages || (state?.queued || []).map((text) => ({ text }));
  const previous = [...view.waiting];
  view.waiting = entries.map((entry) => {
    const mode = entry.mode || "";
    const steerStatus = entry.steer_status || "";
    const i = previous.findIndex((n) => (entry.id ? n.dataset.id === entry.id : n.dataset.text === entry.text)
      && n.dataset.mode === mode && (n.dataset.steerStatus || "") === steerStatus);
    return i < 0 ? waitingNode(entry) : previous.splice(i, 1)[0];
  });
  syncOutbox();
}

async function send(mode = "steer") {
  if (view.sending) return;                           // prevent duplicate turns on rapid double-Enter
  if (pendingAttachments().length) { toast("Wait for the attached files to finish reading"); return; }
  if (attachmentReads.some((r) => r.key === draftKey() && r.error)) {
    notice("Some attachments could not be added. Remove or reattach the failed files before sending.");
    return;
  }
  const text = input.value.trim();
  if (!text && !view.images.length && !view.files.length) return;
  if (text) rememberSent(text);
  backlog.at = -1;
  notice("");
  hidePopup();
  if (text.startsWith("!")) return runShell(text);
  if (input.value.startsWith("/")) {                 // " /like this" goes to the model as it is
    const ran = runCommand(text);
    if (ran === "ran") { setInput(""); grow(); return; }
    if (ran === "unknown") return;
  }
  // nothing to send it with yet: the way to connect comes first, before any question about the folder, and what
  // was written stays where it is
  if (!view.session && view.overview && view.overview.ready === false) {
    notice(NEEDS_MODEL);
    $("notice").firstChild.dataset.needsModel = "";  // the language of the page may change its words
    connect("chatgpt");
    return;
  }
  // Development windows can load new UI files against an older service that silently ignores mode.
  if (mode === "queue" && !view.overview?.message_modes?.includes("queue")) {
    notice("This running service cannot queue a separate turn. Your message has not been sent. "
      + "Wait for running tasks to finish, then restart the local service; reloading the window is not enough.");
    return;
  }
  // Keep the displayed default and any explicit pick across image resizing, trust prompts and overview refreshes.
  const selection = !view.session && view.overview?.connection ? {
    picker: { connection: pickerConnection(), models_scope: modelsScope(), model: view.overview.model },
    next: { ...view.next }
  } : null;
  // A model switch or restored draft may have a tighter budget than the initial attachment.
  const budget = imageBudget(), draft = view.images;
  if (draft.some(image => image.size > budget)) {
    view.sending = true;
    try {
      for (const [i, image] of draft.entries()) {
        if (!(image.size > budget)) continue;
        const copy = await readImage(image, image, budget);
        if (draft !== view.images || draft[i] !== image) { URL.revokeObjectURL(copy.url); return; }
        if (image.url.startsWith("blob:")) URL.revokeObjectURL(image.url);
        draft[i] = copy;
        drawThumbs();
      }
    } catch (error) { notice(error.message); return; }
    finally { view.sending = false; }
    if (input.value.trim() !== text || imageBudget() !== budget || attachmentReads.some(r => r.key === draftKey())) {
      return;
    }
  }
  view.sending = true;
  view.sentAt = Date.now();
  window.freehandSuggestions?.cancel();  // Clearing the sent draft must not revive the previous turn's hint.
  const images = view.images, files = view.files;
  let key = draftKey();
  const message = withFiles(text, files), pics = images.length ? images.map((i) => i.url) : null;
  // Show the first message immediately, but leave history, actions and turn numbers to the service's echo.
  const first = view.session ? null : userNode({ text: message, pics });
  let delay;
  if (first) {
    first.classList.add("pending-first");
    log.replaceChildren(first);
    toBottom();
    delay = setTimeout(() => {
      if (!first.isConnected) return;
      const status = el("span", "starting shimmer", "Starting the conversation…");
      status.setAttribute("role", "status");
      first.append(status);
      if (nearBottom()) toBottom();
    }, 800);
  }
  const giveBack = () => {
    firstSendDraft = null;                         // the regular draft will own the attachments again
    if (first?.isConnected) {
      first.remove();
      if (!log.childElementCount) log.append(welcome(true));
    }
    if (draftKey() === key) {
      view.images.unshift(...images);
      view.files.unshift(...files);
      if (text) putInInput(text);
      drawThumbs();
      return;
    }
    // Navigation must not put a failed message into another conversation's composer. It is kept as the draft of
    // where it was written, and the page says so: a new conversation's draft shows nowhere else, and the message
    // looked lost.
    if (text) {
      drafts[key] = text + (drafts[key] ? "\n\n" + drafts[key] : "");
      draftsTouched.add(key);
    }
    if (images.length) (draftImages[key] ||= []).unshift(...images);
    if (files.length) (draftFiles[key] ||= []).unshift(...files);
    saveDrafts();
    if (view.overview) drawSessions();
    const back = key.startsWith("new:") ? () => openFolder(key.slice(4) || null) : () => guard(openSession)(key);
    toast("Message not sent. It is kept as a draft where you wrote it.", ["Go back", back]);
  };
  if (first && (images.length || files.length)) {
    // The draft key moves from the welcome page to the new session as soon as it opens.
    firstSendDraft = { get key() { return key; }, text: input.value, images, files };
  }
  input.value = "";
  view.images = [];
  view.files = [];
  drawThumbs();
  grow();
  try {
    const made = await ensureSession((id) => { key = id; first.dataset.session = id; }, selection);
    if (!made) { giveBack(); return; }
    log.querySelector(".welcome")?.remove();
    view.sentPics = pics;
    const body = { mode, text: message, images: images.map(({ name, data }) => ({ name, data })) };
    const sentSession = view.session, sentState = view.state;
    const { result } = await api(at("message"), body);
    if (view.session !== sentSession) return;
    if (result === "queued") {
      first?.remove();
      view.sentPics = null;
      // New services publish the authoritative queue over SSE, including to other tabs. Never add a
      // receipt from a late HTTP acknowledgement: the model may already have consumed that message.
      if (!Array.isArray(view.state?.queued_messages)) {
        const entry = { text: body.text || IMAGE_ONLY_TEXT, mode, images };
        view.waiting.push(waitingNode(entry));
        syncOutbox();
      }
    } else {
      view.turnStart = Date.now();
      // The event stream can finish a fast turn before its HTTP acknowledgement reaches this window.
      if (view.state === sentState) setState({ ...view.state, busy: true, stopping: false });
      pollOverview(true);                              // on the sidebar's list from its first message
      view.relist = true;                             // and again once it is on disk: see model_call
    }
  } catch (err) {
    view.sentPics = null;
    giveBack();
    notice(err.message);
    if (/freehand login/.test(err.message)) connect("chatgpt");
  } finally {
    clearTimeout(delay);
    first?.querySelector(".starting")?.remove();
    if (firstSendDraft) {
      const accepted = firstSendDraft;
      firstSendDraft = null;
      // Only clear our own recovery text, not a newer draft from another tab.
      if (accepted.savedKey === key && recall("freehand.drafts", {})[key] === accepted.savedText) {
        draftsTouched.add(key);
      }
      saveDrafts({ accepted });
    }
    view.sending = false;
  }
}

const runShell = async (text) => {
  const submitted = input.value;
  const share = !text.startsWith("!!");
  const command = text.slice(share ? 1 : 2).trim();
  let sentSession;
  if (!command) {
    notice("Write a command after ! to run it in your shell (!! keeps its output from the model).");
    return;
  }
  // Guard session creation like a first message, not the lifetime of the shell process.
  view.sending = true;
  try {
    if (!(await ensureSession())) return;
    // The new session carries the composer, including edits made while it was opening.
    if (input.value === submitted) input.value = "";
    grow();
  } catch (err) {
    notice(err.message);
    return;
  } finally { view.sending = false; }
  try {
    log.querySelector(".welcome")?.remove();
    sentSession = view.session;
    await api(at("shell"), { command, share });
  } catch (err) {
    // Before dispatch the command is still in the composer. Never mix a shell command with a newer draft.
    // A file can still be reading and not yet appear in the draft's attachments.
    const canRestore = sentSession && !hasDraft(sentSession) && !attachmentReads.some((r) => r.key === sentSession);
    if (sentSession && sentSession !== view.session) {
      if (canRestore && !drafts[sentSession]) {
        drafts[sentSession] = text;
        draftsTouched.add(sentSession);
        saveDrafts();
        if (view.overview) drawSessions();
      }
      toast(err.message, ["Go back", () => guard(openSession)(sentSession)]);
      return;
    }
    if (canRestore && !input.value.trim()) putInInput(text);
    notice(err.message);
  }
};

// What typing "/" offers. Each does its thing here, in the page; nothing of it goes to the model.
const COMMANDS = [
  ["/new", "start a new session in this folder", () => clearSession()],
  ["/model", "switch the model", () => pickModelAndEffort()],
  ["/effort", "reasoning effort", () => pickEffort($("model"))],
  ["/diff", "what the files changed since your last message", () => showChanges()],
  ["/undo", "put the files back as they were before your last message", () => undo()],
  ["/rewind", "go back to before one of your messages", () => pickRewind()],
  ["/context", "look inside the model's context", () => showContext()],
  ["/rename", "give this session a title",
   () => (view.session ? renameSession(view.session, view.state.title) : toast("there is no session yet"))],
  ["/export", "save this session as a web page",
   () => (view.session ? void exportSession(view.session) : toast("there is no session yet"))],
  ["/copy", "copy the model's last reply", () => copyLast()],
  ["/pin", "pin this session to the top of its project, or unpin it",
   () => (view.session ? flagSession(view.session, "pinned", !view.state.pinned) : toast("there is no session yet"))],
  ["/archive", "archive this session (search still finds it)",
   () => (view.session ? flagSession(view.session, "archived", !view.state.archived)
     : toast("there is no session yet"))],
  ["/mcp", "MCP servers", () => openSettings("mcp")],
  ["/skills", "the skills a session here is told about", () => openSettings("skills")],
  ["/add-dir", "add a folder to @ file completion", (arg) => additionalDirectories("add", arg)],
  ["/remove-dir", "remove an additional folder from @ file completion", (arg) => additionalDirectories("remove", arg)],
  ["/login", "sign in, or add an API key", () => openSettings("account")],
  ["/settings", "theme, notifications and the rest", () => openSettings("defaults")],
  ["/help", "keys and commands", () => help()],
];

// "ran", "unknown" (said so, the text stays in the input), or "message": a command that is a message (the server
// puts in its text), or a path such as /usr/local/bin, sent as it is.
function runCommand(text) {
  const name = text.split(/\s/)[0];
  const found = COMMANDS.find((c) => c[0] === name);
  if (found) { found[2](text.slice(name.length).trim()); return "ran"; }
  if (view.commands.some((c) => `/${c.name}` === name.toLowerCase())) return "message";
  if (name.slice(1).includes("/") || name === "/") return "message";
  const near = [...COMMANDS.map((c) => c[0]), ...view.commands.map((c) => `/${c.name}`)]
    .find((c) => c.slice(1, 3) === name.slice(1, 3));
  notice(`${name} is not a command here${near ? ` (${near}?)` : ""}. Type / to see them; `
    + "start with a space to send it to the model as it is.");
  return "unknown";
}

// A scrolling list cut mid-row at its edge looks broken; a fade there says the list goes on that way.
function fadeEdges(node) {
  const mark = () => {
    node.classList.toggle("more-up", node.scrollTop > 1);
    node.classList.toggle("more-down", node.scrollTop + node.clientHeight < node.scrollHeight - 1);
  };
  if (!node._fadeEdges) {
    node._fadeEdges = true;
    node.addEventListener("scroll", mark, { passive: true });
    new ResizeObserver(mark).observe(node);           // a list is measured only once it is on the page
  }
  mark();
}

let fileQuery = 0, fileSuggestPending = false;
function showPopup(items, pick) {
  if (items.length) window.freehandSuggestions?.editing();
  const popup = $("popup");
  view.popupItems = items;
  view.popupPick = pick;
  view.popupAt = Math.min(view.popupAt, Math.max(items.length - 1, 0));
  popup.replaceChildren();
  popup.hidden = !items.length;
  items.forEach((item, i) => {
    const button = el("button", i === view.popupAt ? "on" : "");
    button.type = "button";
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(i === view.popupAt));
    if (item.label) button.title = item.key;
    button.append(el("span", "k", item.label || item.key), el("span", "d", item.detail || ""));
    button.addEventListener("mousedown", (event) => { event.preventDefault(); pick(item); });
    popup.append(button);
  });
  popup.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  fadeEdges(popup);
}

function hidePopup() {
  fileQuery += 1;
  fileSuggestPending = false;
  $("popup").hidden = true;
  view.popupItems = [];
  view.popupAt = 0;
}

async function suggest() {
  const mine = ++fileQuery, draft = draftKey();
  fileSuggestPending = false;
  const before = input.value.slice(0, input.selectionStart);
  if (/^\/[\w-]*$/.test(before)) {
    const word = before.toLowerCase();
    const items = [...COMMANDS.filter((c) => c[0].startsWith(word)).map(([key, detail, run]) => ({ key, detail, run })),
                   ...view.commands.filter((c) => `/${c.name}`.startsWith(word))
                     .map((c) => ({ key: `/${c.name}`, detail: c.description, message: true }))];
    showPopup(items, (item) => {
      hidePopup();
      if (item.message) {                             // a command that is a message: written out, for its words
        const rest = input.value.slice(input.selectionStart).replace(/^\s+/, "");
        setInput(`${item.key} ${rest}`, item.key.length + 1);
        grow();
        return;
      }
      // the command's word goes; what was written after it stays
      setInput(input.value.slice(input.selectionStart).replace(/^\s+/, ""), 0);
      grow();
      item.run();
    });
    return;
  }
  const mention = before.match(/(^|\s)@([^\s@]*)$/);
  const workdir = view.state?.cwd || view.cwd;
  if (mention && workdir) {
    fileSuggestPending = true;
    const location = view.session ? `session=${encodeURIComponent(view.session)}`
      : `cwd=${encodeURIComponent(workdir)}`;
    const { files } = await api(`/api/files?${location}&q=${encodeURIComponent(mention[2])}`)
      .catch(() => ({ files: [] }));
    if (mine !== fileQuery) return;
    fileSuggestPending = false;
    if (draft !== draftKey() || document.activeElement !== input
        || input.value.slice(0, input.selectionStart) !== before) return;
    const items = files.map((key) => {
      // External files use absolute paths. Keep the filename visible when the folder is truncated.
      if (!/^(?:[a-z]:)?\//i.test(key)) return { key };
      const slash = key.lastIndexOf("/");
      return { key, label: key.slice(slash + 1), detail: key.slice(0, slash) || "/" };
    });
    showPopup(items, (item) => {
      const start = before.length - mention[2].length - 1;
      setInput(input.value.slice(0, start) + item.key + " " + input.value.slice(input.selectionStart),
               start + item.key.length + 1);
      hidePopup();
      grow();
    });
    return;
  }
  hidePopup();
}

function copyLast() {
  const says = log.querySelectorAll(".say:not(.think)");
  if (says.length) copy(says[says.length - 1].dataset.raw || says[says.length - 1].textContent, "reply copied");
  else toast("nothing to copy yet");
}

function help() {
  openDialog((box, done) => {
    box.append(el("h2", "", "Keys and commands"));
    const list = el("div", "list");
    const rows = [["Enter", "send; while working, steer"], [`${MOD}Enter`, "queue until the current turn finishes"],
      ["Shift+Enter", "a new line"],
                  ["↑ ↓", "what you sent before"], ["Esc", "stop the model; close a menu or panel"],
                  [NEW_KEY, "new session"], [`${MOD}K`, "sessions, projects and actions"],
                  [`${MOD}B`, "show or hide the sidebar"],
                  [`${MOD},`, "settings"], [`${MOD}/`, "this list"], ["F2", "rename this session"],
                  ...(desktop ? [[`${MOD}F`, "find in this conversation"]] : []),
                  ["@", "mention a file"], ["!command", "run in your own shell and share it"],
                  ["!!command", "run without sharing"], ...COMMANDS.map(([k, d]) => [k, d]),
                  ...view.commands.map((c) => [`/${c.name}`, `${c.description} (sent to the model)`])];
    for (const [key, detail] of rows) {
      const row = el("button");
      row.type = "button";
      row.append(el("span", "k", key), el("span", "d", detail));
      list.append(row);
    }
    box.append(list);
    fadeEdges(list);
    const row = el("div", "row");
    const ok = el("button", "btn ink", "Close");
    ok.addEventListener("click", () => done(null));
    row.append(ok);
    box.append(row);
  });
}

// ---- model and effort ---------------------------------------------------------------------------------------------
// Before there is a session, what is picked is kept here and set when the first message makes one: picking a model
// does not start a session (nor ask whether the folder is trusted).
const nextModel = () => ({ model: view.next?.model || view.overview?.model,
                           reasoning_effort: view.next?.reasoning_effort || view.overview?.reasoning_effort });
const chooseNext = (key, value, scope) => {
  view.next = { ...(view.next || {}), [key]: value };
  if (key === "model") view.next.models_scope = scope ?? view.overview?.models_scope;
  keep("next", view.next);
  drawModel();
};

// One panel from the chip, as model pickers go: a search, the models, and the reasoning effort under them. It opens
// at once with the list fetched last (the server keeps it too: a gateway's takes seconds), and a fresh list, fetched
// as it opens, takes its place.
const fetchModels = () => (view.session ? api(at("models"))
  : api(withCwd("/api/models")).then((got) => ({ ...got, current: nextModel().model })));

const modelsScope = () => (view.session ? view.state : view.overview)?.models_scope;
const modelsContext = () => JSON.stringify([view.session, modelsScope()]);

function clearModelList() {
  view.models = null;
  view.modelsError = null;
  view.modelsLoading = null;
  view.modelEfforts = {};
}

// A list edit keeps the connection and any pending model pick, but invalidates even an unfinished discovery.
const modelListSaves = new Map();
async function trackModelListSave(id, save) {
  if (id === pickerConnection()) clearModelList();
  const done = save.catch(() => {});   // On failure Settings reports the error; the picker reads the unchanged list.
  modelListSaves.set(id, done);
  try { await save; } finally {
    if (modelListSaves.get(id) === done) modelListSaves.delete(id);
  }
}

function syncModels() {
  const context = modelsContext();
  if (view.modelsContext === context) return false;
  view.modelsContext = context;
  clearModelList();
  const pop = document.querySelector(".pop.models");
  // The picker's own activation changes the scope while it stays open. External changes still dismiss it.
  if (pop && (view.session || pop.dataset.activating !== pickerConnection())) closeMenus();
  return true;
}

function prefetchModels() {
  syncModels();
  if (view.modelsLoading) return view.modelsLoading;
  const context = view.modelsContext, scope = modelsScope();
  // A response can arrive after switching away and back; only this context's latest request may fill its list.
  const current = () => view.modelsLoading === loading && modelsContext() === context;
  const saving = modelListSaves.get(pickerConnection());
  const loading = (saving ? saving.then(() => current() && fetchModels()) : fetchModels())
    .then((got) => {
      if (!current()) return;
      if (got.models_scope && got.models_scope !== scope) {
        loadOverview().catch(() => {});              // the default connection changed while discovery was in flight
        return;
      }
      view.models = got.models || [];
      view.modelEfforts = got.efforts || {};
      view.modelsError = null;
      drawModel();                                  // the chip can now tell whether its prefix distinguishes a source
    })
    .catch((err) => { if (current() && !view.models) view.modelsError = err.message; })
    .finally(() => { if (view.modelsLoading === loading) view.modelsLoading = null; });
  view.modelsLoading = loading;
  return loading;
}

const modelNow = () => (view.state ? view.state.pending?.model || view.state.model : nextModel().model);

const pickerConnection = () => (view.state ? view.state.connection : view.overview?.connection) || "current";
// A model of another connection chosen while the model works belongs to that connection until the turn ends.
const modelConnection = () => view.state?.pending?.connection || pickerConnection();
const severalConnections = () => Object.keys(view.overview?.connection_names || {}).length > 1;
const pickerName = (id = pickerConnection()) => view.overview?.connection_names?.[id]
  || (view.state || view.overview)?.service || "";
// Fall back to the original shared favorites until a connection first writes its own list.
const favoriteLists = () => {
  const all = recall("freehand.favoritesByConnection", {});
  return all && typeof all === "object" && !Array.isArray(all) ? all : {};
};
const modelFavorites = (connection = pickerConnection()) => {
  const own = favoriteLists()[connection];
  const names = Array.isArray(own) ? own : recall("freehand.favoriteModels", []);
  return Array.isArray(names) ? names.filter((name) => typeof name === "string") : [];
};

async function chooseModel(picked) {
  const before = effortNow();
  if (!view.session) {
    chooseNext("model", picked);
    const fitted = fitEffort(before, effortsFor(picked));
    if (fitted !== before) chooseNext("reasoning_effort", fitted);
    toast(`model: ${picked}, for this new session${effortChange(before, picked)}`);
  } else if (picked !== modelNow() || view.state.pending?.model) {
    setState((await api(at("config"), { key: "model", value: picked })).state);
    toast((view.state.busy ? `model: ${picked}, from your next message` : `model: ${picked}`)
      + (view.state.busy ? "" : effortChange(before, picked)));
  }
}

// Picking another connection's model on the new-session page makes that connection the default, as Settings'
// "Make default" does, and keeps the picked model pending for the first message. A connection that has no default
// model (the server's own rule: its saved model, or the provider's default) is activated with the picked model in
// one request; the server sets only the model on the stored profile, so edits made elsewhere are never overwritten.
async function chooseConnectionModel(source, model) {
  const connection = source.profile;
  const hasDefault = Boolean(connection.config.model || connection.default_model);
  await api("/api/workbench/connection", { operation: "activate", id: connection.id,
    ...(hasDefault ? {} : { model }) });
  if (!hasDefault) connection.default_model = model;
  const data = await loadOverview();
  if (data.connection !== source.id || view.session) return;
  // If a poll superseded our reload, wait for the activated scope before refreshing the open picker.
  if (pickerConnection() !== source.id) await loadOverview();
  if (pickerConnection() !== source.id || view.session) return;
  chooseNext("model", model, data.models_scope);   // a concurrent overview poll may have superseded this reload
  const before = effortNow(), fitted = fitEffort(before, source.efforts?.[model] || effortsFor(model));
  if (fitted !== before) chooseNext("reasoning_effort", fitted);
  toast(hasDefault ? `New conversations will use ${connection.name} with ${model}`
    : `Saved ${model} as ${connection.name}'s default; new conversations will use ${connection.name}`);
}

// In a conversation, another connection's model moves that conversation there: the server converts the transcript
// when the API format differs. New conversations keep their default connection.
async function moveConversation(source, model) {
  setState((await api(at("config"), { key: "model", value: model, connection: source.id })).state);
  toast(view.state.pending?.connection ? `${model} on ${source.name}, from the next turn`
    : `This conversation now uses ${model} on ${source.name}`);
}

async function setEffort(effort) {
  if (!view.session) chooseNext("reasoning_effort", effort);
  else setState((await api(at("config"), { key: "reasoning_effort", value: effort })).state);
}
function effortNow() {
  if (!view.state) return nextModel().reasoning_effort;
  // The model may have changed since the effort was picked. Match the level applied when the turn ends.
  const pending = view.state.pending?.reasoning_effort;
  return pending ? fitEffort(pending, view.state.efforts) : view.state.reasoning_effort;
}
// The efforts a model takes at this service. The server lists them for the open session's model, the default one
// and every listed model; any other name (typed, or behind a gateway) is offered every level but "none".
function effortsFor(model) {
  if (view.state && model === modelNow() && view.state.efforts) return view.state.efforts;
  if (view.modelEfforts?.[model]) return view.modelEfforts[model];
  if (!view.state && model === view.overview?.model && view.overview?.efforts) return view.overview.efforts;
  return view.overview?.default_efforts || ["low", "medium", "high", "xhigh", "max"];
}
// Said, not done quietly: a model that does not take the effort set gets the nearest one it does.
function effortChange(before, model) {
  const after = effortNow(), offered = effortsFor(model);
  if (!before || !after || after === before || !offered.length) return "";
  return ` · reasoning effort ${effortName(before)} → ${effortName(after, offered)} (${model} takes `
    + `${offered.map((e) => effortName(e, offered)).join(", ")})`;
}

function pickModelAndEffort() {
  syncModels();
  const anchor = $("model");
  if (toggleMenuClosed(anchor)) return;
  closeMenus();
  view.menuFrom = anchor;
  anchor.setAttribute("aria-expanded", "true");
  const pop = el("div", "pop models");
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Model and reasoning effort");
  const search = el("input");
  search.type = "search";
  search.placeholder = "Search models, connections or sources";
  search.setAttribute("aria-label", search.placeholder);
  search.autocomplete = "off";
  // Enter can switch connections, so announce the highlighted option as the user navigates.
  search.setAttribute("role", "combobox");
  search.setAttribute("aria-expanded", "true");
  search.setAttribute("aria-autocomplete", "list");
  search.setAttribute("aria-controls", "model-list");
  const list = el("div", "model-list");
  list.id = "model-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Models");
  const switcher = el("button", "picker-switch");
  switcher.type = "button";
  switcher.hidden = true;
  switcher.setAttribute("aria-haspopup", "menu");
  switcher.setAttribute("aria-expanded", "false");
  const menu = el("div", "picker-choices");
  menu.hidden = true;
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", "Connections");
  const efforts = el("div", "efforts");
  pop.append(switcher, menu, search, list, efforts);

  // Browsing another connection is local to this panel. Only a model pick changes the default.
  const initial = { id: pickerConnection(), name: pickerName(), models: view.models, error: view.modelsError };
  const opened = view.session;
  const sources = [initial];
  let browsing = initial, searchFrom = initial, shown = [], at = -1, lastQuery = null;
  let navigating = false, saving = false;
  const query = () => search.value.trim().toLowerCase();
  const place = () => {
    const box = anchor.getBoundingClientRect();
    const room = Math.max(box.top, innerHeight - box.bottom) - 16;
    const fixed = pop.offsetHeight - list.offsetHeight;
    list.style.maxHeight = `${Math.max(60, Math.min(390, room - fixed))}px`;
    const below = innerHeight - box.bottom > box.top && box.bottom + 6 + pop.offsetHeight < innerHeight;
    const left = Math.min(Math.max(box.right - pop.offsetWidth, 8), innerWidth - pop.offsetWidth - 8);
    pop.style.left = `${left}px`;
    pop.style.top = `${below ? box.bottom + 6 : Math.max(box.top - pop.offsetHeight - 6, 8)}px`;
    growFrom(pop, box, left, below);
  };
  const mark = (index) => {
    shown[at]?.button.classList.remove("on");
    at = index;
    const active = shown[at]?.button;
    if (!active) { search.removeAttribute("aria-activedescendant"); return; }
    active.classList.add("on");
    active.scrollIntoView({ block: "nearest" });
    search.setAttribute("aria-activedescendant", active.id);
  };
  const apply = guard(async (change, close = false) => {
    if (saving) return;
    saving = true;
    try {
      await change();
      if (!pop.isConnected) return;
      if (close) { closeMenus(); input.focus(); return; }
      render();
      search.focus({ preventScroll: true });
    } finally {
      delete pop.dataset.activating;
      saving = false;
    }
  });
  const pick = (row, close = false) => apply(async () => {
    const { source, name } = row;
    if (source.id === pickerConnection()) await chooseModel(name);
    else if (view.session) {
      await moveConversation(source, name);
      closeMenus();                                 // the conversation's own list is another one now
      input.focus();
      return;
    } else {
      pop.dataset.activating = source.id;
      await chooseConnectionModel(source, name);
      if (source.id !== pickerConnection()) return;
      source.name = pickerName();
      if (view.modelsLoading) view.modelsLoading.then(() => {
        if (pop.isConnected && source.id === pickerConnection()) updateActive(source);
      });
    }
    browsing = source;
    if (!close && query()) sources.forEach(discover);
  }, close);
  const toggleFavorite = ({ source, name }) => {
    const stars = new Set(modelFavorites(source.id));
    if (stars.has(name)) stars.delete(name); else stars.add(name);
    keep("freehand.favoritesByConnection", { ...favoriteLists(), [source.id]: [...stars] });
    render();
    mark(shown.findIndex((r) => r.source === source && r.name === name));
    search.focus({ preventScroll: true });
  };
  const addRow = (source, name, starred) => {
    const listed = starred !== undefined;
    const current = source.id === modelConnection() && name === modelNow();
    const button = el("button", current ? "current" : "");
    const index = shown.length, row = { source, name, button };
    shown.push(row);
    button.id = `model-option-${index}`;
    button.type = "button";
    button.tabIndex = -1;
    button.title = name;
    button.dataset.connection = source.id;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(current));
    button.append(listed ? modelName(name, modelLabel(name)) : el("span", "name", `Use “${name}”`));
    if (current) button.append(icon("check"));
    // The switcher already names the connection. Keep distinguishing gateway prefixes even when not searching.
    const label = !switcher.hidden && query() ? source.name : "";
    const origin = listed ? modelOrigin(name, label, hasMultipleSources(source.models))
      : label;
    if (origin) {
      const tag = el("span", "source raw", origin);
      tag.title = origin;
      button.append(tag);
    }
    if (listed) {
      const star = el("span", starred ? "star on" : "star");
      star.title = `${starred ? "Remove from favorites" : "Add to favorites"} (${MOD}D)`;
      star.append(icon("star"));
      button.append(star);
    }
    button.addEventListener("click", (event) => {
      if (event.target.closest(".star")) toggleFavorite(row);
      else pick(row);
    });
    button.addEventListener("pointermove", () => {
      navigating = true;
      if (at !== index) mark(index);
    });
    list.append(button);
  };
  const drawList = () => {
    const q = query();
    if (lastQuery !== q) navigating = false;
    if (q && !lastQuery) searchFrom = browsing;  // a pick must not move matching connections under the pointer
    const prev = navigating ? shown[at] : null;
    lastQuery = q;
    shown = [];
    list.replaceChildren();
    const global = q && sources.length > 1;
    const title = global ? el("span", "picker-label", "All connections")
      : el("span", "picker-label raw", browsing.name);
    switcher.replaceChildren(icon("globe"), title, icon("down"));
    const order = global ? [searchFrom, ...sources.filter((s) => s !== searchFrom && !s.setup)] : [browsing];
    let loading = false;
    for (const source of order) {
      if (source.error) {
        if (!q) list.append(el("p", "empty", source.error));
        continue;
      }
      if (!source.models) { loading = true; continue; }
      const available = new Set(source.models);
      const fallback = source.id === pickerConnection() ? modelNow() : source.current;
      if (!available.size && fallback) available.add(fallback);
      const stars = new Set(modelFavorites(source.id).filter((name) => available.has(name)));
      const rest = [...available].filter((name) => !stars.has(name));
      for (const [heading, names] of [["Favorites", [...stars]], ["All models", rest]]) {
        if (!q && stars.size && names.length) list.append(el("h3", "model-heading", heading));
        for (const name of names) {
          if (q && !`${name} ${modelLabel(name)} ${modelOrigin(name, source.name)}`.toLowerCase().includes(q)) continue;
          addRow(source, name, stars.has(name));
        }
      }
      if (!q && !source.models.length) {
        list.append(el("p", "empty", "This service does not list its models. Type a model's name to use it."));
      }
    }
    if (q && !shown.length && !loading) addRow(browsing, search.value.trim());
    if (loading) list.append(el("p", "empty", "Loading models…"));
    // Keep an explicit keyboard or pointer highlight as other results arrive. Otherwise prefer an exact ID.
    let index = prev ? shown.findIndex((r) => r.source === prev.source && r.name === prev.name) : -1;
    if (index < 0) index = shown.findIndex((r) => q ? r.name.toLowerCase() === q : r.button.matches(".current"));
    mark(index < 0 && shown.length ? 0 : index);
  };
  const drawEfforts = () => {
    const row = el("div", "seg");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Reasoning effort");
    const offered = effortsFor(modelNow());
    if (!offered.length) row.append(el("span", "sub", "Set by the model"));
    for (const effort of offered) {
      const button = el("button", effort === effortNow() ? "on" : "", effortName(effort, offered));
      button.type = "button";
      button.setAttribute("aria-pressed", String(effort === effortNow()));
      button.addEventListener("click", () => apply(() => setEffort(effort)));
      row.append(button);
    }
    efforts.replaceChildren(el("span", "sub", "Reasoning effort"), row);
    if (offered.includes("persistent")) {
      row.classList.add("with-persistent");
      efforts.append(el("span", "sub", "Persistent can run for up to 24 hours and may cost more."));
    }
  };
  // Do not replace a pointed-at search result mid-click when a slower connection answers.
  let deferred = false;
  const render = () => { deferred = false; drawList(); drawEfforts(); place(); };
  const onDiscovery = () => {
    if (list.querySelector("button:hover")) deferred = true;
    else render();
  };
  list.addEventListener("pointerleave", () => { if (deferred) render(); });
  const updateActive = (source) => {
    Object.assign(source, { models: view.models, current: modelNow(), error: view.modelsError,
                            efforts: view.modelEfforts });
    onDiscovery();
  };
  // Discovery for other services is on demand. A closed panel never shares its callbacks with a later one.
  const discover = async (source) => {
    if (source.id === pickerConnection() || source.setup || source.loading || source.models || source.error) return;
    source.loading = true;
    try {
      const data = await fetchConnectionModels(source.id);
      Object.assign(source, { models: data.models || [], current: data.current, efforts: data.efforts });
    } catch (err) { source.error = err.message; }
    source.loading = false;
    if (pop.isConnected && (query() || source === browsing)) onDiscovery();
  };
  const refresh = () => {
    if (query()) sources.forEach(discover); else discover(browsing);
    render();
  };
  search.addEventListener("input", refresh);
  search.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      navigating = true;
      if (deferred) render();
      if (shown.length) mark((at + (event.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (shown[at]) pick(shown[at], true);
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") {
      event.preventDefault();
      if (shown[at]?.button.querySelector(".star")) toggleFavorite(shown[at]);
    }
  });
  const hideMenu = () => {
    menu.hidden = true;
    switcher.setAttribute("aria-expanded", "false");
  };
  const manage = () => { closeMenus(); openSettings("account"); };
  switcher.addEventListener("click", () => {
    if (!menu.hidden) { hideMenu(); return; }
    menu.replaceChildren();
    for (const source of sources) {
      const button = el("button", "picker-item");
      button.type = "button";
      button.dataset.connection = source.id;
      button.setAttribute("role", "menuitemradio");
      button.setAttribute("aria-checked", String(source === browsing));
      button.append(el("span", "picker-label raw", source.name));
      if (source.id === pickerConnection()) {
        button.append(el("span", "picker-note", view.session ? "Current" : "Default"));
      }
      else if (source.setup) button.append(el("span", "picker-note", "Sign in"));
      if (source === browsing) button.append(icon("check"));
      button.addEventListener("click", source.setup ? manage : () => {
        hideMenu();
        browsing = source;
        search.value = "";
        navigating = false;
        list.scrollTop = 0;
        refresh();
        search.focus({ preventScroll: true });
      });
      menu.append(button);
    }
    const settings = el("button", "picker-manage");
    settings.type = "button";
    settings.setAttribute("role", "menuitem");
    settings.append(icon("gear"), el("span", "", "Manage connections"));
    settings.addEventListener("click", manage);
    menu.append(el("hr"), settings);
    menu.hidden = false;
    switcher.setAttribute("aria-expanded", "true");
    menu.querySelector('[aria-checked="true"]').focus();
  });
  pop.addEventListener("focusin", (event) => {
    if (!menu.hidden && event.target !== switcher && !menu.contains(event.target)) hideMenu();
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      hideMenu();
      switcher.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const buttons = [...menu.querySelectorAll("button")];
      const next = buttons.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1);
      buttons[(next + buttons.length) % buttons.length].focus();
    }
  });
  document.body.append(pop);
  render();
  search.focus({ preventScroll: true });
  watchMenu(pop, anchor);
  prefetchModels().then(() => {
    if (pop.isConnected && initial.id === pickerConnection()) updateActive(initial);
  });
  api("/api/workbench/connections").then(({ items, active }) => {
    // A new conversation starts on the default connection; a running one offers the others next to its own.
    if (!pop.isConnected || items.length < 2 || view.session !== opened) return;
    if (!opened && active !== initial.id) return;
    for (const profile of items) {
      if (profile.id === initial.id) {
        initial.profile = profile;
        initial.name = profile.name;
      } else {
        // Compatible endpoints may list and run models without credentials.
        const setup = !profile.credential?.ready && profile.config.provider !== "openai-chat";
        sources.push({ id: profile.id, name: profile.name, profile, setup });
      }
    }
    switcher.hidden = false;
    refresh();
  }, (err) => {
    if (pop.isConnected) { pop.insertBefore(el("p", "empty", err.message), efforts); place(); }
  });
}

function pickEffort(anchor) {
  const offered = effortsFor(modelNow());
  if (!offered.length) { toast(`The reasoning effort of ${modelNow()} is set by the model`); return; }
  popMenu(anchor, ["reasoning effort", ...offered.map((effort) => [
    effortName(effort, offered).toLowerCase(),
    guard(async () => { await setEffort(effort); input.focus(); }), "", "", effort === effortNow()])]);
}

// ---- the drawer: changes, context ---------------------------------------------------------------------------------
let drawerFocusFrom = null;
function openDrawer(kind, title, tools, body) {
  if (!view.drawer) drawerFocusFrom = document.activeElement;
  const reading = readingPosition();
  if (view.drawer === "files" && kind !== "files") savePreviewScroll();
  if (view.drawer !== kind) drawerRequest++;
  view.drawer = kind;
  $("drawer-title").textContent = title;
  $("drawer-tools").replaceChildren(...tools);
  const container = $("drawer-body");
  if (kind === "files") {
    // Replace the header without moving the still-connected document host (PDF viewers reload on reparenting).
    for (const node of [...container.childNodes]) if (!body.includes(node)) node.remove();
    body.forEach((node, i) => { if (container.childNodes[i] !== node) container.insertBefore(node,
      container.childNodes[i] || null); });
  } else container.replaceChildren(...body);
  $("drawer").classList.toggle("document-preview", kind === "files");
  $("drawer-body").scrollTop = 0;
  $("drawer").hidden = false;
  $("app").classList.add("drawer");
  window.freehandPanels?.drawTabs(kind);
  restoreReading(reading);
  $("app").classList.remove("nav");
  drawSideButtons();
}

// an empty panel says what would be there, and how it gets there, in the middle of the space it would fill
function panelEmpty(glyph, title, detail, ...actions) {
  const box = el("div", "panel-empty");
  const mark = el("span", "mark");
  mark.append(icon(glyph));
  box.append(mark, el("h3", "", title));
  if (detail) box.append(el("p", "", detail));
  if (actions.length) {
    const row = el("div", "actions");
    row.append(...actions);
    box.append(row);
  }
  return box;
}

function closeDrawer() {
  const returnFocus = $("drawer").contains(document.activeElement);
  const reading = readingPosition();
  if (view.drawer === "files") savePreviewScroll();
  drawerRequest++;
  view.drawer = null;
  view.drawerCommit = null;
  $("drawer").hidden = true;
  $("app").classList.remove("drawer", "nav");
  window.freehandPanels?.drawTabs(null);
  restoreReading(reading);
  drawSideButtons();
  if (returnFocus) {
    const target = drawerFocusFrom?.isConnected && drawerFocusFrom.checkVisibility()
      && drawerFocusFrom !== document.body ? drawerFocusFrom : document.querySelector(".panel-toggle");
    target?.focus({ preventScroll: true });
  }
  drawerFocusFrom = null;
}

// Overview counts use the same checkpoint as Undo and the Changes panel, not the repository's working-tree count.
const since = (label) => (label ? `since “${label.length > 60 ? label.slice(0, 59) + "…" : label}”`
  : "since your last message");
let changesRequest = 0;
function setChanges(data) {
  changesRequest += 1;
  view.changes = data;
  dispatchEvent(new Event("freehand-changes"));
}
const refreshChanged = guard(async () => {
  clearTimeout(changedTimer);
  if (!view.session) { setChanges(null); return; }
  const load = sessionLoad, request = ++changesRequest, drawer = drawerRequest;
  const data = await api(at("changes")).catch(() => null);
  if (load !== sessionLoad || request !== changesRequest) return;
  setChanges({ files: data?.files || [], label: data?.label });
  if (data && drawer === drawerRequest && view.drawer === "changes" && !view.drawerCommit) {
    showChanges(null, null, true, data);
  }
});
let changedTimer = 0;
const refreshChangedSoon = () => { clearTimeout(changedTimer); changedTimer = setTimeout(refreshChanged, 700); };

const diffPreferences = { split: recall("freehand.diffSplit", false), wrap: recall("freehand.diffWrap", false) };
let diffKey = "", diffData = null;
const showChanges = guard(async (commit, to, background = false, current = null) => {
  if (!view.session) { toast("no session yet"); return; }
  const load = sessionLoad;
  const query = commit ? `?commit=${encodeURIComponent(commit)}${to ? `&to=${encodeURIComponent(to)}` : ""}` : "";
  const key = `${view.session}:${commit || ""}:${to || ""}`;
  const same = view.drawer === "changes" && diffKey === key;
  if (!background && !same) {
    view.drawerCommit = commit || null;
    openDrawer("changes", "Changes", [], [el("p", "lede", "Loading changes…")]);
  }
  const request = ++drawerRequest;
  let data;
  try { data = current ?? await api(at("changes") + query); }
  catch (error) {
    if (load !== sessionLoad || request !== drawerRequest || view.drawer !== "changes") return;
    if (!background) {
      const retry = el("button", "btn", "Try again");
      retry.addEventListener("click", () => showChanges(commit, to));
      $("drawer-body").replaceChildren(el("p", "lede", error.message), retry);
    }
    return;
  }
  if (load !== sessionLoad || request !== drawerRequest || view.drawer !== "changes") return;
  diffData = { data, commit, to, key };
  drawChanges(same);
});
async function revertFile(path, data) {
  const id = view.session, load = sessionLoad;
  const status = data.files.find(f => f.path === path)?.status;
  if (!status) { refreshChanged(); return; }
  const [title, text, action] = status === "A" ? [
    `Delete “${path}”?`, "This file was added after your last message. Deleting it removes all manual edits too.",
    "Delete file",
  ] : status === "D" ? [
    `Restore “${path}”?`, "This restores the file as it was before your last message.", "Restore file",
  ] : [
    `Revert “${path}”?`, "This replaces the entire file with the version from before your last message. "
      + "Any later manual edits will be lost.", "Revert entire file",
  ];
  const extra = el("p", "lede", "The model will be notified with your next message.");
  if (!await confirmDialog(title, text, action, { danger: true, extra }) || load !== sessionLoad) return;
  const done = await api(`/api/sessions/${id}/revert-files`, { paths: [path], commit: data.commit, to: data.to });
  const result = status === "A" ? `Deleted “${path}”` : status === "D" ? `Restored “${path}”` : `Reverted “${path}”`;
  toast(done.files.length ? result : "Nothing to revert",
    done.recovery ? [status === "D" ? "Undo restore" : "Put them back", putBack(id, done.recovery)] : null);
  if (load === sessionLoad) refreshChanged();
}

function drawChanges(preserve = true) {
  const { data, commit, key } = diffData;
  const pane = $("drawer-body"), scroll = preserve ? pane.scrollTop : 0;
  const folded = preserve ? new Set([...pane.querySelectorAll(".d-file:not([open])")].map((n) => n.dataset.path))
    : new Set();
  const horizontal = new Map([...pane.querySelectorAll(".d-file")].map((n) =>
    [n.dataset.path, n.querySelector(".d-body").scrollLeft]));
  const top = pane.getBoundingClientRect().top;
  const old = preserve && [...pane.querySelectorAll(".d-file")].find((n) => n.getBoundingClientRect().bottom > top);
  const anchor = old ? { path: old.dataset.path, y: old.getBoundingClientRect().top } : null;
  const body = [];
  if (data.off) body.push(panelEmpty("pencil", "Changes are not tracked here", data.off));
  else if (!data.files.length) body.push(panelEmpty("pencil", commit ? "Nothing changed" : "No changes yet",
    "No file has changed" + (commit ? " in that turn." : ` ${since(data.label)}. What the model edits shows up `
      + "here, to review before you keep it.")));
  else {
    const added = data.files.reduce((n, f) => n + f.added, 0), deleted = data.files.reduce((n, f) => n + f.deleted, 0);
    const lede = el("p", "lede", `${plural(data.files.length, "file")} · `);
    lede.append(el("span", "plus", `+${added}`), " ", el("span", "minus", `−${deleted}`),
                commit ? " in that turn" : ` ${since(data.label)}`);
    const list = el("div", "d-list");
    const diff = el("div", "diff" + (diffPreferences.wrap ? " wrap" : ""));
    diff.innerHTML = diffHtml(data.patch, diffPreferences.split);
    diff.querySelectorAll(".d-file").forEach((n) => {
      n.open = !folded.has(n.dataset.path);
      n.querySelector(".d-body").scrollLeft = horizontal.get(n.dataset.path) || 0;
      const tools = el("div", "d-tools");
      if (window.freehandWorkbench) {
        const comment = el("button", "quiet review-feedback", "Comment / feedback");
        comment.addEventListener("click", () => window.freehandWorkbench.feedback(n.dataset.path));
        tools.append(comment);
      }
      // one file back as it was before your message; the others stay (undo puts back all of them)
      if (!commit && !(view.state && atWork(view.state))) {
        const back = el("button", "quiet danger", "Revert this file…");
        back.addEventListener("click", () => guard(revertFile)(n.dataset.path, data));
        tools.append(back);
      }
      n.append(tools);
      n.querySelector(".d-body").addEventListener("click", (event) => {
        const num = event.target.closest(".d-num");
        if (!num || !window.freehandWorkbench) return;
        const text = num.parentElement.querySelector(".d-text")?.textContent || "";
        window.freehandWorkbench.feedback(n.dataset.path, num.dataset.line, text);
      });
    });
    const names = { A: "Added", M: "Changed", D: "Removed" };
    for (const f of data.files) {
      const row = el("button");
      row.type = "button";
      row.dataset.path = f.path;
      row.append(el("span", `st ${f.status}`, names[f.status] || f.status), el("span", "path", "\u200e" + f.path),
                 el("span", "plus", f.binary ? "" : `+${f.added}`),
                 el("span", "minus", f.binary ? "bin" : `−${f.deleted}`));
      row.addEventListener("click", () => {
        const target = [...diff.querySelectorAll(".d-file")].find((n) => n.dataset.path === f.path);
        if (target) { target.open = true; target.scrollIntoView({ block: "start" }); }
      });
      list.append(row);
    }
    // what changed, in one line, with the way to take all of it back beside it
    const summary = el("div", "d-summary");
    summary.append(lede);
    if (!commit && !(view.state && atWork(view.state))) {
      const button = el("button", "btn undo-these", "Undo these");
      button.type = "button";
      button.title = `Put every file back as it was ${since(data.label)}`;
      button.addEventListener("click", () => undo());
      summary.append(button);
    }
    // one file needs no list of files: its diff says which it is
    body.push(...(data.files.length > 1 ? [summary, list] : [summary]), diff);
    if (data.cut) body.push(el("p", "lede", "The diff is long; only its beginning is shown."));
  }
  const tools = [];
  for (const [key, label, glyph] of [["split", "Side by side", "columns"], ["wrap", "Wrap long lines", "wrap"]]) {
    const button = el("button", "icon toggle");
    button.type = "button";
    button.append(icon(glyph));
    button.title = label;
    button.setAttribute("aria-pressed", String(diffPreferences[key]));
    button.setAttribute("aria-label", key === "split" ? "Side-by-side diff" : "Wrap diff lines");
    button.addEventListener("click", () => {
      diffPreferences[key] = !diffPreferences[key];
      keep(key === "split" ? "freehand.diffSplit" : "freehand.diffWrap", diffPreferences[key]);
      drawChanges();
      $("drawer-tools").querySelectorAll("button")[key === "split" ? 0 : 1]?.focus({ preventScroll: true });
    });
    if (data.files.length) tools.push(button);
  }
  openDrawer("changes", commit ? "What that turn changed" : cap(`changes ${since(data.label)}`), tools, body);
  view.drawerCommit = commit || null;
  diffKey = key;
  pane.scrollTop = scroll;
  pane.querySelectorAll(".d-file").forEach((n) => {
    n.querySelector(".d-body").scrollLeft = horizontal.get(n.dataset.path) || 0;
  });
  if (anchor) {
    const target = [...pane.querySelectorAll(".d-file")].find((n) => n.dataset.path === anchor.path);
    if (target) pane.scrollTop += target.getBoundingClientRect().top - anchor.y;
  }
  const mark = () => {
    if (view.drawer !== "changes") return;
    const edge = pane.getBoundingClientRect().top + 8;
    const files = [...pane.querySelectorAll(".d-file")];
    const current = files.find((n) => n.getBoundingClientRect().bottom > edge) || files.at(-1);
    pane.querySelectorAll(".d-list button").forEach((n) => {
      if (n.dataset.path === current?.dataset.path) n.setAttribute("aria-current", "true");
      else n.removeAttribute("aria-current");
    });
  };
  pane.onscroll = mark;
  mark();
}

const undo = guard(async () => {
  if (!view.session || !view.state) { toast("no session yet"); return; }
  if (view.state.busy) { toast("this waits until the model is done"); return; }
  const data = await api(at("changes"));
  if (data.off) { notice(data.off); return; }
  if (!data.files.length) { toast("no file has changed since your last message"); return; }
  const verbs = { A: "remove ", M: "restore", D: "restore" };
  const lines = data.files.map((f) => `${verbs[f.status] || f.status}  ${f.path}`);
  const listing = el("div", "files-list", lines.join("\n"));
  listing.style.whiteSpace = "pre";
  const about = `The files go back to how they were before “${data.label}”. `
    + "The model is told with your next message.";
  const sure = await confirmDialog("Undo these changes?", about, "Yes, restore these files", { extra: listing });
  if (!sure) return;
  const done = await api(at("undo"), {});
  setState(done.state);
  toast(`${plural(done.files.length, "file")} restored`);
  await refreshChanged();
});

async function rewindPreview(id, n) {
  const base = `/api/sessions/${id}`;
  try { return await api(`${base}/rewind-preview?n=${n}`); }
  catch (error) { if (error.httpStatus !== 404) throw error; }
  // Source-mode desktop can show new UI while an older service keeps a turn alive. Its existing diff API
  // can preview a recorded checkpoint; never substitute the latest turn for the message the person chose.
  const { history, state } = await api(base);
  if (state && atWork(state)) throw new Error("This waits until the model is done.");
  const start = history.findIndex(event => event.type === "user" && event.n === n);
  if (start < 0) throw new Error("There is no such message to go back to.");
  const later = history.slice(start + 1);
  const next = later.findIndex(event => event.type === "user" && Number.isInteger(event.n));
  const turn = next < 0 ? later : later.slice(0, next);
  const checkpoint = turn.find(event => event.type === "changes" && /^[a-f0-9]{7,64}$/.test(event.commit || ""));
  if (!checkpoint) {
    if (next < 0) {
      const current = await api(`${base}/changes`);
      if (!current.off && current.label === history[start].text.slice(0, 200) && !current.files.length) return current;
    }
    throw Object.assign(new Error("This running service cannot preview this message. "
      + "You can still choose whether to revert files; they will be checked when you confirm."),
      { code: "preview_unsupported" });
  }
  const owned = new Set(later.filter(event => event.type === "changes")
    .flatMap(event => (event.files || []).map(file => file.path)));
  const data = await api(`${base}/changes?commit=${encodeURIComponent(checkpoint.commit)}`);
  if (!Array.isArray(data.files)) throw new Error("The service returned an invalid file preview.");
  return { ...data, files: data.files.filter(file => owned.has(file.path)), legacy: true,
    partial: later.some(event => event.type === "changes" && event.files?.length >= 200) };
}

function confirmRewind(id, n) {
  return openDialog((box, done) => {
    const form = el("form"), header = el("div", "rewind-header");
    const title = el("h2", "", "Confirm undo");
    title.id = "rewind-title";
    box.setAttribute("aria-labelledby", title.id);
    const close = el("button", "icon rewind-close");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.append(icon("close"));
    close.addEventListener("click", () => done(null));
    header.append(title, close);
    const about = el("p", "", "The conversation will go back to before this message.");
    const label = el("label", "rewind-option"), files = el("input");
    files.type = "checkbox";
    files.name = "revert-files";
    let desiredFiles = false, requested = false, loading = false, conflicts = 0;
    label.append(files, el("span", "", "Revert file changes"));
    const listing = el("div", "rewind-files");
    const status = el("p", "rewind-status");
    status.hidden = true;
    status.setAttribute("role", "status");
    const actions = el("div", "row"), cancel = el("button", "btn", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", () => done(null));
    const confirm = el("button", "btn rewind-confirm", "Confirm");
    confirm.type = "submit";
    const enter = el("kbd", "", "↵");
    enter.setAttribute("aria-hidden", "true");
    confirm.append(enter);
    actions.append(cancel, confirm);
    form.append(header, about, label, listing, status, actions);
    box.append(form);
    const active = () => box.open && form.isConnected && view.session === id;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const revert = files.checked && !files.disabled;
      if (confirm.disabled || !active()) return;
      done({ what: revert ? "both" : "conversation", force: revert && conflicts > 0 });
    });
    box.onkeydown = (event) => {
      if (event.key === "Enter" && event.target === box && !composing(event)) {
        event.preventDefault();
        if (!confirm.disabled) form.requestSubmit();
      }
    };
    // Overwriting someone else's change to the same lines is a separate, named choice.
    const relabel = () => {
      confirm.firstChild.textContent = conflicts && files.checked && !files.disabled ? "Revert anyway" : "Confirm";
      confirm.classList.toggle("danger", Boolean(conflicts && files.checked && !files.disabled));
    };
    relabel();
    files.addEventListener("change", () => {
      desiredFiles = files.checked;
      listing.classList.toggle("not-restoring", !files.checked);
      if (desiredFiles && !requested) void load();
      if (loading) status.hidden = !desiredFiles;
      confirm.disabled = loading && desiredFiles;
      relabel();
    });
    const load = async () => {
      status.textContent = "Loading changes…";
      status.hidden = false;
      requested = true;
      loading = true;
      confirm.disabled = desiredFiles;
      try {
        const data = await rewindPreview(id, n);
        if (!Array.isArray(data.files)) throw new Error("The service returned an invalid file preview.");
        if (!active()) return;
        listing.replaceChildren();
        for (const file of data.files) {
          const row = el("div", "rewind-file");
          const mark = el("span", "rewind-file-icon");
          mark.innerHTML = fileIcon(file.path);
          mark.setAttribute("aria-hidden", "true");
          // the folders give way before the file's own name does; what happens to the file is a column at the right,
          // and a word about the person's own changes has a line of its own under the path
          const name = el("span", "file-name"), cut = file.path.lastIndexOf("/") + 1;
          name.title = file.path;
          name.append(el("span", "file-dir", file.path.slice(0, cut)), el("span", "file-base", file.path.slice(cut)));
          const effect = el("span", "rewind-effect");
          if (file.status === "A") effect.append(el("span", "removed", "Delete"));
          else if (file.status === "D") effect.append(el("span", "added", "Restore"));
          else if (file.binary) effect.append(el("span", "", "Restore"));
          else effect.append(el("span", "added", `+${file.added}`), el("span", "removed", `−${file.deleted}`));
          row.append(mark, name, effect);
          if (file.conflict) row.append(el("span", "rewind-conflict", "Overwrites your changes"));
          else if (file.kept) row.append(el("span", "rewind-kept", "Keeps your changes"));
          listing.append(row);
        }
        const unavailable = Boolean(data.off) || !data.files.length;
        if (unavailable && document.activeElement === files) box.focus();
        files.disabled = unavailable;
        files.checked = desiredFiles && !files.disabled;
        listing.classList.toggle("not-restoring", !files.checked);
        conflicts = data.files.filter((file) => file.conflict).length;
        relabel();
        status.textContent = data.off || (conflicts
          ? `${plural(conflicts, "file")} also changed after the agent edited ${conflicts > 1 ? "them" : "it"}, in the `
            + "same places. Reverting replaces those changes; you can put them back afterwards."
          : data.partial
          ? "Some file changes may not be listed. Files are checked again when you confirm."
          : data.files.length ? (data.legacy ? "Files are checked again when you confirm." : "")
            : "No file changes to revert.");
        status.hidden = !status.textContent;
      } catch (error) {
        if (!active()) return;
        // A missing preview is not a failed safety check and must not silently change the person's choice.
        files.disabled = false;
        files.checked = desiredFiles;
        status.hidden = false;
        recordDiag("rewind-preview", error.message);
        status.replaceChildren(el("span", "", "File preview unavailable. Your selection has not changed."),
          el("span", "rewind-error-detail", error.message));
        const retry = el("button", "btn", "Try again");
        retry.type = "button";
        retry.addEventListener("click", load);
        status.append(retry);
        if (error.code === "preview_unsupported" && window.freehandWorkbench) {
          const health = el("button", "btn", "Service health");
          health.type = "button";
          health.addEventListener("click", () => { done(null); window.freehandWorkbench.open("health"); });
          status.append(health);
        }
      }
      loading = false;
      if (active()) confirm.disabled = false;
    };
  }, "rewind-dialog");
}

function restoreUserMessage(text) {
  const message = splitMessageFiles(text);
  if (message.text) putInInput(message.text);
  for (const file of message.files) {
    if (!view.files.some((f) => f.path === file.path)) view.files.push(file);
  }
  drawThumbs();
}

const rewind = guard(async (n, text) => {
  if (!view.state) return;
  const id = view.session, load = sessionLoad;
  const current = () => load === sessionLoad && view.session === id;
  // The event stream can lag behind Stop (or a turn started in another window).
  const latest = await api(`/api/sessions/${id}`);
  if (!current()) return;
  setState(latest.state);
  if (atWork(latest.state)) {
    toast(latest.state.stopping ? "still stopping — try again in a moment" : "this waits until the model is done");
    return;
  }
  notice("");
  const choice = await confirmRewind(id, n);
  if (!choice || !current()) return;
  const done = await api(`/api/sessions/${id}/rewind`, { n, what: choice.what, force: choice.force });
  if (!current()) return;
  if (done.conversation) drawHistory(done.history);
  setState(done.state);
  if (done.text) restoreUserMessage(done.text);
  if (done.pictures && done.pictures.length) await attachStored(done.pictures);   // its images, back with it
  if (!current()) return;
  keepDraft();
  const overwritten = done.overwritten || [];
  toast(overwritten.length ? `rewound; your changes to ${plural(overwritten.length, "file")} were replaced`
    : done.conversation ? "rewound" : `${plural(done.files, "file")} restored`,
  overwritten.length ? ["Put them back", putBack(id)] : null);
  if (done.files) refreshChanged();
  loadOverview().catch(() => {});
}, true);

function putBack(id, recovery) {
  return async () => {
    try {
      const done = await api(`/api/sessions/${id}/put-back`, { recovery });
      if (view.session === id) setState(done.state);
      toast(`${plural(done.files.length, "file")} put back`);
      refreshChanged();
    } catch (error) { toast(error.message); }
  };
}

const tryAgain = guard(async (turn, button) => {
  if (atWork(view.state)) { toast("this waits until the model is done"); return; }
  const load = sessionLoad;
  button.disabled = true;
  button.textContent = "Retrying…";
  try {
    await api(at("resume"), { turn });
    if (load === sessionLoad) input.focus();
  } catch (error) {
    button.disabled = false;
    button.textContent = "Try again";
    throw error;
  }
}, true);

const branch = guard(async (n) => {
  if (view.state && view.state.busy) { toast("this waits until the model is done"); return; }
  const done = await api(at("branch"), { n });
  await openSession(done.id);
  loadOverview();
  toast("branched into a new chat");
});

function pickRewind() {
  const mine = [...log.querySelectorAll(".you .back")];
  if (!mine.length) { toast("nothing to go back to yet"); return; }
  mine[mine.length - 1].click();
}

const KINDS = { user: ["You", "#3a78ff"], assistant: ["The model", "#7a4dff"], reasoning: ["Thinking", "#d43dd0"],
                call: ["Commands", "#ff4d8d"], result: ["Output", "#ff8a2a"], note: ["Notes", "#9aa0a8"] };

const showContext = guard(async () => {
  if (!view.session) { toast("no session yet"); return; }
  const load = sessionLoad;
  const request = ++drawerRequest;
  const data = await api(at("context"));
  if (load !== sessionLoad || request !== drawerRequest) return;
  const used = data.tokens || data.items.reduce((n, i) => n + i.tokens, 0);
  const lede = el("p", "lede", `${plural(data.items.length, "item")}, about ${tokens(used)} tokens`
    + (data.window ? ` of ${tokens(data.window)}. ` : ". ")
    + "This is the transcript the model reads on every step and edits itself: when something is no longer needed, "
    + "it cuts it out. Nothing here changes it.");
  const strip = el("div", "strip");
  const legend = el("div", "legend");
  const sums = {};
  for (const item of data.items) {
    sums[item.kind] = (sums[item.kind] || 0) + item.tokens;
    const last = strip.lastChild;
    if (last && last.dataset.kind === item.kind && data.items.length > 160) {   // too many to draw one by one
      last.style.flexGrow = String(Number(last.style.flexGrow) + item.tokens);
      continue;
    }
    const block = el("i");
    block.dataset.kind = item.kind;
    block.style.background = KINDS[item.kind][1];
    block.style.flexGrow = String(Math.max(item.tokens, 1));
    block.title = `${KINDS[item.kind][0]} · ${tokens(item.tokens)}`;
    strip.append(block);
  }
  for (const [kind, [label, colour]] of Object.entries(KINDS)) {
    if (!sums[kind]) continue;
    const entry = el("span");
    const dot = el("i");
    dot.style.background = colour;
    entry.append(dot, `${label} ${tokens(sums[kind])}`);
    legend.append(entry);
  }
  const table = el("table", "items");
  data.items.forEach((item) => {
    const row = el("tr");
    const kind = el("td", "kind", KINDS[item.kind][0]);
    kind.style.color = KINDS[item.kind][1];
    row.append(kind, el("td", "size", tokens(item.tokens)),
               el("td", "prev", item.preview + (item.images ? `  [${plural(item.images, "image")}]` : "")));
    table.append(row);
  });
  const path = el("button", "btn", "Copy the file's path");
  path.addEventListener("click", () => copy(data.path, "path copied"));
  openDrawer("context", "The model's context", [path], [lede, strip, legend, table]);
});

// ---- settings -----------------------------------------------------------------------------------------------------
const TABS = [["defaults", "General"], ["appearance", "Appearance"], ["shortcuts", "Shortcuts"],
              ["account", "Models"], ["context", "Context"], ["mcp", "MCP servers"], ["skills", "Skills"],
              ["usage", "Usage"], ["workspaces", "Workspaces"], ["trash", "Trash"], ["about", "About"]];
const SETTINGS_GROUPS = { mcp: "Tools", usage: "Data", about: "Freehand" };
// what each page is for, under its title: one line, in the person's terms
const SETTINGS_HEADS = {
  defaults: ["General", "How conversations behave, and when Freehand asks for your attention."],
  appearance: ["Appearance", "Theme, type and spacing. The theme follows you to every window."],
  shortcuts: ["Shortcuts", "Keys for what you do most. Choose one and press the new keys."],
  account: ["Models", "The model new conversations use, and how Freehand reaches it. Open conversations keep theirs."],
  context: ["Context", "What happens when a long conversation outgrows the model's context window."],
  mcp: ["MCP servers", "Tools from MCP servers. The model reaches them from bash with freehand mcp."],
  skills: ["Skills", "Instructions you keep for particular kinds of task, read by the model when one matches."],
  usage: ["Usage", "What your conversations cost, estimated from the tokens they used."],
  workspaces: ["Workspaces", "Folders Freehand made so a conversation could work apart from your checkout."],
  trash: ["Trash", "Deleted conversations, with their history, until you delete them for good."],
  about: ["About", ""],
};
// the pages the workbench draws (its panels), in the one settings window rather than in a second one of their own
const WORKBENCH_TABS = { context: "compaction", appearance: "appearance", shortcuts: "shortcuts",
  usage: "usage", workspaces: "workspaces", trash: "trash" };

// an option with a glyph shows only the glyph; its words stay in the button, for a screen reader and a tooltip
function seg(options, current, change) {
  const box = el("div", "seg");
  for (const [value, label, glyph] of options) {
    const button = el("button", value === current ? "on" : "", glyph ? "" : label);
    button.type = "button";
    if (glyph) {
      button.classList.add("glyph");
      button.title = label;
      button.append(icon(glyph), el("span", "vh", label));
    }
    button.addEventListener("click", () => change(value));
    box.append(button);
  }
  return box;
}

const connectionColors = ["#2563eb", "#7c3aed", "#db2777", "#f97316", "#10b981", "#0891b2"];
function autoMonogram(name) {
  let seed = 0;
  for (const c of name) seed = (seed * 31 + c.codePointAt(0)) >>> 0;
  const text = [...name.trim().toUpperCase()][0] || "?";
  return { text, color: connectionColors[seed % connectionColors.length] };
}

function connectionGlyph(name, choice) {
  const { text, color } = choice || autoMonogram(name);
  const glyph = el("span", "connection-glyph", text);
  glyph.classList.toggle("pair", [...text].length > 1);
  glyph.style.backgroundColor = color;
  return glyph;
}

function brandTile(names, name, choice) {
  const tile = el("span", "svc-mark");
  tile.setAttribute("aria-hidden", "true");
  const fill = () => {
    let logo = null;
    for (const n of names) if (n && (logo = modelLogo(n, fill))) break;
    tile.replaceChildren(logo || connectionGlyph(name, choice));
    tile.classList.toggle("has-logo", Boolean(logo));
  };
  fill();
  return tile;
}
// the brand of a service as the icon catalog names it: ChatGPT is OpenAI's, Anthropic shows Claude's spark (what
// people know it by), a mainland endpoint its maker's
// Kimi's coloured mark has a black K lost on a dark page: Moonshot's one-colour mark takes the text's colour
const serviceBrand = (id) => ({ chatgpt: "openai", anthropic: "claude", kimi: "moonshot", "kimi-cn": "moonshot",
  vertex: "vertexai", copilot: "githubcopilot" })[id]
  || String(id || "").replace(/-cn$/, "");
// a service's tile: its brand, with the service named on it for styles that want it
function serviceTile(id, name) {
  const tile = brandTile([serviceBrand(id)], name);
  tile.classList.add(`svc-${id}`);
  return tile;
}

function card(title, detail, ...controls) {
  const row = el("div", "card");
  const what = el("div", "what");
  what.append(el("b", "", title));
  if (detail) what.append(el("span", "", detail));
  row.append(what, ...controls);
  return row;
}

// an on/off choice, drawn as the system draws one
function toggle(on, change, label) {
  const button = el("button", "switch");
  button.type = "button";
  button.setAttribute("role", "switch");
  button.setAttribute("aria-checked", String(Boolean(on)));
  if (label) button.setAttribute("aria-label", label);
  button.addEventListener("click", () => {
    const next = button.getAttribute("aria-checked") !== "true";
    button.setAttribute("aria-checked", String(next));
    change(next);
  });
  return button;
}

// *adding*: open Models on adding a connection, to that service ("pick" for the list of them)
async function openSettings(tab = null, adding = null) {
  // the models page while there is none to talk to; the general one after
  // the old Advanced page is each connection's Advanced settings now; a page there is not, General
  if (tab === "connections") { tab = "account"; adding = "advanced"; }
  tab = { health: "about" }[tab] || tab || (view.overview && !view.overview.ready ? "account" : "defaults");
  if (!SETTINGS_HEADS[tab]) tab = "defaults";
  let data = null, loadError = null;
  const settingsUrl = withCwd("/api/settings"), settingsLocation = locationBody();
  let poll = 0;
  // a question asked in place (a dialog cannot open over this one): what would be removed or replaced
  let confirming = null, notifyNote = "";
  window.freehandWorkbench?.resetModels(adding);
  const mcpDraft = { name: "", target: "", pairs: "" };
  await openDialog((box, done) => {
    const alive = () => dialog.open && dialogResolve === done;
    const close = el("button", "icon settings-close");
    close.type = "button";
    close.setAttribute("aria-label", "Close settings");
    close.title = "Close (Esc)";
    close.append(icon("close"));
    close.addEventListener("click", () => done(null));
    const shell = el("div", "tabs");
    const nav = el("nav");
    nav.setAttribute("aria-label", "Settings sections");
    nav.append(el("div", "settings-caption", "Settings"));
    const select = el("select", "settings-select");
    select.setAttribute("aria-label", "Settings section");
    const page = el("div", "settings-page");
    const head = el("header", "page-head");
    const pane = el("div", "pane");
    page.append(head, pane);
    const post = async (path, body) => {
      try {
        data = await api(path, { ...body, ...settingsLocation });
        if (data?.values) view.notify = data.values.notify;
        draw();
        loadOverview().then(() => { if (!view.session && !view.sending) log.replaceChildren(welcome(true)); });
        return true;
      } catch (err) {
        toast(err.message);
        return false;
      }
    };
    const set = (key, value) => post("/api/settings", { key, value });
    // "Remove" asks first, in place: the button becomes the question
    const ask = (key, question, action, run) => {
      if (confirming !== key) {
        const button = el("button", "btn danger", action);
        button.type = "button";
        button.addEventListener("click", () => { confirming = key; draw(); });
        return [button];
      }
      const q = el("span", "ask", question);
      const yes = el("button", "btn danger", action), no = el("button", "btn", "Cancel");
      yes.type = no.type = "button";
      yes.addEventListener("click", () => { confirming = null; run(); });
      no.addEventListener("click", () => { confirming = null; draw(); });
      setTimeout(() => no.focus());
      return [q, no, yes];
    };
    let modelConnection = null;
    const panes = {
      account() {
        const modelSettings = el("div", "settings-more model-settings");
        pane.append(modelSettings);
        window.freehandWorkbench?.render("models", modelSettings, {connectionId: modelConnection,
          selected: (id) => { modelConnection = id; }, saved: async () => {
          if (!alive()) return;
          data = await api(settingsUrl);
          if (alive()) draw();
        }});
      },
      defaults() {
        const v = data.values;
        pane.append(el("h3", "", "Conversation"));
        pane.append(el("p", "lede conversation-note",
          "These settings apply to all conversations. Changes take effect after any turn in progress."));
        const communicationSetting = (key, cls, words) => {
          const supported = data.global_conversation_settings && Object.prototype.hasOwnProperty.call(v, key);
          const on = (v[key] ?? words.default) === true;
          const control = toggle(on, async (enabled) => {
            // Consent, where asked, precedes persistence: cancelling, Esc or a failed save leave the switch as it was.
            control.setAttribute("aria-checked", String(on));
            control.disabled = true;
            try {
              if (enabled && words.warning && !await confirmDialog(words.question, words.warning, words.enable)) return;
              if (alive()) await set(key, enabled);
            } catch (err) { toast(err.message); }
            finally {
              control.disabled = false;
              if (alive()) pane.querySelector(`.${cls}-setting .switch`)?.focus();
            }
          }, words.title);
          let shown = control, detail = words.detail;
          if (!supported) {
            detail = words.restart;
            if (window.freehandDesktop?.restartService) {
              shown = el("button", "btn", "Restart service…");
              shown.type = "button";
              shown.addEventListener("click", async () => {
                if (!await confirmDialog("Restart local service?", "Running agent tasks block restart. Local terminals "
                  + "will be closed. Conversations and saved drafts are kept.", "Restart")) return;
                shown.disabled = true;
                try {
                  keepDraft(); saveDrafts(); await window.freehandStorage.flush();
                  await window.freehandDesktop.restartService();
                } catch (err) { toast(err.message); }
                finally { shown.disabled = false; }
              });
            } else {
              shown = el("span", "hand", "Restart required");
              detail += " Stop and restart freehand web, then reopen its address.";
            }
          }
          const row = card(words.title, detail, shown);
          row.classList.add(`${cls}-setting`);
          pane.append(row);
        };
        communicationSetting("progress_updates", "progress", {
          title: "Progress updates", default: true,
          detail: "Get brief progress updates while the model works.",
          restart: "Restart the local service to use progress updates. Reloading the window only refreshes "
            + "the interface.",
        });
        communicationSetting("request_user_input", "question", {
          title: "Proactive questions", default: true,
          detail: "Let the model ask you questions while it works.",
          restart: "Restart the local service to change proactive question settings.",
        });
        communicationSetting("next_question", "suggestion", {
          title: "Next question", question: "Enable next-question suggestions for all conversations?",
          enable: "Enable suggestions",
          detail: "Suggest a follow-up after each reply. Nothing is sent automatically.",
          warning: "This may increase your costs. Each suggestion sends recent messages to that conversation's model "
            + "in a separate request, not included in its cost counter. Cancelling cannot undo tokens already billed. "
            + "Suggestions never send themselves.",
          restart: "Restart the local service to use next-question suggestions. Reloading the window only refreshes "
            + "the interface.",
        });
        const editors = el("select");
        for (const [value, name] of [["code", "VS Code"], ["cursor", "Cursor"], ["windsurf", "Windsurf"],
          ["zed", "Zed"]]) {
          const option = el("option", "", name);
          option.value = value;
          editors.append(option);
        }
        editors.value = recall("freehand.editor", "code");
        editors.setAttribute("aria-label", "Open files in");
        editors.addEventListener("change", () => keep("freehand.editor", editors.value));
        pane.append(card("Open files in", "The editor that Open in editor uses", editors));
        pane.append(el("h3", "", "Notifications"));
        const blocked = "Notifications are blocked for this page: allow them in the browser's settings for this "
          + "site, then turn this on again.";
        // the desktop app notifies through its own process, not the page's permission (which an unsigned build denies)
        const web = !(desktop && desktop.notify);
        if (web && v.notify === "system" && window.Notification && Notification.permission === "denied") {
          notifyNote = blocked;
        }
        pane.append(card("When a reply is ready", "A notification, while you are in another window or conversation",
          toggle(replyNotificationsEnabled(v.notify), async (on) => {
            notifyNote = "";
            // An explicit bell keeps the terminal default without re-enabling desktop cards on restart.
            if (!web) set("notify", on ? "system" : "bell");
            else if (on) {
              if (!window.Notification) { notifyNote = "This browser cannot show notifications."; draw(); return; }
              const answer = Notification.permission === "default" ? await Notification.requestPermission()
                : Notification.permission;
              if (answer === "denied") { notifyNote = blocked; draw(); return; }
              set("notify", "system");
            } else if (v.notify === "system") set("notify", null);  // the terminal's own choice (a bell) is left
            else draw();
          }, "Notify when a reply is ready")));
        if (notifyNote) pane.append(el("p", "lede warn", notifyNote));
        const limits = el("div", "settings-more");
        pane.append(limits);
        window.freehandWorkbench?.render("limits", limits);
      },
      mcp() {
        pane.append(el("h3", "", "Servers"));
        for (const server of data.mcp) {
          const tools = el("div", "tools");
          const check = el("button", "btn", "Check");
          check.type = "button";
          check.title = "Ask the server which tools it offers";
          check.addEventListener("click", async () => {
            tools.textContent = "Asking…";
            try {
              const found = await api(`/api/mcp/${encodeURIComponent(server.name)}/tools`);
              const lines = found.tools.map((t) => `${t.name}: ${(t.description || "").split("\n")[0]}`);
              tools.textContent = lines.length ? lines.join("\n") : "It answers, and offers no tools.";
            } catch (err) {
              tools.textContent = err.message;
            }
          });
          const remove = ask(`mcp:${server.name}`, `Remove ${server.name}?`, "Remove", async () => {
            if (await post("/api/mcp", { name: server.name, remove: true })) toast(`${server.name} removed`);
          });
          const row = card(server.name, server.target, ...(confirming === `mcp:${server.name}` ? [] : [check]),
                           ...remove);
          row.querySelector(".what span")?.classList.add("mono");
          pane.append(row, tools);
        }
        if (!data.mcp.length) pane.append(el("div", "card empty", "No MCP servers yet."));
        pane.append(el("h3", "", "Add a server"));
        const form = el("form");
        const field = (label, detail, placeholder, key) => {
          const wrap = el("label", "wb-field"), node = el("input"), name = el("span", "", label);
          if (detail) name.append(el("small", "", detail));
          node.type = "text";
          node.placeholder = placeholder;
          node.spellcheck = false;
          node.value = mcpDraft[key];                 // kept while the pane is drawn again (a question, an error)
          node.addEventListener("input", () => { mcpDraft[key] = node.value; });
          wrap.append(name, node);
          form.append(wrap);
          return node;
        };
        field("Name", "How the model refers to it", "files", "name");
        field("Command or address", "What starts it, or its http(s) address", "npx -y some-mcp-server ~/notes",
              "target");
        field("Environment", "NAME=VALUE pairs (headers, for an address)", "TOKEN=${MY_TOKEN}", "pairs");
        const add = async () => {
          const value = mcpDraft.target.trim(), named = mcpDraft.name.trim();
          const ok = await post("/api/mcp", { name: named, pairs_line: mcpDraft.pairs,
            ...(/^https?:\/\//.test(value) ? { url: value } : { command_line: value }) });
          if (ok) {
            Object.assign(mcpDraft, { name: "", target: "", pairs: "" });
            draw();
            toast(`${named} added`);
          }
        };
        const row = el("div", "row settings-actions");
        const taken = data.mcp.some((m) => m.name === mcpDraft.name.trim());
        if (confirming === "mcp-replace" && taken) {
          row.append(el("span", "ask note", `There is a server named ${mcpDraft.name.trim()} already. Replace it?`));
          const no = el("button", "btn", "Cancel"), yes = el("button", "btn danger", "Replace");
          no.type = yes.type = "button";
          no.addEventListener("click", () => { confirming = null; draw(); });
          yes.addEventListener("click", () => { confirming = null; add(); });
          row.append(no, yes);
          setTimeout(() => no.focus());
        } else {
          row.append(el("button", "btn ink", "Add server"));
        }
        form.append(row);
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          if (data.mcp.some((m) => m.name === mcpDraft.name.trim())) { confirming = "mcp-replace"; draw(); return; }
          add();
        });
        pane.append(form);
      },
      skills() {
        // Older servers only distinguish managed skills from project skills by path.
        const mine = pathKey(joinPath(data.home, "skills/"));
        const source = (skill) => skill.source || (pathKey(skill.path).startsWith(mine) ? "freehand" : "project");
        const groups = [["shared", "Shared personal skills (read-only)"], ["project", "From this project"]];
        for (const [group, title] of groups) {
          const skills = data.skills.filter((skill) => source(skill) === group);
          if (!skills.length) continue;
          pane.append(el("h3", "", title));
          for (const skill of skills) pane.append(card(skill.name, skill.description || short(skill.path)));
        }
        pane.append(el("h3", "", "Instructions for every conversation"));
        const where = data.instructions || joinPath(data.home, "AGENTS.md");
        const copyPath = el("button", "btn", "Copy path");
        copyPath.type = "button";
        copyPath.addEventListener("click", () => copy(where, "path copied"));
        pane.append(card("AGENTS.md", data.instructions ? `${short(data.instructions)}, given to the model at the `
          + "start of every conversation" : `Not written yet. Write ${short(where)} and the model reads it at the `
          + "start of every conversation.", copyPath));
      },
      about() {
        const hero = el("div", "about-hero");
        const mark = el("img");
        mark.src = "favicon.svg";
        mark.alt = "";
        const words = el("div");
        words.append(el("b", "", `Freehand ${data.version}`),
                     el("span", "", "Give the model a freehand!"));
        hero.append(mark, words);
        pane.append(hero, el("h3", "", "Where things are"));
        for (const [label, path] of [["Settings", data.paths.config], ["Conversations", data.paths.sessions]]) {
          const button = el("button", "btn", "Copy path");
          button.type = "button";
          button.addEventListener("click", () => copy(path, "path copied"));
          const row = card(label, short(path), button);
          row.querySelector(".what span")?.classList.add("mono");
          if (path === data.paths.config) {
            const open = el("button", "btn", "Open file");
            open.type = "button";
            open.addEventListener("click", async () => {
              open.disabled = true;
              try { await api("/api/settings/open", {}); }
              catch (err) { toast(err.message); }
              finally { open.disabled = false; }
            });
            row.classList.add("config-path");
            button.before(open);
            const docs = el("a", "", "Configuration reference");
            docs.href = "https://github.com/microsoft/FreeHand/blob/main/docs/config.md";
            docs.target = "_blank";
            docs.rel = "noopener noreferrer";
            row.querySelector(".what").append(docs);
          }
          pane.append(row);
        }
        pane.append(el("p", "lede", "The terminal has the same conversations: freehand -c continues the latest one "
          + "here, freehand --resume picks one."));
      },
    };

    const draw = () => {
      if (dialogResolve !== done) return;
      pane.replaceChildren();
      pane.dataset.tab = tab;
      const [title, detail] = SETTINGS_HEADS[tab];
      head.replaceChildren(el("h2", "", title));
      if (detail) head.append(el("p", "", detail));
      select.value = tab;
      nav.querySelectorAll("button").forEach((b) => {
        b.classList.toggle("on", b.dataset.tab === tab);
        if (b.dataset.tab === tab) b.setAttribute("aria-current", "page");
        else b.removeAttribute("aria-current");
      });
      if (!data) {
        pane.append(el("p", "lede", loadError || "Loading…"));
        if (loadError) {
          const retry = el("button", "btn settings-retry", "Try again");
          retry.type = "button";
          retry.addEventListener("click", load);
          pane.append(retry);
        }
        return;
      }
      if (WORKBENCH_TABS[tab]) { window.freehandWorkbench?.render(WORKBENCH_TABS[tab], pane); return; }
      panes[tab]();
      // a page of the workbench's with this one's own part: the person's skills above the rest, the service's
      // health below what this is
      const extra = { skills: "skills", about: "health" }[tab];
      if (extra && window.freehandWorkbench) {
        const more = el("div", "settings-more");
        if (tab === "skills") pane.prepend(more); else pane.append(more);
        window.freehandWorkbench.render(extra, more);
      }
    };
    for (const [id, label] of TABS) {
      if (SETTINGS_GROUPS[id]) nav.append(el("h3", "settings-group", SETTINGS_GROUPS[id]));
      const button = el("button", "", label);
      button.type = "button";
      button.dataset.tab = id;
      button.addEventListener("click", () => { tab = id; confirming = null; page.scrollTop = 0; draw(); });
      nav.append(button);
      const option = el("option", "", label);
      option.value = id;
      select.append(option);
    }
    select.addEventListener("change", () => { tab = select.value; confirming = null; page.scrollTop = 0; draw(); });
    shell.append(nav, page);
    box.append(select, shell, close);
    draw();
    const load = async () => {
      loadError = null;
      draw();
      pane.setAttribute("aria-busy", "true");
      try {
        const next = await api(settingsUrl);
        if (!alive()) return;
        data = next;
        draw();
      } catch (error) {
        if (!alive()) return;
        loadError = error.message;
        draw();
      } finally { pane.removeAttribute("aria-busy"); }
    };
    void load();
  }, "wide settings");
  clearInterval(poll);
  if (data) view.notify = data.values.notify;
}

function connect(which) {
  openSettings("account", which === "more" || !which ? "pick" : which);
}

// ---- wiring -------------------------------------------------------------------------------------------------------
$("menu").append(icon("menu"));
$("more").append(icon("moreVertical"));
$("attach").append(icon("plus"));
$("new").prepend(icon("plus"));
$("add-project").append(icon("plus"));
$("new-conversation").append(icon("plus"));
for (const id of SECTIONS) setupSection(id);
$("sessions").addEventListener("scroll", markStuck, { passive: true });
new ResizeObserver(markStuck).observe($("sessions"));
$("drawer-close").append(icon("close"));
$("hide-side").append(icon("side"));
$("settings").prepend(icon("gear"));
const NEW_KEY = desktop ? `${MOD}N` : `⇧${MOD}O`;
$("new").querySelector("kbd").textContent = NEW_KEY;
if (desktop) {
  document.documentElement.classList.add("desktop",
    { darwin: "mac", win32: "win" }[desktop.platform] || "other");
  syncTitleBar();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncTitleBar);   // the theme "system"
}

// Safari/WebKit can emit keyCode 229 with isComposing === false when confirming an IME candidate.
const composing = (event) => Boolean(event.isComposing || event.keyCode === 229);

$("composer").addEventListener("submit", (event) => { event.preventDefault(); send(); });
input.addEventListener("input", (event) => {
  if (view.settingInput) return;
  window.freehandSuggestions?.editing();
  backlog.at = -1;
  if (!input.value) hidePopup();  // Clear autocomplete before grow() checks whether the hint can return.
  grow();
  if (event.inputType === "insertLineBreak") revealLastLine();
  if (input.value) suggest();
});
input.addEventListener("keydown", (event) => {
  if (composing(event)) return;
  const menu = view.popupItems.length > 0;
  if (!menu && !fileSuggestPending && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey
      && (event.key === "Tab" || event.key === "ArrowRight") && window.freehandSuggestions?.accept()) {
    event.preventDefault();
  } else if (!menu && !fileSuggestPending && event.key === "Escape" && !$("next-question").hidden) {
    event.preventDefault();
    event.stopPropagation();
    window.freehandSuggestions?.cancel();
  } else if (menu && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
    event.preventDefault();
    const n = view.popupItems.length;
    view.popupAt = (view.popupAt + (event.key === "ArrowDown" ? 1 : n - 1)) % n;
    showPopup(view.popupItems, view.popupPick);
  } else if (menu && (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey))) {
    event.preventDefault();
    view.popupPick(view.popupItems[view.popupAt]);
  } else if ((menu || fileSuggestPending) && event.key === "Escape") {
    event.stopPropagation();
    hidePopup();
  } else if ((event.key === "ArrowUp" || event.key === "ArrowDown") && !event.shiftKey && !event.altKey
             && !event.metaKey && !event.ctrlKey && input.selectionStart === input.selectionEnd
             && backlogStep(event.key === "ArrowUp")) {
    event.preventDefault();
  } else if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    send(event.metaKey || event.ctrlKey ? "queue" : "steer");
  } else if (event.key === "Enter" && event.shiftKey && input.selectionStart === input.selectionEnd) {
    const next = continueList(input.value, input.selectionStart);
    if (!next) return;
    event.preventDefault();
    // Replacing the whole draft resets its scroll position. Edit just the marker, keeping native undo.
    input.setSelectionRange(next.start, next.end);
    if (!document.execCommand(next.text ? "insertText" : "delete", false, next.text)) {
      input.setRangeText(next.text, next.start, next.end, "end");
      grow();
    }
    revealLastLine();
  }
});
input.addEventListener("paste", (event) => {
  const files = [...(event.clipboardData?.files || [])];
  if (files.length) { event.preventDefault(); attach(files); }
});
input.addEventListener("blur", () => setTimeout(hidePopup, 150));
$("attach").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", (event) => { attach([...event.target.files]); event.target.value = ""; });
// Files dropped anywhere on the window attach to the message (the input lights up while they are over it).
const carriesFiles = (event) => [...(event.dataTransfer?.types || [])].includes("Files");
let dragDepth = 0;
document.addEventListener("dragenter", (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  dragDepth += 1;
  $("composer").classList.add("drop");
});
document.addEventListener("dragover", (event) => { if (carriesFiles(event)) event.preventDefault(); });
document.addEventListener("dragleave", (event) => {
  if (!carriesFiles(event)) return;
  dragDepth = Math.max(dragDepth - 1, 0);
  if (!dragDepth) $("composer").classList.remove("drop");
});
document.addEventListener("drop", (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();                             // never let the window navigate to the file
  dragDepth = 0;
  $("composer").classList.remove("drop");
  attach([...event.dataTransfer.files], event.shiftKey);    // with Shift, in the desktop app: their paths
  input.focus();
});
const stop = () => {
  if (!view.state || !view.state.busy || view.state.stopping) return;
  const load = sessionLoad;
  setStopping(true);
  api(at("interrupt"), {}).catch((err) => {
    if (load !== sessionLoad) return;
    setStopping(false);
    notice(err.message);
  });
};
$("send").addEventListener("click", (event) => {
  if (!$("send").classList.contains("stop")) { setTimeout(() => input.focus()); return; }   // the form sends
  event.preventDefault();
  // the second click of a double click, or one just after sending, would stop the turn it has just started
  if (event.detail > 1 || Date.now() - view.sentAt < 700) { input.focus(); return; }
  stop();
  input.focus();
});
$("new").addEventListener("click", () => {
  $("app").classList.remove("nav"); drawSideButtons(); clearSession();
});

// The sidebar: in its column on a wide window (⌘B or its button hides it, and the choice is kept), else over the
// page, opened from the header and closed by a tap beside it. On a window too narrow for three columns the drawer
// takes the sidebar's place while it is open.
const app = $("app");
// over the page: on a phone, and beside the drawer on a window too narrow for three columns
const sideOver = () => innerWidth <= 1000 || (app.classList.contains("drawer") && innerWidth <= 1320);
function toggleSide() {
  if (sideOver()) app.classList.toggle("nav");
  else {
    const hide = !app.classList.contains("noside");
    app.classList.toggle("noside", hide);
    keep("noside", hide);
    $("side").classList.toggle("entering", !hide);
    if (!hide) setTimeout(() => $("side").classList.remove("entering"), 320);
  }
  drawSideButtons();
  if (sideOver() && app.classList.contains("nav")) $("quick").focus();
}
function drawSideButtons() {
  const docked = !sideOver();
  const hidden = docked && app.classList.contains("noside");
  const overlay = !docked && app.classList.contains("nav");
  const sideHidden = docked ? hidden : !overlay;
  const focusWasInside = $("side").contains(document.activeElement);
  $("side").inert = sideHidden;
  $("side").setAttribute("aria-hidden", String(sideHidden));
  document.querySelector("main").inert = overlay;
  $("drawer").inert = overlay;
  if (sideHidden && focusWasInside && !dialog.open) $("menu").focus();
  $("hide-side").title = docked ? `Hide the sidebar (${MOD}B)` : "Close the sidebar";
  $("menu").title = hidden ? `Show the sidebar (${MOD}B)` : "Sessions";
  $("menu").setAttribute("aria-label", hidden ? "Show the sidebar" : "Sessions");
  $("menu").setAttribute("aria-expanded", String(docked ? !hidden : app.classList.contains("nav")));
}
if (recall("noside", false)) app.classList.add("noside");
drawSideButtons();
addEventListener("resize", drawSideButtons);
$("menu").addEventListener("click", toggleSide);
$("hide-side").addEventListener("click", () => {
  if (sideOver()) { app.classList.remove("nav"); drawSideButtons(); } else toggleSide();
});
$("scrim").addEventListener("click", () => {
  if (app.classList.contains("nav")) { app.classList.remove("nav"); drawSideButtons(); } else closeDrawer();
});
$("settings").addEventListener("click", () => openSettings());
$("service").addEventListener("click", () => openSettings("usage"));
for (const kind of ["mouseenter", "focus"]) {
  $("service").addEventListener(kind, () => drawService(serviceLimits.name || "", true));
}
$("model").addEventListener("click", () => pickModelAndEffort());
$("drawer-close").addEventListener("click", closeDrawer);
$("latest").addEventListener("click", () => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { toBottom(); return; }
  view.stuck = true;                                  // what streams in meanwhile keeps to the bottom
  view.unseenContent = false;
  lastScrollTop = log.scrollTop;
  log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
});
const historyFind = $("history-find");
historyFind.before(icon("search"));
$("history-back").addEventListener("click", backSidebar);
function loadMoreSidebar() {
  const page = view.sidebar, root = $("sessions");
  if (!page || page.failed || page.rows.length >= (page.matches ?? 0)) return;
  if (root.scrollHeight - root.clientHeight - root.scrollTop >= 160) return;
  // The person can reach the bottom of the cached page before its refresh finishes.
  if (page.request) page.request.scrolled = true;
  else loadSidebarPage(true);
}
$("sessions").addEventListener("scroll", loadMoreSidebar, { passive: true });
let historyTimer;
historyFind.addEventListener("input", () => {
  const page = view.sidebar;
  Object.assign(page, { query: historyFind.value, rows: [], pages: 0, matches: undefined, request: null,
    failed: false });
  $("sessions").scrollTop = 0;
  drawSidebarPage(page);
  clearTimeout(historyTimer);
  historyTimer = setTimeout(() => { if (view.sidebar === page) loadSidebarPage(); }, 180);
});
$("sidebar-history").addEventListener("keydown", (event) => {
  if (composing(event) || event.defaultPrevented) return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    backSidebar();
  } else if (event.target === historyFind && event.key === "Enter") {
    event.preventDefault();
    $("history-list").querySelector(".row")?.click();
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const rows = [historyFind, ...$("history-list").querySelectorAll(".row")];
    const at = rows.indexOf(event.target);
    if (at < 0) return;
    event.preventDefault();
    rows[at + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
  }
});
const find = $("find");
function search(on) {
  if (on && view.sidebar) { view.sidebar = null; drawSessions(); }
  find.parentNode.hidden = !on;
  if (on) { $("app").classList.add("nav"); drawSideButtons(); find.focus(); find.select(); return; }
  cancelSearch();
  find.value = view.filter = "";
  drawSessions();
}
const filterSessions = () => search(true);
$("quick").replaceChildren(icon("search"), el("span", "", "Search"), el("kbd", "", `${MOD}K`));
$("quick").title = `Sessions, projects and actions (${MOD}K)`;
$("quick").addEventListener("click", commandPalette);
let searchTimer = 0, searchRequest;
function cancelSearch() {
  clearTimeout(searchTimer);
  searchRequest?.abort();
}
find.addEventListener("input", () => {
  view.filter = find.value;
  drawSessions();
  cancelSearch();
  const q = find.value.trim().toLowerCase();
  if (!q) return;
  searchTimer = setTimeout(async () => {
    try {
      searchRequest = new AbortController();
      const path = withCwd(`/api/search?q=${encodeURIComponent(q)}`);
      const { hits, projects } = await api(path, undefined, searchRequest.signal);
      if (view.filter.trim().toLowerCase() !== q) return;      // typed on meanwhile
      view.found = { q, hits, projects: projects || [] };
      drawSessions();
    } catch { /* the names already shown stay */ }
  }, 250);
});
find.addEventListener("keydown", (event) => {
  if (event.key === "Escape") { event.stopPropagation(); search(false); $("input").focus(); }
  if (event.key === "Enter") { event.preventDefault(); $("sessions").querySelector(".row")?.click(); }
  if (event.key === "ArrowDown") { event.preventDefault(); $("sessions").querySelector(".row")?.focus(); }
});
find.addEventListener("blur", () => { if (!find.value) search(false); });
for (const node of [log, $("drawer-body")]) {
  node.addEventListener("click", fileClick);
  node.addEventListener("contextmenu", fileClick);
}
log.addEventListener("scroll", followScroll);
initPanelResize();
conversationTimeline(log, () => { view.stuck = false; syncLatest(); }, loadThrough);
for (const node of [log, $("drawer-body")]) node.addEventListener("click", (event) => {
  const button = event.target.closest("[data-copy], [data-wrap], [data-md-view]");
  if (!button) return;
  const block = button.closest(".code");
  if (button.hasAttribute("data-copy")) {
    copy(block.querySelector(":scope > pre > code").textContent, "code copied", button);
    return;
  }
  const reading = readingPosition();
  if (button.dataset.mdView) {
    const preview = button.dataset.mdView === "preview";
    for (const mode of button.parentElement.querySelectorAll("[data-md-view]")) {
      mode.setAttribute("aria-pressed", String(mode === button));
    }
    button.parentElement.querySelector("[data-wrap]").hidden = preview;
    block.querySelector(":scope > pre").hidden = preview;
    block.querySelector(":scope > .md-preview").hidden = !preview;
    if (log.contains(block) && !$("findbar").hidden) findMatches(false);
  } else {
    const wrapped = block.classList.toggle("wrap");
    button.setAttribute("aria-pressed", String(wrapped));
    button.title = wrapped ? "Unwrap lines" : "Wrap lines";
    button.setAttribute("aria-label", button.title);
  }
  restoreReading(reading);
});
$("more").addEventListener("click", () => {
  if (!view.session || !view.state) return;
  const st = view.state;
  const used = st.context_window ? `${tokens(st.context_tokens)} of ${tokens(st.context_window)} tokens in context`
    : "";
  popMenu($("more"), sessionMenu(view.session, st.title, st, $("more"), [
    ...(used || st.cost ? [[used, st.cost].filter(Boolean).join(" · ")] : []),
    ["Undo those changes", () => undo()],
    ["Go back to an earlier message", () => pickRewind()],
    ["Look inside the model's context", () => showContext()],
    ["Copy the last reply", () => copyLast()],
    "-",
    ["Copy working directory", () => copy(view.state.cwd, "working directory copied")],
    "-",
  ]));
});

// The title is renamed in place: a click, or Enter on it, or F2 anywhere.
$("title").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !$("title").isContentEditable && !composing(event)) {
    event.preventDefault();
    $("title").click();
  }
});
$("title").addEventListener("click", () => {
  const title = $("title");
  if (!view.session || title.isContentEditable) return;
  title.contentEditable = "true";
  title.focus();
  document.getSelection().selectAllChildren(title);
  const finish = guard(async (save) => {
    title.contentEditable = "false";
    title.removeEventListener("keydown", keys);
    const cur = view.state?.title || "";
    const name = title.textContent.trim();
    if (!save || !view.session || !name || name === cur) { title.textContent = cur || "New conversation"; return; }
    setState((await api(at("title"), { title: name })).state);
    loadOverview();
  });
  const keys = (event) => {
    if (composing(event)) return;
    if (event.key === "Enter") { event.preventDefault(); title.blur(); }
    if (event.key === "Escape") {                     // the rename is cancelled; the model is not stopped
      event.preventDefault();
      event.stopPropagation();
      title.textContent = view.state?.title || "";
      title.blur();
      input.focus();
    }
  };
  title.addEventListener("keydown", keys);
  title.addEventListener("blur", () => finish(true), { once: true });
});

// A project chosen takes a moment to load (its sessions, its state), and seconds when the service is busy. The page is
// on it from the click (place): the welcome names it and the input holds its draft, so what is typed meanwhile is its
// draft too. Nothing is written into the input when the answer comes: that used to put back what had been typed, in
// the middle of a word being composed with an input method, which then entered it a second time.
// A message sent meanwhile waits for the project and goes there (ensureSession), and the conversation it opens is
// left open.
const openFolder = guard(async (folder, pending) => {
  const going = { cwd: folder };
  clearSession(false, going);
  const key = draftKey(), brought = input.value;
  const loading = view.opening = pending || loadOverview(folder, () => view.going === going);
  let failed = null;
  try { await loading; } catch (error) { failed = error; }
  if (view.going !== going) {                          // another project or session was chosen since
    if (failed) throw failed;
    return;
  }
  view.opening = null;
  view.going = null;
  if (!failed && desktop && desktop.rememberFolder) desktop.rememberFolder(view.cwd);   // where the app starts next
  // a message sent meanwhile is the page, unless the project did not open: the page is back where it was
  if (!view.session && (failed || !view.sending)) arrive(key, brought, !failed);
  if (failed) throw failed;
});

// The project chosen has answered, and the page is still its welcome. Nearly always it is the place the page already
// shows: the welcome is drawn again with what the service says of it, and the input is not touched.
// It is another place when the project did not open (the page is back where it was) or when the service spells its
// path otherwise (a link). An input left as it was takes the draft of that place. One typed in stays as it is, for
// it is what is being written, and the draft that was brought is its project's as before.
function arrive(key, brought, opened) {
  const here = draftKey();
  if (here !== key && (view.sending || input.value === brought)) bringDraft();
  else if (here !== key) {
    if (brought) drafts[key] = brought; else delete drafts[key];
    draftsTouched.add(key);
    if (!opened && hasDraft(here)) {
      // The one time the input is written: a draft was here already, and comes back after what was typed. A word
      // being composed is ended first, or the input method enters it again.
      if (document.activeElement === input) { input.blur(); input.focus(); }
      const typed = input.value;
      bringDraft();
      putInInput(typed);
    }
    keepDraft();
  }
  log.replaceChildren(welcome(true));
  toBottom();
  setState(null);
  if (view.cwd && view.overview?.trust === true) api("/api/warm-snapshot", { cwd: view.cwd }).catch(() => {});
}
const newConversation = () => {
  $("app").classList.remove("nav");
  drawSideButtons();
  return openFolder(null);
};
const addProject = guard(async (folder) => {
  const picked = folder || (desktop ? await desktop.pickFolder()
    : await askText("Add a project", "A folder on this machine to work in, as a path.", view.cwd || "",
                    { action: "Add" }));
  if (!picked) return;
  await openFolder((await api("/api/projects", { path: picked })).path);
});
const additionalDirectories = guard(async (action, raw = "") => {
  const project = view.session ? view.state?.project : view.cwd;
  if (!project) return toast("Open a project to manage additional folders.");
  const location = view.session ? { session: view.session } : { cwd: project };
  const query = new URLSearchParams(location);
  const cwd = view.state?.cwd || view.cwd;
  let path = raw, remove = action === "remove";
  if (!path && action !== "add") {
    const { directories } = await api(`/api/additional-directories?${query}`);
    const options = directories.map((p) => ({ label: p, detail: "Remove folder", value: p }));
    if (action === "manage") options.unshift({ label: "Add a folder…", value: "" });
    if (!options.length) return toast("No additional folders.");
    path = await choose("Additional folders", "Choose a folder to remove it from @ completion.", options);
    if (path === null) return;
    remove = Boolean(path);
  }
  if (!path) {
    path = desktop ? await desktop.pickFolder()
      : await askText("Add a folder", "Include files from this folder in @ completion.", cwd, { action: "Add" });
    if (!path) return;
  }
  await api("/api/additional-directories", { ...location, path, remove });
  toast(remove ? "Additional folder removed" : "Additional folder added");
});
const removeProject = guard(async (p) => {
  await api("/api/projects", { path: p.path, remove: true });
  const next = sessionGroups(view.overview).find((other) => other.path !== p.path && !other.missing);
  if (p.path !== view.cwd) await loadOverview();
  else if (next) await openFolder(next.path);
  else { toast("this is the folder Freehand was opened in: it stays"); return; }
  toast("removed from the sidebar; its sessions are kept");
});
$("add-project").addEventListener("click", () => addProject());
$("new-conversation").addEventListener("click", newConversation);

// Typing with nothing to type into (after clicking the conversation, say) writes in the message input, as chat apps
// do. Not over a control that takes keys of its own, nor in a dialog.
const takesKeys = (node) => node && (node.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A",
                                                                  "SUMMARY"].includes(node.tagName));
document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented) return;
  const mod = event.metaKey || event.ctrlKey;
  const active = document.activeElement;
  // a button clicked a moment ago (send, copy) takes Space and Enter, not the letters of the next message
  const pressable = active && (["BUTTON", "A", "SUMMARY"].includes(active.tagName)
                               || active.getAttribute("role") === "button");
  const typing = pressable ? event.key !== " " : !takesKeys(active);
  if (!mod && !event.altKey && !dialog.open && !active?.closest(".pop") && typing
      && (event.key.length === 1 || event.keyCode === 229)) {
    input.focus();                                    // the key itself then lands in the input
    return;
  }
  if (composing(event)) return;                       // Esc that ends a composition (pinyin, kana) stops nothing
  if (event.key === "Escape" && !dialog.open) {
    if (document.querySelector(".pop")) leaveMenu();
    else if (!$("findbar").hidden) closeFind();
    else if (app.classList.contains("nav") && sideOver()) { app.classList.remove("nav"); drawSideButtons(); }
    else if (view.drawer) closeDrawer();
    else if (view.shelling) api(at("interrupt"), {}).catch(() => {});
    else if (view.state && view.state.busy) stop();
  } else if (dialog.open) {
    // ⌘N or ⌘K behind Settings changed the page under it
  } else if (mod && ((event.key.toLowerCase() === "n" && !event.shiftKey)
                     || (event.key.toLowerCase() === "o" && event.shiftKey))) {   // ⇧⌘O, as ChatGPT: browsers keep ⌘N
    event.preventDefault();
    clearSession();
  } else if (mod && event.key.toLowerCase() === "k") {
    event.preventDefault();
    commandPalette();
  } else if (mod && event.key === ",") {
    event.preventDefault();
    openSettings();
  } else if (mod && event.key.toLowerCase() === "b" && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    toggleSide();
  } else if (mod && (event.key === "/" || event.code === "Slash")) {
    event.preventDefault();
    help();
  } else if (event.key === "F2" && view.session && !$("title").isContentEditable) {
    event.preventDefault();
    $("title").click();
  }
});

// ---- find in the conversation -------------------------------------------------------------------------------------
// The desktop app has no find of its own; the browser's does not open folded work. Matches are marked with the CSS
// highlight API, so the page itself is not changed, and a match in folded work opens its fold.
const finder = { ranges: [], at: -1, includeWork: false };
// Search through inline Markdown, but never join separate paragraphs, lines or messages.
function findTextRanges(query, scope) {
  // Probe work only after a conversation miss, and stop at its first hit, even in a long command output.
  const probe = scope === "work";
  const inline = new Set(["STRONG", "EM", "DEL", "CODE", "A", "SPAN"]);
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
  const nodes = [], ranges = [];
  let text = "";
  function flush() {
    if (!text) return;
    // Matches are ordered. Walk the original nodes once to map both ends of each highlight.
    let at = 0, offset = 0;
    for (let match; (match = pattern.exec(text));) {
      const end = match.index + match[0].length;
      const range = new Range();
      while (offset + nodes[at].length <= match.index) offset += nodes[at++].length;
      range.setStart(nodes[at], match.index - offset);
      while (offset + nodes[at].length < end) offset += nodes[at++].length;
      range.setEnd(nodes[at], end - offset);
      ranges.push(range);
      if (probe) break;
    }
    nodes.length = 0;
    text = "";
  }
  function visit(parent) {
    for (const node of parent.childNodes) {
      if (probe && ranges.length) return;
      if (node.nodeType === Node.TEXT_NODE) {
        nodes.push(node);
        text += node.data;
      } else if (node.matches?.(".web-icon, .web-copy, .foot, .acts, .tag, .changed, .code-bar, .code > [hidden]")) {
        continue;  // Exclude decorations and controls, not the code or the link text.
      } else if (inline.has(node.tagName)) {
        visit(node);
      } else {
        flush();
        visit(node);
        flush();
      }
    }
  }
  // Only completed replies and user messages belong to the conversation, regardless of open disclosures.
  const messages = ".you, .say.final", work = ".turn, .say:not(.final), .work, .ctx, .note.viewed, .note.logline";
  const selector = probe ? work : scope === "conversation" ? messages : `${messages}, ${work}`;
  for (const node of log.children) {
    if (!node.matches(selector)) continue;
    visit(node);
    flush();
    if (probe && ranges.length) break;
  }
  return ranges;
}
async function findMatches(reveal = true) {
  const q = $("findtext").value;
  $("findwork").hidden = true;
  finder.ranges = [];
  if (q && log.querySelector(".earlier")) {
    // The next conversation may have already finished searching for the very same query.
    const pending = finder.ranges;
    $("findcount").textContent = "Loading…";
    const wanted = () => !$("findbar").hidden && $("findtext").value === q;
    if (!await loadThrough(0, wanted)) {
      if (finder.ranges === pending && wanted()) $("findcount").textContent = "";
      return;
    }
    if (finder.ranges !== pending || !wanted()) return;
  }
  if (q) {
    finder.ranges = findTextRanges(q, finder.includeWork ? "all" : "conversation");
    if (!finder.includeWork && !finder.ranges.length) $("findwork").hidden = !findTextRanges(q, "work").length;
  }
  finder.at = finder.ranges.length ? Math.min(Math.max(finder.at, 0), finder.ranges.length - 1) : -1;
  showMatch(reveal);
}
function showMatch(reveal = true) {
  const marks = window.CSS && CSS.highlights;
  const here = finder.ranges[finder.at];
  if (marks) {
    marks.set("find", new Highlight(...finder.ranges));
    if (here) marks.set("find-here", new Highlight(here)); else marks.delete("find-here");
  }
  $("findcount").textContent = !$("findtext").value ? "" : here ? `${finder.at + 1} of ${finder.ranges.length}`
    : "No matches";
  if (!here || !reveal) return;
  for (let n = here.startContainer.parentElement; n && n !== log; n = n.parentElement) {
    if (n.tagName === "DETAILS" && !n.open) n.open = true;
  }
  // A match can sit deep inside command output, itself inside the bounded work panel. Centre the text, not
  // its containing <pre>, from the innermost scrollport out so it is visible through every clipping edge.
  for (let n = here.startContainer.parentElement; n; n = n.parentElement) {
    const style = getComputedStyle(n);
    const rect = here.getClientRects()[0] || here.getBoundingClientRect();
    const box = n.getBoundingClientRect();
    if (/auto|scroll/.test(style.overflowY) && n.scrollHeight > n.clientHeight) {
      n.scrollTop += rect.top + rect.height / 2 - box.top - n.clientTop - n.clientHeight / 2;
    }
    if (/auto|scroll/.test(style.overflowX) && n.scrollWidth > n.clientWidth) {
      n.scrollLeft += rect.left + rect.width / 2 - box.left - n.clientLeft - n.clientWidth / 2;
    }
    if (n === log) break;
  }
  view.stuck = false;
  syncLatest();
}
function stepMatch(by) {
  if (!finder.ranges.length) return findMatches();
  finder.at = (finder.at + by + finder.ranges.length) % finder.ranges.length;
  showMatch();
}
// The messages were replaced, so the matches point into the old ones.
function findAgain() {
  finder.ranges = [];
  finder.at = 0;
  if (!$("findbar").hidden) findMatches();
}
function openFind() {
  $("findbar").hidden = false;
  $("findtext").focus();
  $("findtext").select();
  findMatches();
}
function closeFind() {
  $("findbar").hidden = true;
  setFindScope(false);
  finder.ranges = [];
  if (window.CSS && CSS.highlights) { CSS.highlights.delete("find"); CSS.highlights.delete("find-here"); }
  input.focus();
}
$("findtext").addEventListener("input", () => { finder.at = 0; findMatches(); });
$("findtext").addEventListener("keydown", (event) => {
  if (event.key === "Enter") { event.preventDefault(); stepMatch(event.shiftKey ? -1 : 1); }
  if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeFind(); }
});
function setFindScope(includeWork) {
  finder.includeWork = includeWork;
  const button = $("findscope");
  button.classList.toggle("on", includeWork);
  button.title = includeWork ? "Search scope: Include agent work" : "Search scope: Conversation";
  button.setAttribute("aria-label", button.title);
  if (!$("findbar").hidden) {
    $("findtext").focus();
    findAgain();
  }
}
$("findscope").append(icon("filter"));
$("findscope").addEventListener("click", () => {
  popMenu($("findscope"), [
    ["Conversation", () => setFindScope(false), "", "", !finder.includeWork],
    ["Include agent work", () => setFindScope(true), "", "", Boolean(finder.includeWork)],
  ], "find-scopes");
});
$("findwork").addEventListener("click", () => setFindScope(true));
$("findprev").append(icon("up"));
$("findnext").append(icon("down"));
$("findclose").append(icon("close"));
$("findprev").addEventListener("click", () => stepMatch(-1));
$("findnext").addEventListener("click", () => stepMatch(1));
$("findclose").addEventListener("click", closeFind);
document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || dialog.open) return;
  const mod = event.metaKey || event.ctrlKey;
  if (!mod || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === "f" && !event.shiftKey && (desktop || !$("findbar").hidden || log.querySelector(".earlier"))) {
    event.preventDefault();
    openFind();  // native browser search cannot see unloaded turns
  }
  else if (key === "g" && !$("findbar").hidden) { event.preventDefault(); stepMatch(event.shiftKey ? -1 : 1); }
});

if (desktop && desktop.onCommand) {                   // the application menu's items
  desktop.onCommand((name, value) => {
    if (dialog.open) {
      if (name === "settings" && dialog.classList.contains("settings")
          && !document.querySelector("dialog.stacked[open]")) dialog.focus();
      return;
    }
    if (name === "new") clearSession();
    else if (name === "settings") openSettings();
    else if (name === "find") commandPalette();
    else if (name === "findtext") openFind();
    else if (name === "findnext" || name === "findprev") {
      if ($("findbar").hidden) openFind(); else stepMatch(name === "findnext" ? 1 : -1);
    }
    else if (name === "folder" && value) addProject(value);
    else if (name === "sidebar") toggleSide();
    else if (name === "workbench") window.freehandWorkbench?.open(value);
    else if (name === "session" && value && value !== view.session) guard(openSession)(value);   // its notification
  });
}

// Back to the page: the session open is seen now (the tab's mark goes), and what changed meanwhile is drawn.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  pacedAt = 0;                                      // new text did not spend the hidden interval waiting
  catchUpReplies();
  if (view.overview) drawSessions();
});

// A session's address pasted into a tab that has the page open, or Back and Forward, change the hash: that session
// opens. (The page's own pushState fires no hashchange.)
const missing = (error) => {
  if (error.code === "timeout") { notice(error.message); return; }
  clearSession();
  notice("That session is not here: deleted, or from another machine.");
};
window.addEventListener("hashchange", () => {
  const id = location.hash.slice(1);
  if (id && id !== view.session) openSession(id).catch(missing);
  else if (!id && view.session) clearSession();
});

(async function start() {
  const initialLoad = sessionLoad;
  const wanted = location.hash.slice(1) || recall("freehand.lastSession", "");             // read now: a first message sent meanwhile sets the hash too
  try {
    // the folder last looked at (a server kept in the background was started in some other one)
    const last = (() => { try { return localStorage.getItem("freehand.cwd"); } catch { return null; } })();
    const saved = desktop?.lastFolder ? await desktop.lastFolder() : desktop ? null : undefined;
    const folder = last === "null" ? null : last || saved;
    await loadOverview(folder).catch(() => loadOverview(desktop ? null : undefined));
    if (sessionLoad !== initialLoad || view.session) {
      // Navigation may still be loading; startup must not cancel the person's selection.
    } else if (wanted) await openSession(wanted).catch(missing); else clearSession(true);
    // The overview makes the controls usable; a slow settings response must not reset them afterwards.
    const initialNotify = (await api(withCwd("/api/settings")).catch(() => ({ values: {} }))).values.notify;
    if (view.notify === undefined) view.notify = initialNotify;
  } catch (err) {
    notice(err.message);
  }
  // the sidebar follows sessions working elsewhere: often while any works, rarely otherwise
  // (and, while one works, in a tab out of sight too: its end is what a notification says)
  let last = Date.now();
  setInterval(() => {
    const working = sessionGroups(view.overview).some((p) => p.sessions.some(rowBusy));
    if (document.hidden && !working) return;
    if (!document.hidden && ($("sessions").contains(document.activeElement) || document.querySelector(".pop"))) return;
    if (!working && Date.now() - last < 20000) return;
    last = Date.now();
    // Poll the overview, not every page the user has already scrolled through.
    pollOverview();
  }, 3000);
})();
