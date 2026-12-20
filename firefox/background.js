// Фон: 1) запоминает, к каким хостам обращалась каждая вкладка и какие запросы упали;
// 2) красит иконку в зависимости от того, идёт ли текущий сайт через VPN.
// В Chrome это service worker (подключаем библиотеки через importScripts),
// в Firefox — фоновая страница, где они уже подключены через manifest background.scripts.
if (typeof Router === "undefined") importScripts("lib/router.js", "lib/icon.js");

// Ошибки, которые не означают блокировку: отмена загрузки, адблок и т.п.
const IGNORED_ERRORS = /ABORT|CANCEL|BLOCKED_BY_CLIENT|NS_BINDING_REDIRECTED|ERR_CACHE_MISS/i;
const LIST_REFRESH_MINUTES = 5;

let tabs = {};
let saveTimer = null;
const ready = api.storage.session.get("tabs").then((r) => (tabs = r.tabs ?? {}));

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => api.storage.session.set({ tabs }), 300);
}

function hostOf(url) {
  try {
    const u = new URL(url);
    return /^(https?|wss?):$/.test(u.protocol) ? u.hostname : null;
  } catch {
    return null;
  }
}

function record(details, error) {
  if (details.tabId < 0) return;
  const host = hostOf(details.url);
  if (!host) return;
  ready.then(() => {
    if (details.type === "main_frame" && !error) {
      tabs[details.tabId] = { page: host, hosts: {} };
    }
    const tab = (tabs[details.tabId] ??= { page: null, hosts: {} });
    const h = (tab.hosts[host] ??= { n: 0, err: null });
    if (error) h.err = error;
    else h.n++;
    save();
  });
}

const filter = { urls: ["<all_urls>"] };

api.webRequest.onBeforeRequest.addListener((d) => record(d), filter);
api.webRequest.onErrorOccurred.addListener((d) => {
  if (!IGNORED_ERRORS.test(d.error)) record(d, d.error);
}, filter);

api.tabs.onRemoved.addListener((tabId) =>
  ready.then(() => {
    delete tabs[tabId];
    save();
  })
);

// ---- Иконка ----

// Список с роутера кэшируется в storage.local (cachedList): его же обновляет popup после изменений.
async function refreshList() {
  const s = await loadSettings();
  if (!s.password) return;
  try {
    const r = new Router(s);
    await r.login();
    await api.storage.local.set({ cachedList: await r.readList() });
  } catch {
    // роутер недоступен — остаёмся на последнем известном списке
  }
}

// Маршрут сайта по активным соединениям Mihomo: { state, why }.
async function routeOf(host, s) {
  let routes;
  try {
    routes = await mihomoRoutes(s);
  } catch (e) {
    return { state: "unknown", why: e.message };
  }
  const base = baseDomain(host);
  let direct = null;
  for (const [h, r] of routes) {
    if (h !== host && h !== base && !h.endsWith(`.${base}`)) continue;
    if (r.route !== "DIRECT") return { state: "vpn", why: `${r.group} → ${r.route}, правило ${r.rule}` };
    direct = { state: "direct", why: `правило ${r.rule}` };
  }
  return direct ?? { state: "unknown", why: "у Mihomo нет соединений этого сайта — обновите страницу" };
}

async function updateIcon(tabId, url) {
  const host = hostOf(url ?? "");
  let state = "none";
  let why = "";
  if (host) {
    const s = await loadSettings();
    const { cachedList = [] } = await api.storage.local.get("cachedList");
    const entry = coveredBy(cachedList, host);
    if (entry) [state, why] = ["list", entry];
    else ({ state, why } = await routeOf(host, s));
  }
  try {
    await api.action.setIcon({ tabId, imageData: iconImageData(state) });
    await api.action.setTitle({ tabId, title: why ? `${ICON_STATES[state].title}: ${why}` : ICON_STATES[state].title });
  } catch {
    // вкладку успели закрыть
  }
}

async function updateActiveTabs() {
  const active = await api.tabs.query({ active: true });
  await Promise.all(active.map((t) => updateIcon(t.id, t.url)));
}

api.tabs.onActivated.addListener(({ tabId }) => api.tabs.get(tabId).then((t) => updateIcon(t.id, t.url)));
api.tabs.onUpdated.addListener((tabId, info, tab) => {
  // второй проход после загрузки: к этому моменту у Mihomo уже есть соединения сайта
  if (info.url || info.status === "complete") updateIcon(tabId, tab.url);
});
api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if ("password" in changes || "routerUrl" in changes) refreshList();
  if ("cachedList" in changes || "mihomoSecret" in changes) updateActiveTabs();
});

api.alarms.create("refresh-list", { periodInMinutes: LIST_REFRESH_MINUTES });
api.alarms.onAlarm.addListener((a) => {
  if (a.name === "refresh-list") refreshList();
});
api.runtime.onStartup.addListener(refreshList);
api.runtime.onInstalled.addListener(refreshList);
updateActiveTabs();
