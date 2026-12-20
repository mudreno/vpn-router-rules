const $ = (id) => document.getElementById(id);
let router;
let pageHost = null;
let list = []; // домены: browser-vpn.txt
let geoList = []; // категории: browser-vpn-geo.txt, строки GEOSITE,<категория>
let candidates = { site: [], cdn: [] };
// main/broad — категории GeoSite с домена сайта; manual — ручные правила nikki для него
let geo = { main: [], broad: [], manual: [], hint: "" };
let routes = new Map();
let cdnHint = "";

// Категории, которые для России бесполезны или слишком широки, плюс всё крупнее порога.
const BROAD_CATEGORIES = /^(gfw|greatfire|geolocation-.*|cn|tld-.*|.*@.*)$/;
const BROAD_SIZE = 3000;
// Реклама и аналитика: их часто режет AdGuard/адблок, а не РКН, — не отмечаем заранее.
const TRACKERS =
  /(^|\.)(doubleclick\.net|googleadservices\.com|googlesyndication\.com|google-analytics\.com|googletagmanager\.com|adservice\.google\.[a-z.]+|analytics\.google\.com|facebook\.net|connect\.facebook\.net|hotjar\.com|clarity\.ms|criteo\.(com|net)|taboola\.com|outbrain\.com|adnxs\.com|amazon-adsystem\.com|scorecardresearch\.com|mc\.yandex\.ru|top-fwz1\.mail\.ru|tiktokw?\.us|sentry\.io|segment\.(io|com)|mixpanel\.com|amplitude\.com)$/;

function status(text, kind = "") {
  $("status").textContent = text;
  $("status").className = `status ${kind}`;
}

function badge(text, kind, title) {
  const b = document.createElement("span");
  b.className = `badge ${kind}`;
  b.textContent = text;
  if (title) b.title = title;
  return b;
}

function routeBadge(host) {
  const r = routes.get(host);
  if (!r) return null;
  const direct = r.route === "DIRECT";
  return badge(direct ? "напрямую" : r.group ?? r.route, direct ? "direct" : "vpn", `Сейчас: ${r.route} (правило ${r.rule})`);
}

function row(ul, { value, label, checked, disabled, failed, title, extra }) {
  const li = document.createElement("li");
  const lab = document.createElement("label");
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.value = value;
  cb.checked = checked;
  cb.disabled = disabled;
  cb.onchange = updateButton;
  const name = document.createElement("span");
  name.className = "host";
  name.textContent = label;
  if (title) name.title = title;
  if (failed) li.classList.add("failed");
  lab.append(cb, name, ...extra.filter(Boolean));
  li.append(lab);
  ul.append(li);
}

const allCats = () => [...geo.main, ...geo.broad];

// Чем сайт уже отправляется в VPN: наш список, категория GeoSite, ручное правило nikki.
function coverage() {
  const out = [];
  const entry = pageHost && coveredBy(list, pageHost);
  if (entry) out.push({ kind: "list", text: `список плагина: ${entry}`, entry });
  for (const c of allCats()) {
    if (c.rule) out.push({ kind: "geo", text: `GEOSITE ${c.name} → ${c.rule}` });
  }
  for (const m of geo.manual) out.push({ kind: "manual", text: `правило nikki ${m.rule} → ${m.node}` });
  return out;
}

function renderCovered() {
  const cov = coverage();
  const box = $("covered");
  box.replaceChildren();
  box.hidden = !cov.length;
  if (!cov.length) return;
  const head = document.createElement("b");
  head.textContent = "Уже через VPN:";
  box.append(head);
  for (const c of cov) {
    const d = document.createElement("div");
    d.textContent = c.text;
    box.append(d);
  }
  // Запись плагина дублирует категорию или ручное правило nikki — предлагаем убрать.
  const own = cov.find((c) => c.kind === "list");
  if (own && cov.some((c) => c.kind !== "list")) {
    const d = document.createElement("div");
    const btn = document.createElement("button");
    btn.className = "link";
    btn.textContent = `убрать дубль ${own.entry} из списка плагина`;
    btn.onclick = () => save({ remove: [own.entry] }, `${own.entry} убран: сайт и так идёт через VPN`);
    d.append(btn);
    box.append(d);
  }
}

// Какую категорию рекомендовать:
//   "replace" — сайт в списке плагина, а узкая категория покрывает его запись(и) — заменить;
//   "new"     — сайт ещё не в VPN — добавить категорию вместо голого домена.
// Если сайт уже идёт через категорию или ручное правило nikki — ничего не рекомендуем.
function recommendation(cov) {
  if (cov.some((c) => c.kind !== "list")) return null;
  const free = geo.main.filter((c) => !c.rule);
  const replace = free.find((c) => c.replaces.length);
  if (replace) return { cat: replace, kind: "replace" };
  if (!cov.length && free.length) return { cat: free[0], kind: "new" };
  return null;
}

