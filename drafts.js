// The browser workspace stores text overrides only. Raw object paths, asset URLs,
// links and project membership always come from the published portfolio.
const key = 'feixi-playroom:copy:v1';

function fields(doc) {
  const refs = new Map();
  const add = (row, prefix, names) => {
    for (const name of names.split(' ')) {
      if (typeof row?.[name] === 'string') refs.set(prefix + name, [row, name]);
    }
  };
  for (const p of doc.projects) {
    const prefix = p.id + '.';
    add(p, prefix, 'title subtitle kind summary intro problem approach english demoLabel notice guideIntro demoNote highlight awardLabel accountLabel');
    add(p.caseStudy, prefix + 'caseStudy.', 'status role overview problem solution results next');
    for (const [items, section, names] of [
      [p.images, 'images', 'caption topic likes saves comments'],
      [p.groups, 'groups', 'title'],
      [p.features, 'features', 'title sub question description design try nextLabel'],
      [p.caseStudy?.implementation, 'caseStudy.implementation', 'title detail'],
      [p.caseStudy?.sources, 'caseStudy.sources', 'label']
    ]) {
      items?.forEach((row, i) => add(row, prefix + section + '.' + i + '.', names));
    }
  }
  add(doc.profile.settings, 'about.settings.', 'name personalName title education internship skills');
  doc.profile.cards.forEach((row, i) => add(row, 'about.cards.' + i + '.', 'body tags'));
  add(doc.films, 'film.', 'title subtitle source');
  doc.films.frames.forEach((row, i) => add(row, 'film.frames.' + i + '.', 'title'));
  return refs;
}

export function texts(doc) {
  return Object.fromEntries([...fields(doc)].map(([k, [row, name]]) => [k, row[name]]));
}

function validate(value) {
  if (typeof value !== 'string' || value.length > 40000 || value.includes('\0')) {
    throw new Error('文案格式无效，每项最多 4 万字。');
  }
}

function apply(doc, edits) {
  const refs = fields(doc);
  for (const [k, text] of Object.entries(edits)) {
    if (!refs.has(k)) continue;
    validate(text);
    const [row, name] = refs.get(k);
    row[name] = text;
  }
}

export function forPublication(doc, edits) {
  const out = structuredClone(doc);
  apply(out, edits);
  if (out.projects.some(p => !p.title.trim()) || !out.profile.settings.name.trim() || !out.films.title.trim()) {
    throw new Error('请先补全作品名、个人署名和影视标题。');
  }
  out.revision = (doc.revision || 0) + 1;
  out.updatedAt = new Date().toISOString();
  return out;
}

function read() {
  const saved = localStorage.getItem(key);
  if (!saved) return {version:'empty', edits:{}, history:[]};
  const data = JSON.parse(saved);
  if (!data?.version || !data.edits || !Array.isArray(data.history)) throw new Error('草稿无法读取，请先保留浏览器数据。');
  return data;
}

export function previewDraft(doc, version) {
  try {
    const saved = read();
    if (saved.version !== version) return false;
    apply(doc, saved.edits);
    return true;
  } catch { return false; }
}

export function browserDrafts(doc) {
  const base = texts(doc);
  const current = edits => {
    const clean = {};
    for (const [k, value] of Object.entries(edits)) {
      if (!Object.hasOwn(base, k)) continue;
      validate(value);
      if (base[k] !== value) clean[k] = value;
    }
    return clean;
  };
  const snapshot = d => ({
    doc, base, fun:doc.arcade, version:d.version, edits:current(d.edits),
    history:d.history.map(h=>h.id),
    stage:new URL('./', location.href).href, public:new URL('./', location.href).href
  });
  const changed = () => new Error('另一页已经保存了新草稿。请先在「历史与备份」导出当前文字，再刷新此页。');
  function load() {
    const d = read();
    // Drop overrides that have since gone live, so future edits cannot resurrect them.
    const cleaned = current(d.edits);
    if (Object.keys(d.edits).length !== Object.keys(cleaned).length) {
      return write(d.version,cleaned,true);
    }
    return snapshot(d);
  }
  function write(version, edits, archive) {
    const prev = read();
    if (version !== prev.version) throw changed();
    const history = prev.history.slice();
    if (archive) {
      const id = new Date().toISOString();
      history.unshift({id, values:{...base, ...prev.edits}});
    }
    const next = {version:crypto.randomUUID(), edits:current(edits), history:history.slice(0,12)};
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { throw new Error('浏览器无法保存草稿。请通过「历史与备份」导出文案，再检查浏览器储存空间。'); }
    return snapshot(next);
  }
  return {
    load,
    save(version, edits, archive=false) { return write(version, edits, archive); },
    restore(version, id) {
      const record = read().history.find(h=>h.id===id);
      if (!record) throw new Error('找不到这个版本，请刷新后重试。');
      return write(version, record.values, true);
    },
    verify(version) { if(read().version!==version)throw changed(); }
  };
}
