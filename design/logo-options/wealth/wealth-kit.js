/* ชุดโลโก้ "ความมั่งคั่งของฟาโรห์" 8 แบบ */
window.WEALTH = (function () {
  let n = 0;
  const uid = () => 'w' + (n++);
  const defs = (id) => `<defs>
    <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF0B3"/><stop offset=".45" stop-color="#F5B323"/><stop offset="1" stop-color="#A65F0A"/></linearGradient>
    <linearGradient id="${id}gv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE29A"/><stop offset="1" stop-color="#C47A10"/></linearGradient>
    <linearGradient id="${id}m" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0FA372"/><stop offset="1" stop-color="#7CFFD6"/></linearGradient>
    <radialGradient id="${id}lap" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#3D5FC4"/><stop offset="1" stop-color="#0E1A4A"/></radialGradient>
    <radialGradient id="${id}dk" cx=".5" cy=".3" r=".85"><stop offset="0" stop-color="#3A2410"/><stop offset="1" stop-color="#120A03"/></radialGradient>
    <radialGradient id="${id}glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFE29A" stop-opacity=".9"/><stop offset="1" stop-color="#FFE29A" stop-opacity="0"/></radialGradient>
  </defs>`;
  const wrap = (s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${s}</svg>`;
  const ring = (id, bg) => `<circle cx="32" cy="32" r="30.5" fill="url(#${id}${bg})"/><circle cx="32" cy="32" r="29.3" fill="none" stroke="url(#${id}g)" stroke-width="2.2"/>`;
  const coinFace = (id, cx, cy, r, sym = true) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}g)" stroke="#8C4F08" stroke-width="${r * .09}"/>
    <circle cx="${cx}" cy="${cy}" r="${r * .74}" fill="none" stroke="#8C4F08" stroke-width="${r * .06}" opacity=".55"/>
    ${sym ? `<text x="${cx}" y="${cy + r * .38}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${r * 1.05}" fill="#6B3604">฿</text>` : ''}`;
  const sparkle = (x, y, r, c = '#FFF0B3') => `<path d="M${x} ${y - r} Q${x + r * .2} ${y - r * .2} ${x + r} ${y} Q${x + r * .2} ${y + r * .2} ${x} ${y + r} Q${x - r * .2} ${y + r * .2} ${x - r} ${y} Q${x - r * .2} ${y - r * .2} ${x} ${y - r} Z" fill="${c}"/>`;
  /** แท่งทองคำ (มุมมองสามมิติ) */
  const ingot = (id, x, y, w = 13, h = 5) => `<path d="M${x} ${y + h} L${x + 2} ${y} H${x + w - 2} L${x + w} ${y + h} Z" fill="url(#${id}gv)" stroke="#8C4F08" stroke-width=".5"/>
    <path d="M${x + 2} ${y} H${x + w - 2} L${x + w - 3.2} ${y + 1.6} H${x + 3.2} Z" fill="#FFF0B3" opacity=".8"/>`;

  const V = {
    /* 1 หีบสมบัติฟาโรห์ */
    treasure() {
      const id = uid();
      let coins = '';
      [[14, 50, 4], [20, 52, 4.2], [44, 51, 4.2], [50, 49, 3.8], [26, 54, 3.6], [38, 54, 3.8]].forEach(([x, y, r]) => { coins += coinFace(id, x, y, r, false); });
      return wrap(defs(id) + ring(id, 'lap') + `<circle cx="32" cy="26" r="20" fill="url(#${id}glow)"/>`
        // กองเหรียญล้นในหีบ
        + `<path d="M17 32 Q32 16 47 32 Z" fill="url(#${id}g)"/>` + coinFace(id, 27, 27, 4.4) + coinFace(id, 37, 26, 4.6) + coinFace(id, 32, 22, 4.2)
        // ตัวหีบ
        + `<path d="M15 32 H49 L47 50 H17 Z" fill="#5A2E05"/><path d="M15 32 H49 V36 H15 Z" fill="url(#${id}g)"/>`
        + `<g fill="#14245E"><rect x="19" y="38" width="3" height="10"/><rect x="25" y="38" width="3" height="10"/><rect x="36" y="38" width="3" height="10"/><rect x="42" y="38" width="3" height="10"/></g>`
        + `<rect x="28.5" y="36" width="7" height="9" rx="1.5" fill="url(#${id}g)" stroke="#8C4F08" stroke-width=".6"/><circle cx="32" cy="40" r="1.3" fill="#5A2E05"/>`
        + `<path d="M16 50 H48" stroke="url(#${id}g)" stroke-width="1.6"/>` + coins
        + sparkle(48, 16, 3.2) + sparkle(16, 20, 2.2) + sparkle(52, 24, 1.6));
    },
    /* 2 พีระมิดแท่งทองคำ */
    bullion() {
      const id = uid();
      return wrap(defs(id) + ring(id, 'dk') + `<circle cx="32" cy="14" r="8" fill="url(#${id}glow)"/>`
        + ingot(id, 10.5, 45, 14) + ingot(id, 25, 45, 14) + ingot(id, 39.5, 45, 14)
        + ingot(id, 17.8, 39.4, 14) + ingot(id, 32.2, 39.4, 14)
        + ingot(id, 25, 33.8, 14)
        + `<path d="M32 18 L38 32.6 H26 Z" fill="url(#${id}m)"/>`
        + `<circle cx="32" cy="13" r="3.4" fill="url(#${id}g)"/>`
        + `<rect x="9" y="50.4" width="46" height="2.4" rx="1.2" fill="url(#${id}g)"/>`
        + sparkle(46, 22, 2.8) + sparkle(18, 26, 2));
    },
    /* 3 ตาชั่งแห่งมาอัต (สมดุลทางการเงิน) */
    maat() {
      const id = uid();
      return wrap(defs(id) + ring(id, 'lap')
        + `<path d="M32 12 V48" stroke="url(#${id}g)" stroke-width="2.8" stroke-linecap="round"/>`
        + `<path d="M24 52 H40 L37 48 H27 Z" fill="url(#${id}g)"/>`
        + `<path d="M13 20 Q32 15 51 20" fill="none" stroke="url(#${id}g)" stroke-width="2.4" stroke-linecap="round"/>`
        + `<circle cx="32" cy="12" r="2.6" fill="url(#${id}g)"/>`
        // สายแขวน + จาน
        + `<path d="M13 20 L8.5 34 M13 20 L17.5 34 M51 20 L46.5 32 M51 20 L55.5 32" stroke="#FFE29A" stroke-width=".8"/>`
        + `<path d="M7 34 H19 Q13 39 7 34 Z" fill="url(#${id}g)"/><path d="M45 32 H57 Q51 37 45 32 Z" fill="url(#${id}g)"/>`
        // ซ้าย: กองเหรียญ ขวา: ขนนกแห่งมาอัต
        + coinFace(id, 13, 30, 3.4, false) + coinFace(id, 13, 26.6, 3, false)
        + `<path d="M51 31 C49.6 26 50.4 21.6 52.6 19.4 C53.6 22.6 53.4 27 51 31 Z" fill="#7CFFD6" stroke="#0FA372" stroke-width=".5"/><path d="M51 31 L52.4 20.4" stroke="#0FA372" stroke-width=".5"/>`
        // ลูกศรขาขึ้นในเสา
        + `<path d="M28.6 30 L32 25 L35.4 30 Z" fill="url(#${id}m)"/>`);
    },
    /* 4 เสาเจด (ความมั่นคง) จากกองเหรียญ */
    djed() {
      const id = uid();
      let stack = '';
      for (let i = 0; i < 8; i++) { const y = 52 - i * 3; stack += `<rect x="24" y="${y - 3}" width="16" height="3" rx="1" fill="url(#${id}gv)" stroke="#8C4F08" stroke-width=".4"/>`; }
      return wrap(defs(id) + ring(id, 'dk') + stack
        // คานขวาง 4 ชั้นของเสาเจด
        + [14, 18.4, 22.8, 27.2].map((y) => `<rect x="17" y="${y}" width="30" height="2.8" rx="1.2" fill="url(#${id}g)" stroke="#8C4F08" stroke-width=".4"/>`).join('')
        + `<rect x="25" y="17" width="14" height="13" fill="url(#${id}gv)"/>`
        + `<ellipse cx="32" cy="52.6" rx="9" ry="1.6" fill="#FFF0B3" opacity=".5"/>`
        + `<path d="M12 46 L19 39 L22 42 L28 35" fill="none" stroke="url(#${id}m)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M25.4 34 L30.4 32.6 L29.4 37.6 Z" fill="#7CFFD6"/>`
        + sparkle(48, 40, 2.6) + sparkle(44, 47, 1.6));
    },
    /* 5 ตราคลังหลวง: คทากับแส้ไขว้บนเหรียญ */
    treasury() {
      const id = uid();
      return wrap(defs(id) + ring(id, 'lap')
        + `<path d="M15 50 L45 16 C47 13.6 50.6 14.4 50.4 17.6 C50.2 19.8 48 20.6 46.6 19.6" fill="none" stroke="url(#${id}g)" stroke-width="3.4" stroke-linecap="round"/>`
        + `<path d="M49 50 L19 16" stroke="url(#${id}g)" stroke-width="3.4" stroke-linecap="round"/>`
        + `<g stroke="url(#${id}g)" stroke-width="1.6" stroke-linecap="round"><path d="M19 16 L13 13.6 M19 16 L14.6 11 M19 16 L17.4 10"/></g>`
        + coinFace(id, 32, 34, 9.6)
        + `<path d="M24 12 L27 7 L32 11 L37 7 L40 12 Z" fill="url(#${id}g)"/><circle cx="32" cy="8.6" r="1.4" fill="#7CFFD6"/>`);
    },
    /* 6 มงกุฎคู่ฟาโรห์ (Pschent) บนกองเหรียญ */
    crown() {
      const id = uid();
      let stack = '';
      [[13, 4], [23.5, 6], [34, 5], [44.5, 3]].forEach(([x, k]) => { for (let i = 0; i < k; i++) stack += `<rect x="${x}" y="${53 - (i + 1) * 2.4}" width="7" height="2.4" fill="url(#${id}g)" stroke="#8C4F08" stroke-width=".35"/>`; stack += `<ellipse cx="${x + 3.5}" cy="${53 - k * 2.4}" rx="3.5" ry="1" fill="#FFF0B3" stroke="#8C4F08" stroke-width=".35"/>`; });
      return wrap(defs(id) + ring(id, 'dk') + `<circle cx="32" cy="24" r="16" fill="url(#${id}glow)" opacity=".7"/>`
        // มงกุฎขาว (บน) + มงกุฎแดง (ล่าง) โทนทอง
        + `<path d="M27 30 C26 22 28 14 32 9 C36 14 38 22 37 30 Z" fill="#FFF8E6" stroke="url(#${id}g)" stroke-width="1.4"/>`
        + `<path d="M21 36 L22 26 H26 L27 30 H37 L38 26 H43 V36 Z" fill="url(#${id}g)" stroke="#8C4F08" stroke-width=".6"/>`
        + `<path d="M43 26 C46.5 24 47.5 20.6 46 18" fill="none" stroke="url(#${id}g)" stroke-width="1.6" stroke-linecap="round"/>`
        + `<path d="M30.6 33.4 L32 29.6 L33.4 33.4 Z" fill="url(#${id}m)"/><circle cx="32" cy="9.4" r="1.3" fill="#7CFFD6"/>`
        + stack + sparkle(50, 14, 2.6) + sparkle(14, 18, 2));
    },
    /* 7 ห้องนิรภัยคลังสมบัติ */
    vault() {
      const id = uid();
      let bolts = '';
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; bolts += `<circle cx="${32 + Math.cos(a) * 24.5}" cy="${32 + Math.sin(a) * 24.5}" r="1.3" fill="#FFF0B3" stroke="#8C4F08" stroke-width=".4"/>`; }
      return wrap(defs(id) + `<rect x="2" y="2" width="60" height="60" rx="15" fill="#1A1206"/>`
        + `<circle cx="32" cy="32" r="28" fill="url(#${id}g)"/><circle cx="32" cy="32" r="22" fill="url(#${id}dk)" stroke="#8C4F08" stroke-width="1"/>` + bolts
        + `<path d="M18 44 L32 20 L46 44 Z" fill="url(#${id}gv)"/><path d="M32 20 L46 44 H32 Z" fill="#000" opacity=".2"/>`
        + `<g stroke="#8C4F08" stroke-width=".5" opacity=".6"><line x1="22" y1="38" x2="42" y2="38"/><line x1="25.4" y1="32" x2="38.6" y2="32"/><line x1="28.8" y1="26" x2="35.2" y2="26"/></g>`
        + `<circle cx="32" cy="34" r="5" fill="#120A03" stroke="url(#${id}g)" stroke-width="1.4"/><path d="M32 29.6 V38.4 M27.6 34 H36.4" stroke="url(#${id}g)" stroke-width="1.2"/><circle cx="32" cy="34" r="1.4" fill="#7CFFD6"/>`
        + `<rect x="49" y="28" width="5" height="8" rx="1.4" fill="#8C4F08"/>`);
    },
    /* 8 สคารับเคปรีกลิ้งเหรียญอาทิตย์ (การเติบโตทุกวัน) */
    khepri() {
      const id = uid();
      return wrap(defs(id) + ring(id, 'lap')
        + `<path d="M10 50 Q30 50 46 26" fill="none" stroke="url(#${id}m)" stroke-width="2.2" stroke-dasharray="2.4 2" stroke-linecap="round"/>`
        + `<circle cx="44" cy="20" r="11" fill="url(#${id}glow)"/>` + coinFace(id, 44, 20, 8.6)
        // สคารับ (ด้านข้าง) ดันเหรียญ
        + `<ellipse cx="27" cy="38" rx="9.5" ry="7" fill="url(#${id}g)" stroke="#8C4F08" stroke-width=".8" transform="rotate(-28 27 38)"/>`
        + `<path d="M21.6 42.6 L31.6 33.2" stroke="#8C4F08" stroke-width=".9"/>`
        + `<ellipse cx="35.4" cy="31" rx="3.4" ry="2.6" fill="#C47A10" transform="rotate(-28 35.4 31)"/>`
        + `<g stroke="#5A2E05" stroke-width="1.4" stroke-linecap="round" fill="none"><path d="M37.6 29 L40 26.6"/><path d="M24 44 L21.6 49 M29 43 L28.4 48.6 M33 39.6 L35.6 44"/></g>`
        + `<rect x="8" y="50" width="48" height="2.2" rx="1.1" fill="url(#${id}g)"/>` + sparkle(16, 18, 2.6) + sparkle(22, 12, 1.6));
    },
  };
  return { V };
})();