function renderHosts(ul, items, { siteCovered = false, preferGeo = false } = {}) {
  ul.replaceChildren();
  for (const it of items) {
    const covered = coveredBy(list, it.host);
    const tracker = TRACKERS.test(it.host);
    let extra;
    if (covered) extra = badge(covered === it.entry ? "в списке" : `через ${covered}`, "vpn");
    else if (siteCovered) extra = badge("уже через VPN", "vpn");
    else extra = routeBadge(it.host);
    row(ul, {
      value: it.entry,
      label: it.entry,
      checked: !covered && !siteCovered && !preferGeo && !tracker && it.preselect,
      disabled: !!covered,
      failed: !!it.err,
      title: it.err,
      extra: [tracker ? badge("реклама/аналитика", "direct", "Скорее всего, режет AdGuard или адблок, а не РКН") : null, extra],
    });
  }
}

function renderGeo(ul, cats, rec) {
  ul.replaceChildren();
  for (const c of cats) {
    const extra = [badge(`${c.size}`, "direct", `доменов в категории: ${c.size}; совпало по ${c.match}`)];
    const isRec = rec?.cat === c;
    if (c.rule) {
      extra.push(badge(c.rule === "browser-vpn-geo" ? "в списке" : `уже → ${c.rule}`, "vpn"));
    } else if (c.replaces.length) {
      const text = `${isRec ? "рекомендуется: " : ""}заменит ${c.replaces.length}`;
      extra.push(badge(text, "vpn", `Уберёт из списка плагина: ${c.replaces.join(", ")}`));
    } else if (isRec) {
      extra.push(badge("рекомендуется", "vpn"));
    }
    row(ul, {
      value: `GEOSITE,${c.name}`,
      label: c.name,
      checked: isRec && rec.kind === "new",
      disabled: !!c.rule,
      extra,
    });
  }
}

function renderSaved() {
  const all = [...list, ...geoList];
  $("count").textContent = all.length;
  const ul = $("list");
  ul.replaceChildren();
  for (const e of all) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = e;
    const del = document.createElement("button");
    del.textContent = "✕";
    del.title = "Убрать из VPN";
    del.onclick = () => save({ remove: [e] }, `${e} убран из VPN`);
    li.append(span, del);
    ul.append(li);
  }
}

function render() {
  const cov = coverage();
  const rec = recommendation(cov);
  renderCovered();
  // есть узкая категория для нового сайта — отмечаем её, а не голый домен
  renderHosts($("site"), candidates.site, { siteCovered: cov.length > 0, preferGeo: rec?.kind === "new" });
  renderGeo($("geo"), geo.main, rec);
  renderGeo($("geo-broad"), geo.broad, null);
  $("geo-hint").textContent = geo.hint;
  $("geo-block").hidden = !geo.main.length && !geo.broad.length && !geo.hint;
  $("geo-broad-block").hidden = !geo.broad.length;
  $("geo-broad-count").textContent = geo.broad.length;
  renderHosts($("cdn"), candidates.cdn);
  if (!candidates.cdn.length) $("cdn").textContent = cdnHint;
  $("site-block").hidden = !candidates.site.length;
  $("cdn-block").hidden = !candidates.cdn.length && !cdnHint;
  $("cdn-count").textContent = candidates.cdn.length ? `(${candidates.cdn.length})` : "";
  renderSaved();
  updateButton();
}

function selected() {
  return [...document.querySelectorAll(".hosts input:checked")].map((cb) => cb.value);
}

function updateButton() {
  const n = selected().length;
  $("add").disabled = !router || n === 0;
  $("add").textContent = n ? `Добавить выбранные (${n})` : "Добавить выбранные";
}

// add — новые записи (домены и GEOSITE,…), remove — записи для удаления.
async function save({ add = [], remove = [] }, okText) {
  const isGeo = (e) => e.startsWith("GEOSITE,");
  const drop = new Set(remove);
  const nextList = [...list.filter((e) => !drop.has(e)), ...add.filter((e) => !isGeo(e) && !list.includes(e))];
  const nextGeo = [...geoList.filter((e) => !drop.has(e)), ...add.filter((e) => isGeo(e) && !geoList.includes(e))];
  $("add").disabled = true;
  status("Сохраняю на роутере…");
  try {
    // сначала категории, потом чистим домены — чтобы сайт ни на миг не выпал из VPN
    if (nextGeo.join() !== geoList.join()) await router.writeList(nextGeo, router.s.geoPath);
    geoList = nextGeo;
    if (nextList.join() !== list.join()) await router.writeList(nextList);
    list = nextList;
    for (const c of allCats()) {
      if (geoList.includes(`GEOSITE,${c.name}`)) c.rule = "browser-vpn-geo";
      else if (c.rule === "browser-vpn-geo") c.rule = null;
      c.replaces = c.replaces.filter((e) => list.includes(e));
    }
    await api.storage.local.set({ cachedList: list }); // фон перекрасит иконку
    status(okText, "ok");
  } catch (e) {
    status(e.message, "err");
  }
  render();
}

