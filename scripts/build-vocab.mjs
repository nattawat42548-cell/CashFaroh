// สร้าง app/js/vocab.js (Flashcard คำศัพท์การเงิน 100 คำ 12 หมวด) จาก docs/VOCAB_100.md
// ต้นฉบับ: เอกสาร "คำศัพท์_CashFaroh.pdf" (CashFaroh — Financial Literacy Dictionary) · ถอดข้อความตามต้นฉบับ ไม่แต่งเพิ่ม
// วิธีใช้: node scripts/build-vocab.mjs        (ตรวจอย่างเดียว ไม่เขียนไฟล์: --check)
// กติกา (ตรวจทุกครั้ง ถ้าไม่ผ่านจะไม่เขียนไฟล์):
//  - จำนวนคำรวม = config.flashcard.total · จำนวนคำแต่ละหมวด = config.flashcard.cat_counts (ตามลำดับหมวด 1–12)
//  - เลขข้อเรียง 1..total ไม่ข้าม · ชื่อคำศัพท์ภาษาอังกฤษไม่ซ้ำ · ทุกคำมีความหมายภาษาไทย คำอธิบาย และตัวอย่าง
//  - หัวหมวดใน .md บอกจำนวนคำต้องตรงกับจำนวนคำที่อยู่ใต้หมวดจริง
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = 'docs/VOCAB_100.md', OUT = 'app/js/vocab.js';
const md = fs.readFileSync(path.join(root, SRC), 'utf8').replace(/\r/g, '');
const cfgWin = {}; vm.runInNewContext(fs.readFileSync(path.join(root, 'app/js/config.js'), 'utf8'), cfgWin);
const FC = cfgWin.CF_CONFIG.flashcard;
const errors = [], fail = (m) => errors.push(m);

const cats = [], terms = [];
let cat = null, term = null, mode = null;
for (const raw of md.split('\n')) {
  const l = raw.trim();
  if (!l || l.startsWith('>') || l.startsWith('# ')) continue;
  let m = l.match(/^## (\d+)\. (.+) \((\d+) คำ\)$/);
  if (m) { cat = { n: +m[1], id: `c${m[1]}`, name: m[2].trim(), declared: +m[3], intro: '' }; cats.push(cat); term = null; mode = 'intro'; continue; }
  m = l.match(/^### (\d+)\. (.+?) \((.+)\)$/);
  if (m) {
    if (!cat) { fail(`คำที่ ${m[1]} อยู่นอกหมวด`); continue; }
    const th0 = m[3].trim(), full = th0.match(/^([A-Za-z][^:]*?): (.+)$/); // "Net Asset Value: มูลค่าทรัพย์สินสุทธิ" → ชื่อเต็ม + ความหมายไทย
    term = { id: `v${String(m[1]).padStart(3, '0')}`, n: +m[1], en: m[2].trim(), full: full ? full[1].trim() : '', th: full ? full[2].trim() : th0, cat: cat.n, desc: '', items: [] };
    terms.push(term); mode = 'desc'; continue;
  }
  m = l.match(/^- (.+)$/);
  if (m && term) {
    const kv = m[1].match(/^([^:]{1,40}): (.+)$/);
    term.items.push(kv ? { k: kv[1].trim(), t: kv[2].trim() } : { k: '', t: m[1].trim() }); mode = 'item'; continue;
  }
  if (mode === 'intro') cat.intro += (cat.intro ? ' ' : '') + l;
  else if (mode === 'desc') term.desc += (term.desc ? ' ' : '') + l;
  else fail(`ข้อความไม่อยู่ในรูปแบบ: ${l.slice(0, 60)}`);
}

/* ---------- ตรวจ ---------- */
if (!FC) fail('config.flashcard ไม่มี');
else {
  if (terms.length !== FC.total) fail(`จำนวนคำ ${terms.length} ≠ config.flashcard.total ${FC.total}`);
  if (cats.length !== FC.cat_counts.length) fail(`จำนวนหมวด ${cats.length} ≠ ${FC.cat_counts.length}`);
  if (FC.cat_counts.reduce((a, b) => a + b, 0) !== FC.total) fail('ผลรวม cat_counts ≠ total');
  cats.forEach((c, i) => {
    const k = terms.filter((t) => t.cat === c.n).length;
    if (c.n !== i + 1) fail(`หมวดลำดับ ${i + 1} มีเลข ${c.n}`);
    if (k !== c.declared) fail(`หมวด ${c.n}: หัวข้อบอก ${c.declared} คำ แต่มี ${k} คำ`);
    if (k !== FC.cat_counts[i]) fail(`หมวด ${c.n}: มี ${k} คำ ≠ config ${FC.cat_counts[i]}`);
    if (!c.intro) fail(`หมวด ${c.n}: ไม่มีคำอธิบายหมวด`);
  });
}
terms.forEach((t, i) => {
  if (t.n !== i + 1) fail(`ลำดับคำผิด: ตำแหน่ง ${i + 1} เป็นข้อ ${t.n}`);
  if (!t.th || !t.desc) fail(`${t.n} ${t.en}: ไม่มีความหมายไทยหรือคำอธิบาย`);
  if (!t.items.some((x) => x.k === 'ตัวอย่าง')) fail(`${t.n} ${t.en}: ไม่มีตัวอย่าง`);
});
const seen = new Map();
for (const t of terms) { const k = t.en.toLowerCase().replace(/\s+/g, ' '); if (seen.has(k)) fail(`คำซ้ำ: ${t.en} (ข้อ ${seen.get(k)} และ ${t.n})`); seen.set(k, t.n); }
if (errors.length) { console.error('❌ สร้าง vocab.js ไม่ได้:\n - ' + errors.join('\n - ')); process.exit(1); }

/* ---------- เขียนไฟล์ ---------- */
const head = `/* Flashcard คำศัพท์การเงินและการลงทุน ${terms.length} คำ ${cats.length} หมวด
 * ⚠️ ไฟล์นี้สร้างอัตโนมัติ ห้ามแก้ด้วยมือ · แก้ที่ ${SRC} แล้วรัน: node scripts/build-vocab.mjs
 * คำศัพท์: id n en full th cat desc items[{k,t}] (k = สูตร / ตัวอย่าง / ข้อควรรู้ / หัวข้อย่อย) · ข้อความตามต้นฉบับ ตัวเลขในตัวอย่างเป็นตัวอย่างประกอบ ไม่ใช่ข้อมูลตลาดจริง */
`;
const data = { title: 'Flashcard คำศัพท์การเงิน', source: 'CashFaroh — Financial Literacy Dictionary (คลังคำศัพท์การเงินและการลงทุน 100 คำ สำหรับมือใหม่)', total: terms.length,
  cats: cats.map(({ declared, ...c }) => ({ ...c, count: declared })), terms };
const out = head + 'window.CF_VOCAB = ' + JSON.stringify(data, null, 1) + ';\n';
if (process.argv.includes('--check')) {
  const now = fs.existsSync(path.join(root, OUT)) ? fs.readFileSync(path.join(root, OUT), 'utf8') : '';
  console.log(now === out ? '✓ vocab.js ตรงกับเอกสาร' : '✕ vocab.js ไม่ตรงกับเอกสาร → รัน node scripts/build-vocab.mjs');
  process.exit(now === out ? 0 : 1);
}
fs.writeFileSync(path.join(root, OUT), out);
console.log(`✓ เขียน ${OUT}: ${terms.length} คำ · ${cats.length} หมวด (${cats.map((c) => terms.filter((t) => t.cat === c.n).length).join('/')})`);
