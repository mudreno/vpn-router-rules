// rpcd ucode-плагин: ubus-объект "browser-vpn" для расширения VPN Router Rules.
//   geosite {domain} — в каких категориях GeoSite.dat есть домен, их размер,
//                      есть ли уже правило GEOSITE с этой категорией, какие записи
//                      списка browser-vpn она покрывает, и ручные правила nikki для домена.
'use strict';
import { open, readfile, stat, writefile, mkdir } from 'fs';
import { cursor } from 'uci';

const GEOSITE = '/etc/nikki/run/GeoSite.dat';
const LIST = '/etc/nikki/run/providers/rule/browser-vpn.txt';
const GEO_LIST = '/etc/nikki/run/providers/rule/browser-vpn-geo.txt';
const DIR = '/tmp/browser-vpn';
const BUILDER = '/usr/libexec/browser-vpn/geoindex.uc';
const DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

const INDEX_VERSION = '2'; // должен совпадать с geoindex.uc

// Индекс в /tmp: строится в фоне при первом запросе, после обновления GeoSite.dat
// и при смене формата индекса.
function indexState() {
	const src = stat(GEOSITE), idx = stat(`${DIR}/cats`);
	if (!src) return 'missing'; // nikki без geodata (dat) — искать негде
	if (idx && idx.mtime >= src.mtime && trim(readfile(`${DIR}/version`) ?? '') == INDEX_VERSION)
		return 'ready';
	const lock = stat(`${DIR}/building`);
	if (lock && time() - lock.mtime < 180) return 'building';
	mkdir(DIR);
	writefile(`${DIR}/building`, '');
	system(`ucode ${BUILDER} ${GEOSITE} ${DIR} >/dev/null 2>&1 &`);
	return 'building';
}

function lines(path) {
	return filter(split(readfile(path) ?? '', '\n'), (l) => l != '');
}

// a.b.example.com -> [a.b.example.com, b.example.com, example.com]
function suffixes(host) {
	const parts = split(host, '.'), out = [];
	for (let i = 0; i < length(parts) - 1; i++) push(out, join('.', slice(parts, i)));
	return out;
}

function endsWithDomain(host, d) {
	return host == d || substr(host, -length(d) - 1) == `.${d}`;
}

// Все строки отсортированного индекса с доменом key: [[домен, тип, категория], ...].
// Двоичный поиск по смещениям в файле: сужаем окно до ~4 КБ, дальше читаем подряд.
function lookupKey(fh, size, key) {
	let lo = 0, hi = size;
	while (hi - lo > 4096) {
		const mid = int((lo + hi) / 2);
		fh.seek(mid);
		fh.read('line'); // дочитываем строку, в середину которой попали
		const l = fh.read('line');
		if (!l || split(l, '\t')[0] >= key) hi = mid;
		else lo = mid;
	}
	fh.seek(lo);
	if (lo > 0) fh.read('line');
	const out = [];
	for (let l = fh.read('line'); l; l = fh.read('line')) {
		const f = split(trim(l), '\t');
		if (f[0] > key) break;
		if (f[0] == key) push(out, f);
	}
	return out;
}

// Строки индекса [тип, значение, категория], которые покрывают хосты из hosts:
// тип 2 (домен с поддоменами) — значение равно хосту или его родителю, тип 3 — равно хосту.
// cats — ограничить этими категориями (или null).
function indexLines(hosts, cats) {
	if (!length(hosts)) return [];
	const full = {}, keyset = {};
	for (let h in hosts) {
		full[h] = true;
		for (let s in suffixes(h)) keyset[s] = true;
	}
	const want = cats ? {} : null;
	for (let c in cats ?? []) want[c] = true;
	const path = `${DIR}/domains`;
	const fh = open(path, 'r');
	if (!fh) return [];
	const size = stat(path).size;
	const out = [];
	for (let k in keys(keyset)) {
		for (let f in lookupKey(fh, size, k)) {
			if (f[1] == '3' && !full[f[0]]) continue;
			if (want && !want[f[2]]) continue;
			push(out, [f[1], f[0], f[2]]);
		}
	}
	fh.close();
	return out;
}