async function loadGeo(host) {
  try {
    const r = await router.geosite(host);
    geo.manual = r?.manual ?? [];
    if (r?.state === "missing") {
      geo.hint = "На роутере нет GeoSite.dat — в nikki включите geodata (Mixin → GeoX, формат dat).";
      return;
    }
    if (r?.state === "building") {
      geo.hint = "Роутер строит индекс GeoSite (~15 секунд) — откройте окно ещё раз.";
      return;
    }
    const cats = r?.categories ?? [];
    if (!cats.length) {
      geo.hint = `${host} нет ни в одной категории GeoSite.dat.`;
      return;
    }
    const isBroad = (c) => BROAD_CATEGORIES.test(c.name) || c.size > BROAD_SIZE;
    geo.main = cats.filter((c) => !isBroad(c));
    geo.broad = cats.filter(isBroad);
    geo.hint = "Категория включает все домены сервиса, в том числе его CDN.";
    if (geo.manual.length && !cats.some((c) => c.rule)) {
      geo.hint += " После добавления категории ручное правило nikki станет лишним — его можно удалить в LuCI → Nikki → Rules.";
    }
  } catch (e) {
    geo.hint = `Поиск по GeoSite недоступен: ${e.message}`;
  }
}

async function buildCandidates(tab) {
  try {
    const u = new URL(tab?.url ?? "");
    if (/^https?:$/.test(u.protocol)) pageHost = u.hostname;
  } catch {}
  if (!pageHost) return;

  const base = baseDomain(pageHost);
  candidates.site.push({ entry: `+.${base}`, host: base, preselect: true });
  if (pageHost !== base && pageHost !== `www.${base}`) {
    candidates.site.push({ entry: pageHost, host: pageHost, preselect: false });
  }

  const { tabs = {} } = await api.storage.session.get("tabs");
  const seen = tabs[tab.id]?.hosts ?? {};
  candidates.cdn = Object.entries(seen)
    .filter(([h]) => h !== base && !h.endsWith(`.${base}`))
    .map(([h, v]) => ({ entry: h, host: h, err: v.err, n: v.n, preselect: !!v.err }))
    .sort((a, b) => !!b.err - !!a.err || b.n - a.n);
}

async function init() {
  $("open-options").onclick = (e) => {
    e.preventDefault();
    api.runtime.openOptionsPage();
  };

  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  const s = await loadSettings();
  await buildCandidates(tab);
  if (!pageHost) status("Эта вкладка — не веб-сайт");

  const tracking = await api.permissions.contains({ origins: ["<all_urls>"] });
  if (!tracking) {
    candidates.cdn = [];
    status("Сбор CDN-хостов выключен: разрешите расширению доступ к сайтам");
  } else if (pageHost && !candidates.cdn.length) {
    cdnHint = "Нет данных — обновите страницу, пока расширение включено.";
  }

  if (!s.password) {
    status("Укажите пароль пользователя browser-vpn в настройках", "err");
    render();
    return;
  }

  router = new Router(s);
  if (!$("status").textContent) status("Подключаюсь к роутеру…");
  try {
    await router.login();
    [list, geoList, routes] = await Promise.all([
      router.readList(),
      router.readList(s.geoPath),
      mihomoRoutes(s).catch(() => new Map()),
    ]);
    await api.storage.local.set({ cachedList: list });
    if ($("status").textContent === "Подключаюсь к роутеру…") status("");
  } catch (e) {
    router = null;
    status(e.message, "err");
  }
  // Поиск по GeoSite не задерживает окно: показываем всё остальное сразу, блок догружается следом.
  if (router && pageHost) {
    geo.hint = "Ищу сайт в GeoSite…";
    loadGeo(pageHost).then(render);
  }
  render();

  $("add").onclick = () => {
    const add = selected();
    if (!add.length) return;
    // категории забирают с собой записи списка, которые они покрывают
    const remove = allCats()
      .filter((c) => add.includes(`GEOSITE,${c.name}`))
      .flatMap((c) => c.replaces);
    const msg = `Добавлено через VPN: ${add.join(", ")}` + (remove.length ? `; убраны лишние: ${remove.join(", ")}` : "");
    save({ add, remove }, msg);
  };
}

init();
