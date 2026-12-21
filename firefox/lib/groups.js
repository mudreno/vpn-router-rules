// One comment per explicit association. No browsing history or URLs.
const prefix = '# vrr1 ';
function parseRules(raw) {
  const lines = raw.split('\n').map(x => x.trim()).filter(Boolean);
  const entries = lines.filter(x => !x.startsWith('#'));
  const notes = lines.filter(x => x.startsWith('#') && !x.startsWith(prefix));
  const links = new Map();
  for (const line of lines.filter(x => x.startsWith(prefix))) {
    const [site, dep, more] = line.slice(prefix.length).split(' ');
    if (!entries.includes(site) || !entries.includes(dep) || more || site === dep) continue;
    if (!links.has(site)) links.set(site, new Set());
    links.get(site).add(dep);
  }
  return { entries, notes, links };
}
function owners(links, entry) {
  return [...links.keys()].filter(site => links.get(site).has(entry));
}
function serializeRules(raw, entries, site, deps) {
  const {notes,links} = parseRules(raw);
  if (site && entries.includes(site)) {
    if (!links.has(site)) links.set(site, new Set());
    for (const dep of deps) if (dep !== site) links.get(site).add(dep);
  }
  const lines = [...notes, ...entries];
  for (const [root,children] of links) {
    if (!entries.includes(root)) continue;
    for (const dep of children) if (entries.includes(dep)) lines.push(`${prefix}${root} ${dep}`);
  }
  return lines.length ? lines.join('\n') + '\n' : '';
}
function planRemoval(raw, site, observed) {
  const {links,entries} = parseRules(raw);
  const unique = [], shared = [], unknown = [];
  for (const dep of links.get(site) || []) {
    (owners(links,dep).length > 1 || links.has(dep) ? shared : unique).push(dep);
  }
  for (const e of new Set(observed)) {
    if (site === e || !entries.includes(e) || links.get(site)?.has(e)) continue;
    (owners(links,e).length || links.has(e) ? shared : unknown).push(e);
  }
  return { unique, shared, unknown };
}