function nikkiRules() {
	const rules = [];
	cursor().foreach('nikki', 'rule', (s) => {
		if (s.enabled != '0') push(rules, { type: uc(s.type ?? ''), matcher: lc(s.matcher ?? ''), node: s.node });
	});
	return rules;
}

// Категории, уже стоящие в правилах: UCI nikki и наш список browser-vpn-geo.
function geositeRules(rules) {
	const out = {};
	for (let r in rules)
		if (r.type == 'GEOSITE') out[r.matcher] = r.node;
	for (let l in lines(GEO_LIST)) {
		const m = match(l, /^GEOSITE,(.+)$/i);
		if (m) out[lc(m[1])] = 'browser-vpn-geo';
	}
	return out;
}

// Ручные доменные правила nikki (LuCI → Nikki → Rules), под которые попадает домен.
function manualRules(rules, domain) {
	const out = [];
	for (let r in rules) {
		if ((r.type == 'DOMAIN' && r.matcher == domain) ||
		    (r.type == 'DOMAIN-SUFFIX' && endsWithDomain(domain, r.matcher)) ||
		    (r.type == 'DOMAIN-KEYWORD' && index(domain, r.matcher) >= 0))
			push(out, { rule: `${r.type},${r.matcher}`, node: r.node });
	}
	return out;
}

// Для каждой категории — записи списка browser-vpn, которые она полностью покрывает:
// "+.x" покрыта, если в категории есть домен x или его родитель (тип 2);
// "x" — если есть такой точный хост (тип 3) или домен-родитель (тип 2).
function replacements(cats) {
	const entries = filter(lines(LIST), (e) => match(e, /^(\+\.)?[a-z0-9.-]+$/));
	const hosts = map(entries, (e) => replace(e, /^\+\./, ''));
	const out = {};
	for (let f in indexLines(hosts, cats)) {
		const typ = f[0], val = f[1], cat = f[2];
		for (let i = 0; i < length(entries); i++) {
			const wildcard = substr(entries[i], 0, 2) == '+.';
			const ok = typ == '2' ? endsWithDomain(hosts[i], val) : (!wildcard && hosts[i] == val);
			if (ok && !(entries[i] in (out[cat] ??= {}))) out[cat][entries[i]] = true;
		}
	}
	return map(keys(out), (c) => [c, keys(out[c])]);
}

function geosite(domain) {
	domain = lc(trim(domain ?? ''));
	if (!match(domain, DOMAIN_RE)) return { error: 'invalid domain' };
	const rules = nikkiRules();
	const manual = manualRules(rules, domain);
	const state = indexState();
	if (state != 'ready') return { state, manual };

	const found = {};
	for (let f in indexLines([domain], null)) {
		// тип 3 (точный хост) годится, только если это именно наш домен
		if (f[0] == '3' && f[1] != domain) continue;
		found[f[2]] ??= f[1];
	}
	for (let l in lines(`${DIR}/extra`)) {
		const f = split(l, '\t');
		if (found[f[2]]) continue;
		if (f[0] == '0' && index(domain, f[1]) >= 0) found[f[2]] = `keyword:${f[1]}`;
		else if (f[0] == '1') {
			let r;
			try { r = regexp(f[1]); } catch (e) { continue; }
			if (match(domain, r)) found[f[2]] = `regex:${f[1]}`;
		}
	}

	const sizes = {};
	for (let l in lines(`${DIR}/cats`)) {
		const f = split(l, '\t');
		sizes[f[0]] = +f[1];
	}
	const active = geositeRules(rules);
	const repl = {};
	for (let r in replacements(keys(found))) repl[r[0]] = r[1];
	const out = [];
	for (let cat, how in found)
		push(out, { name: cat, size: sizes[cat], match: how, rule: active[cat], replaces: repl[cat] ?? [] });
	return { state, manual, categories: sort(out, (a, b) => a.size - b.size) };
}

return {
	'browser-vpn': {
		geosite: {
			args: { domain: 'domain' },
			call: function(req) { return geosite(req.args.domain); }
		}
	}
};
