// Общий код: настройки, доступ к списку доменов на роутере и к API Mihomo.
const api = globalThis.browser ?? globalThis.chrome;

const DEFAULTS = {
  routerUrl: "https://192.168.1.1",
  username: "browser-vpn",
  password: "",
  listPath: "/etc/nikki/run/providers/rule/browser-vpn.txt",
  geoPath: "/etc/nikki/run/providers/rule/browser-vpn-geo.txt", // строки GEOSITE,<категория>
  mihomoUrl: "",
  mihomoSecret: "", // необязательно: только чтобы показывать, куда сейчас идёт каждый хост
};

async function loadSettings() {
  const s = await api.storage.local.get({ ...DEFAULTS, allowHttp: false, remember: null });
  // До 2.4 настройки сохранялись на диске. Не скрываем этот факт при обновлении.
  if (s.remember === null) s.remember = !!(s.password || s.mihomoSecret);
  if (!s.remember) {
    const { credentials: c } = await api.storage.session.get('credentials');
    s.password = c?.routerUrl === s.routerUrl ? c.password : '';
    s.mihomoSecret = c?.mihomoUrl === s.mihomoUrl ? c.mihomoSecret : '';
  }
  return s;
}

async function saveSettings(s) {
  const { password, mihomoSecret, ...config } = s;
  if (s.remember) {
    await api.storage.local.set(s);
    await api.storage.session.remove('credentials');
  } else {
    await api.storage.local.remove(['password', 'mihomoSecret']);
    await api.storage.local.set(config);
    await api.storage.session.set({ credentials: { password, mihomoSecret, routerUrl: s.routerUrl, mihomoUrl: s.mihomoUrl } });
  }
}

function checkEndpoint(value, allowHttp) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Проверьте адрес сервиса'); }
  if (url.username || url.password || url.search || url.hash ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && allowHttp === true))) {
    throw new Error('Укажите HTTPS без логина, пароля и параметров. HTTP требует отдельного разрешения.');
  }
}

function originPattern(url) {
  const u = new URL(url);
  return `${u.protocol}//${u.hostname}/*`;
}

class RouterError extends Error {}

const ROUTER_TIMEOUT_MS = 15000;
const MIHOMO_TIMEOUT_MS = 5000;

// Список доменов хранится в rule-provider файле nikki (формат text, behavior domain).
// Mihomo сам перечитывает файл после изменения — перезапуск не нужен.
class Router {
  constructor(settings) {
    this.s = settings;
    this.base = settings.routerUrl.replace(/\/+$/, "");
    this.sid = "00000000000000000000000000000000";
    this.reqId = 1;
  }

  async rpc(obj, method, args) {
    checkEndpoint(this.base, this.s.allowHttp);
    let res;
    try {
      res = await fetch(`${this.base}/ubus`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: this.reqId++, method: "call", params: [this.sid, obj, method, args] }),
        redirect: "error", credentials: "omit", signal: AbortSignal.timeout(ROUTER_TIMEOUT_MS),
      });
    } catch (e) {
      if (e.name === "TimeoutError") {
        throw new RouterError(`Роутер не ответил за ${ROUTER_TIMEOUT_MS / 1000} с (${obj}.${method})`);
      }
      throw new RouterError(
        `Нет связи с ${this.base}. Откройте ${this.base} во вкладке и примите сертификат роутера.`
      );
    }
    if (!res.ok) throw new RouterError(`HTTP ${res.status} от ${this.base}/ubus`);
    const data = await res.json();
    if (data.error) throw new RouterError(`ubus: ${data.error.message}`);
    const [code, payload] = data.result;
    // 4 — файла нет, 5 — rpcd так отвечает на чтение пустого файла
    if (code === 4 || code === 5) return null;
    if (code === 6) throw new RouterError(obj === "session" ? "Неверный логин или пароль" : "Нет прав (ACL rpcd)");
    if (code !== 0) throw new RouterError(`ubus ${obj}.${method}: код ${code}`);
    return payload ?? {};
  }

  async login() {
    const r = await this.rpc("session", "login", { username: this.s.username, password: this.s.password });
    this.sid = r.ubus_rpc_session;
  }

  async readList(path = this.s.listPath) {
    const r = await this.rpc("file", "read", { path });
    return (r?.data ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
  }

  async writeList(entries, path = this.s.listPath) {
    const data = entries.length ? entries.join("\n") + "\n" : "";
    await this.rpc("file", "write", { path, data });
  }

  // Категории GeoSite.dat, в которых есть домен: { state, categories: [{ name, size, match, rule }] }.
  // state "building" — роутер ещё строит индекс (~15 с после обновления GeoSite.dat).
  async geosite(domain) {
    return this.rpc("browser-vpn", "geosite", { domain });
  }
}

// Текущие соединения Mihomo: host -> { route, group, rule }.
// Бросает RouterError с понятной причиной, если маршруты узнать нельзя.
async function mihomoRoutes(s) {
  if (!s.mihomoSecret) throw new RouterError("не задан секрет API Mihomo");
  checkEndpoint(s.mihomoUrl, s.allowHttp);
  const url = `${s.mihomoUrl.replace(/\/+$/, "")}/connections`;
  let res;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${s.mihomoSecret}` },
      redirect: "error", credentials: "omit", signal: AbortSignal.timeout(MIHOMO_TIMEOUT_MS),
    });
  } catch {
    throw new RouterError(`API Mihomo недоступен (${url})`);
  }
  if (res.status === 401) throw new RouterError("API Mihomo: неверный секрет");
  if (!res.ok) throw new RouterError(`API Mihomo: HTTP ${res.status}`);
  const { connections = [] } = await res.json();
  const routes = new Map();
  for (const c of connections) {
    const host = c.metadata?.host || c.metadata?.sniffHost;
    if (!host) continue;
    const rule = c.rulePayload ? `${c.rule} ${c.rulePayload}` : c.rule;
    const r = { route: c.chains?.[0] ?? "?", group: c.chains?.at(-1), rule };
    // если у хоста есть и прямые, и VPN-соединения — показываем VPN
    if (!routes.has(host) || routes.get(host).route === "DIRECT") routes.set(host, r);
  }
  return routes;
}

// "+.example.com" — домен со всеми поддоменами, "cdn.example.com" — только этот хост.
function entryCovers(entry, host) {
  if (entry.startsWith("+.")) {
    const d = entry.slice(2);
    return host === d || host.endsWith(`.${d}`);
  }
  return entry === host;
}

function coveredBy(list, host) {
  return list.find((e) => entryCovers(e, host)) ?? null;
}

function baseDomain(host) {
  if (/^[\d.]+$/.test(host) || host.includes(":")) return host;
  const parts = host.split(".");
  // Грубая эвристика вместо Public Suffix List для типичных двухуровневых зон
  const sld2 = /^(co|com|net|org|gov|edu|ac|msk|spb)$/;
  const len = parts.length >= 3 && sld2.test(parts[parts.length - 2]) ? 3 : 2;
  return parts.slice(-len).join(".");
}
