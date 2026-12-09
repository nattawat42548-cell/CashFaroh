// สร้าง app/js/productlearn.js (window.CF_PLC) จาก docs/PRODUCT_LEARNING.md
// ใช้: node scripts/build-product-learning.mjs          → เขียนไฟล์
//      node scripts/build-product-learning.mjs --check  → ตรวจว่าไฟล์ในแอปตรงกับเอกสาร (ไม่เขียน)
// โครงข้อมูล: { credit, categories:[{n,id,icon,name,desc,ready,highRisk,directLesson?}], lessons:[{id,cat,no,title,origTitle,minutes,taxYear,highRisk,source,pre,
//   sections:{intro,concepts,how,formulas?,consider,takeaways,s<n>?}, heads, order, terms, related, refs, refNotes, footer, asOf, calcs}] }
// บล็อกเนื้อหา: p · ul · ol · table · formula (กล่องสูตร: สูตร + บล็อกถัดมาจนจบกล่อง) · jargon · warn (hi = กล่องเตือนเสี่ยงสูง) · gh (แถบหัวข้อไล่สี) · ccard (การ์ดสี)
// หัวข้อส่วนที่ไม่ใช่ชื่อมาตรฐาน (เช่น "วิธีที่ 1: Top Down") = ส่วนเนื้อหาเฉพาะบท key "s<เลขส่วน>" · ลำดับแสดงผลอยู่ใน order
// ป้ายสี [[ชนิด: ข้อความ]]: หัวข้อไล่สี / การ์ดสี #RRGGBB / กล่องเตือนเสี่ยงสูง เป็นบล็อก · เน้นสี / ขึ้นเขียว / ลงแดง / ระดับเสี่ยง N / ช่องสี #RRGGBB เป็นข้อความในบรรทัด (แอปแปลงใน plcInline)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'docs/PRODUCT_LEARNING.md'), OUT = path.join(root, 'app/js/productlearn.js');
const CREDIT = 'เรียบเรียงเนื้อหาเพื่อการเรียนรู้โดย CashFaroh โดยอ้างอิงข้อมูลจากตลาดหลักทรัพย์แห่งประเทศไทย (SET Investnow)';
const HIGH_RISK_CATS = [5, 6, 10]; // อนุพันธ์ · DW · Digital Asset: ทุกบทต้องมีกล่องเตือนสีแดง
// ส่วนของบทระบุด้วยชื่อหัวข้อ (ไม่ใช่เลข) เพราะบทที่ต้นฉบับไม่มีสูตรจะไม่มีส่วน "สูตรและตัวอย่างคำนวณ" และเลขส่วนถัดไปเลื่อนขึ้น
const SEC_OF = [[/^บทนำ/, 'intro'], [/^หลักการ/, 'concepts'], [/^วิธีการ/, 'how'], [/^สูตร/, 'formulas'], [/^สิ่งที่ควรรู้/, 'consider'], [/^สรุป/, 'takeaways'], [/^แหล่งอ้างอิง/, 'refs']];
const ORDER = SEC_OF.map((x) => x[1]);
const fail = (m) => { console.error('✗ ' + m); process.exit(1); };
const INLINE_TAGS = ['เน้นสี', 'ขึ้นเขียว', 'ลงแดง', 'ระดับเสี่ยง', 'ช่องสี'];

const md = fs.readFileSync(SRC, 'utf8').replace(/\r/g, '');
const lines = md.split('\n');

