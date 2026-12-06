// สร้างบทพากย์ docs/VOICE_SCRIPT.md จากอนิเมชั่นอธิบาย (D.explainers) ด้วยตัวแปลงเดียวกับเสียงบรรยายในแอป (app/js/speech.js)
// ใช้เมื่อทีมจะอัดเสียงคนจริงหรือใช้เครื่องมือ Text-to-Speech ภายนอก (เช่น CapCut) แล้ววางไฟล์ที่ app/media/voice/<หมวด>-<ขั้น>.mp3
// รันเมื่อแก้เนื้อหาอนิเมชั่น: node eval/gen-voice-script.mjs · eval K37 ตรวจว่าไฟล์นี้ตรงกับเนื้อหาปัจจุบัน
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
for (const f of ['config.js', 'engine.js', 'data.js', 'speech.js']) await import(path.join(root, 'app/js', f));
export function voiceScript(D, SP) {
  const lines = ['# บทพากย์อนิเมชั่นอธิบาย (หน้าลงทุน)', '',
    '> สร้างอัตโนมัติจากเนื้อหาในแอป ห้ามแก้มือ · รันใหม่: `node eval/gen-voice-script.mjs`', '>',
    '> อ่านตามบทนี้ทีละขั้น แล้วบันทึกเป็นไฟล์ตามชื่อที่ระบุ วางใน `app/media/voice/` · ขั้นไหนมีไฟล์ แอปจะเล่นเสียงนั้นแทนเสียงอ่านของเครื่อง',
    '> บทเขียนคำอ่านของคำย่อ/ภาษาอังกฤษไว้แล้ว (เช่น NAV → แนฟ) วางลงเครื่องมือ Text-to-Speech ได้เลย · เว้นจังหวะหยุดสั้น ๆ ระหว่างบรรทัด', ''];
  for (const t of D.investTopics) {
    const X = D.explainers[t.key]; if (!X) continue;
    lines.push(`## ${t.title} (${t.key})`, '');
    X.steps.forEach((s, i) => {
      lines.push(`### ขั้น ${i + 1}/${X.steps.length}: ${s.t}`, `ไฟล์: \`app/media/voice/${t.key}-${i + 1}.mp3\``, '');
      SP.chunks(s).forEach((c) => lines.push(`- ${c}`));
      lines.push('');
    });
  }
  return lines.join('\n');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const out = voiceScript(globalThis.CF_DATA, globalThis.CF_SPEECH);
  fs.writeFileSync(path.join(root, 'docs/VOICE_SCRIPT.md'), out + '\n');
  console.log('docs/VOICE_SCRIPT.md:', out.split('\n').filter((l) => l.startsWith('### ')).length, 'ขั้น');
}
