// Runs a page's own scripts in Node with a small stand-in for the browser, so tests use the real code.
// Elements exist only while the HTML that holds their id is on the page. All data in the tests is made up.
import vm from "node:vm";
import { readFileSync } from "node:fs";

// failOn(op, key) returns true when that write should fail, as a full browser would
export function openPage({ html, scripts, saved = {}, failOn = () => false, confirm = () => true, hash = "" }) {
  const store = saved instanceof Map ? saved : new Map(Object.entries(saved).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  const quota = () => { throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); };
  const page = { store, failOn, toasts: [], syncs: 0, downloads: [], asked: [], confirm };
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { if (page.failOn("set", k)) quota(); store.set(k, String(v)); },
    removeItem: k => { if (page.failOn("remove", k)) quota(); store.delete(k); },
    key: i => [...store.keys()][i] ?? null, get length() { return store.size; }
  };

  const byId = new Map(), listeners = new Map();
  function element(id = "") {
    const heard = new Map(), classes = new Set(), held = [];
    let markup = "", text = "";
    const el = {
      id, value: "", files: [], dataset: {}, checked: false, clientWidth: 360, childElementCount: 0, tagName: "DIV", children: [],
      style: { setProperty() {}, removeProperty() {} },
      classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle(c, on = !classes.has(c)) { on ? classes.add(c) : classes.delete(c); return on; } },
      get className() { return [...classes].join(" "); }, set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
      get innerHTML() { return markup; },
      set innerHTML(v) {
        markup = String(v); text = ""; el.children = [];
        for (const old of held.splice(0)) byId.delete(old);
        for (const [, found] of markup.matchAll(/\bid="([\w-]+)"/g)) { byId.set(found, element(found)); held.push(found); }
        el.childElementCount = markup.trim() ? 1 : 0;
      },
      get textContent() { return text || markup.replace(/<[^>]*>/g, " "); }, set textContent(v) { text = String(v); markup = ""; el.children = []; },
      addEventListener: (type, f) => heard.set(type, [...(heard.get(type) || []), f]), removeEventListener() {},
      append(...kids) { for (const k of kids) { el.children.push(k); if (k?.id) byId.set(k.id, k); } }, prepend(...kids) { el.append(...kids); }, before(...kids) { el.append(...kids); }, after(...kids) { el.append(...kids); },
      appendChild(k) { el.append(k); if (k?.className?.includes("wt-toast")) page.toasts.push(k.textContent); return k; }, remove() {},
      setAttribute(k, v) { el[k] = v; }, getAttribute: k => el[k] ?? null, removeAttribute(k) { delete el[k]; }, toggleAttribute() {}, hasAttribute: () => false,
      querySelector: q => (q.startsWith(".") && new RegExp(`class="[^"]*\\b${q.slice(1)}\\b`).test(markup) ? element() : null), querySelectorAll: () => [], closest: () => null, contains: () => false, matches: () => false,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 200 }), getContext: () => new Proxy({}, { get: () => () => ({}) }),
      focus() {}, blur() {}, select() {}, scrollIntoView() {}, reset() {},
      click() { if (el.download) page.downloads.push({ name: el.download, blob: el.href }); return el.fire("click"); },
      fire: (type, more = {}) => Promise.all((heard.get(type) || []).map(f => f({ type, target: el, currentTarget: el, preventDefault() {}, stopPropagation() {}, ...more })))
    };
    return el;
  }
  for (const [, id] of html.replace(/<script[\s\S]*?<\/script>/g, "").matchAll(/\bid="([\w-]+)"/g)) byId.set(id, element(id));
  // Buttons that are always in the page's HTML, such as the menu, found by class
  const groups = new Map();
  function fixed(name) {
    if (!groups.has(name)) groups.set(name, [...html.replace(/<script[\s\S]*?<\/script>/g, "").matchAll(/<\w+[^>]*\bclass="([^"]*)"[^>]*>/g)].filter(m => m[1].split(/\s+/).includes(name)).map(m => {
      const e = element();
      for (const [, k, v] of m[0].matchAll(/\bdata-([\w-]+)="([^"]*)"/g)) e.dataset[k] = v;
      return e;
    }));
    return groups.get(name);
  }
  const loose = new Map(), on = (type, f) => listeners.set(type, [...(listeners.get(type) || []), f]);
  const document = {
    getElementById: id => byId.get(id) ?? null, createElement: tag => { const e = element(); e.tagName = tag.toUpperCase(); return e; }, createTextNode: t => ({ textContent: t }),
    querySelector: q => (q.startsWith("#") ? byId.get(q.slice(1)) ?? null : loose.get(q) ?? loose.set(q, element()).get(q)), querySelectorAll: q => (/^\.[\w-]+$/.test(q) ? fixed(q.slice(1)) : []),
    addEventListener: on, body: element(), head: element(), documentElement: element(), hidden: false, visibilityState: "visible", activeElement: null
  };
  const location = { hash, pathname: "/", search: "", href: "http://test.invalid/", origin: "http://test.invalid" };
  const blobs = new Map();
  class PageURL extends URL { static createObjectURL(b) { const u = `blob:${blobs.size}`; blobs.set(u, b); return u; } static revokeObjectURL() {} }
  const window = {
    localStorage, document, location, URL: PageURL, Blob, File, DOMException, structuredClone, TextDecoder, Response, URLSearchParams, Intl, console: { ...console, error() {}, warn() {} },
    navigator: { onLine: true, maxTouchPoints: 0, clipboard: {} }, history: { replaceState() { location.hash = ""; } }, innerWidth: 375, innerHeight: 812,
    matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {}, addEventListener: on, removeEventListener() {},
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
    confirm: q => { page.asked.push(q); return page.confirm(q); }, alert() {}, fetch: () => { throw new Error("Tests must not use the network"); },
    StorageEvent: class { constructor(type, o) { Object.assign(this, { type }, o); } }, dispatchEvent() {},
    FitSync: { changed: () => { page.syncs++; } }
  };
  window.window = window.self = window.globalThis = window;
  vm.createContext(window);
  for (const code of scripts) vm.runInContext(code, window);

  const settle = async () => { for (let i = 0; i < 40; i++) await null; await new Promise(r => setImmediate(r)); };
  return Object.assign(page, {
    window, document, settle, $: id => byId.get(id) ?? null,
    read: key => JSON.parse(store.get(key) ?? "null"),
    async click(id) { const el = byId.get(id); if (!el) throw new Error(`#${id} isn't on the page`); el.click(); await settle(); },
    async openView(name) { fixed("wt-navbtn").find(b => b.dataset.view === name).click(); await settle(); },
    async send(type, more = {}) { for (const f of listeners.get(type) || []) f({ type, ...more }); await settle(); },
    lastText: async () => { const d = page.downloads.at(-1); return d && blobs.get(d.blob).text(); },
    lastDownload: async () => { const t = await page.lastText(); return t && JSON.parse(t); }
  });
}

export const readText = url => readFileSync(url, "utf8").replace(/\r\n/g, "\n");
