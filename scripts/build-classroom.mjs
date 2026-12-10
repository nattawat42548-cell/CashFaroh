// สร้าง app/js/classroom.js
//  - หลักสูตร 8 ขั้น 32 บท (CashFaroh Learning): docs/CLASSROOM_COURSE_v4.md (ต้นฉบับ "เนื้อหาในหน้าลงทุนในแต่ละขั้น.pdf" · รูปแบบ 8 ส่วนตาม MASTER PROMPT)
//  - บทปิดท้าย 4 บท + แบบทดสอบพร้อมลงทุน: docs/CLASSROOM_CONTENT_v2.md + docs/CLASSROOM_CHAPTERS.md (เหมือนเดิม)
// วิธีใช้: node scripts/build-classroom.mjs        (ตรวจอย่างเดียว ไม่เขียนไฟล์: --check)
// กติกา:
//  - ทุกบทต้องมีข้อมูลบท (คำอธิบาย จุดประสงค์ ความยาก ปก) + 7 หัวข้อ #### ครบ: เปิดบทเรียน · หลักการสำคัญ · ตัวอย่างสถานการณ์ · ข้อควรระวัง · สรุปท้ายบท · ทดสอบความเข้าใจ · บทถัดไป
//  - สรุปท้ายบท 3–5 ข้อ · แบบทดสอบ 3–5 ข้อ ข้อละ 4 ตัวเลือก (ก ข ค ง) + เฉลย + คำอธิบาย
//  - เวลาอ่านโดยประมาณ = จำนวนตัวอักษร ÷ config.classroom.read_chars_per_min ปัดขึ้น แล้วจำกัดในช่วง read_min_min–read_min_max (ค่าใน app/js/config.js)
//  - ไม่แก้ข้อความเนื้อหา · แค่ย้ายประโยคสำรอง (> ประโยคสำรอง…: "…") เป็นบล็อก "> " ให้แอปแสดงเมื่อเงินเหลือ ≤ 0
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COURSE = 'docs/CLASSROOM_COURSE_v4.md', SRC = 'docs/CLASSROOM_CONTENT_v2.md', MAP = 'docs/CLASSROOM_CHAPTERS.md', OUT = 'app/js/classroom.js';
const course = fs.readFileSync(path.join(root, COURSE), 'utf8').replace(/\r/g, '');
const cfgWin = {}; vm.runInNewContext(fs.readFileSync(path.join(root, 'app/js/config.js'), 'utf8'), cfgWin);
const CR = cfgWin.CF_CONFIG.classroom;
const content = fs.readFileSync(path.join(root, SRC), 'utf8').replace(/\r/g, '');
const chapters = fs.readFileSync(path.join(root, MAP), 'utf8').replace(/\r/g, '');
const errors = [];
const fail = (m) => errors.push(m);

