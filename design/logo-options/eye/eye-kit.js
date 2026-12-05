/* ชุดโลโก้ "เหรียญดวงตาฮอรัส" (ต่อยอดจากเบอร์ 9) · ดวงตาฮอรัส + หางตาเป็นกราฟหุ้น */
window.EYE = (function () {
  let n = 0;
  const uid = () => 'y' + (n++);

  /** ดวงตาฮอรัส · tail: 'line' | 'candles' · pupil: 'dot' | 'baht' */
  function eye(id, p, tail = 'line', pupil = 'dot', tf = '') {
    const L = p.line, W = p.lw || 1;
    const tailSvg = tail === 'candles'
      ? `<g>${[[31.5, 39, 5], [36, 37.5, 7], [40.5, 38.5, 5], [45, 34, 9], [49.5, 30.5, 12]].map(([x, y, h], i) => `<line x1="${x + 1.3}" y1="${y - 2}" x2="${x + 1.3}" y2="${y + h + 1.5}" stroke="${i === 2 ? p.gold : p.acc}" stroke-width=".8"/><rect x="${x}" y="${y}" width="2.6" height="${h}" rx=".5" fill="${i === 2 ? p.gold : `url(#${id}m)`}"/>`).join('')}</g>`
      : `<polyline points="31,36.5 35.5,45 40.5,40.5 48,33" fill="none" stroke="${p.tailOutline || 'none'}" stroke-width="${5.4 * W}" stroke-linecap="round" stroke-linejoin="round"/>
         <polyline points="31,36.5 35.5,45 40.5,40.5 48,33" fill="none" stroke="url(#${id}m)" stroke-width="${3 * W}" stroke-linecap="round" stroke-linejoin="round" ${p.glow ? `filter="url(#${id}glow)"` : ''}/>
         <path d="M45 30.4 L52.4 29.2 L50.8 36.6 Z" fill="${p.acc2}" ${p.glow ? `filter="url(#${id}glow)"` : ''}/>`;
    const pupilSvg = pupil === 'baht'
      ? `<circle cx="31.5" cy="29.3" r="5.2" fill="url(#${id}g)" stroke="${L}" stroke-width="1.2"/><text x="31.5" y="32.4" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="8" fill="${p.bahtInk || '#5A2E05'}">฿</text>`
      : `<circle cx="31.5" cy="29.3" r="5" fill="${p.pupil || L}"/><circle cx="30" cy="27.8" r="1.4" fill="#fff" opacity=".9"/>`;
    return `<g transform="${tf}">
      <path d="M15.5 22.5 Q31 13.5 48.5 20.5" fill="none" stroke="${L}" stroke-width="${3.4 * W}" stroke-linecap="round"/>
      <path d="M16 30.5 Q31 19.5 47 29.5 Q31 38.5 16 30.5 Z" fill="${p.white}" stroke="${L}" stroke-width="${2.6 * W}" stroke-linejoin="round"/>
      <path d="M47 29.5 L51.5 29.5" stroke="${L}" stroke-width="${2.6 * W}" stroke-linecap="round"/>
      ${pupilSvg}
      <path d="M25 35.5 L22.5 48" stroke="${L}" stroke-width="${2.8 * W}" stroke-linecap="round"/>
      ${tailSvg}
    </g>`;
  }

  function defs(id, p) {
    return `<defs>
      <radialGradient id="${id}c" cx=".38" cy=".32" r=".78"><stop offset="0" stop-color="${p.c1}"/><stop offset=".55" stop-color="${p.c2}"/><stop offset="1" stop-color="${p.c3}"/></radialGradient>
      <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF0B3"/><stop offset=".5" stop-color="#F5B323"/><stop offset="1" stop-color="#B8700E"/></linearGradient>
      <linearGradient id="${id}m" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${p.acc}"/><stop offset="1" stop-color="${p.acc2}"/></linearGradient>
      <linearGradient id="${id}sq" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.s1 || '#FFB927'}"/><stop offset="1" stop-color="${p.s2 || '#E5601A'}"/></linearGradient>
      <filter id="${id}glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.1" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>`;
  }
  /** เหรียญขอบหยัก */
  const coin = (id, p, cx = 32, cy = 32, r = 30.5) => `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${p.c3}"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 1}" fill="url(#${id}c)" stroke="${p.rim}" stroke-width="1.6" stroke-dasharray="2.2 1.6"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 6}" fill="none" stroke="${p.rim}" stroke-width="1" opacity=".55"/>`;

  const wrap = (s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${s}</svg>`;
  const P = {
    gold: { c1: '#FFEBA8', c2: '#F5B323', c3: '#B8650C', rim: '#8C4F08', line: '#1F3A8A', white: '#FFF8E6', acc: '#0E8A60', acc2: '#2FE0A6', gold: '#F5B323' },
    obsidian: { c1: '#3A3A3A', c2: '#161616', c3: '#050505', rim: '#C99A3A', line: '#F5B323', white: '#2A2A2A', pupil: '#F5B323', acc: '#0FA372', acc2: '#7CFFD6', gold: '#F5B323', glow: true },
    lapis: { c1: '#4D72D6', c2: '#22408F', c3: '#0E1A4A', rim: '#F5B323', line: '#F5B323', white: '#FFF8E6', pupil: '#14245E', acc: '#12A374', acc2: '#6BF5C8', gold: '#F5B323' },
    emerald: { c1: '#2FB98A', c2: '#0F6B4F', c3: '#04261B', rim: '#F5B323', line: '#F5B323', white: '#FFF8E6', pupil: '#06281D', acc: '#F5B323', acc2: '#FFE08A', gold: '#FFE08A' },
    rose: { c1: '#FFD9C0', c2: '#E8956A', c3: '#9C4A2A', rim: '#6B2E14', line: '#3A1206', white: '#FFF5EC', acc: '#0E8A60', acc2: '#2FE0A6', gold: '#F5B323' },
    silver: { c1: '#FFFFFF', c2: '#C9CED6', c3: '#7D8490', rim: '#4A505A', line: '#1F3A8A', white: '#FFFFFF', acc: '#0E8A60', acc2: '#2FE0A6', gold: '#F5B323' },
  };
  const V = {
    /* 1 */ refined() { const id = uid(), p = P.gold; return wrap(defs(id, p) + coin(id, p) + eye(id, p)); },
    /* 2 */ obsidian() { const id = uid(), p = P.obsidian; return wrap(defs(id, p) + coin(id, p) + eye(id, p)); },
    /* 3 */ lapis() { const id = uid(), p = P.lapis; return wrap(defs(id, p) + coin(id, p) + eye(id, p)); },
    /* 4 */ emerald() { const id = uid(), p = P.emerald; return wrap(defs(id, p) + coin(id, p) + eye(id, p, 'candles')); },
    /* 5 */ candles() { const id = uid(), p = P.gold; return wrap(defs(id, p) + coin(id, p) + eye(id, p, 'candles')); },
    /* 6 */ baht() { const id = uid(), p = { ...P.lapis, white: '#FFF8E6' }; return wrap(defs(id, p) + coin(id, p) + eye(id, p, 'line', 'baht')); },
    /* 7 */ appSquare() {
      const id = uid(), p = { ...P.gold, line: '#1A1206', white: '#FFF8E6', tailOutline: '#7A3A06' };
      return wrap(defs(id, p) + `<rect x="2" y="2" width="60" height="60" rx="15" fill="url(#${id}sq)"/>`
        + `<circle cx="32" cy="31" r="25" fill="#FFF1C2" opacity=".2"/>` + eye(id, p, 'line', 'dot', 'translate(-3.5 -1.5) scale(1.1)'));
    },
    /* 8 */ lineArt() {
      const id = uid(), p = { ...P.gold, line: '#F5B323', white: 'none', pupil: '#F5B323', lw: .8, glow: true, acc: '#0FA372', acc2: '#7CFFD6' };
      return wrap(defs(id, p) + `<rect x="2" y="2" width="60" height="60" rx="15" fill="#0E0E10"/><rect x="2" y="2" width="60" height="60" rx="15" fill="none" stroke="#F5B323" stroke-width="1.4"/>`
        + `<circle cx="32" cy="32" r="24" fill="none" stroke="#F5B323" stroke-width=".9" stroke-dasharray="1.4 2"/>` + eye(id, p));
    },
    /* 9 */ sunRays() {
      const id = uid(), p = P.gold;
      let rays = '';
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; rays += `<path d="M${32 + Math.cos(a - .07) * 24} ${32 + Math.sin(a - .07) * 24} L${32 + Math.cos(a) * 31} ${32 + Math.sin(a) * 31} L${32 + Math.cos(a + .07) * 24} ${32 + Math.sin(a + .07) * 24} Z" fill="url(#${id}g)"/>`; }
      return wrap(defs(id, p) + `<circle cx="32" cy="32" r="31" fill="#14245E"/>` + rays + coin(id, p, 32, 32, 23.5) + eye(id, p, 'line', 'dot', 'translate(7.2 7.4) scale(.77)'));
    },
    /* 10 */ coinStack() {
      const id = uid(), p = P.gold;
      let stack = '';
      for (let i = 0; i < 4; i++) { const y = 58 - i * 3.4; stack += `<rect x="12" y="${y - 3.4}" width="40" height="3.4" fill="url(#${id}g)" stroke="#8C4F08" stroke-width=".5"/>`; }
      return wrap(defs(id, p) + `<rect x="2" y="2" width="60" height="60" rx="15" fill="#1A1206"/>` + stack
        + `<ellipse cx="32" cy="44.4" rx="20" ry="3.4" fill="#FFE7A0" stroke="#8C4F08" stroke-width=".5"/>`
        + coin(id, p, 32, 25, 20) + eye(id, p, 'line', 'dot', 'translate(10.4 3.8) scale(.66)'));
    },
    /* 11 */ engraved() {
      const id = uid(), p = { ...P.gold, line: '#8C4F08', white: '#FFE29A', pupil: '#8C4F08', acc: '#8C4F08', acc2: '#B8700E' };
      return wrap(defs(id, p) + coin(id, p) + eye(id, p)
        + `<path d="M12 32 a20 20 0 0 1 40 0" fill="none" id="${id}arc"/><text font-family="Arial, sans-serif" font-weight="700" font-size="4.3" fill="#7A3F05" letter-spacing="1.2"><textPath href="#${id}arc" startOffset="50%" text-anchor="middle">CASHFAROH</textPath></text>`);
    },
    /* 12 */ rose() { const id = uid(), p = P.rose; return wrap(defs(id, p) + coin(id, p) + eye(id, p)); },
    /* 13 */ silver() { const id = uid(), p = P.silver; return wrap(defs(id, p) + coin(id, p) + eye(id, p, 'line', 'baht')); },
    /* 14 */ neon() {
      const id = uid(), p = { ...P.obsidian, line: '#7CFFD6', white: '#0B1A16', pupil: '#F5B323', glow: true, acc: '#F5B323', acc2: '#FFE08A' };
      return wrap(defs(id, p) + `<rect x="2" y="2" width="60" height="60" rx="15" fill="#07100D"/>`
        + `<circle cx="32" cy="32" r="26" fill="none" stroke="#7CFFD6" stroke-width="1.2" filter="url(#${id}glow)"/>` + `<g filter="url(#${id}glow)">${eye(id, p)}</g>`);
    },
  };
  return { V };
})();
