/* เนียวโร (แมวฟาโรห์) พาทัวร์ปุ่มในหน้าหลัก · ข้อความอธิบายปุ่มเท่านั้น ไม่มีตัวเลขหรือสูตร · ไม่เรียก AI
 * ใช้: CF_GUIDE.start({ onEnd }) · เปิดเองครั้งแรกหลังเริ่มใช้แอป · ดูซ้ำได้ที่ ⚙️ ตั้งค่า */
(function () {
  const F = '#E8C38A', F2 = '#D9B07A', BELLY = '#F6E2BD';
  const paw = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="10" fill="${F}"/><path d="M${x - 5} ${y + 4} v4 M${x} ${y + 5} v4 M${x + 5} ${y + 4} v4" stroke="#B58950" stroke-width="1.6" stroke-linecap="round"/>`;
  const leg = (d) => `<path d="${d}" stroke="${F}" stroke-width="16" fill="none" stroke-linecap="round"/>`;
  const eyesOpen = [92, 128].map((x, i) => `<g transform="translate(${x},112)"><ellipse rx="9" ry="10" fill="#3FBF7F"/><ellipse rx="3" ry="8" fill="#123"/><circle cx="3" cy="-4" r="2.4" fill="#fff"/><path d="M${i ? 9 : -9} 0 q${i ? 8 : -8} 0 ${i ? 13 : -13} -4" stroke="#2B1606" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`).join('');
  const eyesHappy = '<path d="M83 114 q9 -11 18 0 M119 114 q9 -11 18 0" stroke="#2B1606" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
  const sit = paw(86, 238) + paw(134, 238), lLeg = leg('M74 196 Q70 218 84 232');
  const POSES = {
    sit: { paws: sit + lLeg, r: leg('M146 196 Q150 218 136 232'), eyes: eyesOpen, open: false, front: false },
    wave: { paws: sit + lLeg, r: leg('M148 190 Q180 180 182 148') + paw(182, 142) + '<path d="M198 130 q8 6 6 16 M166 126 q-6 -6 -4 -14" stroke="#F2A91A" stroke-width="3" fill="none" stroke-linecap="round"/>', eyes: eyesOpen, open: true, front: true },
    point: { paws: sit + lLeg, r: leg('M148 192 Q182 204 194 228') + paw(196, 234) + '<path d="M200 244 l5 12" stroke="#E8C38A" stroke-width="6" stroke-linecap="round"/>', eyes: eyesOpen, open: false, front: false },
    happy: { paws: sit, r: leg('M74 192 Q42 176 40 144') + paw(40, 138) + leg('M146 192 Q178 176 180 144') + paw(180, 138) + '<path d="M22 112 l5 -10 l5 10 l-5 10z M194 104 l4 -8 l4 8 l-4 8z M110 18 l4 -7 l4 7 l-4 7z" fill="#FFC94A"/>', eyes: eyesHappy, open: true, front: true },
  };
  /** รูปเนียวโร (SVG) · pose: sit | wave | point | happy */
  function cat(pose, size, id) {
    const P = POSES[pose] || POSES.sit, cid = 'nyr-' + id;
    const stripes = `<g clip-path="url(#${cid})"><rect x="30" y="28" width="160" height="130" fill="#F2A91A"/>${Array.from({ length: 8 }, (_, i) => `<rect x="30" y="${36 + i * 16.25}" width="160" height="7.4" fill="#22408F"/>`).join('')}</g>`;
    return `<svg class="nyr" viewBox="0 0 220 260" width="${size}" height="${Math.round(size * 260 / 220)}" aria-hidden="true" style="overflow:visible">
 <defs><clipPath id="${cid}"><path d="M40 150 L52 78 Q62 34 110 32 Q158 34 168 78 L180 150 L150 140 L146 96 L74 96 L70 140Z"/></clipPath></defs>
 <path d="M150 238 Q206 244 196 188 Q190 168 204 158" stroke="${F2}" stroke-width="13" fill="none" stroke-linecap="round"/>
 <path d="M199 174 Q192 168 204 158" stroke="#2B1606" stroke-width="13" fill="none" stroke-linecap="round" opacity=".85"/>
 <path d="M66 170 Q110 150 154 170 Q170 212 158 244 L62 244 Q50 212 66 170Z" fill="${F}"/>
 <ellipse cx="110" cy="216" rx="26" ry="24" fill="${BELLY}"/>
 <path d="M90 150 h40 v22 q-20 8 -40 0z" fill="${F2}"/>
 <path d="M70 166 Q110 202 150 166" fill="none" stroke="#F2A91A" stroke-width="9"/><path d="M76 172 Q110 206 144 172" fill="none" stroke="#22408F" stroke-width="5"/><path d="M82 179 Q110 208 138 179" fill="none" stroke="#12A374" stroke-width="4"/>
 <circle cx="110" cy="200" r="9" fill="#FFC94A" stroke="#D98E04" stroke-width="2.5"/><path d="M104 200 q6 -6 12 0 q-6 6 -12 0z" fill="#22408F"/><circle cx="110" cy="200" r="2" fill="#fff"/>
 ${P.paws}${P.front ? '' : P.r}
 <g transform="translate(0,16)">
 <path d="M62 86 L56 30 L94 62Z" fill="${F}"/><path d="M66 74 L62 44 L84 62Z" fill="#F3A48A"/>
 <path d="M158 86 L164 30 L126 62Z" fill="${F}"/><path d="M154 74 L158 44 L136 62Z" fill="#F3A48A"/>
 ${stripes}
 <ellipse cx="110" cy="110" rx="42" ry="38" fill="${F}"/>
 <path d="M70 84 Q110 66 150 84 L148 92 Q110 78 72 92Z" fill="#FFC94A"/>
 <path d="M110 58 q9 7 0 20 q-9 -13 0 -20z" fill="#12A374"/>
 <path d="M96 96 l-4 -8 M110 94 v-9 M124 96 l4 -8" stroke="#B58950" stroke-width="2.4" stroke-linecap="round"/>
 ${P.eyes}
 <ellipse cx="82" cy="126" rx="6" ry="3.5" fill="#F08A6B" opacity=".45"/><ellipse cx="138" cy="126" rx="6" ry="3.5" fill="#F08A6B" opacity=".45"/>
 <path d="M105 126 h10 l-5 6z" fill="#E07A6B"/>
 ${P.open ? '<path d="M101 133 q9 12 18 0 q-9 4 -18 0z" fill="#B5412A" stroke="#7A3A12" stroke-width="2" stroke-linejoin="round"/>' : '<path d="M110 132 q-5 7 -11 3 M110 132 q5 7 11 3" stroke="#7A3A12" stroke-width="2.2" fill="none" stroke-linecap="round"/>'}
 <path d="M76 124 h-18 M77 130 l-17 4 M144 124 h18 M143 130 l17 4" stroke="#8A6A40" stroke-width="1.6" stroke-linecap="round"/>
 </g>
 ${P.front ? P.r : ''}
</svg>`;
  }

  const NAME = 'เนียวโร';
  // [ตัวเลือกปุ่มในหน้าหลัก | null = กลางจอ, ท่า, หัวข้อ, ปุ่มนี้คืออะไร, ใช้เมื่อไร, ข้อความปุ่มถัดไป]
  const STEPS = [
    [null, 'wave', 'สวัสดีเมี้ยว~ 👋', `เราชื่อ <b>${NAME}</b> แมวประจำ CashFaroh จะพาดูทุกปุ่มในหน้าหลักทีละปุ่ม`, `กด "ข้าม" ได้ทุกเมื่อ · ดูซ้ำได้ที่ ⚙️ ตั้งค่า → "ให้${NAME}พาทัวร์"`, 'เริ่มเลย →'],
    ['.hero-top [data-go="settings"]', 'point', 'ปุ่ม ⚙️ "ตั้งค่า"', 'ตั้งชื่อเล่น เชื่อมต่อ AI ออนไลน์ จัดการข้อมูลส่วนตัว (PDPA) และดูบันทึกการทำงานของ AI', '👉 ใช้เมื่อ: อยากลบ/ส่งออกข้อมูล หรือดูทัวร์นี้ซ้ำ', 'ถัดไป →'],
    ['.pill-go[data-go="levels"]', 'point', 'ป้าย "ระดับของคุณ"', 'บอกว่าตอนนี้คุณอยู่ระดับไหนจาก 3 ระดับ แตะเพื่อดูว่าแต่ละระดับหมายถึงอะไร', '👉 ใช้เมื่อ: อยากรู้ว่าต้องทำอะไรถึงจะขึ้นระดับถัดไป', 'ถัดไป →'],
    ['.ig[data-go="assess"]', 'point', 'ปุ่ม "ประเมินใหม่"', 'ทำแบบประเมิน 9 ข้อใหม่ เพื่ออัปเดตคะแนนความพร้อมให้ตรงกับตอนนี้', '👉 ใช้เมื่อ: รายได้ รายจ่าย หรือหนี้เปลี่ยน', 'ถัดไป →'],
    ['.ig[data-go="mylevel"]', 'point', 'ปุ่ม "สิ่งที่ควรทำต่อ"', 'แผน 3 ข้อที่เหมาะกับระดับของคุณ แต่ละข้อกดไปอ่านบทเรียนที่เกี่ยวข้องได้ทันที', '👉 ใช้เมื่อ: ไม่รู้ว่าวันนี้ควรเริ่มทำอะไร', 'ถัดไป →'],
    ['.ig[data-go="discover"]', 'point', 'ปุ่ม "บทเรียน"', 'ทางลัดไปห้องเรียน เรียนต่อจากบทล่าสุด และทำแบบทดสอบท้ายบท', '👉 ใช้เมื่อ: อยากเรียนต่อจากที่ค้างไว้', 'ถัดไป →'],
    ['.ig[data-go="ready"]', 'point', 'ปุ่ม "เปิดบัญชี"', 'ดูขั้นตอนก่อนลงทุนจริง ปุ่มเปิดบัญชีกับบริษัทหลักทรัพย์จะขึ้นเมื่อคุณถึงระดับพร้อมลงทุน', '👉 เปิดหรือไม่เปิดก็ได้ ตามความสมัครใจ', 'ถัดไป →'],
    ['nav.nav [data-go="home"]', 'point', 'ปุ่ม "หน้าหลัก"', 'กลับมาหน้านี้ ดูคะแนนความพร้อมและทางลัดทั้งหมด', '👉 ใช้เมื่อ: หลงทาง กดปุ่มนี้กลับมาเริ่มต้นได้เสมอ', 'ถัดไป →'],
    ['nav.nav [data-go="health"]', 'point', 'ปุ่ม "สุขภาพ"', 'ดูสุขภาพการเงิน: ผ่อนหนี้ต่อรายได้ เงินสำรอง เงินเหลือเก็บ และคะแนนความพร้อม พร้อมวิธีปรับปรุง', '👉 ใช้เมื่อ: อยากรู้ว่าควรเริ่มแก้เรื่องไหนก่อน', 'ถัดไป →'],
    ['nav.nav [data-go="coach"]', 'point', 'ปุ่ม "AI ฟาโรห์"', 'ถามเรื่องการเงินได้ ตอบจากฐานความรู้ที่ตรวจสอบได้ ตัวเลขทุกตัวคิดโดยสูตรของแอป ไม่ใช่ AI', '👉 ใช้เมื่อ: ไม่เข้าใจคำศัพท์หรืออยากให้อธิบายแผน', 'ถัดไป →'],
    ['nav.nav [data-go="discover"]', 'point', 'ปุ่ม "ห้องเรียน"', 'เรียนการลงทุน 8 ขั้น จากเสี่ยงต่ำไปเสี่ยงสูง มีแบบทดสอบ คำศัพท์ และเครื่องมือเทียบกองทุน', '👉 ใช้เมื่อ: อยากเข้าใจก่อนลงทุนจริง', 'ถัดไป →'],
    ['nav.nav [data-go="sim"]', 'point', 'ปุ่ม "จำลอง"', 'ลองดูว่าถ้าออมเพิ่ม รายได้ลด หรือตลาดตก เงินของคุณจะเป็นอย่างไรในอนาคต', '👉 ใช้เมื่อ: อยากเห็นผลก่อนตัดสินใจจริง', 'ถัดไป →'],
    [null, 'happy', 'ครบทุกปุ่มแล้วเมี้ยว! 🎉', `เริ่มจากกด <b>"สุขภาพ"</b> ดูว่าควรแก้เรื่องไหนก่อนนะ ลืมปุ่มไหน ให้${NAME}พาทัวร์ใหม่ได้ที่ ⚙️ ตั้งค่า`, 'สงสัยตรงไหน กดปุ่ม AI ฟาโรห์ ถามได้เลย', 'เริ่มใช้แอป ✓'],
  ].map(([sel, pose, title, txt, use, btn]) => ({ sel, pose, title, txt, use, btn }));

  let root = null, idx = 0, opts = {};
  const onKey = (e) => { if (e.key === 'Escape') end(); };
  const onResize = () => { if (root) show(idx); };

  function end() {
    if (!root) return;
    root.remove(); root = null;
    document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize);
    const cb = opts.onEnd; opts = {}; if (cb) cb();
  }

  function show(i) {
    idx = i; const s = STEPS[i], N = STEPS.length;
    // ปุ่มที่หาไม่เจอ (เช่น หน้าจอแบบอื่น) → ข้ามไปขั้นถัดไป
    let el = s.sel ? document.querySelector(s.sel) : null;
    if (s.sel && !el) return i < N - 1 ? show(i + 1) : end();
    if (el) { // เลื่อนให้ปุ่มอยู่ในจอทันที (ไม่ใช้เลื่อนแบบนุ่ม เพราะตำแหน่งไฮไลต์ต้องตรงปุ่ม)
      const sc = document.querySelector('.screen'), b0 = sc && sc.style.scrollBehavior; if (sc) sc.style.scrollBehavior = 'auto';
      el.scrollIntoView({ block: 'center', behavior: 'instant' }); if (sc) sc.style.scrollBehavior = b0;
      if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
    }
    const r = el && el.getBoundingClientRect(), vh = window.innerHeight;
    const below = r && r.top + r.height / 2 < vh * 0.55;
    root.innerHTML = `${r ? `<div class="gd-hole" style="left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px"></div>${below ? '' : '<div class="gd-arrow" aria-hidden="true">⬇</div>'}` : '<div class="gd-full"></div>'}
      <div class="gd-wrap${below ? ' below' : ''}" role="dialog" aria-modal="true" aria-labelledby="gd-t" aria-describedby="gd-d">
        <div class="gd-cat">${cat(s.pose, 92, i)}</div>
        <div class="gd-bub"><span class="nm">${NAME}</span><b class="t" id="gd-t">${s.title}</b><span id="gd-d">${s.txt}</span><span class="use">${s.use}</span>
          <div class="gd-row"><span class="gd-dots" aria-label="หน้า ${i + 1} จาก ${N}">${STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span>
            <span>${i < N - 1 ? '<button type="button" class="gd-skip" data-gd="skip">ข้าม</button>' : ''}<button type="button" class="gd-next" data-gd="next">${s.btn}</button></span></div></div></div>`;
    const wrap = root.querySelector('.gd-wrap'), h = wrap.offsetHeight;
    let top = !r ? (vh - h) / 2 : below ? r.bottom + 14 : r.top - h - 40;
    top = Math.max(8, Math.min(top, vh - h - 8));
    wrap.style.top = top + 'px';
    const ar = root.querySelector('.gd-arrow');
    if (ar) { ar.style.left = (r.left + r.width / 2 - 12) + 'px'; ar.style.top = (r.top - 38) + 'px'; }
    root.querySelector('.gd-next').focus({ preventScroll: true });
  }

  function start(o) {
    if (root) end();
    opts = o || {};
    root = document.createElement('div'); root.className = 'gd-root';
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-gd]'); if (!b) return;
      if (b.dataset.gd === 'skip' || idx >= STEPS.length - 1) end(); else show(idx + 1);
    });
    document.body.appendChild(root);
    document.addEventListener('keydown', onKey); window.addEventListener('resize', onResize);
    show(0);
  }

  window.CF_GUIDE = { start, end, cat, steps: STEPS, name: NAME, active: () => !!root };
})();
