// 訳の直し忘れを調べる（全ゲーム共通の道具）。更新の前に毎回通し、1件でも出たら公開しない。
//   npm i --no-save acorn acorn-walk && node tools/i18n-check.mjs index.html
//   --wrap を付けると、T( ) で包み忘れた日本語を T( ) で包む（<タグ>を含む文は手で直す）
// 調べること: 辞書にない日本語（＝日本語を直したのに英語が古い）／ T( ) で包んでいない日本語／
//   使われていない訳 ／ {0} などの差し込みの食いちがい ／ 英語の中に残った日本語 ／ 英語の更新内容の書き忘れ
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(process.cwd() + '/x.js');
const acorn = require('acorn'), walk = require('acorn-walk');
const file = process.argv[2] || 'index.html', wrap = process.argv.includes('--wrap');
let html = fs.readFileSync(file, 'utf8');
const JA = /[ぁ-んァ-ヶ一-龠]/, LANG = 'en', errs = [], used = new Set(), dict = new Map(), wraps = [];
const line = p => html.slice(0, p).split('\n').length, err = (p, m) => errs.push(`${line(p)}行: ${m}`);
const isT = c => (c.type === 'Identifier' && /^(T|A2T)$/.test(c.name)) || (c.type === 'MemberExpression' && c.object.name === 'TKL' && c.property.name === 't');
const need = [];   // [位置, 鍵]
const segs = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, m => ' '.repeat(m.length)).replace(/<!--[\s\S]*?-->/g, m => ' '.repeat(m.length));
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  const off = m.index + 8, ast = acorn.parse(m[1], { ecmaVersion: 'latest' });
  walk.fullAncestor(ast, (n, _s, anc) => {
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.name === 'TKL' && n.callee.property.name === 'add')
      for (const p of n.arguments[1].properties) { const k = p.key.value; if (dict.has(k) && dict.get(k).v !== p.value.value) err(off + p.start, `同じ鍵が2つ: ${k}`); dict.set(k, { v: p.value.value, p: off + p.start }); }
    const str = n.type === 'Literal' && typeof n.value === 'string' ? n.value : n.type === 'TemplateElement' ? n.value.cooked : null;
    if (str === null || !JA.test(str)) return;
    const up = anc.slice(0, -1);
    if (up.some(a => a.type === 'VariableDeclarator' && a.id.name === 'CHANGELOG')) return;   // 更新内容は下で見る
    if (up.some(a => a.type === 'VariableDeclarator' && /_REC$/.test(a.id.name))) { need.push([off + n.start, str]); return; }   // ○○_REC：プレイ記録に日本語のまま入れる言葉。画面には T(変数) で出す
    if (up.some(a => a.type === 'CallExpression' && a.callee.property && a.callee.property.name === 'add' && a.callee.object.name === 'TKL')) return;
    if (up.some(a => a.type === 'CallExpression' && a.callee.type === 'MemberExpression' && a.callee.object.name === 'console')) return;
    const par = up[up.length - 1];
    if (par.type === 'CallExpression' && isT(par.callee) && par.arguments[0] === n) { need.push([off + n.start, str]); return; }
    if (/<\/?[a-z]/i.test(str)) { for (const t of str.replace(/<[^>]*>/g, '\0').split('\0')) if (JA.test(t)) need.push([off + n.start, t.trim()]); return; }   // TKL.dom で置きかえる HTML
    if (wrap) wraps.push([off + n.start, off + n.end]); else err(off + n.start, `T( ) で包んでいない: ${str}`);
  });
  const cl = m[1].match(/CHANGELOG\s*=\s*(\[[\s\S]*?\n\s*\]);/);
  if (cl) { const a = (0, eval)(cl[1]), i = a.map(c => !!c[LANG]).lastIndexOf(true); a.slice(0, i).forEach(c => { if (!c[LANG]) err(off + cl.index, `更新内容 v${c.v} に英語がない`); }); }
}
for (const m of segs(html).matchAll(/<([a-z0-9]+)([^<>]*)>([^<]*)|<\/[a-z0-9]+>([^<]*)/gi)) {
  const t = (m[3] ?? m[4] ?? '').trim(), dt = (m[2] || '').match(/data-t="([^"]*)"/);
  if (JA.test(t) && !/\blang="/.test(m[2] || '')) need.push([m.index, dt ? dt[1] : t]);
  for (const a of (m[2] || '').matchAll(/(?:aria-label|alt|title|placeholder)="([^"]*)"/g)) if (JA.test(a[1])) need.push([m.index, a[1]]);
}
if (wrap) { wraps.sort((a, b) => b[0] - a[0]).forEach(([a, b]) => { html = html.slice(0, a) + 'T(' + html.slice(a, b) + ')' + html.slice(b); }); fs.writeFileSync(file, html); console.log(wraps.length + '個を包みました'); process.exit(0); }
const ph = s => (s.match(/\{\d\}/g) || []).sort().join();
for (const [p, k] of need) { used.add(k); if (!dict.has(k)) err(p, `英語がない: ${k}`); }
for (const [k, { v, p }] of dict) {
  if (!used.has(k)) err(p, `使われていない訳: ${k}`);
  if (ph(k) !== ph(v)) err(p, `差し込みが合わない: ${k} → ${v}`);
  if (JA.test(v) || !v.trim()) err(p, `英語になっていない: ${k} → ${v}`);
}
console.log(errs.length ? errs.join('\n') : `問題なし（訳 ${dict.size}個）`);
process.exit(errs.length ? 1 : 0);
