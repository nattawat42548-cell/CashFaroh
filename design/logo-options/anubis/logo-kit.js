/* ชุดชิ้นส่วนโลโก้ CashFaroh (อนูบิส + พีระมิด + $ + เหรียญ) วาดใหม่เป็นเวกเตอร์ · ใช้ประกอบ 5 แบบ */
window.LOGO = (function () {
  let n = 0;
  const uid = () => 'k' + (n++);

  /** gradients */
  function defs(id, p) {
    return `<defs>
      <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.gold1}"/><stop offset=".5" stop-color="${p.gold2}"/><stop offset="1" stop-color="${p.gold3}"/></linearGradient>
      <linearGradient id="${id}gv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.gold1}"/><stop offset="1" stop-color="${p.gold3}"/></linearGradient>
      <linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.bg1}"/><stop offset="1" stop-color="${p.bg2}"/></linearGradient>
      <linearGradient id="${id}m" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${p.acc1}"/><stop offset="1" stop-color="${p.acc2}"/></linearGradient>
      <clipPath id="${id}pyr"><path d="M12 50 L32 15 L52 50 Z"/></clipPath>
      <clipPath id="${id}nem"><path d="M46.6 25.5 L55 27.8 L57.4 51.5 L50.6 53.6 L46.4 45 L49.4 31 Z"/></clipPath>
    </defs>`;
  }

  const SHIELD = 'M8 5 H56 V35 C56 47.5 45.5 56 32 61.5 C18.5 56 8 47.5 8 35 Z';
  function shield(id, p) {
    return `<path d="${SHIELD}" fill="${p.filled ? `url(#${id}bg)` : p.paper}"/>
      <path d="${SHIELD}" fill="none" stroke="url(#${id}g)" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M11 8 H53 V35 C53 45.6 44 53 32 58" fill="none" stroke="url(#${id}g)" stroke-width=".6" opacity=".55"/>`;
  }
  function circuits(id, p) {
    const c = p.circuit || `url(#${id}g)`;
    const node = (x, y) => `<circle cx="${x}" cy="${y}" r="1.25" fill="${p.filled ? p.bg2 : p.paper}" stroke="${c}" stroke-width=".8"/>`;
    return `<g fill="none" stroke="${c}" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round" opacity=".95">
      <path d="M13 44 V24 H16.5 V13 H24 V10 H44"/><path d="M15.6 40 V28 H19.5 V17 H30 V14.5 H39"/>
      <path d="M51 40 V25.5"/><path d="M48.4 43 V30"/><path d="M47 10 H50"/>
    </g>${node(44, 10)}${node(39, 14.5)}${node(51, 25.5)}${node(48.4, 30)}${node(13, 44)}${node(15.6, 40)}${node(50, 10)}`;
  }
  function pyramid(id, p) {
    let bricks = '';
    for (let y = 17.5, r = 0; y < 50; y += 2.6, r++) {
      bricks += `<line x1="0" y1="${y}" x2="64" y2="${y}"/>`;
      for (let x = (r % 2 ? 13.5 : 15.5); x < 52; x += 4) bricks += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 2.6}"/>`;
    }
    return `<g clip-path="url(#${id}pyr)">
      <rect x="0" y="0" width="64" height="64" fill="url(#${id}gv)"/>
      <path d="M32 15 L52 50 H32 Z" fill="#000" opacity=".16"/>
      <g stroke="${p.brick}" stroke-width=".45" opacity=".55">${bricks}</g>
    </g><path d="M32 15 L35.4 21 H28.6 Z" fill="#FFF3C4" opacity=".75"/>`;
  }
  function coins(id, p, stacks = [[21, 3], [28.4, 5], [35.8, 4]]) {
    let s = '';
    for (const [x, k] of stacks) {
      for (let i = 0; i < k; i++) {
        const y = 54 - 2.3 * (i + 1);
        s += `<rect x="${x}" y="${y}" width="6.8" height="2.3" fill="url(#${id}g)" stroke="${p.coinEdge}" stroke-width=".35"/>`;
      }
      const top = 54 - 2.3 * k;
      s += `<ellipse cx="${x + 3.4}" cy="${top}" rx="3.4" ry="1.05" fill="#FFF0BE" stroke="${p.coinEdge}" stroke-width=".35"/>`;
    }
    return s;
  }
  function candles(id, p) {
    const c = [[20, 47, 6], [25, 44, 8], [30, 45, 6], [35, 40, 10], [40, 37, 12]];
    return c.map(([x, y, h], i) => `<line x1="${x + 1.3}" y1="${y - 2}" x2="${x + 1.3}" y2="${y + h + 2}" stroke="${i === 2 ? p.gold2 : p.acc2}" stroke-width=".7"/><rect x="${x}" y="${y}" width="2.6" height="${h}" rx=".5" fill="${i === 2 ? `url(#${id}g)` : `url(#${id}m)`}"/>`).join('');
  }
  function arrow(id, p, pts = '13,49 19.5,43 23,46 31.5,37.5', head = 'M28.4 36.6 L34.6 34.6 L33 41 Z') {
    const c = p.arrow || `url(#${id}g)`;
    return `<polyline points="${pts}" fill="none" stroke="${p.arrowOutline}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${pts}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${head}" fill="${p.arrowHead || p.gold1}" stroke="${p.arrowOutline}" stroke-width=".6"/>`;
  }
  /** ตัว S / $ แบบคม (ปลายบนเป็นหัวลูกศร) */
  function dollar(id, p, tf = '') {
    const d = 'M37.5 16.5 C35 12.6 25.2 12 23.6 18 C22 24.6 35.6 23.6 36.4 30.6 C37.2 37.6 26 39 21.6 34';
    return `<g transform="${tf}">
      <path d="${d}" fill="none" stroke="${p.sOutline}" stroke-width="8.4" stroke-linecap="butt"/>
      <path d="${d}" fill="none" stroke="${p.sFill}" stroke-width="5.6" stroke-linecap="butt"/>
      <path d="M35.6 13.2 L41.8 12.2 L39.6 18.6 Z" fill="${p.sFill}" stroke="${p.sOutline}" stroke-width=".8" stroke-linejoin="round"/>
      <path d="M20.6 31.4 L18.6 37.6 L24.8 36.4 Z" fill="${p.sFill}" stroke="${p.sOutline}" stroke-width=".8" stroke-linejoin="round"/>
      <line x1="29.8" y1="9.5" x2="29.8" y2="41.5" stroke="url(#${id}g)" stroke-width="1.4" stroke-linecap="round"/>
    </g>`;
  }
  /** หัวอนูบิส หันซ้าย (ใส่ผ้าเนเมสลายทอง) */
  function anubis(id, p, tf = '') {
    let stripes = '';
    for (let i = 0; i < 11; i++) stripes += `<rect x="40" y="${27.2 + i * 2.5}" width="24" height="1.25" fill="${p.anubis}" transform="rotate(8 50 40)"/>`;
    return `<g transform="${tf}">
      <g stroke="${p.headOutline}" stroke-width="1.6" stroke-linejoin="round" fill="none">
        <path d="M46.6 25.5 L55 27.8 L57.4 51.5 L50.6 53.6 L46.4 45 L49.4 31 Z"/>
        <path d="M44.4 16.5 L41.6 31 L49 30.6 Z"/>
        <path d="M41.6 31 C39 32 36.6 33.4 34.6 35.4 L29.6 37.6 C29 38 29.1 38.7 29.7 38.9 L31.6 39.6 C34.2 40 37.2 40.3 39.6 41.1 C41.6 41.7 43 43.2 44 45.2 L48.2 45.2 L49.4 31 Z"/>
      </g>
      <g clip-path="url(#${id}nem)"><rect x="40" y="20" width="24" height="40" fill="url(#${id}g)"/>${stripes}</g>
      <path d="M44.4 16.5 L41.6 31 L49 30.6 Z" fill="${p.anubis}"/>
      <path d="M44.5 20.2 L43 29.4 L47 29.2 Z" fill="url(#${id}g)"/>
      <path d="M41.6 31 C39 32 36.6 33.4 34.6 35.4 L29.6 37.6 C29 38 29.1 38.7 29.7 38.9 L31.6 39.6 C34.2 40 37.2 40.3 39.6 41.1 C41.6 41.7 43 43.2 44 45.2 L48.2 45.2 L49.4 31 Z" fill="${p.anubis}"/>
      <circle cx="29.9" cy="38.2" r=".75" fill="${p.nose}"/>
      <path d="M37.8 34.8 q2.4-1.4 4.4 .1 q-2.2 1 -4.4 -.1 Z" fill="url(#${id}g)"/>
      <path d="M42.2 35 L46.4 35.9 M38.2 33.4 L41.8 32.6" stroke="url(#${id}g)" stroke-width=".9" stroke-linecap="round"/>
      <path d="M43.4 46.4 L51.8 45.8 L52.2 49.6 L43.8 50.2 Z" fill="url(#${id}g)" stroke="${p.headOutline}" stroke-width=".9"/>
      <line x1="43.6" y1="48" x2="52" y2="47.4" stroke="${p.anubis}" stroke-width=".9"/>
    </g>`;
  }
  function sparkle(p, x = 47, y = 13, s = 1) {
    const star = (cx, cy, r) => `<path d="M${cx} ${cy - r} Q${cx + r * .18} ${cy - r * .18} ${cx + r} ${cy} Q${cx + r * .18} ${cy + r * .18} ${cx} ${cy + r} Q${cx - r * .18} ${cy + r * .18} ${cx - r} ${cy} Q${cx - r * .18} ${cy - r * .18} ${cx} ${cy - r} Z" fill="${p.sparkle || p.gold2}"/>`;
    return star(x, y, 4 * s) + star(x + 5 * s, y - 4 * s, 1.9 * s);
  }

  /* ======================= 5 แบบ ======================= */
  const P = {
    classic: { paper: '#FFFFFF', filled: false, bg1: '#fff', bg2: '#fff', gold1: '#FFE7A0', gold2: '#E9B23C', gold3: '#B8790F', acc1: '#12A374', acc2: '#6BF5C8', brick: '#8C5A12', coinEdge: '#9C6510', sFill: '#141414', sOutline: '#FFFFFF', arrowOutline: '#FFFFFF', anubis: '#151515', headOutline: '#FFFFFF', nose: '#E9B23C' },
    midnight: { paper: '#0E1424', filled: true, bg1: '#1B2540', bg2: '#070B16', gold1: '#FFE7A0', gold2: '#F2B53A', gold3: '#B8790F', acc1: '#12A374', acc2: '#6BF5C8', brick: '#6B4308', coinEdge: '#8C5A0A', sFill: '#F2B53A', sOutline: '#0E1424', arrowOutline: '#0E1424', anubis: '#0B0B0B', headOutline: '#F2B53A', nose: '#F2B53A' },
    medallion: { paper: '#2A1709', filled: true, bg1: '#4A2C10', bg2: '#1A0E04', gold1: '#FFE7A0', gold2: '#F2B53A', gold3: '#B8790F', acc1: '#12A374', acc2: '#6BF5C8', brick: '#6B4308', coinEdge: '#8C5A0A', sFill: '#111', sOutline: '#F2B53A', arrowOutline: '#2A1709', anubis: '#111111', headOutline: '#F2B53A', nose: '#F2B53A' },
    app: { paper: '#fff', filled: true, bg1: '#FFB927', bg2: '#E5601A', gold1: '#FFF1C2', gold2: '#FFD25E', gold3: '#E59A12', acc1: '#0E8A60', acc2: '#2FE0A6', brick: '#9C6510', coinEdge: '#9C6510', sFill: '#141414', sOutline: '#FFF6E3', arrowOutline: '#7A3A06', anubis: '#151515', headOutline: '#FFF6E3', nose: '#FFD25E', arrow: '#2FE0A6', arrowHead: '#2FE0A6' },
    emerald: { paper: '#06261D', filled: true, bg1: '#0F5A44', bg2: '#04170F', gold1: '#FFE7A0', gold2: '#F2B53A', gold3: '#B8790F', acc1: '#12A374', acc2: '#6BF5C8', brick: '#6B4308', coinEdge: '#8C5A0A', sFill: '#F2B53A', sOutline: '#06261D', arrowOutline: '#06261D', anubis: '#0B0B0B', headOutline: '#F2B53A', nose: '#F2B53A', circuit: '#2FE0A6', arrow: '#2FE0A6', arrowHead: '#6BF5C8', sparkle: '#6BF5C8' },
  };

  const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${inner}</svg>`;
  // เลย์เอาต์มาตรฐาน: พีระมิดกลาง · $ ซ้ายบน · อนูบิสขวาล่าง · กองเหรียญกลางล่าง · ลูกศรซ้ายล่าง
  const S_TF = 'translate(4.6 5.4) scale(.74)';
  const A_TF = 'translate(13.2 14.6) scale(.76)';
  const COINS = [[19.5, 3], [26.5, 5], [33.5, 4]];
  const ARROW = ['12.5,50 18,44.5 21.5,47.5 28,40', 'M25 39.4 L31 37.2 L29.8 43.4 Z'];
  const body = (id, p, extra = '') => sparkle(p, 47, 14, .85) + extra + arrow(id, p, ...ARROW) + dollar(id, p, S_TF) + anubis(id, p, A_TF);
  const V = {
    classic() { const id = uid(), p = P.classic; return wrap(defs(id, p) + shield(id, p) + circuits(id, p) + pyramid(id, p) + body(id, p, coins(id, p, COINS))); },
    midnight() { const id = uid(), p = P.midnight; return wrap(defs(id, p) + shield(id, p) + circuits(id, p) + pyramid(id, p) + body(id, p, coins(id, p, COINS))); },
    medallion() {
      const id = uid(), p = P.medallion;
      return wrap(defs(id, p) + `<circle cx="32" cy="32" r="31" fill="url(#${id}bg)"/><circle cx="32" cy="32" r="30" fill="none" stroke="url(#${id}g)" stroke-width="2"/>
        <circle cx="32" cy="32" r="27" fill="none" stroke="url(#${id}g)" stroke-width=".8" stroke-dasharray="1.2 1.6"/>`
        + pyramid(id, p) + body(id, p, coins(id, p, COINS)));
    },
    app() {
      const id = uid(), p = P.app;
      return wrap(defs(id, p) + `<rect x="2" y="2" width="60" height="60" rx="15" fill="url(#${id}bg)"/>
        <path d="M6 52 L26 18 L46 52 Z" fill="#FFF1C2" opacity=".22"/>`
        + `<g transform="translate(-5.5 -8.5) scale(1.1)">${anubis(id, p)}</g>`
        + arrow(id, p, '7,54 13.5,47 17.5,50 25,42', 'M21.8 41.2 L28.2 39 L27 45.6 Z')
        + `<circle cx="16" cy="16" r="7.2" fill="url(#${id}g)" stroke="#9C6510" stroke-width=".8"/><circle cx="16" cy="16" r="5.4" fill="none" stroke="#9C6510" stroke-width=".5"/>
           <text x="16" y="19.6" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="10" fill="#141414">$</text>`);
    },
    emerald() {
      const id = uid(), p = P.emerald;
      return wrap(defs(id, p) + shield(id, p) + circuits(id, p) + pyramid(id, p) + body(id, p, `<g transform="translate(-1 3)">${candles(id, p)}</g>`));
    },
  };
  return { V };
})();