/* ---------- ส่วน C: การ์ดหมวด + รายการบท ---------- */
const rowsOf = (startRe) => {
  const i = lines.findIndex((l) => startRe.test(l)); if (i < 0) return [];
  const out = []; let j = i + 1;
  while (j < lines.length && !lines[j].startsWith('|')) j++;
  for (; j < lines.length && lines[j].startsWith('|'); j++) {
    const cells = lines[j].split('|').slice(1, -1).map((c) => c.trim());
    if (cells.every((c) => /^-+$/.test(c)) || cells[0] === '#' || cells[0] === 'id') continue;
    out.push(cells);
  }
  return out;
};
// สถานะ "… · เปิดบท <id> ทันที" = หมวดบทเดียว กดการ์ดแล้วเปิดหน้าบทตรง ไม่มีหน้ารายการ (directLesson · หมวด 10)
const categories = rowsOf(/^# ส่วน C/).map(([n, icon, name, desc, st]) => { const dl = (st || '').match(/เปิดบท ([a-z]+-\d+) ทันที/); return { n: +n, id: 'c' + n, icon, name, desc, ready: false, highRisk: HIGH_RISK_CATS.includes(+n), ...(dl ? { directLesson: dl[1] } : {}) }; });
if (categories.length !== 10 || categories.some((c, i) => c.n !== i + 1)) fail(`การ์ดหมวดต้องมี 10 ใบเรียง 1–10 (พบ ${categories.length})`);
const metaRows = lines.map((l, i) => (/^\*\*บทในหมวด/.test(l) ? i : -1)).filter((i) => i >= 0)
  .flatMap((i) => rowsOf(new RegExp('^' + lines[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$')));
const meta = metaRows.map(([id, title, min, rel]) => ({ id, title, minutes: +min, related: rel.split(',').map((s) => s.trim()).filter(Boolean) }));

/* ---------- ส่วน F: เนื้อหาบท ---------- */
const fStart = lines.findIndex((l) => /^# ส่วน F/.test(l));
if (fStart < 0) fail('ไม่พบ "# ส่วน F"');
const body = lines.slice(fStart + 1);
// แบ่งบทด้วยบรรทัดป้าย `[หมวด n · บทที่ n.m]` หรือ `[หมวด n · บท xx-n]` · บทจบที่ป้ายบทถัดไปหรือหัวข้อ "# ส่วน ..." ถัดไป
const TAG = /^`\[หมวด \d+ · (บทที่ [\d.]+|บท [a-z]+-\d+)\]`/;
const starts = body.map((l, i) => (TAG.test(l) ? i : -1)).filter((i) => i >= 0);
const endOf = (s, nxt) => { let e = nxt ?? body.length; for (let i = s + 1; i < e; i++) if (/^# /.test(body[i])) { e = i; break; } return e; };
if (!starts.length) fail('ไม่พบบทเรียนในส่วน F');

const isTable = (l) => l.startsWith('|');
const tableOf = (ls) => {
  const rows = ls.map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).filter((r) => !r.every((c) => /^-+$/.test(c)));
  return { t: 'table', head: rows[0], rows: rows.slice(1) };
};
/** แปลงบรรทัดของหนึ่งส่วนเป็นบล็อก */
// "ไม่มีความเสี่ยง" ที่ยอมรับ (ไฟล์ทีมหมวด 9 ส่วน C): ในบริบทแก้ความเข้าใจผิด หรือระบุด้านเฉพาะ (ไม่มีความเสี่ยงด้านเครดิต/ด้านราคา)
const RISK_OK = /ไม่ได้แปลว่า "ไม่มีความเสี่ยง"|ไม่มีความเสี่ยง(?:ด้าน)?(?:เครดิต|ราคา)/g;
function blocksOf(ls) {
  const out = []; let i = 0, box = null;
  const push = (b) => { if (box) box.body.push(b); else out.push(b); };
  const closeBox = () => { box = null; };
  while (i < ls.length) {
    const l = ls[i];
    if (!l.trim() || /^<!--/.test(l.trim()) || l.trim() === '---') { i++; continue; }
    if (l.trim() === '**[กล่องสูตร]**') { closeBox(); box = { t: 'formula', expr: '', body: [] }; out.push(box); i++; continue; }
    const q = l.match(/^>\s*\*\*\[(กล่องศัพท์ · Jargon Buster|กล่องเตือน สีแดง)\]\*\*/);
    if (q) { // ย่อหน้าถัดไปคือเนื้อหาของกล่อง
      closeBox(); i++; while (i < ls.length && !ls[i].trim()) i++;
      const para = []; while (i < ls.length && ls[i].trim()) para.push(ls[i++]);
      const text = para.join('\n');
      if (q[1].startsWith('กล่องศัพท์')) {
        const terms = text.split(/\s·\s(?=\*\*)/).map((s) => {
          const m = s.trim().match(/^\*\*(.+?)\*\*\s*(.*)$/s); if (!m) fail('กล่องศัพท์อ่านไม่ได้: ' + s.slice(0, 60));
          const lab = m[1], pm = lab.match(/^(.*?)\s*\((.+)\)$/);
          return { label: lab, th: pm ? pm[1] : lab, en: pm ? pm[2] : (/^[A-Za-z]/.test(lab) ? lab : ''), def: m[2].trim() };
        });
        out.push({ t: 'jargon', terms });
      } else out.push({ t: 'warn', text });
      continue;
    }
    const hw = l.match(/^\[\[กล่องเตือนเสี่ยงสูง\]\]\s*(.*)$/); // กล่องเตือนเสี่ยงสูง: ทั้งย่อหน้าเป็นกล่องกรอบ coral หนา
    if (hw) { const para = [hw[1]]; i++; while (i < ls.length && ls[i].trim() && !/^(\[\[|- |\d+\.\s|>|\*\*\[|\||###)/.test(ls[i])) para.push(ls[i++].replace(/\s+$/, '')); push({ t: 'warn', hi: true, text: para.join('\n').trim() }); continue; }
    const gh = l.match(/^\[\[หัวข้อไล่สี( coral)?:\s*(.+?)\]\]\s*(.*)$/); // ข้อความต่อท้ายแถบในบรรทัดเดียวกัน (เช่น dw-3) = ย่อหน้าใต้แถบ · coral = แถบเตือนเรื่องที่ต้องระวัง (dr-5)
    if (gh) { push(gh[1] ? { t: 'gh', text: gh[2].trim(), coral: true } : { t: 'gh', text: gh[2].trim() }); i++; if (gh[3].trim()) push({ t: 'p', text: gh[3].trim() }); continue; }
    const cc = l.match(/^\[\[การ์ดสี\s+\\?(#[0-9A-Fa-f]{6})\]\]\s*(.*)$/);
    if (cc) { const para = [cc[2]]; i++; while (i < ls.length && ls[i].trim() && !/^(\[\[|- |\d+\.\s|>|\*\*\[|\|)/.test(ls[i])) para.push(ls[i++].replace(/\s+$/, '')); push({ t: 'ccard', color: cc[1].toUpperCase(), text: para.join('\n').trim() }); continue; }
    const f = l.match(/^\*\*สูตร:\*\*\s*`(.+)`\s*$/);
    if (f && box && box.t === 'formula' && !box.expr) { box.expr = f[1]; i++; continue; }
    if (f && box && box.t === 'formula') { box.body.push({ t: 'fx', expr: f[1] }); i++; continue; } // สูตรที่ 2 ในกล่องเดียวกัน
    if (isTable(l)) { const tl = []; while (i < ls.length && isTable(ls[i])) tl.push(ls[i++]); push(tableOf(tl)); continue; }
    if (/^- /.test(l)) { // รายการ · ข้อย่อยเว้นวรรคนำ "  - " เก็บใน sub[ลำดับข้อ]
      const items = [], sub = [];
      while (i < ls.length && (/^- /.test(ls[i]) || /^\s{2,}- /.test(ls[i]))) { const x = ls[i++]; if (/^- /.test(x)) { items.push(x.slice(2).trim()); sub.push([]); } else sub[sub.length - 1].push(x.trim().slice(2)); }
      push(sub.some((x) => x.length) ? { t: 'ul', items, sub } : { t: 'ul', items }); continue;
    }
    if (/^\d+\.\s+/.test(l)) {
      const items = [];
      while (i < ls.length && (/^\d+\.\s+/.test(ls[i]) || /^\s{2,}\S/.test(ls[i]) || (!ls[i].trim() && /^(\d+\.\s+|\s{2,}\S)/.test(ls[i + 1] || '')))) {
        const x = ls[i];
        if (/^\d+\.\s+/.test(x)) items.push({ text: x.replace(/^\d+\.\s+/, '').trim(), sub: [] });
        else if (/^\s{2,}\|/.test(x)) { const tl = []; while (i < ls.length && /^\s{2,}\|/.test(ls[i])) tl.push(ls[i++].trim()); items[items.length - 1].table = tableOf(tl); continue; } // ตารางซ้อนในข้อ
        else if (/^\s{2,}- /.test(x)) items[items.length - 1].sub.push(x.trim().slice(2));
        else if (x.trim()) (items[items.length - 1].more ||= []).push(x.trim()); // ย่อหน้าเว้นวรรคนำ = ย่อหน้าต่อของข้อนั้น
        i++;
      }
      push({ t: 'ol', items }); continue;
    }
    const para = []; while (i < ls.length && ls[i].trim() && !isTable(ls[i]) && !(para.length && /^\[\[(หัวข้อไล่สี|การ์ดสี)/.test(ls[i])) && !/^(- |\d+\.\s|>|\*\*\[)/.test(ls[i]) && !(para.length && /^\*\*สูตร:/.test(ls[i]))) para.push(ls[i++].replace(/\s+$/, ''));
    if (!para.length) fail('อ่านบรรทัดไม่ได้: ' + l.slice(0, 80));
    push({ t: 'p', text: para.join('\n') });
  }
  return out;
}

const lessons = starts.map((s, k) => {
  const ls = body.slice(s, endOf(s, starts[k + 1]));
  const tag = ls[0], cat = +tag.match(/หมวด (\d+)/)[1], tm = tag.match(/บทที่ ([\d.]+)/);
  const no = tm ? tm[1] : `${cat}.${+tag.match(/บท [a-z]+-(\d+)/)[1]}`;
  const minutes = +((tag.match(/อ่านประมาณ (\d+) นาที/) || [])[1] || 0), taxYear = tag.includes('[ข้อมูลเปลี่ยนตามปีภาษี]'), highRisk = tag.includes('[ความเสี่ยงสูง]');
  const hi = ls.findIndex((l) => l.startsWith('## ')), title = ls[hi].slice(3).trim();
  const m = meta.find((x) => x.title === title); if (!m) fail(`ชื่อบท "${title}" ไม่อยู่ในตารางบทของส่วน C`);
  const calcs = ls.filter((l) => /^<!-- calc /.test(l)).map((l) => JSON.parse(l.replace(/^<!-- calc /, '').replace(/ -->$/, '')));
  const secIdx = ls.map((l, i) => (/^### \d · /.test(l) ? i : -1)).filter((i) => i >= 0);
  // ก่อนส่วน 1: ชื่อต้นฉบับ (ถ้าทีมตั้งชื่อบทใหม่) + ข้อมูลแหล่งที่มา + กล่องเตือน
  const pre = ls.slice(hi + 1, secIdx[0]), om = pre.map((l) => l.match(/^\*\*ชื่อต้นฉบับ:\*\*\s*(.+?)\s*$/)).find(Boolean), origTitle = om ? om[1] : null, srcAt = pre.findIndex((l) => l.trim() === '**[ข้อมูลแหล่งที่มา]**');
  const source = []; let j = srcAt + 1;
  while (j < pre.length && (!pre[j].trim() || /^\*\*(ชื่อต้นฉบับ|ต้นทาง|เปิดอ่านเมื่อ|หมายเหตุ):\*\*/.test(pre[j]))) { if (pre[j].trim()) source.push(pre[j].trim()); j++; }
  const urls = ((source.find((x) => x.startsWith('**ต้นทาง:**')) || '').match(/https:\/\/[^\s·]+/g) || []); // URL ต้นทาง (บางบทมี 2 หน้า เช่น dr-1) เก็บเป็น array
  if (!urls.length) fail(`${m ? m.id : title}: ไม่พบ URL ในบรรทัดต้นทาง`);
  if (origTitle && !source.some((x) => x.startsWith('**ชื่อต้นฉบับ:**'))) source.unshift(`**ชื่อต้นฉบับ:** ${origTitle}`);
  const preBlocks = blocksOf(pre.slice(j));
  const sections = {}, heads = {}; let refs = [], refNotes = [], credit = '', footer = '';
  secIdx.forEach((a, q) => {
    const h = ls[a].match(/^### (\d) · (.+)$/), key = (SEC_OF.find(([re]) => re.test(h[2].trim())) || [])[1] || 's' + h[1]; // หัวข้อเฉพาะบท
    if (+h[1] !== q + 1) fail(`${m.id}: เลขส่วน "${ls[a]}" ไม่เรียงต่อกัน`);
    let seg = ls.slice(a + 1, secIdx[q + 1] ?? ls.length);
    heads[key] = h[2].trim();
    if (key === 'refs') {
      const fi = seg.findIndex((l) => l.trim() === '**[ข้อความท้ายบท]**');
      if (fi >= 0) { footer = seg.slice(fi + 1).filter((l) => l.trim() && l.trim() !== '---').join(' ').trim(); seg = seg.slice(0, fi); }
      seg.map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim()).forEach((l) => {
        const r = l.match(/^(.*?)\. "(.+?)\.?"(?: \(([^()]+)\)\.)? (https:\/\/\S+) \(เปิดอ่าน (.+?)\)$/); // วงเล็บหลังชื่อ เช่น (หน้าหมวด) = kind
        if (r) refs.push({ by: r[1], title: r[2], ...(r[3] ? { kind: r[3] } : {}), url: r[4], accessed: r[5] });
        else if (l.trim() === CREDIT) credit = l.trim();
        else refNotes.push(l.trim());
      });
      return;
    }
    sections[key] = blocksOf(seg);
  });
  const all = JSON.stringify(sections) + JSON.stringify(preBlocks);
  const warn = preBlocks.find((b) => b.t === 'warn'), asOf = warn && (warn.text.match(/ข้อมูล ณ วันที่ ([^:*]+)/) || [])[1];
  const terms = [...preBlocks, ...Object.values(sections).flat()].flatMap((b) => b.t === 'jargon' ? b.terms : b.t === 'formula' ? b.body.filter((x) => x.t === 'jargon').flatMap((x) => x.terms) : []);
  const keys = secIdx.map((a) => (SEC_OF.find(([re]) => re.test(ls[a].replace(/^### \d · /, ''))) || [])[1] || 's' + ls[a].match(/^### (\d)/)[1]);
  const std = keys.filter((k) => ORDER.includes(k)), custom = keys.filter((k) => !ORDER.includes(k));
  if (std.join() !== ORDER.filter((k) => std.includes(k)).join() || keys.length !== new Set(keys).size) fail(`${m.id}: ลำดับส่วนผิด ${keys.join(',')}`);
  if (keys[0] !== 'intro' || keys.slice(-3).join() !== 'consider,takeaways,refs') fail(`${m.id}: ต้องเริ่มด้วยบทนำ และจบด้วย สิ่งที่ควรรู้ → สรุป → แหล่งอ้างอิง (พบ ${keys.join(',')})`);
  const order = keys.filter((k) => k !== 'refs');
  // คำค้นเพิ่ม: หัวข้อส่วนเฉพาะบท + แถบหัวข้อไล่สี + ชื่อตัวหนาต้นการ์ดสี (เช่น SET50 ในบท st-5)
  const plain = (x) => x.replace(/\[\[[^\]:]*:\s*([^\]]*)\]\]/g, '$1').replace(/\*\*/g, '').replace(/\\/g, '').trim();
  const kw = [...custom.map((k) => ls[secIdx[keys.indexOf(k)]].replace(/^### \d · /, '')), ...Object.values(sections).flat().flatMap((b) => b.t === 'gh' ? [b.text] : b.t === 'ccard' ? [(b.text.match(/^\*\*(.+?)\*\*/) || [])[1] || ''] : [])].map(plain).filter(Boolean);
  if (!keys.includes('refs')) fail(`${m.id}: ไม่มีส่วนแหล่งอ้างอิง`);
  const L = { id: m.id, cat, no, title, origTitle, minutes: m.minutes || minutes, taxYear, highRisk, source, urls, pre: preBlocks, sections, heads, order, kw, terms, related: m.related, refs, refNotes, credit, footer, asOf: asOf ? asOf.trim() : null, calcs };
  // ตรวจตามรูปแบบมาตรฐาน 7 ส่วน · บทที่ใช้หัวข้อเฉพาะ (โครงยืดหยุ่น) ไม่บังคับ หลักการ/วิธีการ แต่ต้องมีส่วนเนื้อหาอย่างน้อย 1 ส่วน
  const miss = ['intro', ...(custom.length ? [] : ['concepts', 'how']), 'consider', 'takeaways', ...custom].filter((x) => !(sections[x] || []).length);
  if (miss.length) fail(`${m.id}: ขาดส่วน ${miss.join(', ')}`);
  const tk = (sections.takeaways.find((b) => b.t === 'ul') || { items: [] }).items.length;
  if (tk < 3 || tk > 5) fail(`${m.id}: สรุปสิ่งที่ควรจำต้อง 3–5 ข้อ (พบ ${tk})`);
  if (!refs.length || refs.some((r) => !r.url.startsWith('https://www.setinvestnow.com/'))) fail(`${m.id}: แหล่งอ้างอิงต้องเป็น https://www.setinvestnow.com/`);
  if (credit !== CREDIT) fail(`${m.id}: ไม่มีข้อความ "${CREDIT}"`);
  if (!footer) fail(`${m.id}: ไม่มีข้อความท้ายบท`);
  if (minutes && m.minutes !== minutes) fail(`${m.id}: นาทีอ่านในป้าย (${minutes}) ไม่ตรงตาราง (${m.minutes})`);
  // ความเสี่ยงสูง: ทุกบทในหมวด 5, 6, 10 + บทเดี่ยวที่ทีมติดป้าย [ความเสี่ยงสูง] (เช่น et-7 L&I ETF) → ต้องเริ่มด้วยกล่องเตือนเสี่ยงสูง · บทที่ไม่มีป้ายห้ามมีกล่องนี้
  if (HIGH_RISK_CATS.includes(cat) && !highRisk) fail(`${m.id}: บทในหมวดเสี่ยงสูง (${HIGH_RISK_CATS.join(', ')}) ต้องมีป้าย [ความเสี่ยงสูง] ในบรรทัดป้ายบท`);
  if (highRisk !== !!(preBlocks[0] && preBlocks[0].t === 'warn' && preBlocks[0].hi)) fail(`${m.id}: บทที่มีป้าย [ความเสี่ยงสูง] ต้องเริ่มด้วย [[กล่องเตือนเสี่ยงสูง]] ใต้หัวบท (และบทอื่นห้ามมี)`);
  const raw = ls.filter((l) => !/^<!--/.test(l)).join('\n');
  (raw.match(/\[\[[^\]:\s]*/g) || []).forEach((t) => { const k = t.slice(2); if (![...INLINE_TAGS, 'หัวข้อไล่สี', 'การ์ดสี', 'กล่องเตือนเสี่ยงสูง'].includes(k)) console.warn(`⚠ ${m.id}: ป้ายสีไม่รู้จัก "${t}" (แอปจะแสดงเป็นข้อความธรรมดา)`); });
  if (/\[\[(หัวข้อไล่สี|การ์ดสี|กล่องเตือนเสี่ยงสูง)/.test(all)) console.warn(`⚠ ${m.id}: ป้ายหัวข้อไล่สี/การ์ดสีไม่อยู่ต้นบรรทัดหรือรหัสสีผิดรูปแบบ (แอปจะแสดงเป็นข้อความธรรมดา)`);
  const bad = /การันตี|ได้กำไรแน่นอน|ไม่มีความเสี่ยง/.exec((all + footer).replace(RISK_OK, '')); // ยกเว้นบริบทแก้ความเข้าใจผิด/ความเสี่ยงเฉพาะด้าน (หมวด 9) if (bad) fail(`${m.id}: พบคำต้องห้าม "${bad[0]}"`);
  return L;
});
const ids = new Set(lessons.map((l) => l.id));
if (ids.size !== lessons.length) fail('id บทซ้ำ');
lessons.forEach((l) => { const b = l.related.filter((r) => !ids.has(r)); if (b.length) fail(`${l.id}: related ชี้ไปบทที่ไม่มี ${b.join(',')}`); });
if (meta.some((m) => !ids.has(m.id))) fail('ตารางบทในส่วน C มีบทที่ยังไม่มีเนื้อหาในส่วน F');
categories.forEach((c) => { c.ready = lessons.some((l) => l.cat === c.n); });
categories.filter((c) => c.directLesson).forEach((c) => { const ls = lessons.filter((l) => l.cat === c.n); if (ls.length !== 1 || ls[0].id !== c.directLesson) fail(`หมวด ${c.n}: directLesson ${c.directLesson} ต้องเป็นบทเดียวของหมวด (พบ ${ls.map((l) => l.id).join(',') || 'ไม่มี'})`); });

const data = { credit: CREDIT, categories, lessons };
const out = `/* สร้างอัตโนมัติจาก docs/PRODUCT_LEARNING.md ด้วย scripts/build-product-learning.mjs · ห้ามแก้ไฟล์นี้ตรง ๆ */\nwindow.CF_PLC = ${JSON.stringify(data, null, 1)};\n`;
const summary = `${lessons.length} บท · หมวดที่มีบท: ${categories.filter((c) => c.ready).map((c) => c.n).join(',')} · ตัวอย่างคำนวณ ${lessons.reduce((a, l) => a + l.calcs.length, 0)} รายการ`;
if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== out) fail('app/js/productlearn.js ไม่ตรงกับ docs/PRODUCT_LEARNING.md (รัน build ใหม่)');
  console.log('✓ productlearn.js ตรงกับเอกสาร · ' + summary);
} else { fs.writeFileSync(OUT, out); console.log('✓ เขียน app/js/productlearn.js: ' + summary); }
