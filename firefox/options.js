const $ = (id) => document.getElementById(id);
const FIELDS = Object.keys(DEFAULTS);

function status(text, kind = "") {
  $("status").textContent = text;
  $("status").className = `status ${kind}`;
}

function readForm() {
  const s = {};
  for (const f of FIELDS) s[f] = $(f).value.trim();
  for (const f of ["routerUrl", "mihomoUrl"]) {
    s[f] = s[f].replace(/\/+$/, "");
    if (s[f] && !/^https?:\/\//.test(s[f])) s[f] = `https://${s[f]}`;
  }
  s.allowHttp = $('allowHttp').checked;
  s.remember = $('remember').checked;
  checkEndpoint(s.routerUrl, s.allowHttp);
  if (s.mihomoUrl || s.mihomoSecret) checkEndpoint(s.mihomoUrl, s.allowHttp);
  return s;
}

function fillForm(s) {
  $('allowHttp').checked = !!s.allowHttp;
  $('remember').checked = !!s.remember;
  for (const f of FIELDS) $(f).value = s[f] ?? "";
}

// Разрешения запрашиваются по клику (требование Chrome и Firefox):
// адрес роутера и API Mihomo, плюс все сайты — для сбора CDN-хостов вкладки.
async function ensurePermissions(s) {
  const origins = [originPattern(s.routerUrl), "<all_urls>"];
  if (s.mihomoUrl) origins.push(originPattern(s.mihomoUrl));
  if (await api.permissions.contains({ origins })) return true;
  return api.permissions.request({ origins });
}

async function withStatus(btn, fn) {
  btn.disabled = true;
  try {
    await fn();
  } catch (e) {
    status(e.message, "err");
  } finally {
    btn.disabled = false;
  }
}

$("save").onclick = () =>
  withStatus($("save"), async () => {
    const s = readForm();
    const granted = await ensurePermissions(s);
    await saveSettings(s);
    status(granted ? "Сохранено" : "Сохранено, но доступ к сайтам не разрешён — расширение не сможет работать", granted ? "ok" : "err");
  });

$("test").onclick = () =>
  withStatus($("test"), async () => {
    const s = readForm();
    if (!(await ensurePermissions(s))) throw new Error("Доступ к адресу роутера не разрешён");
    status("Подключаюсь…");
    const r = new Router(s);
    await r.login();
    const list = await r.readList();
    let msg = `Вход выполнен, в списке ${list.length} записей.`;
    let ok = true;
    if (s.mihomoSecret) {
      try {
        msg += ` API Mihomo: ${(await mihomoRoutes(s)).size} активных хостов.`;
      } catch (e) {
        msg += ` ${e.message}.`;
        ok = false;
      }
    }
    status(msg, ok ? "ok" : "err");
  });

for (const field of ['routerUrl', 'mihomoUrl']) {
  $(field).oninput = () => {
    $('allowHttp').checked = false;
    $(field === 'routerUrl' ? 'password' : 'mihomoSecret').value = '';
  };
}
loadSettings().then(fillForm);