/* ---------- 1) ตารางแบ่งบท ---------- */
const finalMeta = {}; // คำโปรย/เป้าหมายของบทปิดท้าย (บรรทัด - คำโปรย: / - เป้าหมาย: ใต้หัวบทปิดท้าย)
const chapterMap = {}; // key: '1'..'8' | 'final' → [{ n, heads[], cover, title }]
let cur = null;
for (const line of chapters.split('\n')) {
  const h = line.match(/^## (ขั้น (\d+)|บทปิดท้าย)/);
  if (h) { cur = h[2] || 'final'; chapterMap[cur] = []; continue; }
  const fm = cur === 'final' && line.match(/^- (คำโปรย|เป้าหมาย):\s*(.+)$/);
  if (fm) { finalMeta[fm[1] === 'คำโปรย' ? 'description' : 'goal'] = fm[2].trim(); continue; }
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
      const body2 = s.md.replace(/^>\s*ประโยคสำรอง[^:]*:\s*"(.+)"[ \t]*$/m, '> $1');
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

/* ---------- 3) บทปิดท้าย (จากเอกสาร v2 · ไม่เปลี่ยน) ---------- */
let final = null;
for (const p of parts) {
  const f = p.head.match(/^บทปิดท้าย · (.+)$/);
  if (f) { const r = parseStep(p, 'final'); final = { title: f[1].trim(), description: finalMeta.description || '', goal: finalMeta.goal || '', intro: r.intro, chapters: r.chapters, test: r.quiz }; }
}

/* ---------- 4) หลักสูตร 8 ขั้น 32 บท (เอกสาร v4) ---------- */
const SECTIONS = { 'เปิดบทเรียน': 'introduction', 'หลักการสำคัญ': 'keyConcepts', 'ตัวอย่างสถานการณ์': 'examples', 'ข้อควรระวัง': 'precautions', 'สรุปท้ายบท': 'summary', 'ทดสอบความเข้าใจ': 'quiz', 'บทถัดไป': 'nextText' };
const STEP_META = { 'คำอธิบาย': 'description', 'ระดับความเสี่ยง': 'risk', 'หมายเหตุตรวจสอบ': 'note', 'ความยาก': 'difficulty', 'เป้าหมายการเรียนรู้': 'goal', 'อ่านเพิ่ม': 'more', 'ลองจริงในแอป': 'tryIt' };
const LESSON_META = { 'คำอธิบาย': 'description', 'จุดประสงค์': 'learningObjectives', 'ความยาก': 'difficulty', 'ปก': 'cover' };
const DIFF = ['เริ่มต้น', 'ปานกลาง', 'ขั้นสูงขึ้น'];
const PH_OK = /\{(ชื่อ|รายได้|รายจ่าย|ผ่อน|เหลือ|ออม10|สำรอง3)\}/g;
const fallback = (md) => md.replace(/^>\s*ประโยคสำรอง[^:]*:\s*"(.+)"[ \t]*$/gm, '> $1');
function meta(lines, MAP2, where) {
  const o = {};
  for (const l of lines) {
    const m = l.match(/^- ([^:]+):\s*(.*)$/);
    if (!m) { if (l.trim()) fail(`${where}: บรรทัดข้อมูลอ่านไม่ได้ → ${l.slice(0, 60)}`); continue; }
    const k = MAP2[m[1].trim()]; if (!k) { fail(`${where}: ไม่รู้จักข้อมูล "${m[1]}"`); continue; }
    o[k] = m[2].trim();
  }
  return o;
}
function parseLessonQuiz(md, where) {
  const qs = []; let q = null;
  for (const l of md.split('\n').map((x) => x.trim()).filter(Boolean)) {
    let m;
    if ((m = l.match(/^\d+\.\s+(.+)$/))) { q = { q: m[1], options: [], answer: '', explain: '' }; qs.push(q); continue; }
    if (!q) { fail(`${where}: ข้อความก่อนข้อแรก → ${l.slice(0, 40)}`); continue; }
    if ((m = l.match(/^([กขคง])\)\s+(.+)$/))) { q.options.push([m[1], m[2]]); continue; }
    if ((m = l.match(/^เฉลย:\s*([กขคง])$/))) { q.answer = m[1]; continue; }
    if ((m = l.match(/^อธิบาย:\s*(.+)$/))) { q.explain = m[1]; continue; }
    fail(`${where}: อ่านบรรทัดแบบทดสอบไม่ได้ → ${l.slice(0, 50)}`);
  }
  qs.forEach((x, i) => {
    if (x.options.map(([k]) => k).join('') !== 'กขคง') fail(`${where} ข้อ ${i + 1}: ต้องมีตัวเลือก ก ข ค ง ครบ 4 ข้อ`);
    if (!x.answer || !x.options.some(([k]) => k === x.answer)) fail(`${where} ข้อ ${i + 1}: ไม่มีเฉลยหรือเฉลยไม่อยู่ในตัวเลือก`);
    if (!x.explain) fail(`${where} ข้อ ${i + 1}: ไม่มีคำอธิบาย`);
  });
  if (qs.length < 3 || qs.length > 5) fail(`${where}: แบบทดสอบต้องมี 3–5 ข้อ (เจอ ${qs.length})`);
  return qs;
}
const readMinutes = (chars) => Math.min(CR.read_min_max, Math.max(CR.read_min_min, Math.ceil(chars / CR.read_chars_per_min)));
const textLen = (s) => s.replace(/[*#>|`\-]/g, '').replace(/\s+/g, ' ').length;

const levels = [];
for (const blk of course.split(/^## /m).slice(1)) {
  const nl = blk.indexOf('\n'), head = blk.slice(0, nl).trim(), body = blk.slice(nl + 1);
  const hm = head.match(/^ขั้น (\d+) · (.+)$/); if (!hm) { fail(`${COURSE}: ส่วน "## ${head}" ไม่รู้จัก`); continue; }
  const n = +hm[1], where = `ขั้น ${n}`, chunks = body.split(/^### /m);
  const sm = meta(chunks.shift().trim().split('\n'), STEP_META, where);
  for (const k of ['description', 'risk', 'difficulty', 'goal', 'tryIt']) if (!sm[k]) fail(`${where}: ไม่มี ${k}`);
  if (sm.difficulty && !DIFF.includes(sm.difficulty)) fail(`${where}: ความยาก "${sm.difficulty}" ไม่อยู่ใน ${DIFF.join('/')}`);
  const more = (sm.more || '').split('·').map((x) => x.trim()).filter(Boolean);
  for (const f of more) if (!/^\d{2}$/.test(f) || !fs.readdirSync(path.join(root, 'knowledge')).some((x) => x.startsWith(f + '-'))) fail(`${where}: อ่านเพิ่ม ${f} ไม่มีไฟล์ใน knowledge/`);
  const lessons = chunks.map((c) => {
    const i = c.indexOf('\n'), lh = c.slice(0, i).trim().match(/^บทที่ (\d+) · (.+)$/), rest = c.slice(i + 1);
    if (!lh) { fail(`${where}: หัวบทอ่านไม่ได้ → ${c.slice(0, 40)}`); return null; }
    const ln = +lh[1], lw = `ขั้น ${n} บทที่ ${ln}`, secs = rest.split(/^#### /m);
    const lm = meta(secs.shift().trim().split('\n'), LESSON_META, lw);
    for (const k of Object.values(LESSON_META)) if (!lm[k]) fail(`${lw}: ไม่มี ${k}`);
    if (lm.difficulty && !DIFF.includes(lm.difficulty)) fail(`${lw}: ความยาก "${lm.difficulty}" ไม่ถูกต้อง`);
    const cv = (lm.cover || '').split('|').map((x) => x.trim());
    if (cv.length !== 4 || cv.some((x) => !x)) fail(`${lw}: ปกต้องมี 4 ส่วน (บรรทัด 1 | บรรทัด 2 | คำโปรย | ไอคอน)`);
    const objectives = (lm.learningObjectives || '').split('|').map((x) => x.trim()).filter(Boolean);
    if (objectives.length < 1) fail(`${lw}: ไม่มีจุดประสงค์`);
    const L = { id: `s${n}-l${ln}`, stepId: `s${n}`, stepNumber: n, lessonNumber: ln, n: ln, title: lh[2].trim(), description: lm.description || '', learningObjectives: objectives,
      difficulty: lm.difficulty || '', cover: { l1: cv[0], l2: cv[1], sub: cv[2], icon: cv[3] } };
    const seen = [];
    for (const s of secs) {
      const j = s.indexOf('\n'), name = s.slice(0, j).trim(), md = s.slice(j + 1).trim(), key = SECTIONS[name];
      if (!key) { fail(`${lw}: ไม่รู้จักหัวข้อ "#### ${name}"`); continue; }
      if (seen.includes(key)) fail(`${lw}: หัวข้อ "${name}" ซ้ำ`); seen.push(key);
      if (!md) fail(`${lw}: หัวข้อ "${name}" ว่าง`);
      if (key === 'summary') { const items = md.split('\n').filter((l) => /^\d+\.\s/.test(l)).map((l) => l.replace(/^\d+\.\s+/, '').trim()); if (items.length < 3 || items.length > 5) fail(`${lw}: สรุปท้ายบทต้องมี 3–5 ข้อ (เจอ ${items.length})`); L.summary = items; }
      else if (key === 'quiz') L.quiz = parseLessonQuiz(md, `${lw} แบบทดสอบ`);
      else L[key] = fallback(md);
    }
    for (const [name, key] of Object.entries(SECTIONS)) if (!seen.includes(key)) fail(`${lw}: ไม่มีหัวข้อ "${name}"`);
    if (L.precautions && !/^\*\*สิ่งที่ควรจำ:\*\*/.test(L.precautions)) fail(`${lw}: ข้อควรระวังต้องเริ่มด้วย **สิ่งที่ควรจำ:** จากต้นฉบับ`);
    const all = [L.title, L.description, ...objectives, L.introduction, L.keyConcepts, L.examples, L.precautions, ...(L.summary || []), L.nextText].join('\n');
    for (const m of all.matchAll(/\{[^}]*\}/g)) if (!m[0].match(PH_OK)) fail(`${lw}: ตัวแทน ${m[0]} ไม่รู้จัก`);
    L.estimatedReadingTime = readMinutes(textLen([L.introduction, L.keyConcepts, L.examples, L.precautions, ...(L.summary || [])].join(' ')));
    return L;
  }).filter(Boolean);
  lessons.forEach((L, i) => { if (L.n !== i + 1) fail(`${where}: เลขบทไม่ต่อเนื่อง (${L.n})`); });
  levels.push({ n, id: `s${n}`, title: hm[2].trim(), description: sm.description || '', risk: sm.risk || '', note: sm.note || '', difficulty: sm.difficulty || '', goal: sm.goal || '', more, tryIt: sm.tryIt || '', chapters: lessons });
}
// บทถัดไป: ลิงก์ไปบทต่อไปทั้งหลักสูตร · บทสุดท้าย → บทปิดท้าย
const flat = levels.flatMap((L) => L.chapters);
flat.forEach((L, i) => { const nx = flat[i + 1]; L.nextLesson = nx ? { id: nx.id, stepNumber: nx.stepNumber, lessonNumber: nx.lessonNumber, title: nx.title } : { id: 'final', stepNumber: 'final', lessonNumber: 1, title: final ? final.title : '' }; });
for (const ch of final ? final.chapters : []) ch.estimatedReadingTime = readMinutes(textLen(ch.md));

/* ---------- 5) ตรวจโครงสร้าง ---------- */
const PER_STEP = [7, 4, 4, 4, 4, 4, 3, 2]; // ตามหลักสูตรต้นฉบับ (รวม 32 บท)
if (levels.length !== 8 || levels.some((L, i) => L.n !== i + 1)) fail(`ต้องมีขั้น 1–8 ครบ (เจอ ${levels.map((L) => L.n).join(',')})`);
levels.forEach((L, i) => { if (L.chapters.length !== PER_STEP[i]) fail(`ขั้น ${L.n}: ต้องมี ${PER_STEP[i]} บท (เจอ ${L.chapters.length})`); });
if (flat.length !== PER_STEP.reduce((a, b) => a + b, 0)) fail(`จำนวนบทรวม ${flat.length} ไม่ใช่ 32`);
if (!final) fail('ไม่เจอบทปิดท้าย');
else { if (final.test.length !== 5) fail(`บทปิดท้าย: แบบทดสอบต้องมี 5 ข้อ (เจอ ${final.test.length})`); if (final.chapters.length !== 4) fail('บทปิดท้ายต้องมี 4 บท'); }

if (errors.length) { console.error('❌ สร้าง classroom.js ไม่ได้:\n - ' + errors.join('\n - ')); process.exit(1); }

/* ---------- 6) เขียนไฟล์ ---------- */
const head = `/* CashFaroh Learning · หลักสูตร 8 ขั้น 32 บท (เรียงตามระดับความเสี่ยงกองทุนรวม) + บทปิดท้าย 4 บท
 * ⚠️ ไฟล์นี้สร้างอัตโนมัติ ห้ามแก้ด้วยมือ · แก้เนื้อหาหลักสูตรที่ ${COURSE} · บทปิดท้ายที่ ${SRC} และ ${MAP}
 *    แล้วรัน: node scripts/build-classroom.mjs
 * แต่ละบท: id stepId stepNumber lessonNumber title description learningObjectives introduction keyConcepts examples precautions summary quiz nextLesson estimatedReadingTime difficulty
 * ตัวแทน {ชื่อ} {รายได้} {รายจ่าย} {ผ่อน} {เหลือ} {ออม10} {สำรอง3} แทนค่าในแอป (app.js → roomFill · ตัวเลขจาก engine.js)
 * ตัวเลขในตัวอย่างมาจากเอกสารหลักสูตรต้นฉบับ · ส่วนที่ระบุ "ตัวอย่างจำลอง" เป็นสถานการณ์สมมติ ไม่ใช่ผลตอบแทนจริง */
`;
const data = { title: 'ห้องเรียนของฉัน', source: 'เอกสารหลักสูตร "เนื้อหาในหน้าลงทุนในแต่ละขั้น" (ทีม CashFaroh) · ระดับความเสี่ยงกองทุนรวม 1–8 ตามเกณฑ์ ก.ล.ต.', total: flat.length, levels, final };
const out = head + 'window.CF_ROOM = ' + JSON.stringify(data, null, 1) + ';\n';
if (process.argv.includes('--check')) {
  const now = fs.readFileSync(path.join(root, OUT), 'utf8');
  console.log(now === out ? '✓ classroom.js ตรงกับเอกสาร' : '✕ classroom.js ไม่ตรงกับเอกสาร → รัน node scripts/build-classroom.mjs');
  process.exit(now === out ? 0 : 1);
}
fs.writeFileSync(path.join(root, OUT), out);
const rt = flat.map((L) => L.estimatedReadingTime);
console.log(`✓ เขียน ${OUT}: ${levels.length} ขั้น · ${flat.length} บท (${levels.map((L) => L.chapters.length).join('/')}) · แบบทดสอบ ${flat.reduce((a, L) => a + L.quiz.length, 0)} ข้อ · เวลาอ่าน ${Math.min(...rt)}–${Math.max(...rt)} นาที · บทปิดท้าย ${final.chapters.length} บท + แบบทดสอบ ${final.test.length} ข้อ`);
