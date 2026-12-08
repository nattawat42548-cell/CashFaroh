// สร้าง app/js/classroom.js จาก docs/CLASSROOM_CONTENT_v2.md (เนื้อหา) + docs/CLASSROOM_CHAPTERS.md (แบ่งบท + หน้าปก)
// วิธีใช้: node scripts/build-classroom.mjs        (ตรวจอย่างเดียว ไม่เขียนไฟล์: --check)
// กติกา:
//  - ย่อหน้าก่อน ### แรกของแต่ละขั้น = intro ("เรื่องของ{ชื่อ}")
//  - ทุกหัวข้อ ### (ยกเว้น สรุปจำง่าย / ควิซ / แบบทดสอบ) ต้องอยู่ในบทใดบทหนึ่งพอดี 1 บท ไม่งั้นหยุดและบอกชื่อหัวข้อ
//  - ข้ามส่วนบันทึกทีม "วิธีทำให้เป็นเรื่องของผู้ใช้เอง" และ "ข้อควรตรวจก่อนใส่แอป"
//  - ไม่แก้ข้อความเนื้อหา (ตัวเลข "ถ้าลดลง X%" คงตามต้นฉบับ) · แค่ย้ายประโยคสำรอง (> ...) เป็นบล็อก "> " ให้แอปแสดงเมื่อเงินเหลือ ≤ 0
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = 'docs/CLASSROOM_CONTENT_v2.md', MAP = 'docs/CLASSROOM_CHAPTERS.md', OUT = 'app/js/classroom.js';
const content = fs.readFileSync(path.join(root, SRC), 'utf8').replace(/\r/g, '');
const chapters = fs.readFileSync(path.join(root, MAP), 'utf8').replace(/\r/g, '');
const errors = [];
const fail = (m) => errors.push(m);

/* ---------- 1) ตารางแบ่งบท ---------- */
const chapterMap = {}; // key: '1'..'8' | 'final' → [{ n, heads[], cover, title }]
let cur = null;
for (const line of chapters.split('\n')) {
  const h = line.match(/^## (ขั้น (\d+)|บทปิดท้าย)/);
  if (h) { cur = h[2] || 'final'; chapterMap[cur] = []; continue; }
  if (!cur || !/^\|\s*\d+\s*\|/.test(line)) continue;
  const c = line.trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim());
  chapterMap[cur].push({ n: +c[0], heads: c[1].split(' · ').map((x) => x.trim()), cover: { l1: c[2], l2: c[3], sub: c[4], icon: c[5] }, title: c[6] });
}

/* ---------- 2) เนื้อหา ---------- */
const SKIP = /^(วิธีทำให้เป็นเรื่องของผู้ใช้เอง|ข้อควรตรวจก่อนใส่แอป)/;
const NOT_CHAPTER = /^(สรุปจำง่าย|ควิซ|แบบทดสอบ)/;
const parts = content.split(/^## /m).slice(1).map((b) => { const i = b.indexOf('\n'); return { head: b.slice(0, i).trim(), body: b.slice(i + 1) }; });

const parseQuiz = (body, where) => body.split('\n').filter((l) => /^\d+\.\s/.test(l)).map((l) => {
  const m = l.match(/^\d+\.\s+(.+?)\s+ก\)\s+(.+?)\s+ข\)\s+(.+?)\s+ค\)\s+(.+?)\s+·\s+\*\*เฉลย\s+([กขค])\*\*\s*$/);
  if (!m) { fail(`${where}: อ่านข้อควิซไม่ได้ → ${l.slice(0, 60)}`); return null; }
  return { q: m[1], options: [['ก', m[2]], ['ข', m[3]], ['ค', m[4]]], answer: m[5] };
}).filter(Boolean);

