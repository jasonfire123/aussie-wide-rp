// Render only the two public tabs. Never publish raw Google HTML or execute document text.
import { readFile, writeFile, appendFile } from 'node:fs/promises';

const documentId = '1DHe9n5mgopHpsUSVV-Sz7un85um3HuuTBLZWTprg6Y0';
const tabs = { rules: 't.0', punishments: 't.wnbd2qfqlcq9' };
const titles = { rules: 'OFFICIAL SERVER RULEBOOK', punishments: 'PUNISHMENTS & ENFORCEMENT' };
const site = 'https://jasonfire123.github.io/aussie-wide-rp/';
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const code = /^[A-Z]{1,8}\d+(?:\.\d+)*$/;
const entry = /^([A-Z]{1,8}\d+(?:\.\d+)*)(?:\s+)(.+)$/;
const penalty = /^((?:[A-Z]{1,8}\d+(?:\.\d+)*)(?:\s*[–—\/-]\s*[A-Z]{1,8}\d+(?:\.\d+)*)*|LEVEL \d+)\s+(.+)$/;

function parse(type, source) {
  const rules = type === 'rules';
  const lines = source.replace(/^\uFEFF/, '').replaceAll('\u00a0', ' ')
    .split(/[\n\r\f\v\u2028\u2029]/).map(s => s.trim()).filter(s => s && !/^_{5,}$/.test(s));
  const titleAt = lines.indexOf(titles[type]);
  if (titleAt < 0 || titleAt > 5 || lines.some(s => s === titles[rules ? 'punishments' : 'rules'])) {
    throw new Error('Incorrect tab or document heading');
  }
  const meta = lines[titleAt + 1];
  if (!meta) throw new Error('Missing tab information');
  const chapters = [], intro = [], ids = new Set();
  let section, count = 0;
  for (const line of lines.slice(titleAt + 2)) {
    const heading = /^(\d{1,3})[.)]?\s+(.+)$/.exec(line);
    if (heading || (!rules && line === 'Document control')) {
      const no = heading?.[1] || '';
      const title = heading?.[2] || line;
      section = {no, title, id: no ? 'section-' + no : 'control', rows: []};
      if (ids.has(section.id)) throw new Error('Duplicate section');
      ids.add(section.id);
      chapters.push(section);
      continue;
    }
    if (!section) { intro.push(line); continue; }
    // The blank decision template is public. Never copy a filled-in record.
    if (!rules && section.title.toLowerCase().includes('decision record template') && !line.endsWith(':')) {
      throw new Error('Only an empty decision record template can be published');
    }
    const m = (rules ? entry : penalty).exec(line);
    if (rules && m) {
      if (ids.has(m[1])) throw new Error('Duplicate rule ID');
      ids.add(m[1]);
      section.rows.push({label: m[1], title: m[2], body: []});
      count++;
    } else if (rules && section.rows.at(-1)?.title) {
      section.rows.at(-1).body.push(line);
    } else {
      section.rows.push({label: m?.[1] || '', body: [m?.[2] || line]});
    }
  }
  if (chapters.length < (rules ? 19 : 15) ||
      (rules ? count < 120 || !ids.has('R1') || !ids.has('SV8') : !intro.length || !lines.some(l => /^SC8\s/.test(l))) ||
      chapters.some(s => !s.rows.length || s.rows.some(r => !r.body.length))) {
    throw new Error('Empty or incomplete export, leaving the existing pages intact');
  }
  return {rules, meta, chapters, count, intro, ids};
}

function render(html, data, ruleIds) {
  const {rules, meta, chapters, count, intro} = data;
  function put(name, value) {
    const a = '<!-- ' + name + ':start -->', b = '<!-- ' + name + ':end -->';
    const start = html.indexOf(a), end = html.indexOf(b);
    if (start < 0 || end <= start) throw new Error('Missing template marker');
    html = html.slice(0, start + a.length) + value + html.slice(end);
  }
  // Link references to real rules only. All URLs and anchor IDs use validated IDs.
  const reference = str => esc(str).replace(/\b[A-Z]{1,8}\d+(?:\.\d+)*\b/g,
    id => code.test(id) && ruleIds.has(id) ? '<a class="ref" href="rules.html#'+id+'">'+id+'</a>' : id);
  const serial = s => '<span class="serial" aria-hidden="true">' + s.no.padStart(2,'0').replace('00','•') + '</span>';
  const edition = rules ? count + ' rules · ' + chapters.length + ' sections · ' + meta.split('•').at(-1).trim() : meta.replaceAll('|','·');
  put('edition', esc(edition));
  put('intro', intro.length ? '<aside class="scope"><h2>'+esc(intro[0])+'</h2>'+intro.slice(1).map(p => '<p>'+esc(p)+'</p>').join('')+'</aside>' : '');
  put('contents', '\n'+chapters.map(c => '<a href="#'+c.id+'">'+serial(c)+'<span>'+esc(c.title)+'</span></a>').join('\n')+'\n');
  put('chapters', '\n'+chapters.map(c => {
    const items = c.rows.map(r => {
      if (r.title) return '<article class="item rule" id="'+r.label+'"><h3><a class="badge" href="#'+r.label+'">'+r.label+'</a> '+esc(r.title)+'</h3>'+
        r.body.map(p => '<p>'+reference(p)+'</p>').join('')+'</article>';
      const label = r.label ? '<span class="tag">'+reference(r.label)+'</span> ' : '';
      return '<div class="item guidance"><p>'+label+reference(r.body[0])+'</p></div>';
    });
    return '<section class="chapter" id="'+c.id+'" aria-labelledby="h-'+c.id+'">\n<h2 id="h-'+c.id+'">'+serial(c)+'<span>'+esc(c.title)+'</span></h2>\n'+items.join('\n')+'\n</section>';
  }).join('\n')+'\n');
  return html;
}

async function download(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(20000), cache: 'no-store'});
  if (!response.ok) throw new Error('HTTP '+response.status);
  const text = await response.text();
  if (text.length > 1500000) throw new Error('Response too large');
  return text;
}
async function exportTab(type) {
  if (process.argv[2] === '--local') return readFile(process.argv[type === 'rules' ? 3 : 4], 'utf8');
  const url = 'https://docs.google.com/document/d/'+documentId+'/export?format=txt&tab='+tabs[type];
  return download(url);
}
async function build() {
  const keys = Object.keys(tabs);
  const books = {};
  for (const key of keys) {
    books[key] = parse(key, await exportTab(key));
    console.log(key, books[key].chapters.length, 'sections', books[key].count || '', 'loaded');
  }
  const outputs = await Promise.all(keys.map(async key => {
    const path = key+'.html';
    const html = render(await readFile(path,'utf8'), books[key], books.rules.ids);
    return {path,html};
  }));
  // Scheduled runs only republish when the public pages have actually changed.
  if (process.env.GITHUB_EVENT_NAME === 'schedule') {
    const same = await Promise.all(outputs.map(async ({path,html}) => (await download(site+path)) === html));
    if (same.every(Boolean)) {
      console.log('Both published pages are current.');
      await appendFile(process.env.GITHUB_OUTPUT,'unchanged=true\n');
      return;
    }
  }
  for (const {path,html} of outputs) await writeFile(path,html);
}
try {
  await build();
} catch (error) {
  if (process.env.GITHUB_EVENT_NAME !== 'push') throw error;
  console.log('::warning::Rulebook refresh unavailable. Using the checked-in read-only pages. '+error.message);
}
