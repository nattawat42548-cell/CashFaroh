/* เสียงบรรยายอนิเมชั่นอธิบาย: แปลงข้อความบนจอเป็นข้อความที่อ่านออกเสียงได้ชัด
 * - ใช้ข้อความเดียวกับบนจอ (หัวข้อ + คำอธิบาย + รายการในภาพ) ไม่เพิ่มเนื้อหาใหม่
 * - คำย่อ/ภาษาอังกฤษ → คำอ่าน (D.sayWords) · สัญลักษณ์ → คำ · ตัดรายการที่ซ้ำกับคำอธิบาย
 * - แบ่งเป็นประโยคสั้น อ่านทีละประโยค (Chrome ตัดเสียงเมื่อข้อความยาว และฟังง่ายกว่า)
 * ใช้ทั้งในแอป (app.js) และตัวสร้างบทพากย์ให้ทีม (eval/gen-voice-script.mjs) */
(function () {
  const D = window.CF_DATA, C = window.CF_CONFIG;
  const NB = ' '; // ช่องว่างที่ห้ามตัดประโยคตรงนี้
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
  const norm = (x) => x.replace(/\s+/g, '');
  /** ข้อความทั้งขั้น (ยังไม่แบ่ง) */
  function text(s) {
    const v = s.viz, parts = [s.t, s.d], seen = norm(s.d || '');
    const fresh = (x) => !seen.includes(norm(x)); // รายการที่ซ้ำกับคำอธิบายไม่ต้องอ่านซ้ำ
    if (v && (v.k === 'check' || v.k === 'steps')) parts.push(...(v.h ? [v.h] : []), ...v.items.filter(fresh));
    if (v && v.k === 'split') [v.a, v.b].forEach((x) => parts.push(...[x.h, x.s, ...x.items].filter(fresh)));
    let t = parts.filter(Boolean).join(' . ');
    for (const [w, say] of D.sayWords) {
      t = t.replace(new RegExp((/^[A-Za-z]/.test(w) ? '(?<![A-Za-z])' : '') + esc(w) + (/[A-Za-z]$/.test(w) ? '(?![A-Za-z])' : ''), 'g'), ' ' + say.replace(/ /g, NB) + ' ');
    }
    return t
      .replace(/\p{Extended_Pictographic}|️/gu, ' ')
      .replace(/(\d)\s*[–-]\s*(\d)/g, '$1 ถึง $2')
      .replace(/\s=\s(?=\d)/g, ' เท่ากับ ').replace(/\s=\s/g, ' คือ ').replace(/\s\+\s/g, ' บวก ').replace(/\s\/\s/g, ' หรือ ')
      .replace(/\s*·\s*/g, ' . ').replace(/÷/g, ' หาร ').replace(/→/g, ' . ').replace(/ฯ/g, '')
      .replace(/(\d)\s*%/g, '$1' + NB + 'เปอร์เซ็นต์').replace(/\/(ปี|เดือน)/g, 'ต่อ$1').replace(/[…"“”():]/g, ' ')
      .replace(/(\d)\s+(?=บาท|ปี|เท่า|หุ้น|กลุ่ม|ขั้น|งบ|ชั้น|เดือน)/g, '$1' + NB) // ตัวเลขกับหน่วยไม่แยกกัน
      .replace(/[ \t]+/g, ' ').trim();
  }
  /** แบ่งเป็นประโยคสั้น อ่านทีละประโยค · ประโยคยาวเกิน C.explain.voice_chunk_chars ตัดที่ช่องว่าง (ไม่ตัดกลางคำอ่าน/ตัวเลขกับหน่วย) */
  function chunks(s) {
    const max = C.explain.voice_chunk_chars, out = [];
    for (let piece of text(s).split(/\s[.,]\s/).map((x) => x.trim()).filter(Boolean)) {
      while (piece.length > max) { const cut = piece.lastIndexOf(' ', max); const at = cut > max / 2 ? cut : max; out.push(piece.slice(0, at).trim()); piece = piece.slice(at).trim(); }
      if (piece) out.push(piece);
    }
    return out.map((x) => x.replace(/ /g, ' '));
  }
  window.CF_SPEECH = { text, chunks };
})();