function parseStep(part, key) {
  const where = key === 'final' ? 'บทปิดท้าย' : `ขั้น ${key}`;
  let body = part.body;
  // บรรทัดพิเศษ: ลองจริง / อ่านเพิ่ม (ไม่อยู่ในบท)
  let tryIt = '', more = [];
  body = body.split('\n').filter((l) => {
    let m = l.match(/^\*\*ลองจริงในแอป:\*\*\s*(.+)$/); if (m) { tryIt = m[1].trim(); return false; }
    m = l.match(/^\*\*อ่านเพิ่ม[^*]*:\*\*\s*(.+)$/); if (m) { more = m[1].split(' · ').map((x) => (x.match(/^(\d{2})\b/) || [])[1]).filter(Boolean); return false; }
    return true;
  }).join('\n');
  const secs = body.split(/^### /m);
  const intro = secs.shift().trim();
  const sections = secs.map((s) => { const i = s.indexOf('\n'); return { head: s.slice(0, i).trim(), md: s.slice(i + 1).trim() }; });
  let summary = '', quiz = [];
  const used = new Map(); // head → chapter n
  const map = chapterMap[key] || [];
  if (!map.length) fail(`${where}: ไม่มีตารางแบ่งบทใน ${MAP}`);
  const chs = map.map((c) => {
    const picked = c.heads.map((pref) => {
      const hits = sections.filter((s) => s.head.startsWith(pref));
      if (hits.length !== 1) fail(`${where} บทที่ ${c.n}: หัวข้อ "${pref}" ตรงกับ ${hits.length} หัวข้อในเนื้อหา (ต้องตรง 1)`);
      return hits[0];
    }).filter(Boolean);
    picked.forEach((s) => { if (used.has(s.head)) fail(`${where}: หัวข้อ "${s.head}" อยู่ในหลายบท (${used.get(s.head)}, ${c.n})`); used.set(s.head, c.n); });
    const md = picked.map((s) => {
      // ประโยคสำรองเมื่อเงินเหลือ ≤ 0 → บล็อก "> ข้อความในเครื่องหมายคำพูด"
      const body2 = s.md.replace(/^>\s*ประโยคสำรอง[^:]*:\s*"(.+)"\s*$/m, '> $1');
      return picked.length > 1 ? `### ${s.head}\n\n${body2}` : body2;
    }).join('\n\n');
    return { n: c.n, title: c.title, cover: c.cover, md };
  });
  for (const s of sections) {
    if (/^สรุปจำง่าย/.test(s.head)) { summary = s.md; continue; }
    if (/^(ควิซ|แบบทดสอบ)/.test(s.head)) { quiz = parseQuiz(s.md, where); continue; }
    if (!NOT_CHAPTER.test(s.head) && !used.has(s.head)) fail(`${where}: หัวข้อ "${s.head}" ไม่อยู่ในบทไหนเลย`);
  }
  // ตรวจลำดับบทตามเนื้อหา + เลขบทต่อเนื่อง
  chs.forEach((c, i) => { if (c.n !== i + 1) fail(`${where}: เลขบทไม่ต่อเนื่อง (${c.n})`); });
  return { intro, summary, quiz, chapters: chs, more, tryIt };
}

const levels = [];
let final = null;
for (const p of parts) {
  if (SKIP.test(p.head)) continue;
  const m = p.head.match(/^ขั้น (\d+) · (.+)$/);
  if (m) { const r = parseStep(p, m[1]); levels.push({ n: +m[1], title: m[2].trim(), intro: r.intro, chapters: r.chapters, summary: r.summary, quiz: r.quiz, more: r.more, tryIt: r.tryIt }); continue; }
  const f = p.head.match(/^บทปิดท้าย · (.+)$/);
  if (f) { const r = parseStep(p, 'final'); final = { title: f[1].trim(), intro: r.intro, chapters: r.chapters, test: r.quiz }; continue; }
  if (!/^ห้องเรียนของฉัน/.test(p.head)) fail(`ส่วน "## ${p.head}" ไม่รู้จัก`);
}

/* ---------- 3) ตรวจโครงสร้าง ---------- */
if (levels.length !== 8 || levels.some((L, i) => L.n !== i + 1)) fail(`ต้องมีขั้น 1–8 ครบ (เจอ ${levels.map((L) => L.n).join(',')})`);
for (const L of levels) {
  if (L.quiz.length !== 3) fail(`ขั้น ${L.n}: ควิซต้องมี 3 ข้อ (เจอ ${L.quiz.length})`);
  if (!/เรื่องของ\{ชื่อ\}/.test(L.intro)) fail(`ขั้น ${L.n}: ไม่เจอย่อหน้า "เรื่องของ{ชื่อ}"`);
  if (!L.summary) fail(`ขั้น ${L.n}: ไม่มีสรุปจำง่าย`);
  if (!L.tryIt) fail(`ขั้น ${L.n}: ไม่มี "ลองจริงในแอป"`);
  for (const n of L.more) if (!fs.readdirSync(path.join(root, 'knowledge')).some((f) => f.startsWith(n + '-'))) fail(`ขั้น ${L.n}: อ่านเพิ่ม ${n} ไม่มีไฟล์ใน knowledge/`);
}
if (!final) fail('ไม่เจอบทปิดท้าย');
else { if (final.test.length !== 5) fail(`บทปิดท้าย: แบบทดสอบต้องมี 5 ข้อ (เจอ ${final.test.length})`); if (final.chapters.length !== 4) fail('บทปิดท้ายต้องมี 4 บท'); }
const total = levels.reduce((a, L) => a + L.chapters.length, 0) + (final ? final.chapters.length : 0);
if (total !== 37) fail(`จำนวนบทรวมต้องเป็น 37 (เจอ ${total})`);

if (errors.length) { console.error('❌ สร้าง classroom.js ไม่ได้:\n - ' + errors.join('\n - ')); process.exit(1); }

/* ---------- 4) เขียนไฟล์ ---------- */
const head = `/* ห้องเรียนของฉัน ฉบับมือใหม่ (เรื่องของผู้ใช้เอง) · 8 ขั้นตามระดับความเสี่ยงกองทุนรวม 1–8 ของ ก.ล.ต. + บทปิดท้าย
 * ⚠️ ไฟล์นี้สร้างอัตโนมัติ ห้ามแก้ด้วยมือ · แก้เนื้อหาที่ ${SRC} และการแบ่งบท/หน้าปกที่ ${MAP}
 *    แล้วรัน: node scripts/build-classroom.mjs
 * ตัวแทน {ชื่อ} {รายได้} {รายจ่าย} {ผ่อน} {เหลือ} {ออม10} {สำรอง3} แทนค่าในแอป (app.js → roomFill · ตัวเลขจาก engine.js)
 * ที่มาเกณฑ์: บทความ ก.ล.ต. 31 ก.ค. 2567 + ฐานความรู้ CashFaroh (more = เลขไฟล์ใน knowledge/) · ตัวเลข 10,000 บาทและ "ถ้าลด X%" เป็นตัวอย่างสมมติ */
`;
const data = { source: 'ก.ล.ต. "ลงทุนอย่างรู้เท่าทัน: กองทุนรวมที่มีเป็นพัน ๆ นั้นต่างกันอย่างไร?" โดย สาริกา อภิวรรธกกุล เผยแพร่ 31 ก.ค. 2567', levels, final };
const out = head + 'window.CF_ROOM = ' + JSON.stringify(data, null, 1) + ';\n';
if (process.argv.includes('--check')) {
  const now = fs.readFileSync(path.join(root, OUT), 'utf8');
  console.log(now === out ? '✓ classroom.js ตรงกับเอกสาร' : '✕ classroom.js ไม่ตรงกับเอกสาร → รัน node scripts/build-classroom.mjs');
  process.exit(now === out ? 0 : 1);
}
fs.writeFileSync(path.join(root, OUT), out);
console.log(`✓ เขียน ${OUT}: ${levels.length} ขั้น · ${total} บท · ควิซ ${levels.map((L) => L.quiz.length).join('/')} · แบบทดสอบ ${final.test.length} ข้อ`);
