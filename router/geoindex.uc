// Строит индекс GeoSite.dat для поиска категорий по домену (запускается rpcd-плагином browser-vpn).
// Выход в каталоге ARGV[1]:
//   domains — "<домен>\t<тип>\t<категория>" для типов 2 (домен с поддоменами) и 3 (точный хост),
//             отсортирован побайтно (LC_ALL=C) — плагин ищет в нём двоичным поиском
//   extra   — "<тип>\t<значение>\t<категория>" для типов 0 (keyword) и 1 (regex), их немного
//   cats    — "<категория>\t<число записей>"
//   version — формат индекса; плагин перестраивает индекс, если он не совпадает
import { readfile, writefile, open, rename, unlink } from 'fs';

const INDEX_VERSION = '2';

const src = ARGV[0], dir = ARGV[1];
const b = readfile(src);
const n = length(b);

function varint(p) {
	let v = 0, mul = 1;
	while (true) {
		const c = ord(b, p[0]++);
		v += (c & 0x7f) * mul;
		if (!(c & 0x80)) return v;
		mul *= 128;
	}
}

const fd = open(`${dir}/domains.tmp`, 'w'), fx = open(`${dir}/extra.tmp`, 'w'), fc = open(`${dir}/cats.tmp`, 'w');
const pos = [0];
while (pos[0] < n) {
	const tag = varint(pos), len = varint(pos), end = pos[0] + len;
	if (tag != 0x0a) { pos[0] = end; continue; }
	let cat = null, count = 0;
	const doms = [];
	while (pos[0] < end) {
		const t = varint(pos), l = varint(pos), e = pos[0] + l;
		if (t == 0x0a) cat = lc(substr(b, pos[0], l));
		else if (t == 0x12) {
			let typ = 0, val = null;
			while (pos[0] < e) {
				const ft = varint(pos);
				if (ft == 0x08) typ = varint(pos);
				else { const fl = varint(pos); if (ft == 0x12) val = substr(b, pos[0], fl); pos[0] += fl; }
			}
			push(doms, [typ, val]);
		}
		pos[0] = e;
	}
	for (let d in doms) {
		if (d[0] >= 2) fd.write(`${d[1]}\t${d[0]}\t${cat}\n`);
		else fx.write(`${d[0]}\t${d[1]}\t${cat}\n`);
		count++;
	}
	fc.write(`${cat}\t${count}\n`);
	pos[0] = end;
}
fd.close(); fx.close(); fc.close();
// "\t" (0x09) меньше любого символа домена, поэтому сортировка целых строк = сортировка по домену
// (busybox sort на этом роутере игнорирует -o — пишем через перенаправление)
system(`LC_ALL=C sort ${dir}/domains.tmp > ${dir}/domains.sorted`);
unlink(`${dir}/domains.tmp`);
rename(`${dir}/domains.sorted`, `${dir}/domains`);
for (let f in ['extra', 'cats']) rename(`${dir}/${f}.tmp`, `${dir}/${f}`);
writefile(`${dir}/version`, INDEX_VERSION);
unlink(`${dir}/building`);
