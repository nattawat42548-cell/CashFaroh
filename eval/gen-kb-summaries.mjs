// สร้าง D.kbSummaries ใน app/js/data.js จาก knowledge/*.md (ชื่อเรื่อง + "สรุปสั้น" ตามตัวอักษร + แหล่งจาก frontmatter)
// ใช้ฟังก์ชันเดียวกับเซิร์ฟเวอร์ (parseKbDoc / summaryOf / hideFileRefs) · รันเมื่อแก้ไฟล์ความรู้: node eval/gen-kb-summaries.mjs
// eval K33 ตรวจว่าข้อความในแอปยังตรงกับไฟล์ความรู้ · รวมเลขไฟล์ "อ่านเพิ่ม" ใน app/js/classroom.js (K42)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await import(path.join(root, 'app/js/config.js'));
const W = (await import(path.join(root, 'server/worker.js'))).default._test;
const kdir = path.join(root, 'knowledge');
const raw = fs.readdirSync(kdir).filter((f) => f.endsWith('.md')).sort().map((f) => ({ file: f, text: fs.readFileSync(path.join(kdir, f), 'utf8') }));
const docs = W.kbIndex(raw).docs;
const dataPath = path.join(root, 'app/js/data.js'); let src = fs.readFileSync(dataPath, 'utf8');
const roomSrc = fs.readFileSync(path.join(root, 'app/js/classroom.js'), 'utf8');
const roomNums = [...roomSrc.matchAll(/"more": \[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/"(\d{2})"/g)].map((x) => x[1]));
const nums = [...new Set([...[...src.matchAll(/kb: \[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/'(\d{2})'/g)].map((x) => x[1])), ...roomNums])].sort();
const out = {};
for (const n of nums) {
  const d = docs.find((x) => x.file.startsWith(n + '-')); if (!d) throw new Error('ไม่พบไฟล์ความรู้ ' + n);
  out[n] = { file: d.file, title: d.title, summary: W.hideFileRefs(W.summaryOf(d.body)).trim(), sources: d.sources.filter((s) => s.url).map((s) => ({ name: s.name, url: s.url })) };
}
const block = `/* KB_SUMMARIES:BEGIN (สร้างอัตโนมัติ ห้ามแก้มือ · node eval/gen-kb-summaries.mjs) */\n  const kbSummaries = ${JSON.stringify(out, null, 1).replace(/\n/g, '\n  ')};\n  /* KB_SUMMARIES:END */`;
src = src.replace(/\/\* KB_SUMMARIES:BEGIN[\s\S]*?KB_SUMMARIES:END \*\//, block);
fs.writeFileSync(dataPath, src); console.log('kbSummaries:', Object.keys(out).join(' '));
