/* =========================================================================
 * CashFaroh: UI (vanilla JS, ไม่ต้อง build)
 * หน้าจอ: home · health · assess · coach · discover · sim · ready · settings
 * ========================================================================= */
(function () {
  const E = window.CF_ENGINE, C = window.CF_CONFIG, D = window.CF_DATA, AI = window.CF_COACH;
  const b = E.baht, pc = E.pct;
  const $app = document.getElementById('app');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (Math.round(n) || 0).toLocaleString('en-US');

  /* ---------------- State (เก็บในเครื่องเท่านั้น) ---------------- */
  const KEY = 'cashfaroh.v1';
  const defaults = () => ({
    onboarded: false, consent: false,
    profile: { ...D.personas.sample.data, riskLevel: C.default_risk_level, suitabilityDone: false },
    tasksDone: {}, chat: [], audit: [], lastAssessed: null,
    sim: { extra: 500, crash: false, crashPct: 20, incomeDrop: false, dropPct: 20, ret: 5 },
    discover: { cat: null, type: 'all', compare: [], cls: { sc: 'up', layer: 'trend', guess: {} }, xp: null, xdone: {}, xw: {}, clip: null },
    readyConsent: false, trinityShare: null, skipAck: {},
    // CashFaroh Learning (ห้องเรียนของฉัน): lv = ขั้นที่เปิด (1–8 | 'final') · ch = บทที่กำลังอ่าน · view (สำรอง)
    // unlock = ขั้นที่ปลดล็อกเอง · done = ขั้นที่เรียนจบครบทุกบท { ขั้น: เวลา } · ld = บทที่กดเรียนจบ { "ขั้น.บท": เวลา }
    // lq = คำตอบแบบทดสอบท้ายบท { "ขั้น.บท": { ลำดับข้อ: ก/ข/ค/ง } } · read = บทที่เปิดแล้ว { "ขั้น.บท": true } · last = บทล่าสุด (เรียนต่อ)
    // quiz = คำตอบควิซท้ายขั้นแบบเดิม (เลิกใช้ · ล้างตอนย้ายข้อมูล)
    room: { lv: null, ch: null, view: null, unlock: 0, done: {}, quiz: {}, read: {}, ld: {}, lq: {}, last: null },
    // Flashcard คำศัพท์: st = สถานะความจำต่อคำ { id: r จำได้ / l กำลังจำ / n ยังจำไม่ได้ } (ใช้ร่วมทุกโหมด) · sess = รอบที่ค้าง { all | c1..c12 | review }
    // hist = ประวัติรอบที่เรียนจบ (ล่าสุดก่อน ไม่เกิน config.flashcard.hist_max) · view/cur/statCat = หน้าที่เปิดอยู่
    vocab: { st: {}, sess: {}, hist: [], view: 'home', cur: null, statCat: null },
    // เรียนรู้ผลิตภัณฑ์เบื้องต้น: read = { id บท: เวลาที่อ่านจบ } · cat/lesson = ชั้นที่เปิดอยู่ (null = การ์ดหมวดในหน้าลงทุน)
    plc: { read: {}, cat: null, lesson: null },
    nickname: '', nickSkip: false, // ชื่อเล่นในห้องเรียน (ไม่บังคับ) · เก็บในเครื่องเท่านั้น ไม่ส่งให้ AI หรือทรีนีตี้
    migr: {}, // ธงย้ายข้อมูลครั้งเดียว
    guide: { pending: false, done: null }, // เนียวโรพาทัวร์: pending = รอเปิดครั้งแรกที่ถึงหน้าหลัก (ตั้งตอนเริ่มใช้แอป) · done = เวลาที่ดูจบ/กดข้าม
    ai: { url: '', token: '', provider: 'search', shareFacts: false },
  });
  let S;
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = defaults(); }
  S.chat = (S.chat || []).filter((c) => !c.typing);
  S.ai = Object.assign(defaults().ai, S.ai || {}, { provider: 'search', shareFacts: false });
  S.audit = (S.audit || []).filter((a) => a.t >= Date.now() - C.audit_retention_days * 864e5); // PDPA: ลบ log ที่เก่ากว่า 90 วันทุกครั้งที่เปิดแอป
  S.discover = Object.assign(defaults().discover, S.discover || {});
  ['symbol', 'market', 'newsQ', 'voice', 'auto'].forEach((k) => delete S.discover[k]); // voice/auto = เสียงบรรยาย (เอาออกแล้ว) // ข้อมูลหุ้นรายตัวเดิม (เลิกใช้แล้ว)
  ['alerts', 'alertsDismissed', 'marketSeen', 'notify'].forEach((k) => delete S[k]);
  S.skipAck = S.skipAck || {};
  S.room = Object.assign(defaults().room, S.room || {});
  S.room.read = S.room.read || {}; S.room.ld = S.room.ld || {}; S.room.lq = S.room.lq || {};
  // ควิซท้ายขั้นเดิม 1 ข้อ (ค่าเป็นตัวอักษร) → ฉบับใหม่ 3 ข้อ · ขั้นที่ผ่านแล้วยังผ่าน และนับว่าอ่านครบ (ไม่ต้องอ่านซ้ำ)
  Object.keys(S.room.quiz || {}).forEach((n) => { if (!S.room.quiz[n] || typeof S.room.quiz[n] !== 'object') delete S.room.quiz[n]; });
  S.nickname = typeof S.nickname === 'string' ? S.nickname.slice(0, C.classroom.nickname_max) : '';
  S.migr = S.migr || {};
  S.guide = Object.assign(defaults().guide, S.guide || {});
  S.plc = Object.assign(defaults().plc, S.plc || {});
  { const P0 = window.CF_PLC, okL = (id) => P0.lessons.some((l) => l.id === id), okC = (n) => P0.categories.some((c) => c.n === +n && c.ready);
    S.plc.read = Object.fromEntries(Object.entries(S.plc.read || {}).filter(([k]) => okL(k)));
    if (!okC(S.plc.cat)) S.plc.cat = null; if (!okL(S.plc.lesson)) S.plc.lesson = null; }
  S.vocab = Object.assign(defaults().vocab, S.vocab || {});
  { const ok = new Set((window.CF_VOCAB.terms || []).map((t) => t.id)); // ล้างข้อมูลที่ไม่ตรงกับคลังคำปัจจุบัน
    S.vocab.st = Object.fromEntries(Object.entries(S.vocab.st || {}).filter(([k, v]) => ok.has(k) && ['r', 'l', 'n'].includes(v)));
    S.vocab.sess = Object.fromEntries(Object.entries(S.vocab.sess || {}).filter(([, x]) => x && Array.isArray(x.ids) && x.ids.length && x.ids.every((id) => ok.has(id)) && x.i >= 0 && x.i < x.ids.length));
    S.vocab.hist = Array.isArray(S.vocab.hist) ? S.vocab.hist.slice(0, C.flashcard.hist_max) : []; }
  const save = () => localStorage.setItem(KEY, JSON.stringify({ ...S, chat: S.chat.filter((c) => !c.typing) }));
  const P = () => S.profile;

  /* ---------------- Icons ---------------- */
  const I = {
    home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 20h20L12 4z"/><path d="M9 20v-5h6v5"/></svg>',
    health: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2-5 4 10 2-5h6"/></svg>',
    // แท็บห้องเรียน (เดิม "ลงทุน" · เปลี่ยน 10 ธ.ค. 2569): หมวกบัณฑิต
    invest: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 9v6"/></svg>',
    sim: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19l5-6 4 3 7-9"/><path d="M15 7h5v5"/></svg>',
    gear: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    send: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 12l16-8-6 16-2-6z"/></svg>',
    eye: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    book: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/></svg>',
    clip: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/></svg>',
  };

  /** โลโก้: สะพานโค้ง (Saver → Investor) + แท่งเทียนหุ้นขาขึ้น + ลูกศรเติบโต + เหรียญทอง (icons/logo.svg) */
  const logo = (s = 40) => `<img src="icons/logo.svg" width="${s}" height="${s}" alt="CashFaroh" class="logo">`;
  /** สฟิงซ์ (ลบพื้นหลังแล้ว เหลือแค่ตัว) */
  const sphinx = (cls = '') => `<img class="sphinx-cut ${cls}" src="img/sphinx-cut.png" alt="" aria-hidden="true" loading="eager">`;

  /** มาสคอต "ฟาโรห์" ผู้ช่วย AI */
  const pharaoh = (s = 44) => `<svg width="${s}" height="${s}" viewBox="0 0 64 64" aria-hidden="true">
    <defs><clipPath id="nm${s}"><path d="M8 58 L14 24 Q16 8 32 7 Q48 8 50 24 L56 58 L44 54 L42 30 L22 30 L20 54Z"/></clipPath></defs>
    <g clip-path="url(#nm${s})"><rect width="64" height="64" fill="#F2A91A"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<rect y="${10 + i * 6}" width="64" height="3" fill="#22408F"/>`).join('')}</g>
    <ellipse cx="32" cy="34" rx="11" ry="13" fill="#D99A5B"/>
    <rect x="20" y="20" width="24" height="5" rx="1.5" fill="#FFC94A"/>
    <path d="M32 13 q4 3 0 8 q-4-5 0-8z" fill="#12A374"/>
    <path d="M24 32 h6 M34 32 h6" stroke="#2B1606" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M22 33 q-2 1-3 0 M42 33 q2 1 3 0" stroke="#2B1606" stroke-width="1.5" fill="none"/>
    <path d="M28 41 q4 2.5 8 0" stroke="#7A3A12" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <rect x="29" y="46" width="6" height="11" rx="2" fill="#F2A91A"/><path d="M29 49h6M29 52h6M29 55h6" stroke="#22408F" stroke-width="1.4"/>
  </svg>`;

  /** พีระมิด Readiness (เติมสีจากฐานขึ้นยอดตามคะแนน) */
  function pyramidSVG(score, key) {
    const fillY = 130 - (score / 100) * 118;
    return `<svg viewBox="0 0 150 140" width="150" height="140" role="img" aria-label="Readiness Score ${score}">
      <defs>
        <linearGradient id="pg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#EE6F1E"/><stop offset=".6" stop-color="#F2A91A"/><stop offset="1" stop-color="#FFC94A"/></linearGradient>
        <clipPath id="pc"><path d="M8 130 L75 12 L142 130Z"/></clipPath>
      </defs>
      <path d="M8 130 L75 12 L142 130Z" fill="#F6E3BF"/>
      <g clip-path="url(#pc)">
        <rect x="0" y="${fillY}" width="150" height="${140 - fillY}" fill="url(#pg)"><animate attributeName="y" from="130" to="${fillY}" dur="1s" fill="freeze"/></rect>
        <path d="M75 12 L142 130 L100 130Z" fill="#000" opacity=".1"/>
        ${[40, 70, 100].map((y) => `<line x1="0" y1="${y}" x2="150" y2="${y}" stroke="#FFF6E3" stroke-width="2"/>`).join('')}
        ${[[30, 115], [60, 115], [90, 115], [120, 115], [45, 85], [75, 85], [105, 85], [60, 55], [90, 55]].map(([x, y]) => `<line x1="${x}" y1="${y - 15}" x2="${x}" y2="${y + 15}" stroke="#FFF6E3" stroke-width="1.2" opacity=".6"/>`).join('')}
      </g>
      <path d="M75 12 L88 35 L62 35Z" fill="${key === 'ready' ? '#2FE0A6' : '#E8D3A8'}" class="${key === 'ready' ? 'cap-glow' : ''}"/>
      ${key === 'ready' ? '<circle cx="75" cy="8" r="5" fill="#2FE0A6" class="cap-glow"/>' : ''}
    </svg>`;
  }

  /* ---------------- Router ---------------- */
  let route = 'home';
  const sheetState = { open: null };

  function go(r) { if (r !== route) trinityTick = false; route = r; renderedRoute = null; render(); const sc = document.querySelector('.screen'); if (sc) sc.scrollTop = 0; }
  window.addEventListener('hashchange', () => {
    const r = location.hash.slice(1);
    if (r && r !== route && SCREENS[r]) { if (r === 'assess') startAssess(); go(r); }
  });

  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $app.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  function nav() {
    const items = [['home', 'หน้าหลัก', I.home], ['health', 'สุขภาพ', I.health], ['coach', 'AI ฟาโรห์', pharaoh(30)], ['discover', 'ห้องเรียน', I.invest], ['sim', 'จำลอง', I.sim]];
    return `<nav class="nav" aria-label="เมนูหลัก">${items.map(([r, l, ic]) =>
      `<button data-go="${r}" class="${r === 'coach' ? 'mid' : ''} ${route === r ? 'on' : ''}" ${route === r ? 'aria-current="page"' : ''}>${r === 'coach' ? `<span class="bub">${ic}</span>` : ic}${l}</button>`).join('')}</nav>`;
  }

  function hero({ eyebrow, title, sub, back, extra = '', art = false, cls = '' }) {
    return `<header class="hero ${art ? 'with-art' : ''} ${cls}">${art ? sphinx('hero-art') : ''}
      <div class="hero-top">
        ${back ? `<button class="icon-btn" data-go="${back}" aria-label="ย้อนกลับ">${I.back}</button>` :
        `<div class="brand">${logo(40)}<div><div class="brand-name">Cash<span>Faroh</span></div><div class="brand-sub">Bridge the Gap from Saver to Investor</div></div></div>`}
        <button class="icon-btn" data-go="settings" aria-label="ตั้งค่าและข้อมูล">${I.gear}</button>
      </div>
      ${eyebrow ? `<div class="eyebrow" style="margin-top:14px">${eyebrow}</div>` : ''}
      ${title ? `<h1 ${eyebrow ? 'style="margin-top:2px"' : ''}>${title}</h1>` : ''}
      ${sub ? `<p>${sub}</p>` : ''}${extra}
    </header>`;
  }

  /* =================== โหมดปกป้องการเงิน (ผู้มีภาระหนี้ / สถานะ Preparing) ===================
   * กฎของระบบ: ผู้ใช้สถานะ Preparing จะไม่ถูกชวนลงทุนหรือเปิดบัญชี
   * - ซ่อนปุ่มเปิดบัญชีทุกจุด · หน้าเปิดบัญชีล็อก (ready())
   * - AI แนบคำเตือน "จัดการหนี้ก่อน" เมื่อถามเรื่องหุ้น/ลงทุน (coach.js)
   * - สาเหตุหนี้: ปุ่มแผนจัดการหนี้ (ช่องทางคลินิกแก้หนี้ / 1213 ยังอยู่ในหน้าส่งต่อ Trinity ไม่ได้ และบทเรียน L7) */
  function protectNote(st, where = 'discover') {
    if (st.key !== 'preparing') return '';
    return `<section class="callout protect" style="margin-bottom:12px">
      <b>🛡️ โหมดปกป้องการเงินเปิดอยู่</b><br>
      <span class="small">ตอนนี้คุณอยู่<b>${esc(C.terms.level.preparing)}</b> (${esc(st.reasons[0] || '')}) แอปจะ<b>ยังไม่ชวนลงทุนหรือเปิดบัญชี</b>จนกว่าพื้นฐานการเงินจะพร้อม${where === 'discover' ? ' ห้องเรียนกราฟด้านล่างใช้เพื่อการเรียนรู้เท่านั้น' : ''}</span>
      ${st.debtHelp ? debtPlanLinks() : budgetLinks()}</section>`;
  }
  /** โหมดปกป้องที่สาเหตุมาจากหนี้: ปุ่มแผนจัดการหนี้อย่างเดียว (ทีมให้เอาคลินิกแก้หนี้และ 1213 ออกจากกล่องนี้ 9 ธ.ค.) */
  function debtPlanLinks() {
    return `<div class="row" style="flex-wrap:wrap;gap:8px;margin-top:8px">
        <button class="btn btn-gold btn-sm" data-ask="จัดการหนี้ยังไงดี">📋 แผนจัดการหนี้ของฉัน</button>
      </div>`;
  }
  /** โหมดปกป้องที่สาเหตุไม่ใช่หนี้ (ไม่มีรายได้ / ขาดดุล / คะแนนต่ำ): แผนจัดงบแทนช่องทางแก้หนี้ */
  function budgetLinks() {
    return `<div class="row budget-links" style="flex-wrap:wrap;gap:8px;margin-top:8px">
        <button class="btn btn-gold btn-sm" data-ask="ช่วยวางแผนออมเงินหน่อย">📋 แผนจัดงบของฉัน</button>
        <button class="btn btn-ghost btn-sm" data-go="health">ดูรายรับ-รายจ่าย</button>
      </div>`;
  }
  /** แถบคะแนน 6 หมวด (ได้ x / เต็ม) · ชื่อไทยนำ อังกฤษตามเล็ก ๆ · ตัวเลขจาก E.score */
  function catBars(p) {
    const sc = E.score(p);
    return `<div class="cat-bars" role="list" aria-label="คะแนน 6 หมวด">${sc.categories.map((c) => { const r = c.max ? c.got / c.max : 0; return `<div class="cat-bar" role="listitem" aria-label="${esc(c.th)} ${c.got} จาก ${c.max} คะแนน">
      <div class="row between"><span class="cat-name"><b>${esc(c.th)}</b> <small>${esc(c.en)}</small></span><span class="num small"><b>${c.got}</b><span class="muted">/${c.max}</span></span></div>
      <div class="bar ${r >= 1 ? 'green' : r >= 0.5 ? '' : 'low'}"><i style="width:${Math.round(r * 100)}%"></i></div></div>`; }).join('')}</div>`;
  }
  /** ผู้ใช้ที่ยังไม่ได้ตอบข้อความเพียงพอของรายได้ (ทำแบบประเมินชุดเดิม 8 ข้อ): คะแนนข้อนี้ = 0 · ชวนตอบข้อเดียว */
  const ADQ_Q = D.questions.find((q) => q.key === 'adequacy');
  function adequacyAsk(p) {
    if (p.adequacy || (p.assessV2 && !S.v12InviteDone)) return '';
    return `<section class="callout gold small adequacy-ask" role="note"><b>📝 มีคำถามใหม่ 1 ข้อ: ความเพียงพอของรายได้</b><br>คะแนนตอนนี้ยังไม่รวมข้อนี้ (นับเป็น 0 จาก ${C.scoring.adequacy.max} คะแนนในหมวดกระแสเงินสด) ตอบข้อ ${ADQ_Q.n} ข้อเดียว คำตอบเดิมข้ออื่นยังอยู่ครบ
      <div class="row" style="margin-top:8px"><button class="btn btn-gold btn-sm" data-act="ask-adequacy">ตอบข้อ ${ADQ_Q.n} →</button></div></section>`;
  }
  /** ช่องทางช่วยเรื่องหนี้ (ศคง. 1213 + คลินิกแก้หนี้) ใช้ในโหมดปกป้องและเมื่อส่งต่อ Trinity ไม่ได้ */
  function helpLinks() {
    return `<div class="row" style="flex-wrap:wrap;gap:8px;margin-top:8px">
        <button class="btn btn-gold btn-sm" data-ask="จัดการหนี้ยังไงดี">📋 แผนจัดการหนี้ของฉัน</button>
        <a class="btn btn-ghost btn-sm" href="https://www.debtclinicbysam.com/" target="_blank" rel="noopener noreferrer">🏥 คลินิกแก้หนี้</a>
        <a class="btn btn-ghost btn-sm" href="tel:1213">☎ ศคง. ธปท. 1213</a>
      </div><div class="tiny" style="margin-top:6px">ที่มา: <a href="https://www.bot.or.th/th/news-and-media/news/news-20230428.html" target="_blank" rel="noopener noreferrer">ธปท. เรื่องคลินิกแก้หนี้</a> (คลังความรู้ CashFaroh: หนี้และทางช่วยเหลือ)
      </div>`;
  }
  /** ทิปรายได้ไม่แน่นอน (แสดงเฉพาะ irregular_income_types) · ตัวเลขจาก E.irregularTip */
  function irregularTipCard(p) {
    const t = E.irregularTip(p);
    if (!t) return '';
    const ex = t.hasIncome
      ? `เช่น ได้ค่าจ้าง ${b(t.income)} กันไว้ ${pc(t.rate)} = <b>${b(t.amount)}</b>`
      : `เช่น ได้ค่าจ้างครั้งไหน กันไว้ ${pc(t.rate)} ของครั้งนั้นก่อนใช้ (กรอกรายได้ต่อเดือนในหน้าสุขภาพการเงินเพื่อดูตัวอย่างเป็นบาท)`;
    return `<section class="callout gold small irregular-tip" aria-label="ทิปรายได้ไม่แน่นอน"><b>💼 ${t.mixed ? 'รายได้หลายทาง (เงินเดือน + รายได้ไม่แน่นอน)' : 'รายได้ไม่แน่นอน'}${p.incomeDetail ? ` (${esc(p.incomeDetail)})` : ''}:</b> ลองกันเงินเป็น % ของเงินที่ได้รับแต่ละครั้ง ${ex} · เดือนไหนไม่มีเงินเข้าก็ไม่ผิดแผน
      <div style="margin-top:6px">เกณฑ์เงินสำรองขั้นต่ำของคุณคือ <b>${t.minMonths} เดือน</b>ของค่าใช้จ่าย ${t.irregular ? `(รายได้ประจำใช้ ${t.regularMinMonths} เดือน)` : `(มีเงินเดือนเป็นฐาน · ถ้ารายได้ทั้งหมดไม่แน่นอนใช้ ${t.irregularMinMonths} เดือน)`} <button class="link" data-lesson="L6">📚 บทเรียนเงินสำรอง →</button></div>
      <div class="tiny" style="margin-top:4px">เป็นคำแนะนำเรื่องการออม ไม่ใช่การชี้ชวนผลิตภัณฑ์ · ตัวอย่างใช้รายได้ต่อเดือนของคุณ · คลังความรู้ CashFaroh: เงินสำรองฉุกเฉิน, ธุรกิจและฟรีแลนซ์เบื้องต้น</div></section>`;
  }
  /** ความหมายของ Investing Ready (ข้อความจาก config) · แสดงทุกหน้าที่แสดงสถานะ */
  /** ผู้ใช้ที่เคยทำแบบประเมินชุด 12 ข้อ (ทีมยกเลิกแล้ว · มี p.assessV2 ในเครื่อง): ไม่แปลงข้อมูล ชวนทำชุดปัจจุบันใหม่ 1 ครั้ง */
  function v12Invite(p) {
    if (!p.assessV2 || S.v12InviteDone) return '';
    return `<section class="callout gold small v12-invite" role="note"><b>📝 แบบประเมินเปลี่ยนกลับเป็นชุดเดิมแล้ว</b><br>คำตอบชุด 12 ข้อที่คุณเคยทำจะไม่ถูกนำมาแปลง ลองทำแบบประเมินชุดปัจจุบันใหม่อีกครั้ง เพื่อให้ผลตรงกับข้อมูลของคุณ
      <div class="row" style="margin-top:8px;gap:8px"><button class="btn btn-gold btn-sm" data-go="assess">ทำแบบประเมินใหม่ →</button><button class="btn btn-ghost btn-sm" data-act="v12-dismiss">ไว้ทีหลัง</button></div></section>`;
  }
  function readyNote(style = '') { return `<p class="tiny ready-note" role="note" style="${style}">ℹ️ ${esc(C.ready_meaning_text)}</p>`; }
  /** ข้อความใต้ระดับ: ระดับพร้อมลงทุนเห็นความหมาย Investing Ready (≠ Suitability) · ระดับอื่นเห็นความหมายระดับตัวเองแบบภาษาง่าย
   *  full = บอก "ทำไมคะแนนนี้แต่อยู่ระดับนี้" + ควรทำอะไรต่อ · ไม่พูดถึง Investing Ready กับคนที่ยังไม่ถึง */
  /** "ทำไมได้ X คะแนน แต่อยู่ระดับนี้" เมื่อเงื่อนไขกดระดับต่ำกว่าช่วงคะแนน (E.levelGap) · ไม่ตรงกันจึงแสดง */
  function gapWhy(p, st) {
    const g = E.levelGap(p), L = D.levelExplain[st.key], B = C.status_bands;
    if (!g.limited) return '';
    const target = D.levelExplain[g.scoreKey].name, need = g.scoreKey === 'ready' ? B.ready_min : B.building_min;
    const li = `<ul style="margin:2px 0 4px;padding-left:18px">${g.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`;
    const body = st.key === 'building'
      ? `คะแนน ${st.score} ของคุณถึงเกณฑ์${esc(target)}แล้ว (ต้องได้ ${need} ขึ้นไป) แต่การจะขึ้น${esc(target)}ได้ ต้องไม่มีเรื่องเหล่านี้ค้างอยู่ ซึ่งตอนนี้คุณยังมี:${li}แก้ครบทุกข้อเมื่อไร คุณจะขึ้น${esc(target)}ทันที ไม่ต้องเพิ่มคะแนน`
      : `คะแนน ${st.score} ของคุณถึงเกณฑ์${esc(target)}แล้ว (ต้องได้ ${need} ขึ้นไป) แต่ตอนนี้มีเรื่องเร่งด่วนที่ต้องแก้ก่อน แอปจึงให้อยู่${esc(L.name)}ไว้ก่อน:${li}แก้เรื่องนี้ได้เมื่อไร ระดับของคุณจะขยับขึ้น`;
    return `<div class="gap-why" style="margin:6px 0 8px"><b>ทำไมได้ ${st.score} คะแนน แต่ยังอยู่${esc(L.name)}?</b><br>${body}</div>`;
  }
  /** 3 ระดับแบบการ์ด (ชื่อ + ความหมายสั้น + ช่วงคะแนน) · ระดับของผู้ใช้ไฮไลต์ "คุณอยู่ตรงนี้" */
  function levelCards(st) {
    const B = C.status_bands, range = { preparing: `ต่ำกว่า ${B.building_min} คะแนน`, building: `${B.building_min}–${B.ready_min - 1} คะแนน`, ready: `${B.ready_min} คะแนนขึ้นไป` };
    const en = { preparing: 'Preparing', building: 'Building', ready: 'Investing Ready' };
    return `<div class="level-cards" role="list" aria-label="ระดับความพร้อม 3 ระดับ">${['preparing', 'building', 'ready'].map((k) => `<div role="listitem" class="level-card lc-${k} ${st.key === k ? 'on' : ''}">
        <div class="lc-head"><b>${en[k]}</b><span class="tiny">${esc(C.terms.level_short[k])} · ${range[k]}</span>${st.key === k ? '<span class="lc-you">คุณอยู่ตรงนี้</span>' : ''}</div>
        <div class="lc-mean">${esc(D.levelExplain[k].meaning)}</div></div>`).join('')}</div>`;
  }
  function levelNote(p, st, style = '', full = true, meaning = true) {
    if (st.key === 'ready') return readyNote(style);
    const L = D.levelExplain[st.key], why = gapWhy(p, st);
    return `<div class="level-note small" role="note" style="text-align:left;line-height:1.6;${style}">
        ${meaning ? `<b>${esc(L.name)} คืออะไร</b><br>${esc(L.meaning)}` : ''}${full ? why + `<div style="margin-top:6px"><b>ควรทำอะไรต่อ</b><br>${esc(L.next)}</div>` : ''}
      </div>`;
  }
  /** แผน 3 ข้อตามสถานะ (การกระทำ ไม่ใช่ผลิตภัณฑ์) · ข้อความและตัวเลขจาก E.statusPlan */
  /** ผลประเมิน: ระดับนี้คืออะไร + ควรทำอะไรต่อ (ข้อความจาก D.levelExplain · หัวข้อแผนจาก E.statusPlan) */
  function levelExplainCard(p, st) {
    const L = D.levelExplain[st.key], items = E.statusPlan(p, { invested: S.sim.invested });
    return `<div class="level-explain" style="text-align:left;margin-top:12px">
        <div class="small"><b>ระดับนี้คืออะไร</b> · ${esc(L.name)} (${esc(st.label)})</div>
        <p class="small" style="margin:2px 0 8px;line-height:1.6">${esc(L.meaning)}</p>
        ${gapWhy(p, st)}
        <div class="small"><b>ควรทำอะไรต่อ</b></div>
        <p class="small" style="margin:2px 0 4px;line-height:1.6">${esc(L.next)}</p>
        <ol class="small" style="margin:0;padding-left:20px;line-height:1.7">${items.map((it) => `<li>${esc(it.title)}</li>`).join('')}</ol>
      </div>`;
  }
  function planCard(p) {
    const st = E.status(p), items = E.statusPlan(p, { invested: S.sim.invested });
    return `<section class="card" aria-label="แผน 3 ข้อของคุณ"><h2><span class="glyph">𓋹</span>แผน 3 ข้อสำหรับ${esc(C.terms.level[st.key])}</h2>
      <ol class="plan3">${items.map((it) => `<li><b>${esc(it.title)}</b><div class="small" style="line-height:1.6">${esc(it.detail)}</div>${D.planRoom[it.key] ? `<button class="link" data-room="${D.planRoom[it.key][0]}" data-ch="${D.planRoom[it.key][1]}" data-fromplan="${route}">ไปทำ: อ่านบทเรียน →</button>` : `<button class="link" data-go="${it.go}">ไปทำ →</button>`}${st.key === 'preparing' && D.planLessons[it.key] ? ` · <button class="link" data-lesson="${D.planLessons[it.key]}">📚 บทเรียน: ${esc(D.allLessons.find((L) => L.key === D.planLessons[it.key]).title)} →</button>` : ''}</li>`).join('')}</ol>
      ${st.key === 'preparing' ? startSmallNote() : ''}
      <p class="tiny" style="margin:6px 0 0">ตัวเลขคำนวณจากข้อมูลของคุณโดย${esc(C.terms.engine)} · เป็นการกระทำที่ควรทำ ไม่ใช่คำแนะนำให้ซื้อผลิตภัณฑ์ใด</p></section>`;
  }
  /** "เริ่มเล็ก โตตามฐาน" (ระดับสร้างรากฐาน): ทำ 3 ข้อแล้วค่อยเริ่มจากชั้นฐานของพีระมิด · ระดับความเสี่ยงและตัวอย่างมาจาก config.pyramid */
  function startSmallNote() {
    const t = C.pyramid.tiers[0];
    return `<div class="callout lapis small start-small" style="margin-top:10px"><b>🌱 เริ่มเล็ก โตตามฐาน</b><br>เมื่อทำ 3 ข้อนี้ได้แล้ว ค่อยเริ่มลงทุนจากสินทรัพย์ความเสี่ยงต่ำ (ระดับ ${t.max_risk} ลงมา) เช่น ${esc(t.examples)} ด้วยเงินจำนวนน้อยก่อน แล้วค่อยขยับขั้นเมื่อฐานแน่นขึ้น · ความเสี่ยงต่ำไม่ได้แปลว่าไม่มีความเสี่ยง</div>`;
  }
  /** "ทำไมได้ระดับนี้": เงื่อนไขที่ทำงาน (บอกก่อน) + คะแนนรายหมวด + ระยะทางถึงขั้นถัดไป (คำนวณใน E.explainStatus เท่านั้น) */
  /** กล่องเปิด/ปิดข้อความ (หน้าสุขภาพ): หัวข้อ + สรุป 1 บรรทัด · แตะเพื่อเปิดดูรายละเอียด · จำว่าเปิดไว้ระหว่างใช้งาน */
  const FOLD = {};
  function fold(id, icon, title, sub, inner) {
    return `<details class="fold card" data-fold="${id}" ${FOLD[id] ? 'open' : ''}><summary><span class="fold-ic">${icon}</span><span class="fold-t"><b>${title}</b><span class="tiny">${sub}</span></span><span class="fold-chev" aria-hidden="true">›</span></summary><div class="fold-body">${inner}</div></details>`;
  }
  function whyCard(p, bare = false) {
    const ex = E.explainStatus(p), lv = { preparing: C.terms.prep_prefix, cap: C.terms.cap_prefix };
    const open = bare ? '<div class="why-card" aria-label="ทำไมได้ระดับนี้">' : `<section class="card why-card" aria-label="ทำไมได้ระดับนี้"><h2><span class="glyph">𓂀</span>ทำไมได้${esc(C.terms.level[ex.status.key])}</h2>`;
    return `${open}
      ${ex.conditions.length ? `<div class="callout red small cond-list"><b>🔒 เรื่องที่ต้องแก้ก่อน (แอปดูเรื่องนี้ก่อนคะแนน)</b><ul style="margin:6px 0 0;padding-left:18px;line-height:1.6">${ex.conditions.map((c) => `<li><b>${lv[c.level]}:</b> ${esc(c.text)}</li>`).join('')}</ul></div>`
        : '<div class="callout green small cond-list">✓ ไม่ติดเงื่อนไขจำกัดระดับ ระดับมาจากคะแนนรวม</div>'}
      ${bare ? '' /* หน้าสุขภาพ: ตารางคะแนนรายหมวดอยู่ในกล่อง "คะแนนรายหมวด" แล้ว (เจ้าของงานสั่งตัด 10 ธ.ค.) */ : `<div class="tbl" style="margin-top:10px"><table class="mini why"><tr><th>หมวด</th><th>ของคุณ</th><th>คะแนน</th></tr>
      ${ex.rows.map((r) => `<tr><td>${esc(r.name)}<div class="tiny muted">${esc(r.en)}</div></td><td class="small">${esc(r.value)}</td><td class="num ${r.got >= r.max ? 'pos' : r.got > 0 ? '' : 'neg'}" style="white-space:nowrap">${r.got}/${r.max}</td></tr>`).join('')}
      <tr><td><b>คะแนนรวม</b></td><td class="tiny">${esc(C.terms.level.preparing)} &lt; ${C.status_bands.building_min} · ${esc(C.terms.level.building)} ${C.status_bands.building_min}–${C.status_bands.ready_min - 1} · ${esc(C.terms.level.ready)} ≥ ${C.status_bands.ready_min}</td><td class="num"><b>${ex.score}/100</b></td></tr></table></div>`}
      ${ex.next ? `<div class="callout gold small" style="margin-top:10px"><b>🧭 ทำอะไรเพิ่มจึงจะถึง${esc(ex.nextLabel)}</b><ul style="margin:6px 0 0;padding-left:18px;line-height:1.6">${ex.actions.map((a) => `<li>${esc(a.text)}</li>`).join('')}</ul></div>`
        : `<div class="callout green small" style="margin-top:10px">✓ คะแนนถึง ${C.status_bands.ready_min} และไม่ติดเงื่อนไขจำกัดระดับแล้ว (ขั้นถัดไปคือ${esc(C.terms.suitability)} กับ Trinity ตามความสมัครใจ)</div>`}
      <p class="tiny" style="margin:6px 0 0">คำนวณโดย${esc(C.terms.engine)} ไม่ได้ให้ AI คิดเลข${bare ? '' : ' · <button class="link" data-go="health">ดูตารางเกณฑ์ทุกหมวด →</button>'}</p>${bare ? '</div>' : '</section>'}`;
  }
  /** ส่งต่อ Trinity ไม่ได้: บอกเหตุผล + ช่องทางช่วยเหลือ (โหมดปกป้อง) */
  function trinityBlocked(el) {
    return `<section class="callout protect" aria-label="ส่งต่อ Trinity ไม่ได้"><b>🛡️ ส่งต่อ Trinity ไม่ได้ในตอนนี้</b><br>
      <span class="small">${el.protect ? 'คุณอยู่ใน<b>โหมดปกป้องการเงิน</b> แอปจึงไม่ส่งโปรไฟล์ให้ Trinity และไม่ชวนเปิดบัญชี' : `สถานะตอนนี้คือ <b>${esc(el.status.label)}</b> ส่งต่อ Trinity ได้เมื่อถึง Investing Ready`} · เหตุผล: ${el.reasons.map(esc).join(' · ')}</span>
      ${el.protect ? (el.debtHelp ? helpLinks() : budgetLinks()) : ''}</section>`;
  }

  /* =================== HOME =================== */
  /* =================== HOME (แบบเรียบ: การ์ดสรุป + แถบแตะ + ไอคอนฟังก์ชัน) =================== */
  function home() {
    const p = P(), st = E.status(p), m = E.metrics(p), tasks = E.weeklyTasks(p);
    const stepIdx = { preparing: 0, building: 1, ready: 3 }[st.key] + (st.key === 'building' && p.quizCorrect >= C.quiz_pass ? 1 : 0);
    const steps = ['ตรวจสุขภาพการเงิน', 'สร้างความพร้อม', 'เรียนรู้การลงทุน', 'ลงทุน & ติดตามผล'];
    const efPct = Math.min(100, (m.liquid / Math.max(1, m.emergency_target)) * 100);
    const due = S.lastAssessed ? Math.max(0, C.reassess_months * 30 - Math.floor((Date.now() - S.lastAssessed) / 864e5)) : null;
    const nm = { preparing: 'ฐานพีระมิดยังต้องเสริม เริ่มจากจัดการหนี้และกระแสเงินสด', building: 'คุณกำลังก่อพีระมิดขึ้นไป เติมเงินสำรองและความรู้อีกนิด', ready: 'ยอดพีระมิดทองคำพร้อมแล้ว! ไปทำแบบประเมินความเสี่ยงที่รับได้ (Suitability) ได้เลย' }[st.key];
    const L = D.levelExplain[st.key], plan = E.statusPlan(p, { invested: S.sim.invested });
    // ช่องฟังก์ชัน 2x2: เฉพาะหน้าที่ไม่มีในแถบเมนูล่าง (หน้าหลัก สุขภาพ AI ฟาโรห์ ลงทุน จำลอง อยู่ในแถบล่างแล้ว)
    const grid = [
      ['assess', '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>', 'ประเมินใหม่', due == null ? `${D.questions.length} ข้อ` : (due === 0 ? 'ถึงเวลาประเมินใหม่แล้ว' : `ครั้งถัดไปอีก ${due} วัน`), 'ig-gold'],
      ['mylevel', '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M8.5 12l2 2 4-4"/><path d="M8.5 17h7"/></svg>', 'สิ่งที่ควรทำต่อ', `${plan.length} ข้อสำหรับคุณ`, 'ig-orange'],
      ['discover', I.book, 'บทเรียน', 'ห้องเรียน + แบบทดสอบ', 'ig-green'],
      ['ready', '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/></svg>', 'เปิดบัญชี', 'ขั้นตอนก่อนลงทุนจริง', 'ig-lapis'],
    ];
    return `${hero({ title: `<span class="home-headline">${C.home_headline_lines.map((t) => `<span class="hl-line">${esc(t)}</span>`).join('')}</span>`, art: true, cls: 'home-hero' })}
    <section class="card egypt fade-in home-status">
      <div class="pyramid-wrap">
        ${pyramidSVG(st.score, st.key)}
        <div>
          <div class="tiny">${esc(C.terms.score)}</div>
          <div class="pyr-score">${st.score}<small>/100</small></div>
          <button class="pill pill-go ${st.key}" data-go="levels" aria-label="ดูว่าแต่ละระดับคืออะไร">● ${esc(C.terms.level[st.key])} <span aria-hidden="true">›</span></button>
        </div>
      </div>
      <div class="hs-mean">${esc(L.meaning)}</div>
    </section>
    ${st.key === 'ready' ? readyNote('margin:-6px 4px 10px') : ''}

    ${v12Invite(p)}
    ${adequacyAsk(p)}
    ${protectNote(st, 'home')}


    <div class="icon-grid big" role="list" aria-label="ฟังก์ชันของแอป">
      ${grid.map(([r, ic, t, sub, c]) => `<button role="listitem" class="ig ${c}" data-go="${r}"><span class="ig-ic">${ic}</span><span class="ig-t">${t}</span><span class="ig-s">${sub}</span></button>`).join('')}
    </div>`;
  }

  /* =================== แต่ละระดับคืออะไร (แตะป้ายระดับที่หน้าหลัก) · บอกความหมาย ไม่บอกเกณฑ์ =================== */
  function levels() {
    const st = E.status(P());
    return `${hero({ eyebrow: 'ระดับความพร้อมลงทุน', title: 'แต่ละระดับคืออะไร', sub: 'แอปแบ่งความพร้อมเป็น 3 ระดับ เหมือนสร้างพีระมิดจากฐานขึ้นไปถึงยอด', back: 'home' })}
    ${['preparing', 'building', 'ready'].map((k) => { const L = D.levelExplain[k]; return `<section class="card lv-card lc-${k} ${k === st.key ? 'on' : ''}">
      <div class="lv-head"><span class="pill ${k}">${esc(D.levelName[k])}</span>${k === st.key ? '<span class="lv-here">คุณอยู่ตรงนี้</span>' : ''}</div>
      <h2 class="lv-mean">${esc(L.meaning)}</h2>
      ${L.about.map((t) => `<p>${esc(t)}</p>`).join('')}
    </section>`; }).join('')}
    <button class="btn btn-gold btn-block" data-go="mylevel">ดูสิ่งที่ควรทำต่อสำหรับคุณ</button>`;
  }

  /* =================== ระดับของฉัน (รายละเอียดที่ย้ายออกจากหน้าหลัก) =================== */
  function mylevel() {
    const p = P(), st = E.status(p), m = E.metrics(p);
    const stepIdx = { preparing: 0, building: 1, ready: 3 }[st.key] + (st.key === 'building' && p.quizCorrect >= C.quiz_pass ? 1 : 0);
    const steps = ['ตรวจสุขภาพการเงิน', 'สร้างความพร้อม', 'เรียนรู้การลงทุน', 'ลงทุน & ติดตามผล'];
    const efPct = Math.min(100, (m.liquid / Math.max(1, m.emergency_target)) * 100);
    const due = S.lastAssessed ? Math.max(0, C.reassess_months * 30 - Math.floor((Date.now() - S.lastAssessed) / 864e5)) : null;
    const nm = { preparing: 'ฐานพีระมิดยังต้องเสริม เริ่มจากจัดการหนี้และกระแสเงินสด', building: 'คุณกำลังก่อพีระมิดขึ้นไป เติมเงินสำรองและความรู้อีกนิด', ready: 'ยอดพีระมิดทองคำพร้อมแล้ว! ไปทำแบบประเมินความเสี่ยงที่รับได้ (Suitability) ได้เลย' }[st.key];
    return `${hero({ eyebrow: 'สิ่งที่ควรทำต่อ', title: esc(C.terms.level[st.key]), sub: `${esc(C.terms.score)} ${st.score}/100`, back: 'home' })}
    <section class="card">
      ${levelCards(st)}
      ${st.key === 'ready' ? `<p class="small muted" style="margin:12px 0 6px">${nm}</p>` : ''}
      ${levelNote(p, st, st.key === 'ready' ? 'margin:12px 0 0' : 'margin:12px 0 0', true, false)}
    </section>
    ${planCard(p)}

    <h2 class="sec-title"><span class="glyph">𓉴</span>เส้นทางของคุณ (My Wealth Journey)</h2>
    <section class="card">
      <div class="journey">
        ${steps.map((s, i) => `<div class="j-step ${i < stepIdx ? 'done' : i === stepIdx ? 'now' : ''}" style="width:${100 - i * 11}%"><span class="n">${i < stepIdx ? '✓' : i + 1}</span>${s}${i === 2 && i >= stepIdx ? ` <small class="tiny">(ห้องเรียน ${courseProg().done}/${ROOM.total} บท)</small>` : ''}</div>`).join('')}
      </div>
      <p class="tiny" style="text-align:center;margin:10px 0 0">ไต่ขึ้นทีละขั้น จากฐานสู่ยอดพีระมิด</p>
      <button class="btn btn-lapis btn-block btn-sm" style="margin-top:10px" data-go="learn">${I.book} บทเรียน 1 นาที ${D.allLessons.length} บท · ห้องเรียนของฉัน เรียนจบ ${courseProg().done}/${ROOM.total} บท${p.quizCorrect != null ? ` · แบบทดสอบล่าสุด ${p.quizCorrect}/${C.quiz_total}` : ''}</button>
    </section>

    <section class="card">
      <div class="row between"><h2 style="margin:0"><span class="glyph">𓊝</span>เงินสำรองฉุกเฉิน</h2><span class="tiny">เป้า ${C.emergency_months_target} เดือนของรายจ่าย + ผ่อนหนี้</span></div>
      <div class="row between" style="margin:10px 0 6px"><b class="num" style="font-size:20px">${fmt(m.liquid)}</b><span class="small muted">/ ${fmt(m.emergency_target)} บาท</span></div>
      <div class="bar green"><i style="width:${efPct}%"></i></div>
      <div class="tiny" style="margin-top:6px">${m.noBurn ? 'ยังไม่ได้กรอกรายจ่ายจำเป็น จึงคิดเป็นเดือนไม่ได้' : `มีแล้ว ${m.emergency_months.toFixed(1)} เดือน (เงินสำรอง ÷ (รายจ่าย ${fmt(m.expenses)} + ผ่อนหนี้ ${fmt(m.debt)})) · ขาดอีก ${b(m.emergency_gap)}`}</div>
    </section>


    <div class="grid2" style="margin-top:12px">
      <button class="btn btn-gold" data-go="health">ดูสุขภาพการเงิน</button>
      <button class="btn btn-ghost" data-go="assess">ประเมินอีกครั้ง</button>
    </div>`;
  }

  /* =================== HEALTH CHECK =================== */
  let editing = false;
  function health() {
    const p = P(), m = E.metrics(p), crit = E.criteria(p), pl = E.plan(p), st = E.status(p), sc = E.score(p);
    const max = Math.max(m.income, 1);
    const rows = [['รายได้', m.income, 'var(--green)'], ['ค่าใช้จ่าย', m.expenses, 'var(--orange)'], ['ผ่อนหนี้', m.debt, 'var(--red)'], ['เหลือออม', Math.max(m.leftover, 0), 'var(--gold)']];
    const dsrHigh = C.hard_rules.preparing.find((r) => r.id === 'dsr_high').value, gMax = dsrHigh * 1.6; // ปลายเกจ = 80% เมื่อเกณฑ์ระดับสร้างรากฐาน 50%
    const dsrDeg = m.dsrUnknown ? 180 : Math.min(1, m.dsr / gMax) * 180, tick = (v) => `x1="60" y1="64" x2="${60 + 44 * Math.cos(Math.PI - (v / gMax) * Math.PI)}" y2="${64 - 44 * Math.sin((v / gMax) * Math.PI)}"`;
    const dsrCls = m.dsrUnknown || m.dsr > dsrHigh ? 'neg' : m.dsr > C.max_dti ? 'warn' : 'pos';
    const hc = E.healthCards(p), n100 = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(2));
    const healthBtn = (k, lbl) => `<button class="btn btn-ghost btn-sm gauge-btn" data-room="${D.healthRoom[k][0]}" data-ch="${D.healthRoom[k][1]}" data-fromplan="health">${lbl} →</button>`;
    return `${hero({ eyebrow: '01 · FINANCIAL HEALTH CHECK', title: 'สุขภาพการเงินของคุณ', sub: `ตัวเลขทั้งหมดคำนวณโดย${C.terms.engine}` })}
    <section class="card lift egypt">
      <div class="row between"><h2 style="margin:0">เงินเข้า-ออกต่อเดือน (กระแสเงินสด)</h2><button class="link" data-act="edit">${editing ? 'ปิด' : '✎ แก้ไขตัวเลข'}</button></div>
      ${editing ? editForm(p) : ''}
      <div class="flow" style="margin-top:12px">
        ${rows.map(([n, v, c]) => `<div class="flow-row"><span>${n}</span><div class="bar"><i style="width:${(v / max) * 100}%;background:${c}"></i></div><span class="v">${fmt(v)}</span></div>`).join('')}
      </div>
      ${m.leftover < 0 ? `<div class="callout red small" style="margin-top:10px">⚠️ รายจ่ายรวมผ่อนหนี้เกินรายได้ ${b(-m.leftover)}/เดือน</div>` : ''}
      ${m.debt === 0 && C.scoring.dsr.use_debt_status && (p.unpaidCard || p.arrears) ? `<div class="callout gold small debt-status-note" style="margin-top:10px">ℹ️ ยอดผ่อนต่อเดือนเป็น 0 (DSR 0%) แต่คุณแจ้งไว้ว่า<b>${p.unpaidCard ? 'มีหนี้บัตร/สินเชื่อที่จ่ายไม่เต็มจำนวน' : ''}${p.unpaidCard && p.arrears ? ' และ' : ''}${p.arrears ? 'มีหนี้ค้างชำระเกิน 30 วัน' : ''}</b> ${p.arrears ? 'หมวดภาระหนี้จึงได้ 0 คะแนนและอยู่ระดับสร้างรากฐาน' : `หมวดภาระหนี้จึงได้ × ${C.scoring.dsr.unpaid_card_factor} และยังไม่ถึง Investing Ready`} · ถ้าไม่ใช่ กด <button class="link" data-act="edit">✎ แก้ไขตัวเลข</button> แล้วเอาติ๊กออก</div>` : ''}
    </section>
    ${adequacyAsk(p)}
    ${irregularTipCard(p)}
    <div class="gauges">
      <div class="gauge">
        <svg viewBox="0 0 120 70" width="120" height="70"><path d="M10 64 A50 50 0 0 1 110 64" fill="none" stroke="#FCE9C4" stroke-width="12" stroke-linecap="round"/>
        <path d="M10 64 A50 50 0 0 1 110 64" fill="none" stroke="${dsrCls === 'neg' ? '#D9452F' : dsrCls === 'warn' ? '#E8A33D' : '#12A374'}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(dsrDeg / 180) * 157} 200"/>
        <line ${tick(C.max_dti)} stroke="#3A2412" stroke-width="1.5" stroke-dasharray="3 3"/><line ${tick(dsrHigh)} stroke="#D9452F" stroke-width="1.5" stroke-dasharray="3 3"/></svg>
        <div class="num ${dsrCls === 'warn' ? '' : dsrCls}">${m.dsrUnknown ? 'ไม่มีรายได้' : pc(m.dsr)}</div><div class="gauge-label">ผ่อนหนี้ต่อรายได้</div><div class="tiny">(DSR)</div>
        <p class="small gauge-explain">${m.noIncome ? (m.debt > 0 ? 'มีหนี้ต้องผ่อนแต่ยังไม่มีรายได้ ภาระหนี้จึงถือว่าหนักมาก' : 'ยังไม่มีรายได้ให้คำนวณ') : `ในทุก 100 บาทที่หาได้ ต้องนำไปจ่ายหนี้ <b>${n100(hc.dsr.per100)} บาท</b>`}</p>
        <details class="todo-fold"><summary aria-label="ดูสิ่งที่ควรทำ"><svg class="chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><p class="tiny gauge-todo">👉 ${hc.dsr.level === 'ok' ? `อยู่ในเกณฑ์แล้ว (ไม่เกิน ${n100(hc.dsr.limit100)} บาท) · รักษาระดับนี้ไว้ และไม่ก่อหนี้ใหม่เพิ่ม` : `ควรไม่เกิน ${n100(hc.dsr.limit100)} บาท · ${hc.dsr.level === 'high' ? 'ตอนนี้หนักเกินไป ควรลดหนี้ก่อนเริ่มลงทุน เริ่มจากหนี้ดอกเบี้ยสูง' : 'ตอนนี้เกินเกณฑ์ ลองลดหนี้และไม่ก่อหนี้ใหม่'}`}</p></details>
        ${hc.dsr.level === 'ok' ? '<button class="btn btn-ghost btn-sm gauge-btn" data-jargon="dti">ดูรายละเอียด →</button>' : healthBtn('dsr', 'วิธีปรับปรุง')}
      </div>
      <div class="gauge">
        <div style="display:flex;gap:4px;justify-content:center;align-items:flex-end;height:70px">
          ${Array.from({ length: C.emergency_months_target }, (_, i) => `<i style="width:14px;height:${20 + i * 8}px;border-radius:4px;background:${i < Math.floor(m.emergency_months) ? 'var(--green)' : 'var(--sand-2)'}"></i>`).join('')}
        </div>
        <div class="num">${m.noBurn ? '–' : m.emergency_months.toFixed(1)} <span class="small muted">เดือน</span></div><div class="gauge-label">เงินสำรองฉุกเฉิน</div><div class="tiny">คิดจากรายจ่าย + ผ่อนหนี้</div>
        <p class="small gauge-explain em-explain">${m.noBurn ? 'ยังไม่มีรายจ่ายให้คำนวณ ลองกรอกรายจ่ายต่อเดือน' : m.liquid <= 0 ? 'ยังไม่มีเงินสำรองเลย ถ้ารายได้หยุดจะไม่มีเงินรองรับ' : `ถ้าไม่มีรายได้เข้ามา เงินที่มีอยู่ใช้จ่ายได้ประมาณ <b>${hc.emergency.months < 1 ? `${hc.emergency.days} วัน` : `${hc.emergency.months.toFixed(1)} เดือน`}</b>`}</p>
        <details class="todo-fold"><summary aria-label="ดูสิ่งที่ควรทำ"><svg class="chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><p class="tiny gauge-todo">👉 ${hc.emergency.level === 'target' ? `ถึงเป้าหมาย ${hc.emergency.target} เดือนแล้ว · เงินส่วนที่เกินค่อยเริ่มเรียนรู้การลงทุน` : hc.emergency.level === 'min' ? `ผ่านขั้นต่ำ ${hc.emergency.min} เดือนแล้ว · ค่อย ๆ เติมให้ถึงเป้าหมาย ${hc.emergency.target} เดือน` : `ควรมีอย่างน้อย ${hc.emergency.min} เดือน (เป้าหมาย ${hc.emergency.target} เดือน)${hc.emergency.gapMin > 0 ? ` · ขาดอีกประมาณ ${b(hc.emergency.gapMin)}` : ''} · แบ่งเงินเข้าบัญชีแยกทุกเดือน`}</p></details>
        ${hc.emergency.level === 'target' ? '<button class="btn btn-ghost btn-sm gauge-btn" data-jargon="emergency">ดูรายละเอียด →</button>' : healthBtn('emergency', 'วิธีเพิ่มเงินสำรอง')}
      </div>
    </div>
    <div class="gauges" style="margin-top:10px">
      <div class="gauge"><div class="num ${m.saving_rate >= C.min_saving_rate ? 'pos' : ''}">${m.noIncome ? 'ไม่มีรายได้' : pc(m.saving_rate)}</div><div class="gauge-label">เงินเหลือเก็บต่อรายได้</div><div class="tiny">(อัตราการออม)</div>
        <p class="small gauge-explain">${m.noIncome ? 'ยังไม่มีรายได้ให้คำนวณ' : hc.saving.level === 'none' ? `รายได้ทั้งหมดถูกใช้ไปกับค่าใช้จ่ายและหนี้ ยังไม่มีเงินเหลือเก็บ${hc.saving.short > 0 ? ` · ตอนนี้ใช้เกินรายได้ <b>${b(hc.saving.short)}/เดือน</b>` : ''}` : `ในทุก 100 บาทที่หาได้ เหลือเก็บ <b>${n100(hc.saving.per100)} บาท</b>`}</p>
        <details class="todo-fold"><summary aria-label="ดูสิ่งที่ควรทำ"><svg class="chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><p class="tiny gauge-todo">👉 ${hc.saving.level === 'ok' ? `ผ่านเกณฑ์แล้ว (อย่างน้อย ${n100(hc.saving.min100)} บาท) · ตั้งโอนเงินออมอัตโนมัติทันทีที่เงินเดือนเข้า` : `ควรเหลือเก็บอย่างน้อย ${n100(hc.saving.min100)} บาทจากทุก 100 บาท${hc.saving.needMin > 0 && hc.saving.short === 0 ? ` · ต้องเหลือเพิ่มอีกประมาณ ${b(hc.saving.needMin)}/เดือน` : ''} · ลองจดรายจ่ายแล้วตัดรายการที่ไม่จำเป็น`}</p></details>
        ${healthBtn('saving', 'เคล็ดลับการออม')}
        </div>
      <div class="gauge"><div class="num">${st.score}</div><div class="gauge-label">คะแนนความพร้อม</div><div class="tiny"><span class="st-${st.key}">${esc(C.terms.level[st.key])}</span></div>
        <p class="small gauge-explain">คะแนนประเมินสุขภาพการเงินโดยรวม เพื่อให้รู้ว่าควรเริ่มปรับปรุงตรงไหน</p>
        <details class="todo-fold"><summary aria-label="ดูสิ่งที่ควรทำ"><svg class="chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><p class="tiny gauge-todo">👉 ${hc.issues.length ? `ยังมี ${hc.issues.length} เรื่องที่ควรปรับ ดูสรุปท้ายหน้าว่าควรเริ่มเรื่องไหนก่อน` : 'ตัวเลขหลักผ่านเกณฑ์แล้ว ดูแผนต่อไปของคุณ'}</p></details>
        <button class="btn btn-ghost btn-sm gauge-btn" data-go="mylevel">ดูคำแนะนำส่วนตัว →</button>
        </div>
    </div>
    ${levelNote(p, st, 'margin:8px 2px 0', false)}

    ${fold('why', '🔒', `ทำไมได้${esc(C.terms.level_short[st.key])}`, st.rules.preparing.length + st.rules.cap.length ? `มี ${st.rules.preparing.length + st.rules.cap.length} เรื่องที่ต้องแก้ก่อน · แตะดู` : 'ไม่ติดเรื่องไหน · แตะดูคะแนนรายหมวด', whyCard(p, true))}
    ${fold('crit', '📊', 'คะแนนรายหมวด (6 หมวด · เต็ม 100)', 'คะแนนของคุณแต่ละหมวด · แตะดู', `<div class="crit-table">
      ${crit.map((c) => `<div class="crit"><span class="badge ${c.state}">${c.got}/${c.max}</span><div><div class="t">${esc(c.name)}</div>
        <div class="d crit-you"><b>ของคุณ:</b> ${esc(c.short || c.value)}</div>
        <details class="mini-fold crit-more"><summary>สูตรและเกณฑ์</summary><div class="d"><b>สูตร:</b> ${esc(c.formula)}</div><div class="d"><b>เกณฑ์:</b> ${esc(c.rule)}</div><div class="d"><b>วิธีคิดของคุณ:</b> ${esc(c.value)}</div>
        ${(C.scoring_sources[c.id] || []).map((x) => `<div class="d src">📚 ${esc(x.text)} · ${x.publisher ? esc(x.publisher) : `<span class="neg">${esc(C.sources_unverified_text)}</span>`} <a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">ดูหน้าเว็บ</a> · ${esc(C.sources_note)}</div>`).join('') || `<div class="d src muted">เกณฑ์ของ CashFaroh (ตั้งค่าใน config.js)</div>`}</details></div></div>`).join('')}
      <details class="mini-fold crit-more" style="margin-top:12px"><summary>เงื่อนไขจำกัดระดับทั้งหมด (ตรวจก่อนคะแนน)</summary>
      <ul class="hard-rules small">${[['preparing', C.terms.prep_prefix], ['cap', C.terms.cap_prefix]].map(([lv, th]) => (lv === 'preparing' ? C.hard_rules.preparing : C.hard_rules.cap_building).map((r) => { const on = st.rules[lv].some((x) => x.id === r.id); return `<li class="${on ? 'on' : ''}">${on ? '✕' : '✓'} <b>${th}:</b> ${esc(E.ruleLabel(r, p))}${on ? ' ← ของคุณติดข้อนี้' : ''}</li>`; }).join('')).join('')}</ul></details>
    </div>`)}

    <section class="callout gold health-sum">
      <div class="q-sec">💡 สรุปสั้น ๆ สำหรับคุณ</div>
      <p class="small" style="margin:4px 0 8px;line-height:1.7">${hc.issues.length ? `ตอนนี้ยังต้องปรับ ${hc.issues.map((k) => ({ dsr: 'ภาระหนี้ยังสูง', emergency: 'เงินสำรองยังน้อย', saving: hc.saving.level === 'none' ? 'ยังไม่มีเงินเหลือเก็บ' : 'เงินเหลือเก็บยังน้อย' })[k]).join(' · ')}` : 'ตัวเลขหลักทั้ง 3 เรื่อง (หนี้ เงินสำรอง เงินเหลือเก็บ) ผ่านเกณฑ์แล้ว'}</p>
      <b>🧭 ควรเริ่มจาก: ${esc(pl.steps[0]?.title || 'ทำ Suitability')}</b><br>${esc(pl.steps[0]?.detail || '')}
      <div style="margin-top:10px" class="row"><button class="btn btn-lapis btn-sm" data-ask="อยากเริ่มลงทุน ต้องทำอะไรก่อน">${pharaoh(22)} ให้ AI ฟาโรห์อธิบาย</button></div>
    </section>`;
  }

  function editForm(p) {
    const f = [['income', 'รายได้/เดือน'], ['expenses', 'ค่าใช้จ่ายจำเป็น/เดือน'], ['debt', 'ผ่อนหนี้รวม/เดือน'], ['liquid', 'เงินที่ถอนได้ทันที']];
    return `<form data-form="edit" style="margin-top:12px">${f.map(([k, l]) => `<div class="field"><label for="f-${k}">${l}</label><div class="input-wrap"><input class="input" id="f-${k}" name="${k}" inputmode="numeric" value="${p[k]}"><span class="unit">บาท</span></div></div>`).join('')}
      ${C.scoring.dsr.use_debt_status ? `      <div class="field"><span class="small"><b>สถานะหนี้</b> (แบบประเมินข้อ 4 · ไม่ติ๊ก = ไม่มี จ่ายครบทุกงวด)</span>
        <label class="row small" style="gap:8px;margin-top:6px"><input type="checkbox" name="unpaidCard" ${p.unpaidCard ? 'checked' : ''}>มีหนี้บัตร/สินเชื่อที่จ่ายไม่เต็มจำนวน</label>
        <label class="row small" style="gap:8px;margin-top:6px"><input type="checkbox" name="arrears" ${p.arrears ? 'checked' : ''}>มีหนี้ค้างชำระเกิน 30 วัน</label></div>` : ''}
      <button class="btn btn-green btn-block" type="submit">บันทึกและคำนวณใหม่</button></form>`;
  }

  /* =================== ASSESSMENT (9 ข้อ · 5 หน้า หน้าละ 2 ข้อ แบบเลื่อนลง ≈ 3 นาที) ===================
   * ตรรกะคำนวณ/เกณฑ์อยู่ใน engine.js + config.js เหมือนเดิม · หน้านี้แค่เก็บคำตอบแล้วแปลงเป็นค่าโปรไฟล์ชุดเดิม
   * คำตอบที่ยังทำไม่จบเก็บใน S.assessDraft (localStorage 'cashfaroh.v1') → ปิดแอปแล้วกลับมาทำต่อได้ */
  const QK = Object.fromEntries(D.questions.map((q) => [q.key, q]));
  const AS = { page: 0, ans: {}, multi: {}, exact: {}, parts: {}, detail: '', pre: {}, done: false, note: {} };
  // ตัวเลขจริงที่กรอกเอง (ไม่บังคับ): income = ช่องเดิม · debt / liquid = กรอบเด้งใต้ช่วงที่เลือก (exactBox)
  const EXACT_KEYS = ['income', 'debt', 'liquid'];
  const DRAFT_KEYS = ['page', 'ans', 'multi', 'exact', 'parts', 'detail'];
  /** ตัวเลือกที่ตรงกับโปรไฟล์ปัจจุบัน (ทำซ้ำได้เร็ว) */
  function matchOption(options, key, p) {
    return options.findIndex((o) => o.range
      ? p[key] != null && +p[key] >= o.range[0] && +p[key] < o.range[1]
      : Object.entries(o.set).every(([k, v]) => p[k] === v));
  }
  /** แหล่งรายได้ที่ติ๊ก → incomeType ที่ engine ใช้ (เกณฑ์เงินสำรองตาม config.irregular_income_types) */
  function incomeTypeOf(src) {
    if (!src || !src.length) return null;
    const irr = src.filter((v) => v !== 'salary');
    if (!irr.length) return 'salary';
    if (src.includes('salary')) return C.mixed_income_type;
    return irr.length === 1 ? irr[0] : 'irregular';
  }
  function incomeSourcesOf(p) {
    if (Array.isArray(p.incomeSources) && incomeTypeOf(p.incomeSources) === p.incomeType) return [...p.incomeSources];
    if (p.incomeType === C.mixed_income_type) return ['salary', 'irregular'];
    return QK.incomeType.options.some((o) => o.set.incomeType === p.incomeType) ? [p.incomeType] : [];
  }
  /** ประเภทที่เคยลงทุน → experience ชุดเดิม (ไม่ใช้คิดคะแนน ใช้เป็นบริบทเท่านั้น) */
  function experienceOf(has, types) {
    if (has == null) return null;
    if (has === 0) return 'none';
    if (!types.length) return null;
    if (types.length >= 2) return types.every((t) => t === 'stock' || t === 'etf') ? 'stock' : 'multi';
    return { fund: 'fund', stock: 'stock', etf: 'stock' }[types[0]] || 'other';
  }
  function experienceTypesOf(p) {
    if (Array.isArray(p.experienceTypes)) return [...p.experienceTypes];
    return { fund: ['fund'], stock: ['stock'], multi: ['fund', 'stock'] }[p.experience] || [];
  }
  const partsSum = (parts) => Object.values(parts || {}).reduce((a, v) => a + (Math.max(0, Math.round(+v || 0))), 0);
  const exactRaw = (k = 'income') => String((AS.exact || {})[k] || '').replace(/[^\d]/g, '');
  const exactNum = (k = 'income') => Math.max(0, Math.round(+exactRaw(k) || 0));
  const hasExact = (k) => exactRaw(k) !== '';
  /** ช่วงที่ตัวเลขนี้อยู่ (ลำดับตัวเลือก) · -1 = ไม่อยู่ในช่วงใด */
  const rangeOf = (k, n) => matchOption(QK[k].options, k, { [k]: n });
  function startAssess() {
    const p = P();
    Object.assign(AS, { page: 0, ans: {}, multi: {}, exact: {}, parts: {}, detail: p.incomeDetail || '', pre: {}, done: false, note: {} });
    if (S.lastAssessed) {
      ['income', 'debt', 'adequacy', 'liquid', 'horizon', 'drawdown'].forEach((k) => { const i = matchOption(QK[k].options, k, p); if (i >= 0) AS.ans[k] = i; });
      AS.multi.incomeType = incomeSourcesOf(p);
      // ตัวเลขจริงที่แก้ไว้ในหน้าสุขภาพการเงิน (ไม่ใช่ค่ากลางของช่วง) → แสดงในช่องกรอกเอง
      EXACT_KEYS.forEach((k) => { if (AS.ans[k] != null && +p[k] !== QK[k].options[AS.ans[k]].set[k]) AS.exact[k] = String(Math.round(+p[k] || 0)); });
      const ep = p.expenseParts && partsSum(p.expenseParts) === Math.round(+p.expenses || 0) ? p.expenseParts : (+p.expenses > 0 ? { other: Math.round(+p.expenses) } : {});
      AS.parts = { ...ep };
      if (p.experience) { AS.ans.expHas = p.experience === 'none' ? 0 : 1; AS.multi.experienceTypes = experienceTypesOf(p); }
    }
    AS.pre = JSON.parse(JSON.stringify({ ans: AS.ans, multi: AS.multi, exact: AS.exact, parts: AS.parts }));
    // คำตอบที่ค้างไว้ (ยังไม่กดดูผล) → ทำต่อจากเดิม
    const dr = S.assessDraft;
    if (dr && Date.now() - (dr.t || 0) < 7 * 864e5) DRAFT_KEYS.forEach((k) => { if (dr[k] != null) AS[k] = JSON.parse(JSON.stringify(dr[k])); });
    if (typeof AS.exact !== 'object' || !AS.exact) AS.exact = AS.exact ? { income: String(AS.exact) } : {}; // คำตอบค้างรูปแบบเดิม (รายได้ช่องเดียว)
    AS.page = Math.min(Math.max(0, AS.page | 0), D.assessPages.length - 1);
  }
  function saveDraft() {
    S.assessDraft = { t: Date.now(), ...JSON.parse(JSON.stringify(Object.fromEntries(DRAFT_KEYS.map((k) => [k, AS[k]])))) };
    save();
  }
  function answered(key) {
    switch (key) {
      case 'incomeType': return (AS.multi.incomeType || []).length > 0;
      case 'income': return AS.ans.income != null || exactNum() > 0;
      case 'expenses': return partsSum(AS.parts) > 0;
      case 'debt': return AS.ans.debt != null;
      case 'experience': return experienceOf(AS.ans.expHas, AS.multi.experienceTypes || []) != null;
      default: return AS.ans[key] != null;
    }
  }
  const showDetail = () => (AS.multi.incomeType || []).some((v) => v !== 'salary');
  const optBtn = (attr, on, label, ex, chk) => `<button class="opt${chk ? ' chk' : ''} ${on ? 'on' : ''}" ${attr} ${chk ? `role="checkbox" aria-checked="${on}"` : `aria-pressed="${on}"`}><span class="rd"></span><span class="ol">${label}${ex ? `<small class="ex">${ex}</small>` : ''}</span></button>`;
  function qBody(q) {
    const v = AS.ans[q.key];
    switch (q.kind) {
      case 'multi': {
        const on = AS.multi[q.key] || [];
        return `<div class="opt-grid">${q.options.map((o) => optBtn(`data-qm="${q.key}:${o.set[q.key]}"`, on.includes(o.set[q.key]), o.l, o.ex, true)).join('')}</div>
          ${showDetail() ? `<label class="q-detail" for="q-detail"><span class="small"><b>${esc(q.detail.label)}</b> <span class="tiny">(ไม่บังคับ)</span></span>
            <input id="q-detail" type="text" maxlength="${q.detail.max}" placeholder="${esc(q.detail.placeholder)}" value="${esc(AS.detail || '')}" data-qdetail="1" autocomplete="off"></label>` : ''}`;
      }
      case 'parts': {
        const sum = partsSum(AS.parts);
        return `<div class="q-parts">${q.parts.map((x) => `<label class="q-part"><span><b>${x.l}</b><small class="ex">${x.ex}</small></span>
            <input type="text" inputmode="numeric" placeholder="0" value="${AS.parts[x.k] ? Math.round(+AS.parts[x.k]) : ''}" data-qpart="${x.k}" aria-label="${x.l} (บาท/เดือน)" autocomplete="off"></label>`).join('')}</div>
          <div class="q-total"><span>รวมรายจ่ายจำเป็น</span><b data-qtotal>${fmt(sum)}</b><span>บาท/เดือน</span></div>`;
      }
      case 'has': {
        const types = AS.multi.experienceTypes || [];
        return `<div class="opt-grid two">${q.has.map((h, k) => optBtn(`data-qo="expHas:${k}"`, AS.ans.expHas === k, h.l)).join('')}</div>
          ${AS.ans.expHas === 1 ? `<div class="q-sub"><div class="small"><b>เคยลงทุนอะไรบ้าง</b> <span class="tiny">(เลือกได้มากกว่า 1 ข้อ)</span></div>
            <div class="opt-grid two">${q.types.map(([t, l]) => optBtn(`data-qm="experienceTypes:${t}"`, types.includes(t), l, '', true)).join('')}</div></div>` : ''}`;
      }
      default: {
        // กรอบตัวเลขจริง: เด้งใต้ช่วงที่เลือก · ตัวเลือกที่เป็น 0 (ไม่มีหนี้) ไม่มีกรอบ · alwaysBox (ข้อ 4) = แสดงตลอดเหมือนข้อ 2
        const mid = v != null ? q.options[v].set[q.key] : 0, xOn = q.exactBox && (q.alwaysBox || (v != null && mid > 0));
        const xBox = xOn ? `<label class="q-detail q-exact q-xbox" for="qx-${q.key}"><span class="small"><b>${q.alwaysBox ? 'หรือกรอกตัวเลขเอง (บาท/เดือน)' : 'ใส่ตัวเลขจริง (บาท)'}</b> <span class="tiny">${q.alwaysBox ? '(ไม่บังคับ · ถ้ากรอก แอปเลือกช่วงให้อัตโนมัติ และใช้ตัวเลขนี้แทนค่ากลางของช่วง)' : `— ไม่ใส่ก็ได้ (ไม่ใส่ = ใช้ค่ากลางของช่วง ${fmt(mid)} บาท)`}</span></span>
            <input id="qx-${q.key}" type="text" inputmode="numeric" placeholder="เช่น ${fmt(mid > 0 ? mid : 8000)}" value="${hasExact(q.key) ? fmt(exactNum(q.key)) : ''}" data-qx="${q.key}" autocomplete="off" aria-describedby="qxn-${q.key}">
            <span class="tiny q-xnote" id="qxn-${q.key}" role="status" aria-live="polite">${esc(AS.note[q.key] || '')}</span></label>` : '';
        return `${q.unit ? `<p class="tiny q-note">หน่วย: ${q.unit} · เลือกช่วงที่ใกล้เคียง</p>` : ''}
          <div class="opt-grid ${q.options.length > 4 && !q.why && !q.oneCol ? 'two' : ''}">${q.options.map((o, k) => optBtn(`data-qo="${q.key}:${k}"`, v === k, o.l, o.ex)).join('')}</div>
          ${xBox}
          ${q.exact ? `<label class="q-detail q-exact" for="q-exact"><span class="small"><b>หรือกรอกตัวเลขเอง</b> <span class="tiny">(ไม่บังคับ · ถ้ากรอก ใช้ตัวเลขนี้แทนค่ากลางของช่วง)</span></span>
            <input id="q-exact" type="text" inputmode="numeric" placeholder="เช่น 23,500" value="${hasExact('income') ? fmt(exactNum()) : ''}" data-qexact="1" autocomplete="off"></label>` : ''}
          `;
      }
    }
  }
  function assessProgress() {
    const total = D.questions.length, done = D.questions.filter((q) => answered(q.key)).length;
    return { total, done, left: (total - done) * D.SECONDS_PER_QUESTION, pageOk: D.assessPages[AS.page].every(answered) };
  }
  function assess() {
    if (AS.done) return assessResult();
    const pages = D.assessPages.length, keys = D.assessPages[AS.page], qs = keys.map((k) => QK[k]), sec = D.sections.find((s) => s.id === qs[0].sec);
    const pr = assessProgress(), last = AS.page === pages - 1;
    const nos = qs.map((q) => q.n), noTxt = nos.length > 1 ? `${nos[0]}–${nos[nos.length - 1]}` : `${nos[0]}`;
    return `${hero({ eyebrow: `แบบประเมินความพร้อม · ข้อ ${noTxt}/${pr.total}`, title: `${sec.icon} ${sec.name}`, back: 'home' })}
      ${qs.map((q) => `<section class="card q-card ${answered(q.key) ? 'done' : ''}" data-qcard="${q.key}" aria-labelledby="qt-${q.key}">
        <div class="q-num"><span class="q-no">ข้อ ${q.n}/${pr.total}</span><span class="q-ok" aria-hidden="true">✓</span></div>
        <div class="q-title" id="qt-${q.key}">${q.q}</div>
        ${q.desc ? `<p class="small q-desc">${q.desc}</p>` : ''}
        ${q.why ? `<button class="link tiny q-why-btn" data-qwhy="${q.key}" aria-expanded="false" aria-controls="qw-${q.key}">ทำไมถามข้อนี้?</button><p class="tiny q-why" id="qw-${q.key}" hidden>${esc(q.why)}</p>` : ''}
        ${qBody(q)}
        ${q.hint ? `<p class="small q-hint" style="margin-top:8px;line-height:1.6">💡 ${q.hint}</p>` : ''}
      </section>`).join('')}
      <div class="grid2">
        <button class="btn btn-ghost" data-act="qprev" ${AS.page === 0 ? 'disabled' : ''}>← ย้อนกลับ</button>
        <button class="btn btn-gold" data-act="qnext" id="qnext" ${pr.pageOk ? '' : 'disabled'}>${last ? 'ดูผลลัพธ์ ✓' : 'หน้าถัดไป →'}</button>
      </div>
      <p class="tiny q-need" style="text-align:center;margin-top:8px" ${pr.pageOk ? 'hidden' : ''}>${keys.length > 1 ? `ตอบให้ครบ ${keys.length} ข้อในหน้านี้ก่อน จึงไปหน้าถัดไปได้` : 'ตอบข้อนี้ก่อน จึงดูผลลัพธ์ได้'}</p>
      <p class="tiny" style="text-align:center;margin-top:12px">${pr.total} ข้อ ${pages} หน้า · กด "หน้าถัดไป" เมื่อตอบครบ · ควิซความรู้อยู่ในห้องเรียนของฉัน (แท็บห้องเรียน) · ${esc(C.terms.suitability)} ทำเมื่อถึง${esc(C.terms.level_short.ready)}</p>`;
  }
  /** อัปเดตแถบความคืบหน้า/ปุ่มถัดไป โดยไม่วาดหน้าใหม่ (ระหว่างพิมพ์ตัวเลข ช่องกรอกไม่หลุดโฟกัส) */
  function assessPatch() {
    const pr = assessProgress(), $ = (s) => document.querySelector(s);
    const bar = $('.q-bar'); if (bar) { bar.setAttribute('aria-valuenow', pr.done); bar.firstElementChild.style.width = (pr.done / pr.total) * 100 + '%'; }
    if ($('[data-qdone]')) $('[data-qdone]').textContent = `ตอบแล้ว ${pr.done}/${pr.total} ข้อ`;
    if ($('#qnext')) $('#qnext').disabled = !pr.pageOk;
    if ($('.q-need')) $('.q-need').hidden = pr.pageOk;
    document.querySelectorAll('[data-qcard]').forEach((c) => c.classList.toggle('done', answered(c.dataset.qcard)));
  }
  function finishAssess() {
    const p = P(), pre = AS.pre, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    // ข้อที่ไม่ได้เปลี่ยนคำตอบ เก็บตัวเลขเดิมไว้ (อาจเป็นตัวเลขจริงที่แก้ในหน้าสุขภาพการเงิน)
    const src = AS.multi.incomeType || [];
    if (!same(src, pre.multi.incomeType) || p.incomeType == null) { p.incomeType = incomeTypeOf(src); p.incomeSources = [...src]; }
    const pex = pre.exact || {};
    if (exactNum() > 0) { if (exactRaw('income') !== String(pex.income || '').replace(/[^\d]/g, '') || AS.ans.income !== pre.ans.income) p.income = exactNum(); }
    else if (AS.ans.income !== pre.ans.income || pex.income) Object.assign(p, QK.income.options[AS.ans.income].set);
    // ผ่อนหนี้ / เงินสำรอง: ตัวเลขจริงที่กรอก (0 ได้) · ไม่กรอก = ค่าตัวแทนของช่วง
    ['debt', 'liquid'].forEach((k) => {
      const opt = QK[k].options[AS.ans[k]], changed = AS.ans[k] !== pre.ans[k] || exactRaw(k) !== String(pex[k] || '').replace(/[^\d]/g, '');
      if (!changed) return;
      p[k] = hasExact(k) && opt.set[k] > 0 ? exactNum(k) : opt.set[k];
    });
    if (!same(AS.parts, pre.parts)) {
      const parts = Object.fromEntries(Object.entries(AS.parts).map(([k, v]) => [k, Math.max(0, Math.round(+v || 0))]).filter(([, v]) => v > 0));
      p.expenses = partsSum(parts); p.expenseParts = parts;
    }
    ['adequacy', 'horizon', 'drawdown'].forEach((k) => { if (AS.ans[k] !== pre.ans[k] || p[k] == null) Object.assign(p, QK[k].options[AS.ans[k]].set); });
    // คำถามย่อยหนี้ค้างชำระถูกตัดออกจากแบบประเมิน (10 ธ.ค. 2569) · unpaidCard / arrears ในโปรไฟล์คงค่าเดิม แจ้ง/แก้ได้ในหน้าสุขภาพการเงิน
    const types = AS.ans.expHas === 1 ? (AS.multi.experienceTypes || []) : [];
    if (AS.ans.expHas !== pre.ans.expHas || !same(types, pre.multi.experienceTypes || [])) { p.experience = experienceOf(AS.ans.expHas, types); p.experienceTypes = types; }
    // ข้อความอาชีพ (รายได้ไม่แน่นอน) เก็บเฉพาะเมื่อยังเป็นรายได้ไม่แน่นอน · ใช้แสดงผลในเครื่องเท่านั้น
    const det = String(AS.detail || '').trim().slice(0, 60);
    if ((C.irregular_income_types.includes(p.incomeType) || C.irregular_tip_types.includes(p.incomeType)) && det) p.incomeDetail = det; else delete p.incomeDetail;
    ['saving', 'overspend', 'survive', 'insurance', 'goalAmount'].forEach((k) => delete p[k]); // คำถามชุดเก่า ไม่ใช้แล้ว
    delete S.assessDraft;
    if (p.assessV2) { delete p.assessV2; S.v12InviteDone = true; } // คำตอบชุด 12 ข้อที่ยกเลิกแล้ว: ทำชุดปัจจุบันครบแล้วไม่ต้องเก็บ
    S.lastAssessed = Date.now(); S.tasksDone = {}; S.skipAck = {}; S.room.unlock = 0;
    save(); AS.done = true;
  }
  function assessResult() {
    const p = P(), st = E.status(p), m = E.metrics(p);
    return `${hero({ eyebrow: 'ผลการประเมิน', title: 'พีระมิดความพร้อมของคุณ', back: 'home' })}
      <section class="card lift egypt" style="text-align:center">
        <div style="display:flex;justify-content:center">${pyramidSVG(st.score, st.key)}</div>
        <div class="pyr-score" style="margin-top:6px">${st.score}<small>/100</small></div>
        <span class="pill ${st.key}">${esc(C.terms.level[st.key])} · ${st.th}</span>
        ${levelExplainCard(p, st)}
        <ul style="text-align:left;font-size:13px;margin:12px 0 0;padding-left:18px">${st.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <p class="tiny" style="margin:10px 0 0">ตัวเลขมาจากตัวเลขจริงที่คุณกรอก หรือค่ากลางของช่วงที่เลือก · ${esc(C.terms.saving)} ${m.noIncome ? 'คิดไม่ได้ (ไม่มีรายได้)' : pc(m.saving_rate)} · ${esc(C.terms.dsr)} ${m.dsrUnknown ? 'คิดไม่ได้ (ไม่มีรายได้)' : pc(m.dsr)} · เงินสำรอง ${m.noBurn ? 'คิดเป็นเดือนไม่ได้' : m.emergency_months.toFixed(1) + ' เดือน'}ของรายจ่าย + ผ่อนหนี้ (ขั้นต่ำ ${m.emergency_min_months}${m.irregular ? ' เพราะรายได้ไม่แน่นอน' : ''}) · <button class="link" data-go="health">แก้เป็นตัวเลขจริง</button></p>
        ${st.key === 'ready' ? readyNote('text-align:left;margin:8px 0 0') : ''}
      </section>
      ${nextStepCard(p, st)}
      ${protectNote(st, 'assess')}
      ${irregularTipCard(p)}
      ${whyCard(p)}
      ${p.quizCorrect == null || p.quizCorrect < C.quiz_pass ? `<section class="callout lapis small"><b>📝 แบบทดสอบพร้อมลงทุน ${C.quiz_total} ข้อ</b> อยู่ในบทปิดท้ายห้องเรียน (แท็บห้องเรียน) ${p.quizCorrect == null ? 'ยังไม่ได้ทำ' : `ล่าสุดถูก ${p.quizCorrect}/${C.quiz_total}`} · ต้องผ่านจึงจะถึง${esc(C.terms.level.ready)}<br><button class="btn btn-lapis btn-sm" style="margin-top:8px" data-room="final" data-test="1">ไปบทปิดท้าย →</button></section>` : ''}
      ${p.horizon === 'lt1' ? '<div class="callout gold small">💡 เป้าหมายของคุณต้องใช้เงินภายใน 1 ปี แนะนำให้ "ออม" ในที่ความเสี่ยงต่ำและถอนได้ทันทีแทนการลงทุน</div>' : ''}
      <div class="grid2" style="margin-top:12px">
        <button class="btn btn-ghost" data-go="health">ดูรายละเอียด</button>
        <button class="btn btn-gold" data-ask="อยากเริ่มลงทุน ต้องทำอะไรก่อน">รับแผนจาก AI</button>
      </div>`;
  }

  /* =================== LEARN: บทเรียน 8 บท แบ่งตามระดับพีระมิด (ควิซย้ายไปห้องเรียนแล้ว) ===================
   * แนะนำ ไม่ห้าม: ทุกกลุ่มเปิดอ่านได้ · กลุ่มที่ตรงสถานะ (E.lessonLevel) ติดป้ายและแสดงก่อน
   * เกณฑ์ความรู้ใช้แบบทดสอบพร้อมลงทุน (D.lessonQuiz r1–r5 ในบทปิดท้ายห้องเรียน) · ควิซท้ายบท q12–q16 และ p6–p8 เป็นแบบฝึก (D.practiceQuiz) ไม่แสดงในหน้านี้ */
  function learn() {
    const p = P(), qa = p.quizAnswers || {}, pa = p.practiceAnswers || {}, quiz = D.lessonQuiz;
    const done = E.quizScore(qa, quiz);
    const n = E.lessonNumbers(p, { invested: S.sim.invested });
    const lv = E.lessonLevel(p);
    const quizOf = (key) => quiz.find((q) => q.key === key);
    const srcLi = (s) => { const m = String(s).match(/^(.*?)\s*(https:\/\/\S+)$/); return m ? `<li>${esc(m[1])} <a href="${esc(m[2])}" target="_blank" rel="noopener">${esc(m[2].replace(/^https:\/\//, ''))}</a></li>` : `<li>${esc(s)}</li>`; };
    const quizBlock = (q, ans, attr, label) => { const a = ans[q.key]; return `<div class="q-sec" style="margin-top:12px">${label}</div><div class="q-title" style="font-size:16px">${q.q}</div>
        ${q.options.map(([k, l]) => `<button class="opt ${a == null ? '' : k === q.answer ? 'ok' : k === a ? 'bad' : ''}" ${attr}="${q.key}" data-la="${k}" ${a != null ? 'disabled' : ''}><span class="rd"></span>${l}</button>`).join('')}
        ${a != null ? `<div class="callout ${a === q.answer ? 'green' : 'lapis'} small">${a === q.answer ? '✓ ถูกต้อง' : '✕ ยังไม่ถูก'} · ${q.explain}${q.jargon ? ` <button class="link" data-jargon="${q.jargon}">📖 Jargon Buster</button>` : ''}</div>` : ''}`; };
    const lessonCard = (L) => { const q = L.practice ? D.practiceQuiz.find((x) => x.key === L.quizKey) : quizOf(L.quizKey); return `<section class="card lesson" id="lesson-${L.key}" data-level="${L.level}">
        <div class="q-sec">บทที่ ${L.key.slice(1)} · ⏱ 1 นาที</div>
        <h2 style="margin:2px 0 8px">${L.icon} ${esc(L.title)}</h2>
        ${L.body(n, b).map((t) => `<p class="small" style="margin:0 0 8px;line-height:1.7">${esc(t)}</p>`).join('')}
        ${L.help ? helpLinks() : ''}
        ${L.check ? `<a class="btn btn-ghost btn-sm" style="margin:0 0 8px" href="${esc(L.check.href)}" target="_blank" rel="noopener noreferrer">${esc(L.check.text)}</a>` : ''}
        <details class="tiny lesson-src"><summary>📚 แหล่งอ้างอิง (${L.sources.length})</summary><ul style="margin:4px 0 0 18px;padding:0;line-height:1.6">${L.sources.map(srcLi).join('')}</ul><div class="muted" style="margin-top:4px">สรุปจากคลังความรู้ CashFaroh: ${esc(L.kb.replace(/\.md$/, '').replace(/^\d+-/, '').replace(/-/g, ' '))}</div></details>
      </section>`; };
    const order = [lv.level, ...lv.order.filter((k) => k !== lv.level)];
    const groups = order.map((k) => { const G = D.lessonGroups[k], list = D.allLessons.filter((L) => L.level === k), rec = k === lv.level;
      return `<div class="lesson-group ${rec ? 'rec' : ''}" data-group="${k}">
        <h2 class="sec-title"><span class="glyph">${G.icon}</span>${G.th} (${G.status}): ${esc(G.title)}</h2>
        <div class="group-meta tiny">${list.length} บท${rec ? ' · <span class="pill ready rec-badge">แนะนำสำหรับระดับคุณ</span>' : ''}</div>
        ${list.map(lessonCard).join('')}</div>`; }).join('');
    return `${hero({ eyebrow: 'บทเรียน · LEARN', title: 'บทเรียน 1 นาที', sub: `${D.allLessons.length} บท แบ่งตามระดับพีระมิด ใช้ตัวเลขของคุณเป็นตัวอย่าง · เปิดอ่านได้ทุกบท`, back: 'home' })}
      <section class="callout lapis small learn-quiz-moved" aria-label="แบบทดสอบพร้อมลงทุน"><b>📝 แบบทดสอบพร้อมลงทุน ${C.quiz_total} ข้อ (นับเกณฑ์ความรู้ ผ่าน ${C.quiz_pass}/${C.quiz_total})</b> อยู่ที่แท็บห้องเรียน › ห้องเรียนของฉัน › บทปิดท้าย ${p.quizCorrect == null ? '· ยังไม่ได้ทำ' : `· ล่าสุดถูก ${p.quizCorrect}/${C.quiz_total}`}<div style="margin-top:8px"><button class="btn btn-lapis btn-sm" data-room="final" data-test="1">ไปทำแบบทดสอบในห้องเรียน →</button></div></section>
      ${groups}
      <section class="card"><h2><span class="glyph">𓏛</span>ศัพท์ที่ควรรู้</h2>
        <div class="chips">${['risk', 'diversify', 'nav', 'equity', 'bond', 'inflation', 'fee', 'dca', 'emergency', 'dti', 'factsheet', 'suitability'].map((k) => `<button class="jargon-chip" data-jargon="${k}">${D.jargon[k].word}</button>`).join('')}</div></section>
      <p class="tiny" style="text-align:center;margin-top:10px">ตัวเลขในบทเรียนคำนวณจากข้อมูลของคุณโดย Math Rule Engine · อัตราที่เป็นตัวเลขสมมติระบุไว้ในบท · ใช้เพื่อการเรียนรู้</p>`;
  }

  /* =================== AI COACH =================== */
  const openWhy = new Set();
  function coach() {
    if (!S.chat.length) {
      S.chat.push({ role: 'ai', typing: true });
      AI.ask('อยากเริ่มลงทุน ต้องทำอะไรก่อน', P(), audit).then((ans) => { S.chat[0] = { role: 'ai', ans, intro: true }; save(); if (route === 'coach') keepScroll(); });
    }
    const quick = S.ai.url
      ? ['P/E คืออะไร', 'Feeder Fund คืออะไร', 'แนวรับแนวต้านคืออะไร', 'DCA คืออะไร', 'ทำไมคะแนนผมได้เท่านี้', 'ทำไม AI ไม่แนะนำหุ้นรายตัว']
      : ['ทำไมคะแนนผมได้เท่านี้', 'เงินสำรองควรมีเท่าไร', 'P/E คืออะไร', 'EPS คืออะไร', 'ช่วยจัดสัดส่วนพอร์ตให้หน่อย', 'ทำไม AI ไม่แนะนำหุ้นรายตัว'];
    const mode = S.ai.url ? '🤖 ออนไลน์ · AI ตอบจากฐานความรู้ CashFaroh' : 'ออฟไลน์ · Rule Engine + คลังความรู้';
    return `<header class="hero">
        <div class="hero-top"><div class="eyebrow">02 · AI WEALTH PLANNER</div><button class="icon-btn" data-act="clearchat" aria-label="เริ่มแชตใหม่" title="เริ่มแชตใหม่">↺</button></div>
        <div class="coach-head"><div class="ava">${pharaoh(50)}</div><div><h1 style="margin:0">AI ฟาโรห์</h1><p>ถามได้ทุกเรื่องการเงิน · ไม่ชี้ชวนซื้อขาย</p><button class="demo-tag" data-go="settings">${mode} ›</button></div></div>
      </header>
      <div class="chat" id="chat" style="padding-bottom:70px">
        ${S.chat.map((c, i) => c.role === 'me' ? `<div class="msg me">${esc(c.text)}</div>` : aiMsg(c, i)).join('')}
        <div class="chips" style="flex-wrap:wrap">${quick.map((q) => `<button class="chip" data-ask="${q}">${q}</button>`).join('')}</div>
      </div>
      <form class="composer" data-form="ask"><label for="ask" class="tiny" style="position:absolute;width:1px;height:1px;overflow:hidden">ถาม AI</label>
        <input id="ask" name="q" autocomplete="off" placeholder="ถามเรื่องการเงินได้เลย...">
        <button class="send" type="submit" aria-label="ส่งคำถาม">${I.send}</button></form>`;
  }
  function aiMsg(c, i) {
    if (c.typing) return `<div class="msg ai"><span class="ava-s">${pharaoh(26)}</span><div class="bubble typing"><span></span><span></span><span></span>${c.slow ? '<div class="typing-note">ฟาโรห์กำลังค้นฐานความรู้และเรียบเรียงคำตอบ อาจใช้เวลา 10–40 วินาที รอสักครู่นะครับ</div>' : ''}</div></div>`;
    const a = c.ans, open = openWhy.has(i);
    const r = a.reasoning;
    return `<div class="msg ai fade-in"><span class="ava-s">${pharaoh(26)}</span><div class="bubble">
      ${a.online ? `<div class="online-tag">${{ ai: '🤖 AI ฟาโรห์ · ตอบจากฐานความรู้ CashFaroh พร้อมแหล่งที่มา', 'kb-miss': '📚 ยังไม่มีข้อมูลนี้ในฐานความรู้', class: '📈 ห้องเรียนกราฟ · ข้อมูลจำลองเพื่อการเรียนรู้' }[a.online.provider] || ''}</div>` : ''}
      ${a.blocks.map((bk) => `<div class="blk"><h4>${bk.h}</h4><div>${bk.body}</div></div>`).join('')}
      ${a.riskBox ? `<div class="risk-box" role="note"><b>⚠️ คำเตือนความเสี่ยง</b>${esc(a.riskText || '')}</div>` : ''}

      ${a.plan ? `<div class="plan"><div class="plan-title">𓉴 แผนเฉพาะคุณ (Adaptive Plan)</div>${a.plan.map((s, k) => `<div class="plan-step"><span class="n">${k + 1}</span><div><b>${esc(s.title)}</b><div class="d">${esc(s.detail)}</div><div class="w">เหตุผล: ${esc(s.why)}</div></div></div>`).join('')}</div>` : ''}
      ${a.link ? `<button class="btn btn-green btn-sm" style="margin-top:10px" data-go="${a.link.route}"${a.link.cat ? ` data-gocat="${a.link.cat}"` : ''}>${a.link.label}</button>` : ''}
      ${a.retry && c.q ? `<button class="btn btn-gold btn-sm" style="margin-top:10px" data-act="ai-retry" data-i="${i}">🔄 ถามข้อนี้อีกครั้ง</button>` : ''}
      ${a.escalate ? '<button class="btn btn-ghost btn-sm" style="margin-top:10px" data-act="handoff">👤 ขอคุยกับเจ้าหน้าที่</button>' : ''}
      <div><button class="why-btn" data-why="${i}" aria-expanded="${open}">${I.eye} ${open ? 'ซ่อนเหตุผลของ AI' : 'ดูเหตุผลของ AI'}</button></div>
      ${open ? `<div class="why fade-in">
        <div><b>สมมติฐาน</b><ul>${r.assumptions.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div><b>หลักการ</b><ul>${r.principles.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div><b>ที่มา</b><ul>${r.sources.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        ${a.riskBox ? '<div><b>คำเตือนความเสี่ยง</b>ดูกล่อง ⚠️ คำเตือนความเสี่ยงใต้คำตอบ</div>' : `<div class="risk"><b>คำเตือนความเสี่ยง</b>${r.risk}</div>`}</div>` : ''}
      ${a.followups?.length ? `<div class="followups">${a.followups.map((f) => `<button data-ask="${f}">${f}</button>`).join('')}</div>` : ''}
    </div></div>`;
  }
  /** Audit log: เก็บไม่เกิน 90 วัน (PDPA: จำกัดระยะเวลาเก็บ) และไม่เกิน 200 รายการ */
  const AUDIT_DAYS = C.audit_retention_days;
  function pruneAudit() { const cut = Date.now() - AUDIT_DAYS * 864e5; S.audit = (S.audit || []).filter((a) => a.t >= cut).slice(0, 200); }
  function audit(entry) { S.audit.unshift(entry); pruneAudit(); }
  const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); };
  /**
   * บทสนทนาก่อนหน้าที่ส่งไปเซิร์ฟเวอร์ (PDPA: ใช้ข้อมูลเท่าที่จำเป็น)
   * ส่งเฉพาะ (1) คำถามที่ผู้ใช้พิมพ์เอง และ (2) คำตอบที่มาจากเซิร์ฟเวอร์ (ฐานความรู้)
   * ไม่ส่งคำตอบที่แอปคำนวณในเครื่อง เพราะมีตัวเลขการเงินส่วนตัว (คะแนน DSR เงินสำรอง จำนวนบาท)
   */
  function chatHistory() {
    const fromServer = (c) => c.ans && c.ans.online && (c.ans.online.provider === 'ai' || c.ans.online.provider === 'kb-miss');
    return S.chat.filter((c) => !c.typing && (c.role === 'me' || fromServer(c))).slice(-6).map((c) => ({
      role: c.role === 'me' ? 'me' : 'ai',
      text: c.role === 'me' ? c.text : plain(c.ans.blocks.map((b) => b.h + ': ' + b.body).join('\n')).slice(0, 1500),
    }));
  }
  let busy = false;
  async function askCoach(q) {
    q = q.trim(); if (!q || busy) return;
    busy = true;
    const history = chatHistory();
    S.chat.push({ role: 'me', text: q });
    const idx = S.chat.push({ role: 'ai', typing: true }) - 1;
    if (route !== 'coach') route = 'coach';
    render(); scrollChat();
    const t0 = Date.now();
    // รอนานเกิน 6 วินาที → บอกผู้ใช้ว่ายังทำงานอยู่ (ไม่ให้คิดว่าแอปค้าง)
    const slowT = setTimeout(() => { if (S.chat[idx] && S.chat[idx].typing) { S.chat[idx].slow = true; if (route === 'coach') { render(); scrollChat(); } } }, 6000);
    let ans;
    try { ans = await AI.ask(q, P(), audit, S.ai, history); }
    catch (e) { ans = { blocks: [{ h: 'เกิดข้อผิดพลาด', body: esc(String(e.message || e)) }], retry: true, reasoning: { assumptions: [], principles: [], sources: [], risk: '' } }; }
    finally { clearTimeout(slowT); }
    if (Date.now() - t0 < 500) await new Promise((r) => setTimeout(r, 500));
    S.chat[idx] = { role: 'ai', ans, q };
    S.chat = S.chat.slice(-30); busy = false; save();
    if (route === 'coach') { render(); scrollChat(true); }
  }

  function scrollChat(toLastAi) {
    const sc = document.querySelector('.screen'); if (!sc) return;
    if (toLastAi) { const ms = sc.querySelectorAll('.msg'); const last = ms[ms.length - 1]; if (last) { sc.scrollTop = last.offsetTop - 120; return; } }
    sc.scrollTop = sc.scrollHeight;
  }

  /* =================== ห้องเรียนกราฟ (ข้อมูลจำลองเพื่อการเรียนรู้) ===================
   * ไม่มีราคาหรือจุดซื้อขายของหลักทรัพย์รายตัวในแอป · ตัวเลขทุกตัวคำนวณใน engine.js จากกราฟจำลอง */
  const fmtN = (v, dgt = 2) => (v == null || isNaN(v) ? '–' : (+v).toLocaleString('en-US', { minimumFractionDigits: dgt, maximumFractionDigits: dgt }));
  const SIM_LABEL = '🧪 ข้อมูลจำลองเพื่อการเรียนรู้';
  const li = (arr) => '<ul class="small" style="padding-left:18px;margin:6px 0">' + arr.map((x) => `<li>${x}</li>`).join('') + '</ul>';
  const LAYERS = [['trend', 'แนวโน้ม'], ['sr', 'แนวรับ-แนวต้าน'], ['ma', 'เส้นค่าเฉลี่ย (MA)']];
  const classData = {};
  function classModel(sc) {
    if (classData[sc]) return classData[sc];
    const K = C.chart_class, ohlc = E.simulatedChart(sc), closes = ohlc.map((b) => b[4]), last = closes[closes.length - 1];
    return (classData[sc] = { ohlc, closes, last, L: E.technicalLevels(ohlc, last), tr: E.trendLine(closes), maS: E.movingAverage(closes, K.ma_short), maL: E.movingAverage(closes, K.ma_long) });
  }
  function classChartSVG(md, layer) {
    const { closes, L, tr, maS, maL } = md, W = 320, H = 170, n = closes.length;
    const extra = layer === 'sr' && L ? [...L.supports, ...L.resistances].map((x) => x.price) : [];
    const lo = Math.min(...closes, ...extra) * 0.98, hi = Math.max(...closes, ...extra) * 1.02;
    const X = (i) => 4 + (i / (n - 1)) * (W - 8), Y = (v) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 24);
    const path = (arr) => arr.map((v, i) => (v == null ? '' : `${X(i).toFixed(1)},${Y(v).toFixed(1)}`)).filter(Boolean).join(' ');
    let over = '';
    if (layer === 'trend') over = `<line x1="${X(0)}" y1="${Y(tr.intercept)}" x2="${X(n - 1)}" y2="${Y(tr.intercept + tr.slope * (n - 1))}" stroke="#7B6CF6" stroke-width="2.2" stroke-dasharray="7 4"/><text x="${X(n - 1) - 4}" y="${Y(tr.intercept + tr.slope * (n - 1)) - 6}" text-anchor="end" font-size="10" font-weight="600" fill="#7B6CF6">เส้นแนวโน้ม</text>`;
    if (layer === 'ma') over = `<polyline points="${path(maS)}" fill="none" stroke="#F2A91A" stroke-width="2"/><polyline points="${path(maL)}" fill="none" stroke="#7B6CF6" stroke-width="2"/>
      <text x="8" y="16" font-size="10" font-weight="600" fill="#B8740A">— MA${C.chart_class.ma_short}</text><text x="70" y="16" font-size="10" font-weight="600" fill="#7B6CF6">— MA${C.chart_class.ma_long}</text>`;
    if (layer === 'sr' && L) over = [...L.supports.map((s, i) => ({ v: s.price, c: '#12A374', t: `แนวรับ ${i + 1}` })), ...L.resistances.map((s, i) => ({ v: s.price, c: '#D9452F', t: `แนวต้าน ${i + 1}` }))]
      .map((l) => `<line x1="0" x2="${W}" y1="${Y(l.v).toFixed(1)}" y2="${Y(l.v).toFixed(1)}" stroke="${l.c}" stroke-width="1.3" stroke-dasharray="6 4"/><text x="6" y="${(Y(l.v) - 3).toFixed(1)}" font-size="9.5" font-weight="600" fill="${l.c}">${l.t} ${fmtN(l.v)}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="กราฟราคาจำลองเพื่อการเรียนรู้">
      ${[0.25, 0.5, 0.75].map((k) => `<line x1="0" x2="${W}" y1="${8 + k * (H - 24)}" y2="${8 + k * (H - 24)}" stroke="#F0DDB8" stroke-dasharray="3 4"/>`).join('')}
      <polyline points="${path(closes)}" fill="none" stroke="#3A2412" stroke-width="1.6" stroke-linejoin="round" opacity=".85"/>${over}
      <text x="${W - 4}" y="${H - 4}" text-anchor="end" font-size="9" fill="#A88A68">วันที่ ${n} (จำลอง)</text><text x="4" y="${H - 4}" font-size="9" fill="#A88A68">วันที่ 1</text>
    </svg>`;
  }
  function classLesson(md, sc, layer, guessed) {
    const { last, L, tr, maS, maL } = md, K = C.chart_class, ms = maS[maS.length - 1], ml = maL[maL.length - 1];
    const dirTh = K.scenarios[tr.direction].th;
    if (layer === 'trend') return `<p class="small"><b>แนวโน้ม (Trend)</b> คือทิศทางหลักของราคาในช่วงเวลาหนึ่ง ดูง่ายที่สุดด้วยการลากเส้นตรงผ่านกลางกราฟ</p>
      ${li([guessed ? `กราฟนี้เส้นแนวโน้มชัน ${(tr.pctPerDay * 100).toFixed(2)}% ต่อวัน → จัดเป็น <b>${dirTh}</b> (เกณฑ์: ชันเกิน ±${(K.trend_threshold_pct_per_day * 100).toFixed(2)}% ต่อวัน)`
        : `ดูความชันของเส้นแนวโน้มสีม่วง แล้วลองทายด้านล่าง (เกณฑ์ในแอป: ชันเกิน ±${(K.trend_threshold_pct_per_day * 100).toFixed(2)}% ต่อวัน = ขาขึ้นหรือขาลง)`,
        'ขาขึ้น = จุดสูงใหม่และจุดต่ำใหม่สูงขึ้นเรื่อยๆ · ขาลง = ต่ำลงเรื่อยๆ · ไซด์เวย์ = แกว่งในกรอบ', 'แนวโน้มในอดีตไม่ได้รับประกันว่าจะเกิดต่อในอนาคต'])}`;
    if (layer === 'sr') return `<p class="small"><b>แนวรับ</b> = ระดับที่ราคาเคยหยุดลงแล้วเด้งขึ้น · <b>แนวต้าน</b> = ระดับที่ราคาเคยขึ้นไม่ผ่าน</p>
      ${L ? li([`ในกราฟจำลองนี้ ราคาล่าสุด ${fmtN(last)} · แนวรับใกล้สุด ${L.supports[0] ? fmtN(L.supports[0].price) : '–'} · แนวต้านใกล้สุด ${L.resistances[0] ? fmtN(L.resistances[0].price) : '–'}`,
        'คำนวณด้วย 4 วิธีมาตรฐาน (Pivot Point · จุดกลับตัว · เส้นค่าเฉลี่ย · กรอบ 52 สัปดาห์) ระดับที่หลายวิธีชี้ตรงกันมักมีคนสนใจมาก',
        'เป็น "โซน" ไม่ใช่เส้นตายตัว ราคาทะลุได้เสมอ']) : ''}`;
    return `<p class="small"><b>เส้นค่าเฉลี่ยเคลื่อนที่ (MA)</b> = ราคาปิดเฉลี่ยย้อนหลัง N วัน ช่วยให้เห็นแนวโน้มโดยตัดการแกว่งรายวันออก</p>
      ${li([`ราคาล่าสุด ${fmtN(last)} อยู่${last >= ms ? '<b>เหนือ</b>' : '<b>ใต้</b>'} MA${K.ma_short} (${fmtN(ms)}) และ${last >= ml ? '<b>เหนือ</b>' : '<b>ใต้</b>'} MA${K.ma_long} (${fmtN(ml)})`,
        `MA${K.ma_short} ${ms >= ml ? 'อยู่เหนือ' : 'อยู่ใต้'} MA${K.ma_long} → ภาพระยะกลาง${ms >= ml ? 'แข็งแรงกว่าระยะยาว' : 'อ่อนกว่าระยะยาว'}`,
        'MA ตามหลังราคาเสมอ (ใช้ข้อมูลในอดีต) จึงบอกแนวโน้มที่ผ่านมา ไม่ได้ทำนายอนาคต'])}`;
  }
  function chartClass() {
    const cl = S.discover.cls || (S.discover.cls = { sc: 'up', layer: 'trend', guess: {} });
    const md = classModel(cl.sc), K = C.chart_class, g = cl.guess[cl.sc];
    return `<section class="card lift egypt">
      <div class="row between"><h2 style="margin:0">📈 ห้องเรียนกราฟ</h2><span class="pill building">${SIM_LABEL}</span></div>
      <p class="tiny" style="margin:6px 0 10px">กราฟทั้งหมดในหน้านี้สร้างจากสูตรจำลอง ไม่ใช่ราคาของหลักทรัพย์ใด · CashFaroh ไม่แสดงราคาหรือจุดซื้อขายของหลักทรัพย์รายตัว</p>
      <div class="chips" style="padding:0">${Object.entries(K.scenarios).map(([k, v], i) => `<button class="chip ${cl.sc === k ? 'on' : ''}" data-cls="${k}">กราฟจำลอง ${i + 1}${cl.guess[k] ? ' · ' + v.th : ''}</button>`).join('')}</div>
      <div class="seg" style="grid-template-columns:repeat(3,1fr);margin-top:8px">${LAYERS.map(([k, l]) => `<button class="${cl.layer === k ? 'on' : ''}" data-layer="${k}" aria-pressed="${cl.layer === k}" style="font-size:12.5px">${l}</button>`).join('')}</div>
      <div class="sim-chart">${classChartSVG(md, cl.layer)}</div>
      ${classLesson(md, cl.sc, cl.layer, !!g)}
      <div class="callout lapis small" style="margin-top:8px"><b>🧩 ลองทาย:</b> กราฟจำลองนี้เป็นแนวโน้มแบบไหน?
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${Object.entries(K.scenarios).map(([k, v]) => `<button class="btn btn-sm ${g ? (k === md.tr.direction ? 'btn-green' : k === g ? 'btn-ghost' : 'btn-ghost') : 'btn-ghost'}" data-cguess="${k}" ${g ? 'disabled' : ''}>${v.th}</button>`).join('')}</div>
        ${g ? `<div style="margin-top:6px">${g === md.tr.direction ? '✓ ถูกต้อง' : `✕ ยังไม่ถูก คำตอบคือ ${K.scenarios[md.tr.direction].th}`} · ดูจากความชันของเส้นแนวโน้ม (${(md.tr.pctPerDay * 100).toFixed(2)}% ต่อวัน)</div>` : ''}</div>
      <div class="chips" style="margin-top:8px">${['sr', 'pivot', 'ma', 'volatility'].map((k) => `<button class="jargon-chip" data-jargon="${k}">📖 ${D.jargon[k].word}</button>`).join('')}</div>
      <p class="tiny warn" style="margin-top:6px">⚠️ เครื่องมือเทคนิคใช้อ่านพฤติกรรมราคาในอดีต ไม่ใช่สัญญาณซื้อขาย · ข้อมูลจริงของหลักทรัพย์ให้ดูจากแหล่งทางการ เช่น <a href="https://www.set.or.th" target="_blank" rel="noopener noreferrer">set.or.th</a></p>
    </section>`;
  }

  /* =================== DISCOVER =================== */
  /* หน้าลงทุน: หน้าแรกเป็นปุ่มหมวด (S.discover.cat = null) · กดหมวดแล้วเห็นเฉพาะเรื่องนั้น
   * หมวดและไฟล์ความรู้อยู่ใน D.investTopics · เนื้อหาเป็น "สรุปสั้น" ของไฟล์ knowledge ตามตัวอักษร (D.kbSummaries)
   * ฟีเจอร์เดิมอยู่ครบ: กองทุนตามความเสี่ยง + Risk Lock + เปรียบเทียบ (หมวดกองทุนรวม) · ห้องเรียนกราฟ (หมวดห้องเรียนกราฟ) · Jargon Buster · พีระมิด */
  const mdLite = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n+/g, '<br>');
  const kbAskText = (title) => `อธิบายเรื่อง "${title}" สำหรับมือใหม่ที่เริ่มลงทุน`; // มีคำว่า "ลงทุน" เสมอ → ผ่านด่านขอบเขต
  function kbTopicCard(n) {
    const k = D.kbSummaries[n];
    if (!k) return '';
    return `<section class="card kb-topic" data-kb="${n}"><h3 style="margin:0 0 6px">${esc(k.title)}</h3>
      <p class="small" style="margin:0;line-height:1.7">${mdLite(k.summary)}</p>
      <details class="tiny lesson-src" style="margin-top:8px"><summary>📚 แหล่งอ้างอิง (${k.sources.length})</summary><ul style="margin:4px 0 0 18px;padding:0;line-height:1.6">${k.sources.map((x) => `<li>${esc(x.name)} <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.url.replace(/^https?:\/\//, '').slice(0, 48))}</a></li>`).join('')}</ul><div class="muted" style="margin-top:4px">สรุปสั้นจากคลังความรู้ CashFaroh (ข้อความตามไฟล์ต้นทาง)</div></details>
      <button class="link" style="margin-top:6px" data-ask="${esc(kbAskText(k.title))}">🤖 ถาม AI ฟาโรห์เรื่องนี้ →</button></section>`;
  }
  /* ---------- อนิเมชั่นอธิบายแต่ละหมวด (D.explainers) ----------
   * ผู้ใช้กดดูทีละขั้น · ภาพเคลื่อนไหวเป็น HTML/CSS/SVG ในแอป (ใช้ได้แม้ไม่มีเน็ต · ลดการเคลื่อนไหวตามการตั้งค่าเครื่อง)
   * ตัวทดลอง (w) ใช้ตัวเลขจาก engine.js → explainCalc · คลิปจากทีม: media/<หมวด>.mp4 มีไฟล์เมื่อไรปุ่ม "🎬 ดูคลิป" ขึ้นเอง */
  const clipState = {}; // หมวด → 'checking' | { mp4, vtt }
  const fileOk = {}; // ไฟล์ใน media/ → true/false (ตรวจครั้งเดียวต่อการเปิดแอป)
  const head = (u) => (u in fileOk ? Promise.resolve(fileOk[u]) : fetch(u, { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok && !/text\/html/.test(r.headers.get('content-type') || '')).catch(() => false).then((ok) => (fileOk[u] = ok)));
  function checkClip(key) {
    if (clipState[key] !== undefined) return;
    clipState[key] = 'checking';
    const base = C.explain.clip_dir + key;
    Promise.all([head(base + '.mp4'), head(base + '.vtt')]).then(([mp4, vtt]) => {
      clipState[key] = { mp4, vtt };
      if (mp4 && route === 'discover' && (S.discover.cat === key || (S.room.lv && D.explainTopics.some((x) => x.key === key && String(x.step) === String(S.room.lv))))) keepScroll();
    });
  }
  const xState = (key, i) => { const w = S.discover.xw || (S.discover.xw = {}); return w[key + ':' + i] || (w[key + ':' + i] = {}); };
  const xStep = () => { const x = S.discover.xp, X = x && D.explainers[x.key]; return X ? X.steps[Math.min(x.i, X.steps.length - 1)] : null; };
  const signPct = (v) => (v > 0 ? '+' : '') + v + '%';
  /** ภาพเคลื่อนไหวของแต่ละขั้น */
  function xViz(v, key, i) {
    const dl = (s) => `style="--d:${s}s"`;
    if (v.k === 'flow') {
      return `<div class="xv-flow" role="img" aria-label="${esc(v.nodes.map((n) => n.l || n.list.join(' ')).join(' → '))}">${v.nodes.map((n, j) => `${j ? `<div class="xv-arrow" ${dl(j * 0.5 - 0.25)}><span>${esc(v.arrows[j - 1] || '')}</span><i class="xv-coin" ${dl(j * 0.5)}></i></div>` : ''}<div class="xv-node" ${dl(j * 0.5)}>${n.list
        ? `<div class="xv-list">${n.list.map((x, q) => `<span ${dl(j * 0.5 + q * 0.15)}>${esc(x)}</span>`).join('')}</div>`
        : `<div class="xv-ic ${[...n.i].length > 2 ? 'multi' : ''}">${n.i}</div><div class="tiny">${esc(n.l)}</div>`}</div>`).join('')}</div>${v.back ? `<div class="xv-back" ${dl(v.nodes.length * 0.5)}>↩ ${esc(v.back)}</div>` : ''}`;
    }
    if (v.k === 'units') {
      return `<div class="xv-units" role="img" aria-label="ใส่เงินมาก ได้หน่วยลงทุนมาก ใส่น้อยได้น้อย ตามสัดส่วน">
        <div class="xv-urow" ${dl(0)}><span>👤 คนที่ 1</span><span>🪙🪙🪙</span><span>→</span><span>🎫🎫🎫</span></div>
        <div class="xv-urow" ${dl(0.5)}><span>👤 คนที่ 2</span><span>🪙</span><span>→</span><span>🎫</span></div>
        <div class="xv-urow xv-navtag" ${dl(1)}><span>NAV ต่อหน่วย</span><i class="xv-wiggle">📉📈</i><span class="tiny">ขึ้นลงได้ทุกวัน</span></div></div>`;
    }
    if (v.k === 'ladder') {
      const pick = xState(key, i).pick ?? 0;
      return `<div class="xv-ladder">${v.items.map((it, j) => `<button class="xv-rung r${it.c} ${j === pick ? 'on' : ''}" data-xpick="${j}" aria-pressed="${j === pick}" style="--d:${j * 0.15}s;--h:${34 + it.c * 9}px"><b>${esc(it.h)}</b></button>`).join('')}</div>
        <div class="xv-out" data-xout aria-live="polite"><b>${esc(v.items[pick].h)}</b> · ${esc(v.items[pick].d)}</div>`;
    }
    if (v.k === 'split') {
      const side = (x, cls, d) => `<div class="xv-side ${cls}" ${dl(d)}><b>${esc(x.h)}</b><div class="tiny">${esc(x.s)}</div>${x.items.length ? `<ul>${x.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div>`;
      return `<div class="xv-split">${side(v.a, 'l', 0)}${side(v.b, 'r', 0.35)}</div>`;
    }
    if (v.k === 'check' || v.k === 'steps') {
      const ic = { ok: '✓', warn: '!', info: '•' }[v.tone] || '•';
      return `${v.h ? `<div class="xv-h">${esc(v.h)}</div>` : ''}<ol class="xv-check ${v.k === 'steps' ? 't-steps' : 't-' + v.tone}">${v.items.map((t, j) => `<li ${dl(j * 0.3)}><span class="b">${v.k === 'steps' ? j + 1 : ic}</span>${esc(t)}</li>`).join('')}</ol>`;
    }
    if (v.k === 'time') {
      return `<div class="xv-time" role="img" aria-label="${esc(v.end)}"><div class="bar">${Array.from({ length: v.n }, (_, j) => `<i ${dl(j * 0.35)}>${j + 1}</i>`).join('')}<span class="flag" ${dl(v.n * 0.35)}>🏁</span></div>
        <div class="row between tiny"><span class="neg">⚠️ ${esc(v.warn)}</span><span class="pos">${esc(v.end)}</span></div><div class="tiny muted">หน่วย: ${esc(v.unit)}</div></div>`;
    }
    if (v.k === 'coupon') {
      return `<div class="xv-coupon" role="img" aria-label="ให้กู้ แล้วได้ดอกเบี้ยเป็นงวด และเงินต้นคืนเมื่อครบอายุ">
        <div class="c out" ${dl(0)}>💸<span class="tiny">ให้กู้</span></div>${[1, 2, 3].map((j) => `<div class="c" ${dl(j * 0.4)}>🪙<span class="tiny">ดอกเบี้ย</span></div>`).join('')}
        <div class="c big" ${dl(1.6)}>💰<span class="tiny">เงินต้นคืน</span></div><div class="line"></div></div>`;
    }
    if (v.k === 'dca') {
      const price = [8, 6, 4, 5, 7, 9], units = price.map((x) => 36 / x), mu = Math.max(...units);
      return `<div class="xv-dca" role="img" aria-label="ลงทุนเงินเท่ากันทุกเดือน เดือนที่ราคาต่ำได้หน่วยมากขึ้น">
        <div class="cols">${price.map((x, j) => `<div class="col" ${dl(j * 0.25)}><i class="p" style="height:${x * 7}px"></i><i class="u" style="height:${(units[j] / mu) * 56}px"></i></div>`).join('')}</div>
        <div class="row tiny" style="gap:12px;justify-content:center"><span><i class="lg p"></i>ราคา</span><span><i class="lg u"></i>หน่วยที่ได้ (เงินเท่ากันทุกเดือน)</span></div>
        <div class="tiny muted" style="text-align:center">ภาพจำลอง ไม่ใช่ราคาจริง</div></div>`;
    }
    if (v.k === 'line') return xLine(v.mode);
    return '';
  }
  /** กราฟเส้นจำลอง (ไม่ใช่ราคาจริง) · วาดเส้นแบบเคลื่อนไหว */
  function xLine(mode) {
    const W = 320, H = 130, n = 40;
    const amp = { plain: 6, support: 22, resist: 22, ma: 10, wild: 16, crazy: 30 }[mode] || 8, trend = { plain: 1.1, ma: 0.9, wild: 0.4, crazy: 0.2 }[mode] || 0;
    const ys = Array.from({ length: n }, (_, j) => 65 - trend * (j - n / 2) + amp * Math.sin(j * 0.55) + (amp / 3) * Math.sin(j * 1.7 + 1) + (mode === 'crazy' ? 12 * Math.sin(j * 3.1) : 0));
    const lo = Math.max(...ys), hi = Math.min(...ys), sx = (j) => 8 + (j / (n - 1)) * (W - 16);
    const path = (arr) => arr.map((y, j) => `${j ? 'L' : 'M'}${sx(j).toFixed(1)},${Math.min(H - 6, Math.max(6, y)).toFixed(1)}`).join(' ');
    const ma = ys.map((_, j) => { const s = ys.slice(Math.max(0, j - 7), j + 1); return s.reduce((a, b) => a + b, 0) / s.length; });
    const level = mode === 'support' ? lo : mode === 'resist' ? hi : null;
    const touches = level == null ? [] : ys.map((y, j) => [y, j]).filter(([y]) => Math.abs(y - level) < 3);
    const label = mode === 'support' ? 'แนวรับ' : 'แนวต้าน';
    return `<svg class="xv-line" viewBox="0 0 ${W} ${H}" role="img" aria-label="กราฟราคาจำลอง${level != null ? ' พร้อมเส้น' + label : mode === 'ma' ? ' พร้อมเส้นค่าเฉลี่ย' : ''}">
      <path class="xv-path" pathLength="1" d="${path(ys)}" fill="none" stroke="#B8740A" stroke-width="2.2" stroke-linejoin="round"/>
      ${level != null ? `<line class="xv-lvl" x1="4" x2="${W - 4}" y1="${level.toFixed(1)}" y2="${level.toFixed(1)}" stroke="${mode === 'support' ? '#1FA97A' : '#D9452F'}" stroke-width="2" stroke-dasharray="6 4"/>
        <text class="xv-lvl" x="${W - 6}" y="${(mode === 'support' ? level + 14 : level - 6).toFixed(1)}" text-anchor="end" font-size="11" fill="${mode === 'support' ? '#1FA97A' : '#D9452F'}">${label}</text>
        ${touches.map(([y, j], q) => `<circle class="xv-touch" style="--d:${1.4 + q * 0.2}s" cx="${sx(j).toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="none" stroke="${mode === 'support' ? '#1FA97A' : '#D9452F'}" stroke-width="2"/>`).join('')}` : ''}
      ${mode === 'ma' ? `<path class="xv-path ma" pathLength="1" d="${path(ma)}" fill="none" stroke="#2C4BA0" stroke-width="2.6"/><text class="xv-lvl" x="${W - 6}" y="14" text-anchor="end" font-size="11" fill="#2C4BA0">— เส้นค่าเฉลี่ย (MA)</text>` : ''}
    </svg><div class="tiny muted" style="text-align:center">ภาพจำลอง ไม่ใช่ราคาจริง</div>`;
  }
  /** ตัวทดลอง: ค่าเริ่มต้นจาก D.explainers · คำนวณใน engine (explainCalc) */
  function xVals(w, key, i) {
    const st = xState(key, i), p = P();
    const def = { lot: { n: w.def }, pe: { price: w.price }, fx: { asset: w.asset, fx: w.fx }, esg: { inc: Math.round(E.metrics(p).income * 12) }, lev: { times: w.times, chg: w.chg } }[w.k] || {};
    return Object.assign({}, def, st.v || {});
  }
  function xOut(w, v) {
    const X = E.explainCalc;
    if (w.k === 'lot') {
      const r = X.lot(v.n);
      return `<div class="xv-lots" aria-hidden="true">${Array.from({ length: r.lots }, () => `<i class="lot">${r.size}</i>`).join('')}${r.odd ? `<i class="odd" style="width:${Math.max(8, r.odd * 0.6)}px"></i>` : ''}</div>
        <b>${fmt(v.n)} หุ้น</b> = ${r.lots ? `${r.lots} หน่วยกระดานหลัก (${fmt(r.lots * r.size)} หุ้น)` : 'ยังไม่ถึง 1 หน่วยกระดานหลัก'}${r.odd ? ` + ${r.odd} หุ้นในกระดานเศษหุ้น` : ''}`;
    }
    if (w.k === 'pe') { const pe = X.pe(v.price, w.eps); return `P/E = ${v.price} ÷ ${w.eps} = <b>${pe} เท่า</b> · จ่าย ${pe} บาทต่อกำไร 1 บาท<div class="tiny muted">ตัวเลขตัวอย่างเพื่อฝึกสูตร ไม่ใช่หุ้นจริง</div>`; }
    if (w.k === 'fx') { const r = X.fx(v.asset, v.fx); return `ผลตอบแทนเป็นบาทประมาณ <b class="${r < 0 ? 'neg' : 'pos'}">${signPct(r)}</b><div class="tiny muted">คิดแบบง่าย ไม่รวมค่าธรรมเนียมและต้นทุนป้องกันค่าเงิน</div>`; }
    if (w.k === 'esg') { const r = X.esg(v.inc); return `ยอดซื้อสูงสุดที่ใช้ลดหย่อนได้ประมาณ <b>${E.baht(r)}</b>/ปี<div class="tiny muted">${E.pct(C.explain.thaiesg_rate)} ของเงินได้ แต่ไม่เกิน ${E.baht(C.explain.thaiesg_cap)} · เป็นเพดานยอดซื้อ ไม่ใช่ภาษีที่ประหยัดได้ · ตรวจเงื่อนไขปีภาษีล่าสุดกับกรมสรรพากร/บลจ. ก่อนซื้อ</div>`; }
    if (w.k === 'lev') { const r = X.lev(v.times, v.chg); return `เงินของคุณเปลี่ยน <b class="${r.pct < 0 ? 'neg' : 'pos'}">${signPct(r.pct)}</b> · ถ้าไม่ใช้ Leverage: ${signPct(v.chg)}${r.wiped ? '<div class="neg small">เงินของตัวเองหมด และอาจต้องเติมเงินเพิ่ม</div>' : ''}<div class="tiny muted">คิดแบบง่าย ไม่รวมดอกเบี้ยและค่าธรรมเนียม</div>`; }
    return '';
  }
  function xWidget(w, key, i) {
    const v = xVals(w, key, i);
    const range = (k, label, min, max, step, show) => `<label class="xw-row"><span class="small">${label}: <b data-xv="${k}">${show(v[k])}</b></span><input type="range" min="${min}" max="${max}" step="${step}" value="${v[k]}" data-xw="${k}" aria-label="${label}"></label>`;
    if (w.k === 'scam') {
      const seen = xState(key, i).seen || [];
      return `<div class="xw-scam">${w.items.map((it, j) => { const o = seen.includes(j); return `<button class="xs-card ${o ? (it.bad ? 'bad' : 'good') : ''}" data-xscam="${j}" aria-expanded="${o}"><span>${esc(it.m)}</span>${o ? `<b class="tiny">${it.bad ? '⚠️ น่าสงสัย: ' : '✓ '}${esc(it.why)}</b>` : '<b class="tiny muted">แตะเพื่อดู</b>'}</button>`; }).join('')}</div>
        <div class="tiny" data-xout>เจอสัญญาณอันตรายแล้ว ${seen.filter((j) => w.items[j].bad).length}/${w.items.filter((x) => x.bad).length}</div>`;
    }
    if (w.k === 'base') {
      const L = E.lessonNumbers(P()), ok = !L.noExpenses && L.emergencyMonths >= L.emergencyMin;
      return `<div class="xv-out ${ok ? 'okb' : ''}">ของคุณตอนนี้: เงินสำรอง <b>${L.noExpenses ? '–' : L.emergencyMonths.toFixed(1)} เดือน</b> (ขั้นต่ำ ${L.emergencyMin} เดือน) · ${ok ? '✓ ถึงขั้นต่ำแล้ว' : 'ยังไม่ถึงขั้นต่ำ ควรสร้างฐานก่อน'}</div>`;
    }
    const inputs = {
      lot: () => range('n', 'จำนวนหุ้น', 1, 350, 1, (x) => fmt(x)),
      pe: () => range('price', 'ราคาหุ้น (บาท)', 10, 100, 1, (x) => x) + `<div class="tiny">EPS (กำไรต่อหุ้น) = ${w.eps} บาท</div>`,
      fx: () => range('asset', 'ราคาสินทรัพย์ต่างประเทศ', -30, 30, 1, signPct) + range('fx', 'ค่าเงินต่างประเทศเทียบบาท (ติดลบ = บาทแข็งค่า)', -30, 30, 1, signPct),
      esg: () => `<label class="xw-row"><span class="small">เงินได้ต่อปี (บาท) · ค่าเริ่มต้น = รายได้ต่อเดือน × 12</span><input type="number" inputmode="numeric" min="0" step="1000" value="${v.inc}" data-xw="inc" aria-label="เงินได้ต่อปี"></label>`,
      lev: () => range('times', 'ใช้ Leverage กี่เท่า', 1, 5, 1, (x) => x + ' เท่า') + range('chg', 'ราคาเปลี่ยน', -30, 30, 1, signPct),
    }[w.k];
    return inputs ? `<div class="xw" data-xwid>${inputs()}<div class="xv-out" data-xout aria-live="polite">${xOut(w, v)}</div></div>` : '';
  }
  /** แหล่งอ้างอิงของการ์ดสรุปที่ถูกรวมเข้ากับอนิเมชั่น (ไม่ให้แหล่งอ้างอิงหาย) */
  function kbRefs(keys) {
    const src = keys.flatMap((k) => ((D.kbSummaries[k] || {}).sources || []).map((x) => ({ ...x, t: D.kbSummaries[k].title })));
    return src.length ? `<details class="tiny lesson-src xp-refs" style="margin-top:8px"><summary>📚 แหล่งอ้างอิง (${src.length})</summary><ul style="margin:4px 0 0 18px;padding:0;line-height:1.6">${src.map((x) => `<li>${esc(x.name)} <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.url.replace(/^https?:\/\//, '').slice(0, 48))}</a></li>`).join('')}</ul></details>` : '';
  }
  function explainCard(topic, refs = []) {
    const X = D.explainers[topic.key];
    if (!X) return '';
    const refBox = kbRefs(refs);
    checkClip(topic.key);
    const cs = clipState[topic.key], clip = cs && cs.mp4, x = S.discover.xp && S.discover.xp.key === topic.key ? S.discover.xp : null;
    const clipBtn = clip ? `<button class="btn btn-ghost btn-sm" data-xclip="${topic.key}">🎬 ${S.discover.clip === topic.key ? 'ปิดคลิป' : 'ดูคลิป'}</button>` : '';
    const clipBox = clip && S.discover.clip === topic.key ? `<div class="xp-clip"><video controls playsinline preload="metadata" src="${C.explain.clip_dir}${topic.key}.mp4">${cs.vtt ? `<track kind="captions" srclang="th" label="ไทย" src="${C.explain.clip_dir}${topic.key}.vtt" default>` : ''}</video><p class="tiny muted" style="margin:4px 0 0">คลิปจากทีม CashFaroh เพื่อการเรียนรู้ ไม่ใช่คำแนะนำการลงทุน</p></div>` : '';
    if (!x) {
      const done = (S.discover.xdone || {})[topic.key];
      return `<section class="card xp xp-teaser"><div class="row" style="gap:12px"><div class="xp-play" aria-hidden="true">▶</div><div><b>เรียนแบบเคลื่อนไหว: ${esc(topic.title)}</b><div class="tiny">${X.steps.length} ขั้น · มีให้ลองเลื่อน/แตะเอง${done ? ' · ✓ ดูจบแล้ว' : ''}</div></div></div>
        <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn btn-gold btn-sm" data-xstart="${topic.key}">▶ ${done ? 'ดูอีกครั้ง' : 'เริ่มดู'}</button>${clipBtn}</div>${clipBox}${refBox}</section>`;
    }
    const i = Math.min(x.i, X.steps.length - 1), s = X.steps[i], last = i === X.steps.length - 1;
    return `<section class="card xp" aria-label="อนิเมชั่นอธิบาย ${esc(topic.title)}">
      <div class="row between"><b class="small">▶ ${esc(topic.title)} · ขั้น ${i + 1}/${X.steps.length}</b><button class="link tiny" data-xclose="1" aria-label="ปิดอนิเมชั่น">ปิด ✕</button></div>
      <div class="xp-dots">${X.steps.map((_, j) => `<button class="xp-dot ${j === i ? 'on' : j < i ? 'past' : ''}" data-xgo="${j}" aria-label="ไปขั้นที่ ${j + 1}" ${j === i ? 'aria-current="step"' : ''}></button>`).join('')}</div>
      <div class="xp-stage">${s.viz ? xViz(s.viz, topic.key, i) : ''}${s.w ? xWidget(s.w, topic.key, i) : ''}</div>
      <div aria-live="polite"><h3 class="xp-t">${esc(s.t)}</h3><p class="small xp-d">${esc(s.d)}</p></div>
      <div class="tiny muted">📚 สรุปจากคลังความรู้: ${s.src.map((n) => esc((D.kbSummaries[n] || {}).title || 'ไฟล์ ' + n)).join(' · ')}</div>
      <div class="xp-nav"><button class="btn btn-ghost btn-sm" data-xgo="${i - 1}" ${i ? '' : 'disabled'}>← ก่อนหน้า</button>${last ? `<button class="btn btn-gold btn-sm" data-xfin="${topic.key}">จบแล้ว ✓</button>` : `<button class="btn btn-gold btn-sm" data-xgo="${i + 1}">ถัดไป →</button>`}</div>
      ${last ? `<button class="link" style="margin-top:8px" data-ask="${esc(kbAskText(topic.title))}">🤖 ถาม AI ฟาโรห์เรื่องนี้ →</button>` : ''}
      ${clipBtn ? `<div style="margin-top:8px">${clipBtn}</div>${clipBox}` : ''}${refBox}
    </section>`;
  }
  /* =================== CashFaroh Learning (หน้าลงทุน · ห้องเรียนของฉัน) ===================
   * เนื้อหา: js/classroom.js (สร้างจาก docs/CLASSROOM_COURSE_v4.md ด้วย scripts/build-classroom.mjs) · 8 ขั้น 32 บท + บทปิดท้าย 4 บท
   * แต่ละบท 8 ส่วน: ข้อมูลบท · เปิดบทเรียน · หลักการสำคัญ · ตัวอย่างสถานการณ์ · ข้อควรระวัง · สรุปท้ายบท · ทดสอบความเข้าใจ · บทถัดไป
   * ความคืบหน้า (localStorage · พร้อมย้ายไป backend เพราะเป็น key "ขั้น.บท" ล้วน): S.room.ld = บทที่กดเรียนจบ { "ขั้น.บท": เวลา }
   *   S.room.read = บทที่เปิดแล้ว · S.room.lq = คำตอบแบบทดสอบรายบท · S.room.last = บทล่าสุด (เรียนต่อ) · S.room.done[ขั้น] = เรียนจบครบทุกบทของขั้น
   *   การนับ % / x จาก 32 / สถานะ อยู่ใน E.courseProgress (engine) · ข้อความสถานะใน config.classroom.status_text
   * เปิดให้อัตโนมัติถึง E.classroomOpenLevel(p) ตามระดับความพร้อม · ขั้นที่สูงกว่าปลดล็อกเองได้หลังตอบรับคำเตือน → Audit Log (แนะนำ ไม่ห้าม)
   * ปลดล็อกเพื่อเรียนรู้เท่านั้น ไม่แตะ Risk Lock / Trinity · บทปิดท้ายเปิดเสมอ */
  const ROOM = window.CF_ROOM;
  const roomOpen = (p) => Math.max(E.classroomOpenLevel(p), S.room.unlock || 0);
  let roomHintHidden = false; // ข้อความ "ยังไม่ได้เรียนห้องเรียนขั้น 1" ในหน้าเทียบกองทุน: ซ่อนเฉพาะรอบนี้ ไม่บันทึก

  /** แทนค่าตัวแทนในเนื้อหาห้องเรียน (ฟังก์ชันเดียว) · escape ข้อความทั้งหมดก่อนเสมอ รวมชื่อเล่น
   *  {ชื่อ} = ชื่อเล่น (ไม่มี → "คุณ") · ตัวเลขจาก E.roomNumbers (engine) · แอปแค่จัดรูปแบบด้วย fmt */
  const ROOM_NUM = { 'รายได้': 'income', 'รายจ่าย': 'expenses', 'ผ่อน': 'debt', 'เหลือ': 'leftover', 'ออม10': 'save10', 'สำรอง3': 'reserve3' };
  const NUM_PH = /\{(รายได้|รายจ่าย|ผ่อน|เหลือ|ออม10|สำรอง3)\}/;
  const nickName = () => (S.nickname || '').trim() || 'คุณ';
  function roomFill(text, V) {
    const v = V || E.roomNumbers(P());
    return esc(text).replace(/\{(ชื่อ|รายได้|รายจ่าย|ผ่อน|เหลือ|ออม10|สำรอง3)\}/g, (_, k) => (k === 'ชื่อ' ? esc(nickName()) : fmt(v[ROOM_NUM[k]])));
  }
  /** markdown แบบย่อของเนื้อหาห้องเรียน: ### หัวข้อ · - / 1. รายการ · ตาราง | · **ตัวหนา** · *เอียง* · > ประโยคสำรอง
   *  เงินเหลือ ≤ 0 → ซ่อนย่อหน้าที่มี {เหลือ} และแสดงประโยคสำรอง (> …) แทน · ย่อหน้าที่มีตัวเลขของผู้ใช้ → กล่อง 💡 สีเขียว
   *  กล่องพิเศษ: ⚠️ ตัวอย่างจำลอง · วิธีคิด (คำนวณทีละขั้น) · 🤔 ลองคิดตาม + คำตอบ (กดดู) · สิ่งที่ควรจำ */
  function roomMd(md, V) {
    const v = V || E.roomNumbers(P()), neg = v.leftover <= 0;
    const inl = (t) => roomFill(t, v).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*([^*\n]+?)\*/g, '<i>$1</i>');
    return md.split(/\n{2,}/).map((b) => {
      const lines = b.split('\n'), one = lines.join(' ');
      if (/^>\s/.test(lines[0])) return neg ? `<div class="callout gold small room-fallback">${inl(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}</div>` : '';
      if (neg && b.includes('{เหลือ}')) return '';
      if (/^###\s/.test(lines[0])) return `<h3 class="room-h">${inl(lines[0].replace(/^###\s+/, ''))}</h3>` + (lines.length > 1 ? roomMd(lines.slice(1).join('\n'), v) : '');
      if (lines.every((l) => /^\s*\|/.test(l))) {
        const rows = lines.filter((l) => !/^\s*\|\s*:?-/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
        return `<div class="tbl"><table class="mini room-t"><tr>${rows[0].map((c) => `<th>${inl(c)}</th>`).join('')}</tr>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
      }
      if (lines.every((l) => /^\s*(-|\d+\.)\s/.test(l))) {
        const tag = /^\d+\./.test(lines[0]) ? 'ol' : 'ul';
        return `<${tag} class="small room-l">${lines.map((l) => `<li${/^\s{2,}/.test(l) ? ' class="sub"' : ''}>${inl(l.replace(/^\s*(-|\d+\.)\s+/, ''))}</li>`).join('')}</${tag}>`;
      }
      if (lines.length === 1 && /^\*[^*].*[^*]\*$/.test(lines[0])) return `<p class="tiny room-note">${inl(lines[0].slice(1, -1))}</p>`;
      if (/^⚠️ ตัวอย่างจำลอง/.test(one)) return `<div class="room-simtag tiny">${inl(one)}</div>`;
      if (/^วิธีคิด:/.test(one)) return `<div class="room-calc small"><b>🧮 วิธีคิด</b>${one.replace(/^วิธีคิด:\s*/, '').split(' · ').map((x) => `<div>${inl(x)}</div>`).join('')}</div>`;
      if (/^\*\*🤔 ลองคิดตาม:\*\*/.test(one)) return `<div class="room-think small">${inl(one)}</div>`;
      if (/^\*\*คำตอบ:\*\*/.test(one)) return `<details class="room-ans small"><summary>ดูคำตอบ</summary><p>${inl(one)}</p></details>`;
      if (/^\*\*สิ่งที่ควรจำ:\*\*/.test(one)) return `<div class="room-remember small">📌 ${inl(one)}</div>`;
      if (NUM_PH.test(b)) return `<div class="room-you small"><span aria-hidden="true">💡</span><p>${inl(one)}</p></div>`;
      return `<p class="small room-p">${inl(one)}</p>`;
    }).join('');
  }
  const roomUnit = (n) => (n === 'final' ? ROOM.final : ROOM.levels.find((x) => x.n === +n));
  const unitLabel = (n) => (n === 'final' ? 'บทปิดท้าย' : `ขั้น ${n}`);
  const lkey = (n, c) => `${n}.${c}`;
  /** ความคืบหน้าทั้งหลักสูตร (engine) */
  const courseProg = () => E.courseProgress(ROOM.levels, S.room.ld, S.room.read);
  /** บทปิดท้าย: นับ "อ่านแล้ว" แบบเดิม · ขั้น 1–8: นับ "เรียนจบแล้ว" (กดทำเครื่องหมาย) */
  const chRead = (n, c) => (n === 'final' ? !!S.room.read[lkey(n, c)] : !!S.room.ld[lkey(n, c)]);
  const readCount = (n) => roomUnit(n).chapters.filter((ch) => chRead(n, ch.n)).length;
  const firstUnread = (n) => { const U = roomUnit(n), c = U.chapters.find((ch) => !chRead(n, ch.n)); return c ? c.n : null; };
  const stPill = (st) => `<span class="pill st-${st.key}">${st.key === 'done' ? '✓ ' : ''}${esc(st.label)}</span>`;
  /** ปุ่มพาไปเรียนต่อในขั้นนี้: บทแรกที่ยังไม่จบ · จบครบแล้ว → หน้าขั้น · บทปิดท้าย: บทแรกที่ยังไม่อ่าน → แบบทดสอบ */
  const roomGoAttrs = (n) => { const c = firstUnread(n); return c ? `data-room="${n}" data-ch="${c}"` : (n === 'final' ? 'data-room="final" data-test="1"' : `data-room="${n}"`); };
  /** เรียนต่อ: บทล่าสุดที่เปิด (ถ้ายังไม่จบและอยู่ในขั้นที่เปิด) → บทแรกที่ยังไม่จบในขั้นที่เปิด → บทปิดท้าย */
  function resumeTarget(p) {
    const open = roomOpen(p), last = String(S.room.last || ''), [ln, lc] = last.split('.').map(Number);
    if (ln && lc && ln <= open && !S.room.ld[last] && roomUnit(ln) && roomUnit(ln).chapters.some((c) => c.n === lc)) return { n: ln, c: lc };
    for (const L of ROOM.levels) { if (L.n > open) break; const c = L.chapters.find((x) => !S.room.ld[lkey(L.n, x.n)]); if (c) return { n: L.n, c: c.n }; }
    return null;
  }
  /** เปิดบท: จำเป็นบทล่าสุด (เรียนต่อ) + นับว่า "กำลังเรียน" */
  function markOpened(n, c) { if (n === 'final' || !c) return; const k = lkey(n, c); S.room.read[k] = true; S.room.last = k; }

  /** หน้าปกบท 16:9 (HTML/CSS ล้วน): กรอบทอง + กระดานลาพิส + ป้ายขั้น/บท + ไอคอน */
  function roomCover(n, ch, big) {
    const read = chRead(n, ch.n);
    return `<div class="room-cover${big ? ' big' : ''}" role="img" aria-label="${unitLabel(n)} บทที่ ${ch.n}: ${esc(ch.cover.l1)} ${esc(ch.cover.l2)} · ${esc(ch.cover.sub)}"><div class="rc-board">
      <span class="rc-badge">${unitLabel(n)} · บทที่ ${ch.n}</span><span class="rc-brand">📜 ${esc(ROOM.title)}</span>
      <div class="rc-text"><div class="rc-l1">${esc(ch.cover.l1)}</div><div class="rc-l2">${esc(ch.cover.l2)}</div><div class="rc-sub">${esc(ch.cover.sub)}</div></div>
      <span class="rc-icon" aria-hidden="true">${ch.cover.icon}</span>${read ? `<span class="rc-read">✓ ${n === 'final' ? 'อ่านแล้ว' : 'เรียนจบแล้ว'}</span>` : ''}</div></div>`;
  }
  function chapterCard(n, ch, V) {
    if (n === 'final') {
      const read = chRead(n, ch.n);
      return `<article class="card room-ch${read ? ' is-read' : ''}" data-chcard="${n}.${ch.n}">${roomCover(n, ch)}
        <h3 class="rc-title">${roomFill(ch.title, V)}</h3>
        <div class="row between"><span class="tiny">บทปิดท้าย · บทที่ ${ch.n}</span>
          <button class="btn btn-sm ${read ? 'btn-again' : 'btn-read'}" data-room="${n}" data-ch="${ch.n}">${read ? 'อ่านอีกครั้ง' : 'อ่านเลย'}</button></div></article>`;
    }
    const st = E.lessonStatus(lkey(n, ch.n), S.room.ld, S.room.read), btn = { todo: 'เริ่มเรียน', doing: 'เรียนต่อ', done: 'ทบทวน' }[st.key];
    return `<article class="card room-ch${st.key === 'done' ? ' is-read' : ''}" data-chcard="${n}.${ch.n}">${roomCover(n, ch)}
      <div class="rc-meta tiny">บทที่ ${ch.n} · ${esc(ch.difficulty)}</div>
      <h3 class="rc-title">${roomFill(ch.title, V)}</h3>
      <p class="tiny rc-desc">${roomFill(ch.description, V)}</p>
      <div class="row between">${stPill(st)}
        <button class="btn btn-sm ${st.key === 'done' ? 'btn-again' : 'btn-read'}" data-room="${n}" data-ch="${ch.n}">${btn}</button></div></article>`;
  }
  function readProgress(n) {
    const k = readCount(n), t = roomUnit(n).chapters.length, w = n === 'final' ? 'อ่านแล้ว' : 'เรียนจบแล้ว';
    return `<div class="room-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${t}" aria-valuenow="${k}" aria-label="${w} ${k} จาก ${t} บท">
      <div class="row between tiny"><b>${w} ${k}/${t} บท</b>${k === t ? '<span class="pos">✓ ครบแล้ว</span>' : ''}</div><div class="bar"><i style="width:${Math.round((k / t) * 100)}%"></i></div></div>`;
  }
  /** อ่านเพิ่ม: การ์ดสรุปจากคลังความรู้ (D.kbSummaries มีแหล่งอ้างอิง) · เกิน 4 เรื่อง → 3 การ์ดแรก + "ดูเพิ่มอีก X เรื่อง" */
  function roomMore(L) {
    // อนิเมชั่นของขั้นนี้ + การ์ดสรุปที่อนิเมชั่นยังไม่ครอบคลุม (ไฟล์ความรู้เดียวกัน = ซ้ำ → ตัดการ์ด แล้วย้ายแหล่งอ้างอิงไปท้ายอนิเมชั่น)
    // ซ่อนตาม config.classroom.more_hide_text / more_hide_anim (เลขขั้น)
    const tops = C.classroom.more_hide_anim.includes(L.n) ? [] : D.explainTopics.filter((x) => x.step === L.n && D.explainers[x.key]);
    const srcOf = (t) => D.explainers[t.key].src.filter((k) => L.more.includes(k));
    const covered = new Set(tops.flatMap(srcOf)), more = C.classroom.more_hide_text.includes(L.n) ? [] : L.more.filter((k) => !covered.has(k));
    if (!more.length && !tops.length) return '';
    const P3 = C.classroom.more_preview, long = more.length > P3 + 1;
    const warn = '<section class="callout protect small room-highrisk">⚠️ เรื่องต่อจากนี้ความเสี่ยงสูงมาก แสดงเพื่อความรู้เท่านั้น ไม่ใช่คำแนะนำให้ลงทุน · ควรมีเงินสำรองครบและเข้าใจความเสี่ยงก่อน</section>';
    const cards = (list) => list.map((k) => kbTopicCard(k)).join('');
    const head = long ? more.slice(0, P3) : more, rest = long ? more.slice(P3) : [];
    const xps = tops.map((t) => (t.key === 'highrisk' ? warn : '') + explainCard(t, srcOf(t))).join(''); // คริปโต/อนุพันธ์: อยู่หลังกล่องเตือนเสมอ
    return `<h2 class="sec-title"><span class="glyph">𓏛</span>อ่านเพิ่ม <span class="tiny">จากคลังความรู้ · มีแหล่งอ้างอิง</span></h2>
      <div class="room-more">${xps}${cards(head)}${rest.length ? `<details class="room-more-rest"><summary class="btn btn-ghost btn-block">ดูเพิ่มอีก ${rest.length} เรื่อง</summary>${cards(rest)}</details>` : ''}</div>`;
  }
  /** ลองจริงในแอป: ขั้น 1 → สุขภาพการเงิน · ขั้น 8 → บทปิดท้าย · ขั้น 2–7 → เทียบ 2 กองที่ระบบเลือก (Risk Lock + คำเตือนข้ามขั้น) · ขั้น 5–6 มีปุ่มแท็บจำลองเพิ่ม */
  function roomTry(p, L, V) {
    const n = L.n, txt = `<p class="small" style="margin:0 0 10px;line-height:1.6">${roomFill(L.tryIt, V)}</p>`;
    if (n === 1) return `<section class="card room-try"><div class="q-sec">🧪 ลองจริงในแอป</div>${txt}<button class="btn btn-green btn-block" data-go="health">ดูสุขภาพการเงินของฉัน →</button></section>`;
    if (n === 8) return `<section class="card room-try"><div class="q-sec">🧪 ลองจริงในแอป</div>${txt}<button class="btn btn-green btn-block" ${roomGoAttrs('final')}>ไปบทปิดท้าย: ${esc(ROOM.final.title)} →</button></section>`;
    if (C.classroom.compare_hide.includes(n)) return ''; // ขั้นที่ไม่แสดงกล่องเทียบกอง (config)
    const r = E.tryComparePair(D.funds, n, p, S.skipAck), simSteps = [5, 6, 7];
    if (r.none) return simSteps.includes(n) ? `<section class="card room-try"><div class="q-sec">🧪 ลองจริงในแอป</div>${txt}<button class="btn btn-green btn-block" data-go="sim">📈 ลองในแท็บจำลอง →</button></section>` : ''; // ไม่มีคู่ให้เทียบ → ไม่แสดงกล่องเทียบ
    const sim = simSteps.includes(n) ? '<button class="btn btn-ghost btn-block" style="margin-top:8px" data-go="sim">📈 ลองในแท็บจำลอง →</button>' : '';
    const body = r.locked
      ? `<div class="callout gold small try-locked">🔒 ยังเทียบในขั้นนี้ไม่ได้ · ${r.reason === 'risk' ? `กองที่ใกล้ขั้นนี้เสี่ยงเกินระดับ ${r.riskLevel} ที่คุณรับได้ (Risk Lock)` : 'กองที่ใกล้ขั้นนี้อยู่ขั้นพีระมิดสูงกว่าที่แนะนำสำหรับคุณ ต้องกดรับทราบความเสี่ยงที่หน้าเทียบกองทุนก่อน'}</div><button class="btn btn-ghost btn-block" data-dcat="funds">ไปหน้าเทียบกองทุน →</button>`
      : `<div class="tiny" style="margin-bottom:8px">ระบบเลือกให้: <b>${esc(r.pair[0].name)}</b> (ระดับ ${r.pair[0].risk}) กับ <b>${esc(r.pair[1].name)}</b> (ระดับ ${r.pair[1].risk}) · ข้อมูลสมมติ</div><button class="btn btn-green btn-block" data-act="room-try" data-n="${n}">⚖️ เปิดผลเทียบ 2 กองนี้ →</button>`;
    return `<section class="card room-try try-cmp"><div class="q-sec">⚖️ ลองเทียบกองในขั้นนี้</div>${txt}${body}${sim}</section>`;
  }

  /** หน้ารวมหลักสูตร "CashFaroh Learning": คำอธิบาย · 8 ขั้น (จำนวนบท/สถานะ/ความคืบหน้า) · รวม x/32 และ % · ปุ่มเริ่ม/เรียนต่อ
   *  ขั้นที่ล็อก (สูงกว่าระดับความพร้อม) แตะเพื่ออ่านคำเตือนและปลดล็อกเองได้ */
  function roomLadder(p) {
    const open = roomOpen(p), base = E.classroomOpenLevel(p), st = E.status(p), pr = courseProg(), go = resumeTarget(p);
    const started = pr.key !== 'todo', goL = go && roomUnit(go.n);
    return `<section class="card room" aria-label="${esc(ROOM.title)}">
      <div class="row between" style="gap:8px"><h2 style="margin:0"><span class="glyph">𓂀</span>${esc(ROOM.title)}</h2><span class="pill building room-order">เรียนตามลำดับ</span></div>
      <p class="small" style="margin:8px 0 4px;line-height:1.6">หลักสูตรปูพื้นฐานการลงทุนสำหรับมือใหม่ เรียนไล่จากความเสี่ยงต่ำไปสูงตามระดับความเสี่ยงกองทุนรวม 1–8 · มีแบบทดสอบท้ายบททุกบท</p>
      <p class="tiny" style="margin:0 0 10px">${esc(C.terms.level_short[st.key])}ของคุณเปิดให้ถึงขั้น ${base}${S.room.unlock > base ? ` · คุณรับทราบความเสี่ยงแล้วถึงขั้น ${S.room.unlock}` : ''}</p>
      <div class="room-steps" role="list">${ROOM.levels.map((L) => { const ok = L.n <= open, s = pr.steps[L.n - 1], dn = s.key === 'done', k = s.done, t = s.total;
        return `<button role="listitem" class="room-step ${ok ? `open f${L.n}` : 'lock'}${dn ? ' done' : ''}" style="height:${40 + L.n * 9}px" data-room="${L.n}" aria-label="ขั้น ${L.n} ${esc(L.title)} ${t} บท${ok ? (dn ? ' เรียนจบแล้ว' : k ? ` เรียนจบ ${k} จาก ${t} บท` : '') : ' ล็อกอยู่ แตะเพื่ออ่านคำเตือนความเสี่ยง'}">${ok ? (dn ? '<i>✓</i>' : k ? `<em class="rs-prog">${k}/${t}</em>` : '') : I.lock}<b>${L.n}</b></button>`; }).join('')}</div>
      <div class="room-legend tiny"><span>← เสี่ยงต่ำ</span><span>เสี่ยงสูง →</span></div>
      ${started ? `<p class="tiny" style="margin:8px 0 0">เรียนจบแล้ว ${pr.done}/${pr.total} บท · ${pr.pct}%</p>` : ''}
      ${goL ? `<button class="btn btn-green btn-block" style="margin-top:12px" data-room="${go.n}" data-ch="${go.c}">${started ? 'เรียนต่อ' : 'เริ่มเรียน'}: ขั้น ${go.n} · ${esc(goL.title)} →</button>` : '<p class="tiny" style="margin:10px 0 0">เรียนครบทุกขั้นที่เปิดแล้ว ✓</p>'}
      <button class="btn btn-ghost btn-block room-final-btn" style="margin-top:8px" data-room="final">🎓 บทปิดท้าย: ${esc(ROOM.final.title)}</button>
      <p class="tiny" style="margin:8px 0 0">🔒 ขั้นที่ล็อก แตะแล้วจะมีคำเตือนความเสี่ยงให้กดรับทราบก่อนเข้าเรียน · เพื่อการเรียนรู้เท่านั้น กองทุนที่เสี่ยงเกินระดับที่คุณรับได้ยังเลือกไม่ได้ (Risk Lock)</p>
    </section>`;
  }
  const roomBack = (lbl = `← ${ROOM.title} · หน้ารวมบทเรียน`, act = 'room-back') => `<button class="btn btn-ghost btn-sm" style="margin:0 0 12px" data-act="${act}">${lbl}</button>`;
  const riskBar = (n) => `<div class="riskbar" style="margin:0 0 12px">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<i class="${i <= n ? 'f' + i : ''}"></i>`).join('')}</div>`;
  const roomFoot = '<p class="tiny" style="margin-top:10px">* เนื้อหาเพื่อการเรียนรู้ ไม่ใช่คำแนะนำให้ซื้อขายกองทุนหรือหลักทรัพย์ใด · ตัวเลขในตัวอย่างเป็นตัวเลขสมมติ ไม่ใช่ผลตอบแทนจริง · ผลการดำเนินงานในอดีตมิได้เป็นสิ่งยืนยันผลในอนาคต</p>';
  const nextLabel = (n) => { const L = ROOM.levels.find((x) => x.n === n + 1); return L ? `ขั้นถัดไป: ${L.n} · ${esc(L.title)}` : ''; };

  /** หน้าขั้น: ชื่อ คำอธิบาย ระดับความเสี่ยง เป้าหมาย → ความคืบหน้า → รายการบทตามลำดับ → อ่านเพิ่ม → ลองจริง → ขั้นถัดไป */
  function roomLevel(p, n) {
    const L = ROOM.levels.find((x) => x.n === n); if (!L) { S.room.lv = null; return discover(); }
    const open = roomOpen(p), nextL = ROOM.levels.find((x) => x.n === n + 1), V = E.roomNumbers(p), s = courseProg().steps[n - 1];
    const head = `${hero({ eyebrow: `${ROOM.title} · ขั้น ${n}/${ROOM.levels.length}`, title: L.title, sub: L.description })}${roomBack()}${riskBar(n)}`;
    if (n > open) return `${head}<div class="callout gold small">🔒 ขั้นนี้ยังล็อกตามระดับความพร้อมของคุณ · อ่านคำเตือนความเสี่ยงและกดรับทราบก่อนเข้าเรียน</div><button class="btn btn-gold btn-block" data-room="${n}">อ่านคำเตือนความเสี่ยง</button>`;
    return `${head}
      ${n > E.classroomOpenLevel(p) ? '<div class="callout gold small" style="margin-bottom:12px">⚠️ ขั้นนี้สูงกว่าระดับที่แนะนำ คุณรับทราบความเสี่ยงแล้ว · อ่านเพื่อเรียนรู้ ไม่ใช่คำแนะนำให้ลงทุน</div>' : ''}
      <section class="card room-intro step-about">
        <div class="row between" style="gap:8px;align-items:flex-start"><b>ขั้น ${n} · ${esc(L.title)}</b>${stPill(s)}</div>
        <div class="lh-chips tiny"><span>📚 ${L.chapters.length} บท</span><span>📶 ${esc(L.difficulty)}</span><span>🎚️ ความเสี่ยง: ${esc(L.risk)}</span></div>
        <div class="q-sec" style="margin-top:10px">🎯 เป้าหมายการเรียนรู้</div><p class="small" style="margin:2px 0 0;line-height:1.7">${roomFill(L.goal, V)}</p>
        ${'' /* L.note = โน้ตตรวจสอบสำหรับทีม (ดู docs/CLASSROOM_CHECKLIST_v4.md) ไม่แสดงให้ผู้ใช้ตั้งแต่ 9 ธ.ค. */}
      </section>
      ${readProgress(n)}
      <h2 class="sec-title"><span class="glyph">𓏞</span>บทเรียนในขั้นนี้ <span class="tiny">เรียงตามลำดับ</span></h2>
      <div class="room-chs">${L.chapters.map((ch) => chapterCard(n, ch, V)).join('')}</div>
      ${roomMore(L)}
      ${roomTry(p, L, V)}
      <details class="card tiny lesson-src"><summary>📚 แหล่งอ้างอิง</summary><p style="margin:6px 0 0">${esc(ROOM.source)}${L.more.length ? ` · ฐานความรู้ CashFaroh เรื่องที่ ${L.more.map(esc).join(', ')}` : ''} · ตัวเลขในตัวอย่างเป็นตัวเลขสมมติเพื่อการเรียนรู้</p></details>
      ${nextL ? `<button class="btn ${nextL.n <= open ? 'btn-green' : 'btn-ghost'} btn-block" data-room="${nextL.n}">${nextL.n <= open ? '' : '🔒 '}${nextLabel(n)} →</button>` : `<button class="btn btn-green btn-block" data-room="final">🎓 ไปบทปิดท้าย: ${esc(ROOM.final.title)} →</button>`}
      ${roomFoot}`;
  }
  const secCard = (ic, title, html, cls = '', id = '') => `<section class="card room-sec ${cls}"${id ? ` id="${id}"` : ''}><div class="rs-head"><span class="rs-ic" aria-hidden="true">${ic}</span><h2>${title}</h2></div>${html}</section>`;
  /** แบบทดสอบท้ายบท 3–5 ข้อ ข้อละ 4 ตัวเลือก · ตอบแล้วเห็นเฉลย + คำอธิบายทันที · ทำใหม่ได้ · ไม่บังคับก่อนกดเรียนจบ (แนะนำ ไม่ห้าม) */
  function lessonQuiz(n, ch, V) {
    const k = lkey(n, ch.n), ans = S.room.lq[k] || {}, res = E.roomQuizResult(ans, ch.quiz), t = ch.quiz.length;
    const body = ch.quiz.map((q, i) => { const a = ans[i]; return `<div class="q-title lq-q">${i + 1}. ${roomFill(q.q, V)}</div>
      ${q.options.map(([kk, l]) => `<button class="opt ${a == null ? '' : kk === q.answer ? 'ok' : kk === a ? 'bad' : ''}" data-lqz="${k}:${i}:${kk}" ${a != null ? 'disabled' : ''}><span class="rd"></span>${esc(kk)}) ${roomFill(l, V)}</button>`).join('')}
      ${a != null ? `<div class="callout ${a === q.answer ? 'green' : 'lapis'} small lq-exp"><b>${a === q.answer ? '✓ ถูกต้อง' : `✕ ยังไม่ถูก · เฉลยข้อ ${esc(q.answer)}`}</b><br>${roomFill(q.explain, V)}</div>` : ''}`; }).join('');
    const sum = res.done ? `<div class="callout ${res.correct === t ? 'green' : 'gold'} small lq-score">📊 ได้ ${res.correct}/${t} ข้อ${res.correct === t ? ' · เยี่ยมมาก!' : ' · ลองอ่านคำอธิบายแต่ละข้อ แล้วทำใหม่ได้'}${S.room.ld[k] ? '' : ' · พร้อมแล้วกด "ทำเครื่องหมายว่าเรียนจบแล้ว" ด้านล่าง'}</div>` : `<p class="tiny" style="margin:6px 0 0">ตอบแล้ว ${res.answered}/${t} ข้อ</p>`;
    return secCard('📝', `ทดสอบความเข้าใจ <span class="tiny">${t} ข้อ</span>`, `${body}${sum}${res.answered ? `<button class="btn btn-ghost btn-sm" style="margin-top:10px" data-act="lq-retry" data-k="${k}">ทำแบบทดสอบใหม่</button>` : ''}`, 'room-lquiz', 'lesson-quiz');
  }
  /** หน้าบทเรียน 8 ส่วน + ปุ่ม: บทก่อนหน้า · บทถัดไป · กลับไปหน้ารวมบทเรียน · ทำแบบทดสอบ · ทำเครื่องหมายว่าเรียนจบแล้ว */
  function roomLesson(p, n, c) {
    const L = roomUnit(n), ch = L.chapters.find((x) => x.n === c) || L.chapters[0], t = L.chapters.length, V = E.roomNumbers(p), k = lkey(n, ch.n);
    const st = E.lessonStatus(k, S.room.ld, S.room.read), done = !!S.room.ld[k], quizRes = E.roomQuizResult(S.room.lq[k] || {}, ch.quiz);
    const prevL = ch.n > 1 ? [n, ch.n - 1] : n > 1 ? [n - 1, roomUnit(n - 1).chapters.length] : null;
    const nx = ch.nextLesson, nextAttrs = nx.id === 'final' ? 'data-room="final"' : nx.stepNumber === n ? `data-rch="${n}:${nx.lessonNumber}"` : `data-room="${nx.stepNumber}" data-ch="${nx.lessonNumber}"`;
    const nextLocked = nx.id !== 'final' && nx.stepNumber > roomOpen(p);
    const nextTxt = nx.id === 'final' ? '🎓 บทปิดท้าย →' : `${nextLocked ? '🔒 ' : ''}บทถัดไป →`;
    return `${hero({ eyebrow: `${ROOM.title} · ขั้น ${n} · บทที่ ${ch.n}/${t}`, title: L.title })}<div class="room-reader room-lesson">
      ${S.room.fromPlan && S.room.fromPlan.at === `${n}:${ch.n}` ? `<button class="btn btn-gold btn-sm plan-back" style="margin:0 8px 12px 0" data-act="plan-back">${S.room.fromPlan.back === 'health' ? '← กลับไปหน้าสุขภาพการเงิน' : '← กลับไปแผน 3 ข้อ'}</button>` : ''}${roomBack(`← ขั้น ${n} · ทั้งหมด ${t} บท`, 'room-ch-back')}
      ${roomCover(n, ch, true)}
      <section class="card lesson-info">
        <div class="tiny li-step">ขั้น ${n} · ${esc(L.title)} · บทที่ ${ch.n} จาก ${t}</div>
        <h1 class="rr-title">${roomFill(ch.title, V)}</h1>
        <p class="small" style="margin:0 0 8px;line-height:1.6">${roomFill(ch.description, V)}</p>
        <div class="lh-chips tiny rr-meta"><span>📶 ${esc(ch.difficulty)}</span>${stPill(st)}</div>
        <div class="q-sec" style="margin-top:10px">🎯 จุดประสงค์การเรียนรู้</div>
        <ul class="small room-l li-obj">${ch.learningObjectives.map((o) => `<li>${roomFill(o, V)}</li>`).join('')}</ul>
        <button class="btn btn-ghost btn-sm" data-act="lq-jump">📝 ไปทำแบบทดสอบท้ายบท (${ch.quiz.length} ข้อ)</button>
      </section>
      <article class="room-body">
        ${secCard('🌅', 'เปิดบทเรียน', roomMd(ch.introduction, V), 'rs-intro')}
        ${secCard('💡', 'หลักการสำคัญ', roomMd(ch.keyConcepts, V), 'rs-key')}
        ${secCard('🧮', 'ตัวอย่างสถานการณ์', roomMd(ch.examples, V), 'rs-ex')}
        ${secCard('⚠️', 'ข้อควรระวัง', roomMd(ch.precautions, V), 'rs-warn')}
        ${secCard('📌', 'สรุปท้ายบท', `<ol class="small room-l rs-sum">${ch.summary.map((x) => `<li>${roomFill(x, V).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</li>`).join('')}</ol>`, 'rs-summary')}
        ${lessonQuiz(n, ch, V)}
        ${secCard('➡️', 'บทถัดไป', `<p class="small room-p">${roomFill(ch.nextText, V)}</p>${nx.id === 'final' ? '' : `<div class="tiny rs-nextname">ขั้น ${nx.stepNumber} บทที่ ${nx.lessonNumber} · ${roomFill(nx.title, V)}</div>`}`, 'rs-next')}
      </article>
      <section class="card lesson-actions" aria-label="ปุ่มบทเรียน">
        ${done ? `<div class="callout green small lesson-done">✓ เรียนจบบทนี้แล้ว · รวม ${courseProg().done}/${ROOM.total} บท</div>`
          : `<button class="btn btn-gold btn-block" data-act="room-done" data-k="${k}">✓ ทำเครื่องหมายว่าเรียนจบแล้ว</button>${quizRes.done ? '' : '<p class="tiny" style="margin:6px 0 0;text-align:center">แนะนำให้ทำแบบทดสอบท้ายบทก่อน (ไม่บังคับ)</p>'}`}
        <div class="rr-nav">${prevL ? `<button class="btn btn-ghost" data-rch="${prevL[0]}:${prevL[1]}">← บทก่อนหน้า</button>` : '<span></span>'}
          <button class="btn ${nextLocked ? 'btn-ghost' : 'btn-green'}" ${nextAttrs}>${nextTxt}</button></div>
        <div class="row" style="gap:8px"><button class="btn btn-ghost btn-sm" style="flex:1" data-act="lq-jump">📝 ทำแบบทดสอบ</button><button class="btn btn-ghost btn-sm" style="flex:1" data-act="room-back">☰ กลับไปหน้ารวมบทเรียน</button></div>
      </section>
      ${roomFoot}
    </div>`;
  }
  /** หน้าอ่านบทปิดท้าย (เหมือนเดิม) · นับว่าอ่านแล้วเมื่อเลื่อนถึงท้ายบท (IntersectionObserver ที่ .room-end) หรือกดบทถัดไป */
  function roomReader(p, n, c) {
    const U = roomUnit(n), ch = U.chapters.find((x) => x.n === c) || U.chapters[0], t = U.chapters.length, V = E.roomNumbers(p), last = ch.n === t, key = `${n}.${ch.n}`;
    return `${hero({ eyebrow: `${ROOM.title} · ${unitLabel(n)}`, title: U.title })}<div class="room-reader">
      ${roomBack(`← ${unitLabel(n)} · ทั้งหมด ${t} บท`, 'room-ch-back')}
      ${roomCover(n, ch, true)}
      <h1 class="rr-title">${roomFill(ch.title, V)}</h1>
      <div class="tiny rr-meta">${unitLabel(n)} · บทที่ ${ch.n} จาก ${t}</div>
      <article class="card room-body">${roomMd(ch.md, V)}</article>
      <div class="room-end" data-read="${key}" aria-hidden="true"></div>
      <div class="rr-nav">${ch.n > 1 ? `<button class="btn btn-ghost" data-rch="${n}:${ch.n - 1}">← บทก่อนหน้า</button>` : '<span></span>'}
        ${last ? `<button class="btn btn-gold" data-act="room-ch-done" data-n="${n}" data-mark="${key}">ไปทำแบบทดสอบ →</button>` : `<button class="btn btn-gold" data-rch="${n}:${ch.n + 1}" data-mark="${key}">บทถัดไป →</button>`}</div>
      ${roomFoot}
    </div>`;
  }
  /** แบบทดสอบพร้อมลงทุน 5 ข้อ (บทปิดท้าย) · นับเกณฑ์ความรู้ด้วย E.quizScore → quizCorrect เหมือนเดิม · เปิดทำได้ทันที */
  function finalTest(p) {
    const qa = p.quizAnswers || {}, quiz = D.lessonQuiz, answered = quiz.filter((q) => qa[q.key] != null).length, k = readCount('final'), t = ROOM.final.chapters.length;
    return `<section class="card final-test" id="final-test" aria-label="แบบทดสอบพร้อมลงทุน">
      <div class="q-sec">📝 แบบทดสอบ "พร้อมลงทุนแล้วหรือยัง" · ${C.quiz_total} ข้อ</div>
      ${k < t ? `<div class="callout gold small final-hint">💡 แนะนำให้อ่าน ${t} บทก่อน (อ่านแล้ว ${k}/${t}) · พร้อมแล้วทำได้เลย</div>` : ''}
      <p class="small" style="margin:6px 0 0">นับเป็นคะแนนหมวดความรู้ · ต้องถูก ${C.quiz_pass}/${C.quiz_total} ข้อขึ้นไปจึงขึ้น${esc(C.terms.level_short.ready)}ได้ · ${p.quizCorrect == null ? `ตอบแล้ว ${answered}/${C.quiz_total}` : `ล่าสุดถูก ${p.quizCorrect}/${C.quiz_total}${p.quizCorrect >= C.quiz_pass ? ' ✓ ผ่านแล้ว' : ''}`}</p>
      ${quiz.map((q, i) => { const a = qa[q.key]; return `<div class="q-sec" style="margin-top:14px">ข้อ ${i + 1}</div><div class="q-title" style="font-size:16px">${esc(q.q)}</div>
        ${q.options.map(([kk, l]) => `<button class="opt ${a == null ? '' : kk === q.answer ? 'ok' : kk === a ? 'bad' : ''}" data-lq="${q.key}" data-la="${kk}" ${a != null ? 'disabled' : ''}><span class="rd"></span>${esc(kk)}) ${esc(l)}</button>`).join('')}
        ${a != null ? `<div class="callout ${a === q.answer ? 'green' : 'lapis'} small">${a === q.answer ? '✓ ถูกต้อง' : `✕ ยังไม่ถูก (เฉลยข้อ ${esc(q.answer)})`} · ${esc(q.explain)}${q.jargon ? ` <button class="link" data-jargon="${q.jargon}">📖 Jargon Buster</button>` : ''}</div>` : ''}`; }).join('')}
      ${answered ? '<button class="btn btn-ghost btn-block" style="margin-top:12px" data-act="quiz-reset">ทำแบบทดสอบใหม่</button>' : ''}
    </section>`;
  }
  /** บทปิดท้าย (ROOM.final.title): เปิดเสมอ ไม่ล็อกตามระดับ · ปุ่มล่างสุดไปหน้าเปิดบัญชี (เงื่อนไขเดิม) */
  function roomFinal(p) {
    const F = ROOM.final, V = E.roomNumbers(p), open = roomOpen(p), passed = ROOM.levels.filter((L) => L.n <= open && S.room.done[L.n]).length;
    return `${hero({ eyebrow: 'ห้องเรียนของฉัน · บทปิดท้าย', title: F.title, sub: F.description })}${roomBack()}
      <div class="callout lapis small final-top">📘 แนะนำให้เรียนขั้นที่เปิดให้คุณจนจบก่อน (ผ่านแล้ว ${passed}/${open} ขั้น) · บทนี้เปิดอ่านได้เสมอ</div>
      ${F.goal ? `<section class="card room-intro step-about"><div class="q-sec">🎯 เป้าหมายการเรียนรู้</div><p class="small" style="margin:2px 0 0;line-height:1.7">${roomFill(F.goal, V)}</p></section>` : ''}
      <section class="card room-intro">${roomMd(F.intro, V)}</section>
      ${readProgress('final')}
      <div class="room-chs">${F.chapters.map((ch) => chapterCard('final', ch, V)).join('')}</div>
      ${finalTest(p)}
      ${D.explainTopics.filter((x) => x.step === 'final').map((t) => explainCard(t)).join('')}
      <button class="btn btn-green btn-block" data-go="ready">ไปหน้าเปิดบัญชี (ตามความสมัครใจ) →</button>
      <p class="tiny" style="margin-top:10px">* หลักคิดทั่วไปเพื่อการเรียนรู้ แอปไม่บอกว่าควรซื้อกองไหน · ระดับความเสี่ยงที่เหมาะกับคุณมาจาก Suitability Test และ Risk Lock ยังทำงานเสมอ</p>`;
  }
  /** ไปยังห้องเรียน (ขั้น/บท/ควิซ/บทปิดท้าย) · เริ่มบนสุดทุกครั้ง */
  function roomGo({ n, ch = null, view = null, test = false }) {
    S.discover.cat = null; S.room.lv = n; S.room.ch = ch; S.room.view = view; markOpened(n, ch); save();
    if (route !== 'discover') go('discover'); else roomNav();
    if (test) scrollToId('final-test');
  }
  function roomNav() { renderedRoute = null; render(); setScrollNow(0); }
  function scrollToId(id) {
    const el = document.getElementById(id), sc = document.querySelector('.screen');
    if (el && sc) setScrollNow(el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 12);
  }
  /** หน้าอ่านบท: เลื่อนถึงท้ายบท → นับว่าอ่านแล้ว (บันทึกเงียบๆ ไม่วาดหน้าใหม่) */
  function watchChapterEnd() {
    const end = $app.querySelector('.room-end'), sc = $app.querySelector('.screen');
    if (!end || !sc || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some((x) => x.isIntersecting)) return;
      io.disconnect(); if (!S.room.read[end.dataset.read]) { S.room.read[end.dataset.read] = true; save(); }
    }, { root: sc });
    io.observe(end);
  }

  /** หลังทำแบบประเมิน: ควรทำอะไรต่อ 1 ข้อหลัก + ปุ่มพาไปหน้านั้นทันที */
  function nextStepCard(p, st) {
    const open = roomOpen(p), next = ROOM.levels.find((L) => L.n <= open && !S.room.done[L.n]);
    const quizMissing = p.quizCorrect == null || p.quizCorrect < C.quiz_pass;
    const onlyQuiz = st.key === 'building' && quizMissing && st.score >= C.status_bands.ready_min && st.rules.cap.length === 1 && st.rules.cap[0].id === 'quiz';
    const testCard = ['ทำแบบทดสอบพร้อมลงทุน 5 ข้อ (บทปิดท้าย)', `แบบทดสอบในบทปิดท้าย "${ROOM.final.title}" นับคะแนนหมวดความรู้ ต้องถูก ${C.quiz_pass}/${C.quiz_total} ข้อ`, '<button class="btn btn-green btn-block" data-room="final" data-test="1">ไปบทปิดท้ายและแบบทดสอบ →</button>'];
    let title, why, btn;
    if (st.key === 'preparing' && st.debtHelp) {
      title = 'จัดการหนี้ก่อนเรื่องอื่น'; why = 'หนี้คือสิ่งที่ทำให้คุณยังอยู่ระดับสร้างรากฐาน ช่องทางช่วยเหลือและแผนลดหนี้ด้วยตัวเลขของคุณอยู่ในหน้าสุขภาพการเงิน';
      btn = '<button class="btn btn-gold btn-block" data-go="health">ไปดูแผนจัดการหนี้ →</button>';
    } else if (onlyQuiz) {
      [title, why, btn] = testCard;
    } else if (next) {
      title = `เรียนห้องเรียนขั้น ${next.n}: ${next.title}`;
      why = st.key === 'preparing' ? 'ปูพื้นฐานการเงินก่อน เช่น เงินสำรองและการออม ระหว่างที่คุณค่อยๆ ปรับตัวเลขให้ขึ้นระดับ'
        : `${C.terms.level_short[st.key]}ของคุณเปิดห้องเรียนให้ถึงขั้น ${E.classroomOpenLevel(p)} เรียนทีละขั้นจากความเสี่ยงต่ำไปสูง`;
      btn = `<button class="btn btn-green btn-block" ${roomGoAttrs(next.n)}>ไปห้องเรียนของฉัน →</button>`;
    } else if (quizMissing) {
      [title, why, btn] = testCard;
    } else if (st.key === 'ready') {
      title = 'ดูขั้นตอนเปิดบัญชี (ตามความสมัครใจ)'; why = 'คุณเรียนครบขั้นที่เปิดแล้ว และอยู่ระดับพร้อมลงทุน';
      btn = '<button class="btn btn-green btn-block" data-go="ready">ไปหน้าใบจบและเปิดบัญชี →</button>';
    } else {
      title = 'ทำตามแผน 3 ข้อ แล้วกลับมาอัปเดตตัวเลข'; why = 'คุณเรียนครบขั้นที่เปิดแล้ว ระดับจะขยับเมื่อตัวเลขการเงินดีขึ้น';
      btn = '<button class="btn btn-gold btn-block" data-go="health">ไปหน้าสุขภาพการเงิน →</button>';
    }
    return `<section class="card next-step" aria-label="ควรทำอะไรต่อ"><div class="q-sec">👉 ควรทำอะไรต่อ</div>
      <h2 style="margin:2px 0 6px">${esc(title)}</h2><p class="small" style="margin:0 0 10px;line-height:1.6">${esc(why)}</p>${btn}</section>`;
  }
  function discover() {
    const p = P(), lvl = p.riskLevel || C.default_risk_level, t = S.discover.type;
    const list = D.funds.filter((f) => t === 'all' || f.type === t);
    const cmp = S.discover.compare;
    const topic = D.investTopics.find((x) => x.key === S.discover.cat && !x.go); // หมวดที่ไม่มีแล้ว (เช่น ค้นคำศัพท์เดิม) → หน้าลงทุน
    if (!topic && S.plc.lesson && plcLesson(S.plc.lesson) && plcLOpen(plcLesson(S.plc.lesson))) return plcLessonPage(plcLesson(S.plc.lesson));
    if (!topic && S.plc.cat && plcCat(S.plc.cat) && plcOpen(plcCat(S.plc.cat))) return plcCatPage(S.plc.cat);
    if (!topic && S.room.lv != null) {
      if (S.room.lv === 'final') return S.room.ch ? roomReader(p, 'final', S.room.ch) : roomFinal(p);
      const n = +S.room.lv;
      if (n > roomOpen(p)) return roomLevel(p, n); // ล็อกอยู่ (เช่น ประเมินใหม่แล้วระดับลด) → หน้าขั้นแบบล็อก ไม่แสดงบท/อ่านเพิ่ม
      if (S.room.ch) return roomLesson(p, n, S.room.ch);
      return roomLevel(p, n);
    }
    const footer = `<p class="tiny">* ข้อมูลในหน้านี้ใช้เพื่อการเรียนรู้ ไม่มีราคาตลาดจริงและไม่แนะนำหลักทรัพย์รายตัว · กองทุนเป็นข้อมูลสมมติ ไม่ใช่ผลิตภัณฑ์หรือขั้นต่ำของ Trinity · ${esc(C.min_invest_text)} · ผลการดำเนินงานในอดีตมิได้เป็นสิ่งยืนยันผลในอนาคต</p>
      ${E.status(p).key === 'ready'
        ? '<section class="callout green" style="margin-top:10px"><b>คุณถึง Investing Ready แล้ว</b><br><span class="small">ถ้าสนใจ ดูขั้นตอนเปิดบัญชีกับ Trinity Securities ได้ (ตามความสมัครใจ ไม่มีกำหนดเวลา)</span>' + readyNote('margin:6px 0 0') + '<button class="btn btn-green btn-sm" style="margin-top:8px" data-go="ready">ดูขั้นตอนเปิดบัญชี →</button></section>'
        : `<section class="callout gold small" style="margin-top:10px">🔒 ปุ่มเปิดบัญชีจะปรากฏเมื่อคุณถึง <b>Investing Ready</b> · ตอนนี้โฟกัสที่ ${esc(E.plan(p).steps[0] ? E.plan(p).steps[0].title : 'แผนของคุณ')} ก่อน${readyNote('margin:6px 0 0')}</section>`}`;
    if (!topic) {
      return `${hero({ eyebrow: '03 · SMART INVESTMENT DISCOVERY', title: 'เรียนรู้การลงทุน', sub: 'เรียนตามลำดับในห้องเรียนของฉัน แล้วใช้เครื่องมือเทียบและฝึก' })}
      ${protectNote(E.status(p))}
      ${roomLadder(p)}
      <h2 class="sec-title"><span class="glyph">𓉐</span>เครื่องมือ</h2>
      <section class="card invest-grid-card" aria-label="เครื่องมือ"><div class="invest-grid">${D.investTopics.map((x) => x.go ? `<button class="invest-tile fc-tile" data-go="${x.go}"><span class="ic">${x.icon}</span><b>${esc(x.title)}</b><span class="tiny">${esc(x.sub)} ${window.CF_VOCAB.total} คำ</span></button>` : `<button class="invest-tile" data-dcat="${x.key}"><span class="ic">${x.icon}</span><b>${esc(x.title)}</b><span class="tiny">${esc(x.sub)}</span></button>`).join('')}</div>
        </section>
      ${plcHome()}
      ${footer}`;
    }
    let body = '';
    if (topic.key === 'funds') {
      body = `${!S.room.done[1] && !roomHintHidden ? `<section class="callout gold small room-hint">📘 ยังไม่ได้เรียนห้องเรียนขั้น 1 · ${ROOM.levels[0].chapters.length} บท เรียนพื้นฐานก่อนจะอ่านผลเทียบเข้าใจขึ้นมาก (เทียบต่อเลยก็ได้)
        <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn btn-green btn-sm" ${roomGoAttrs(1)}>ไปเรียนขั้น 1</button><button class="btn btn-ghost btn-sm" data-act="room-hint-hide">เทียบต่อเลย</button></div></section>` : ''}
      <section class="card">
        <div class="risk-banner"><span class="lvl">${lvl}</span><div><b>ความเสี่ยงที่คุณรับได้: ระดับ ${lvl}</b><div class="tiny">${p.suitabilityDone ? 'จากแบบประเมิน Suitability' : 'ค่าสาธิต · จะแม่นยำเมื่อทำ Suitability Test'}</div>
        <div class="riskbar" style="margin-top:6px">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<i class="${i <= lvl ? 'f' + i : ''}"></i>`).join('')}</div></div></div>
      </section>
      <h2 class="sec-title"><span class="glyph">𓉐</span>กองทุนตามระดับความเสี่ยง <span class="tiny">(ข้อมูลสมมติ)</span></h2>
      <div class="chips" style="margin:10px 0">${D.fundTypes.map(([k, l]) => `<button class="chip ${t === k ? 'on' : ''}" data-ftype="${k}">${l}</button>`).join('')}</div>
      ${cmp.length ? `<div class="callout lapis small row between" style="margin-bottom:12px"><span>เลือกเปรียบเทียบ ${cmp.length}/2 กอง</span><button class="btn btn-lapis btn-sm" data-act="compare" ${cmp.length < 2 ? 'disabled' : ''}>เปรียบเทียบ</button></div>` : ''}
      ${list.map((f) => fundCard(f, p)).join('')}`; // ตัดหัวข้อ "ความรู้เรื่องกองทุนรวม" ออก (เจ้าของงานสั่ง 10 ธ.ค. 2569)
    } else if (topic.key === 'chart') {
      body = chartClass();
    }
    return `${hero({ eyebrow: '03 · ลงทุน · เครื่องมือ', title: `${topic.icon} ${topic.title}`, sub: topic.sub })}
      <button class="btn btn-ghost btn-sm" style="margin:0 0 12px" data-dcat="">← กลับหน้าห้องเรียน</button>
      ${protectNote(E.status(p))}
      ${explainCard(topic)}
      ${body}
      ${'' /* หัวข้อ Jargon Buster ท้ายหน้าเครื่องมือ (เทียบกองทุน / ห้องเรียนกราฟ) ตัดออก 10 ธ.ค. 2569 · คำศัพท์ยังกดดูได้จากปุ่มในเนื้อหาและการ์ดคำศัพท์ */}
          ${footer}`;
  }
  const needsSkipAck = (f, p) => E.isProductAllowed(f, p) && !!E.skipWarning(f, p) && !S.skipAck[f.id];
  function fundCard(f, p) {
    const ok = E.isProductAllowed(f, p);
    const lvl = p.riskLevel || C.default_risk_level;
    const sel = S.discover.compare.includes(f.id);
    const skip = ok && E.skipWarning(f, p);
    return `<article class="card fund ${ok ? '' : 'locked'}">
      ${skip ? `<div class="skip-tag">⚠️ ข้ามขั้น: ขั้น${skip.tier.th} (แนะนำ: ${skip.recommended.th})${S.skipAck[f.id] ? ' · รับทราบความเสี่ยงแล้ว' : ''}</div>` : ''}
      <div class="row1"><div><span class="pill building" style="font-size:11px">${f.typeTh}</span><h3 style="margin-top:6px">${f.name}</h3></div>
        ${ok ? `<label class="row tiny" style="gap:6px"><input type="checkbox" class="cmp-check" data-cmp="${f.id}" ${sel ? 'checked' : ''}>เทียบ</label>` : ''}</div>
      <div class="row between tiny" style="margin-top:10px"><span>ความเสี่ยงระดับ ${f.risk}</span><span>${D.riskNames[f.risk]}</span></div>
      <div class="riskbar" style="margin-top:4px">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<i class="${i <= f.risk ? 'f' + i : ''}"></i>`).join('')}</div>
      <div class="meta"><div><b>${f.fee.toFixed(2)}%</b>ค่าธรรมเนียม/ปี</div><div><b class="${f.ret1y < 0 ? 'neg' : ''}">${f.ret1y > 0 ? '+' : ''}${f.ret1y}%</b>ผลตอบแทน 1 ปี*</div><div><b>${fmt(f.min)}</b>ซื้อขั้นต่ำ (บาท)</div></div>
      ${ok ? `<button class="btn btn-ghost btn-sm btn-block" style="margin-top:12px" data-fund="${f.id}">📄 ดูสรุปข้อมูล (Factsheet)</button>` : ''}
      ${ok ? '' : `<div class="lock">${I.lock} ล็อก: ความเสี่ยงระดับ ${f.risk} สูงกว่าระดับ ${lvl} ที่คุณรับได้</div>`}
      ${riskBox()}
    </article>`;
  }
  /** กล่องเตือนความเสี่ยง · ข้อความจาก config (โค้ดใส่ให้ทุกการ์ดกองทุน ไม่ได้ให้ AI เขียน) */
  function riskBox() { return `<div class="risk-box" role="note"><b>⚠️ คำเตือนความเสี่ยง</b>${esc(C.risk_warning_text)}</div>`; }

  /* =================== SIMULATOR =================== */
  function sim() {
    const p = P(), m = E.metrics(p), s = S.sim;
    const baseSave = Math.max(0, m.leftover);
    const ds = s.incomeDrop ? E.incomeDropStory(p, s.dropPct, s.extra) : null;
    const dsPreview = E.incomeDropStory(p, s.dropPct, 0);
    const baseMonthly = ds ? ds.saveMonthly : baseSave;
    const twinMonthly = ds ? ds.twinMonthly : baseSave + s.extra;
    const ann = s.ret / 100;
    const crashPctUI = Math.min(Math.max(s.crashPct, C.sim.crash_pct_range.min), C.sim.crash_pct_range.max);
    const crash = s.crash ? crashPctUI / 100 : 0;
    const story = s.crash ? E.crashStory({ monthly: twinMonthly, annualReturn: ann, years: C.sim.years, crashPct: crash }) : null;
    const bandOf = (pct) => ((C.sim.crash_bands || []).find((x) => pct <= x.max) || {}).label || '';
    const base = E.simulate({ monthly: baseMonthly, annualReturn: ann, years: C.sim.years, crashPct: crash });
    const twin = E.simulate({ monthly: twinMonthly, annualReturn: ann, years: C.sim.years, crashPct: crash });
    const W = 340, H = 170, max = Math.max(twin.end, base.end, 1) * 1.08;
    const pts = (arr) => arr.filter((_, i) => i % 3 === 0 || i === arr.length - 1).map((v, i, a) => `${((i / (a.length - 1)) * (W - 10) + 5).toFixed(1)},${(H - 20 - (v / max) * (H - 30)).toFixed(1)}`).join(' ');
    const tp = pts(twin.pts), bp = pts(base.pts);
    const crashX = 5 + (C.sim.crash_month / (C.sim.years * 12)) * (W - 10);
    return `${hero({ eyebrow: '04 · WEALTH SIMULATOR', title: 'คุณ vs Financial Twin', sub: 'ลองเปลี่ยนการตัดสินใจวันนี้ แล้วดูผลใน 10 ปี' })}
      <section class="card lift egypt">
        <div class="sim-out">
          <div class="box you"><span class="tiny">คุณ (ออมแบบเดิม)</span><span class="num">${fmt(base.end)}</span><span class="tiny">ออม ${fmt(baseMonthly)}/เดือน</span></div>
          <div class="box twin"><span class="tiny" style="color:var(--green)">Financial Twin 𓀀</span><span class="num pos">${fmt(twin.end)}</span><span class="tiny">ออม ${fmt(twinMonthly)}/เดือน</span></div>
        </div>
        <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="กราฟเปรียบเทียบเงินสะสม 10 ปี">
          <defs><linearGradient id="tw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2FE0A6" stop-opacity=".35"/><stop offset="1" stop-color="#2FE0A6" stop-opacity="0"/></linearGradient></defs>
          ${[0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="${W}" y1="${H - 20 - f * (H - 30)}" y2="${H - 20 - f * (H - 30)}" stroke="#F0DDB8" stroke-dasharray="3 4"/>`).join('')}
          <line x1="0" x2="${W}" y1="${H - 20}" y2="${H - 20}" stroke="#E4C894"/>
          ${s.crash ? `<line x1="${crashX}" x2="${crashX}" y1="10" y2="${H - 20}" stroke="#D9452F" stroke-dasharray="4 3"/><text x="${crashX + 4}" y="20" font-size="10" fill="#D9452F">ตลาดตก ${crashPctUI}%</text>` : ''}
          <polygon points="5,${H - 20} ${tp} ${W - 5},${H - 20}" fill="url(#tw)"/>
          <polyline points="${bp}" fill="none" stroke="#B8740A" stroke-width="2.5" stroke-dasharray="6 5" stroke-linejoin="round"/>
          <polyline points="${tp}" fill="none" stroke="#12A374" stroke-width="3" stroke-linejoin="round"/>
          <text x="5" y="${H - 5}" font-size="10" fill="#A88A68">วันนี้</text><text x="${W / 2 - 10}" y="${H - 5}" font-size="10" fill="#A88A68">5 ปี</text><text x="${W - 30}" y="${H - 5}" font-size="10" fill="#A88A68">10 ปี</text>
        </svg>
        ${ds && ds.shortfall > 0 ? `<div class="crash-story small" style="line-height:1.65;margin-bottom:8px">
          <div>💸 <b>รายได้ลดลง ${s.dropPct}%:</b> เหลือ ${b(ds.newIncome)}/เดือน แต่ค่าใช้จ่าย + ผ่อนหนี้ ${b(ds.burn)} · <b class="neg">ขาดเดือนละ ${b(ds.shortfall)}</b></div>
          <div>🛟 ต้องดึงเงินสำรอง ${b(ds.liquid)} มาใช้ ${ds.liquid > 0 ? `อยู่ได้ประมาณ <b>${ds.monthsLast.toFixed(1).replace(/\.0$/, '')} เดือน</b>` : '<b class="neg">แต่ยังไม่มีเงินสำรอง</b>'} · ช่วงนี้ออมหรือลงทุนเพิ่มไม่ได้ กราฟจึงไม่โต</div>
          <div>✂️ ถ้าลดรายจ่ายได้เดือนละ ${fmt(s.extra)} บาท (แทนการออมเพิ่ม) ${ds.twinShortfall > 0 ? `จะขาดเหลือเดือนละ ${b(ds.twinShortfall)}` : 'จะไม่ขาดแล้ว'}</div>
        </div>` : ''}
        ${s.crash ? `<div class="crash-story small" style="line-height:1.65">
          ${story.before > 0 ? `<div>📉 <b>ปีที่ ${story.year} ตลาดตก ${crashPctUI}%:</b> เงินลงทุนของ Twin ลดจาก ${b(story.before)} เหลือ ${b(story.after)} (หายไป <b class="neg">${b(story.lost)}</b>)</div>
          <div>🅰️ <b>ถ้าขายตอนตลาดตก:</b> ได้เงินคืน ${b(story.after)} จากที่ใส่ไป ${b(story.contributedAtCrash)}${story.sellLoss > 0 ? ` · ขาดทุนที่เกิดขึ้นจริง <b class="neg">${b(story.sellLoss)}</b>` : ''}</div>
          <div>🅱️ <b>ถ้าถือต่อและออมต่อทุกเดือน:</b> ยังไม่รู้ผล อาจฟื้นหรือลดลงต่อได้ · ถ้าตลาดกลับมาโตปีละ ${s.ret}% ตามที่ตั้ง ปีที่ ${C.sim.years} จะมีประมาณ <b>${b(story.endHold)}</b> (เส้นหลังตลาดตก = เงินที่เหลือ + เงินที่ออมเพิ่มทุกเดือน ไม่ใช่เงินเดิมฟื้นเอง)</div>
          <div class="tiny">ทั้ง 2 ทางเป็นการตัดสินใจของคุณ ควรตัดสินจากแผนและระยะเวลาที่ต้องใช้เงิน</div>`
          : `<div>📉 ตลาดตก ${crashPctUI}% ในปีที่ ${story.year} แต่ตอนนั้นยังไม่มีเงินลงทุน จึงยังไม่เสียหาย${ds && ds.twinShortfall > 0 ? ' (ช่วงที่รายได้ไม่พอจ่าย ยังออมไปลงทุนไม่ได้)' : ' ลองใส่ "ออมเพิ่มต่อเดือน" เพื่อดูผล'}</div>`}
          <div class="tiny" style="margin-top:4px">ตัวเลขสมมติ · ตลาดจริงอาจฟื้นช้ากว่านี้ หรือลดลงต่อได้ · ส่วนต่าง Twin กับคุณ ${b(twin.end - base.end)}</div></div>`
        : ds && ds.twinShortfall > 0 ? `<div class="small" style="line-height:1.6">ช่วงที่รายได้ไม่พอจ่าย ทั้งคุณและ Twin ยังออมไม่ได้ ควรเริ่มจากลดรายจ่ายและใช้เงินสำรองตามแผน</div>`
        : `<div class="small" style="line-height:1.6">ต่างกัน <b class="pos">${b(twin.end - base.end)}</b> จากการออมเพิ่มเพียงเดือนละ ${fmt(s.extra)} บาท</div>
        <div class="tiny" style="margin-top:4px">Twin ใส่เงินจริง ${b(twin.contributed)} · ดอกผล ${b(twin.growth)}</div>`}
      </section>

      <h2 class="sec-title">ออมเพิ่มต่อเดือน</h2>
      <label class="small" for="sim-extra">อยากออมเพิ่มจากเดิมเดือนละเท่าไร (Financial Twin จะออมเพิ่มตามนี้)</label>
      <div class="input-wrap" style="margin-top:6px"><input class="input" id="sim-extra" type="text" inputmode="numeric" value="${fmt(s.extra)}" data-sim="extra" aria-label="ออมเพิ่มต่อเดือน (บาท)"><span class="unit">บาท/เดือน</span></div>
      <div class="tiny muted" style="margin-top:4px">พิมพ์ตัวเลขแล้วแตะที่อื่นหรือกด Enter กราฟจะคำนวณใหม่</div>

      <h2 class="sec-title">ถ้าเอาเงินออมไปลงทุน จะโตปีละเท่าไร (สมมติ)</h2>
      <div class="seg ret-seg" style="grid-template-columns:repeat(3,1fr)">${C.sim.return_options.map((o) => `<button class="${s.ret === o.pct ? 'on' : ''}" data-ret="${o.pct}" aria-pressed="${s.ret === o.pct}"><b>${esc(o.label)}</b><span>${o.pct}% ต่อปี</span><small>${esc(o.note)}</small></button>`).join('')}</div>
      <div class="callout gold small" style="margin-top:8px">ตัวอย่าง: เลือก ${s.ret}% ต่อปี เงิน ${b(C.sim.return_example_amount)} ผ่านไป 1 ปีจะเป็นประมาณ <b>${b(Math.round(C.sim.return_example_amount * (1 + s.ret / 100)))}</b><br><span class="tiny">เป็นตัวเลขสมมติเพื่อจำลองเท่านั้น ไม่ใช่ผลตอบแทนจริง · ยิ่งหวังให้เงินโตเร็ว มูลค่ามักขึ้นลงแรงกว่า และอาจขาดทุนได้</span></div>

      <h2 class="sec-title">ทดสอบสถานการณ์</h2>
      <button class="toggle inc" data-act="drop" aria-pressed="${s.incomeDrop}"><span class="small"><b>ถ้ารายได้ลดลง ${s.dropPct}%</b><br><span class="muted">${s.incomeDrop ? esc(dsPreview.band) + ' · ' : ''}รายได้หายไป ${b(dsPreview.lostIncome)}/เดือน → ${dsPreview.net >= 0 ? `ออมได้เหลือ ${b(dsPreview.net)}` : `<b class="neg">ไม่พอจ่าย ขาดเดือนละ ${b(dsPreview.shortfall)}</b>`}</span></span><span class="switch"></span></button>
      ${s.incomeDrop ? `<input type="range" min="${C.sim.drop_pct_range.min}" max="${C.sim.drop_pct_range.max}" step="${C.sim.drop_pct_range.step}" value="${s.dropPct}" data-range="dropPct" aria-label="รายได้ลดลงกี่เปอร์เซ็นต์">` : ''}
      <div style="height:10px"></div>
      <button class="toggle" data-act="crash" aria-pressed="${s.crash}"><span class="small"><b>ถ้าตลาดหุ้นลดลง ${crashPctUI}%</b><br><span class="muted">${s.crash ? esc(bandOf(crashPctUI)) + ' · ' : ''}จำลองตลาดตกในปีที่ 4</span></span><span class="switch"></span></button>
      ${s.crash ? `<input type="range" min="${C.sim.crash_pct_range.min}" max="${C.sim.crash_pct_range.max}" step="${C.sim.crash_pct_range.step}" value="${crashPctUI}" data-range="crashPct" aria-label="ตลาดตกกี่เปอร์เซ็นต์">` : ''}

      ${stressCard(p)}

      <section class="callout lapis small" style="margin-top:14px">
        <b>🧠 Present Bias</b> · เรามักให้ความสำคัญกับความต้องการวันนี้มากกว่าเป้าหมายระยะยาว ตัวจำลองช่วยให้เห็นผลของการตัดสินใจวันนี้ชัดขึ้น
        <div class="tiny" style="margin-top:6px">สมมติฐาน: ออมเดิม ${fmt(baseSave)} บาท/เดือน (จากรายได้−ค่าใช้จ่าย−ผ่อนหนี้) · ผลตอบแทนเฉลี่ย ${s.ret}%/ปี ทบต้นรายเดือน · ใช้เพื่อการเรียนรู้เท่านั้น ไม่ใช่การรับประกันผลตอบแทน</div>
        <button class="btn btn-lapis btn-sm" style="margin-top:8px" data-ask="Financial Twin กับ Simulator คืออะไร">ให้ AI ฟาโรห์อธิบายผลนี้</button>
      </section>`;
  }

  /** พีระมิดเล็กในการ์ดทดสอบแรงสั่นสะเทือน: ผล ผ่าน/ไม่ผ่าน มาจาก E.stressTest (jobLoss.enough) เท่านั้น
   * ไม่ผ่าน → class "shake" (สั่นสั้น ๆ + ฐานสีเตือน) · prefers-reduced-motion → ไม่สั่น เหลือสีเตือน
   * สั่นเมื่อเข้าหน้าหรือเมื่อผลเปลี่ยน (กดปุ่มอื่นในหน้าเดิมไม่สั่นซ้ำ) */
  let stressShakeSig = null;
  function stressPyramid(enough, sig) {
    const replay = !enough && (renderedRoute !== route || sig !== stressShakeSig); // เข้าหน้าใหม่ หรือผลเปลี่ยน → สั่นอีกครั้ง
    stressShakeSig = enough ? null : sig;
    return `<div class="stress-pyr ${enough ? 'ok' : 'shake'}${!enough && !replay ? ' played' : ''}" role="img" aria-label="${enough ? 'พีระมิดมั่นคง: ผ่าน' : 'พีระมิดสั่น: ฐานเงินสำรองยังไม่พอ'}">
      <svg viewBox="0 0 60 52" width="60" height="52" aria-hidden="true">
        <path class="t-top" d="M30 2 L40 18 L20 18Z"/><path class="t-mid" d="M19 20 L41 20 L50 34 L10 34Z"/><path class="t-base" d="M9 36 L51 36 L59 50 L1 50Z"/></svg>
      <b class="${enough ? 'pos' : 'neg'}">${enough ? '✅ ผ่าน' : '⚠️ ฐานสั่น'}</b></div>`;
  }

  /** ทดสอบแรงสั่นสะเทือน · ตัวเลขทั้งหมดมาจาก E.stressTest (พารามิเตอร์ใน C.stress) */
  function stressCard(p) {
    const st = E.stressTest(p, { invested: S.sim.invested }), pg = E.panicCompare(p, { invested: S.sim.invested });
    const j = st.jobLoss, c = st.crash;
    const months = j.monthsCovered.toFixed(1).replace(/\.0$/, '');
    const jobNext = j.enough
      ? ['เงินสำรองพอสำหรับ ' + j.months + ' เดือนแล้ว เก็บแยกไว้ในบัญชีที่ถอนได้ทันที อย่านำไปลงทุนที่ผันผวน',
         'ค่อย ๆ เติมให้ถึงเป้าหมาย ' + C.emergency_months_target + ' เดือน (' + b(j.burn * C.emergency_months_target) + ')']
      : ['สร้างเงินสำรองให้ครบก่อนเริ่มลงทุนในกองทุนที่ผันผวน',
         j.monthsToClose ? 'ถ้าเก็บเงินเหลือเดือนละ ' + b(j.leftover) + ' จะเติมส่วนที่ขาดครบในราว ' + j.monthsToClose + ' เดือน' : 'ตอนนี้ยังไม่มีเงินเหลือต่อเดือน ลองลดรายจ่ายที่ไม่จำเป็นก่อน',
         j.debtIncluded && (+p.debt || 0) > 0 ?'ถ้าผ่อนหนี้ไม่ไหวช่วงตกงาน ให้คุยกับเจ้าหนี้ขอปรับโครงสร้างหนี้ก่อนค้างชำระ' : 'ตัดรายจ่ายที่ไม่จำเป็นออกก่อนเป็นอันดับแรก'];
    const dd = { sell_all: 'คุณตอบในแบบประเมินว่าถ้าพอร์ตลด 20% จะขายทั้งหมดทันที ถ้าลดถึง ' + pc(c.dropPct) + ' อาจทำให้ขาดทุนจริง จึงควรเริ่มจากกองทุนความเสี่ยงต่ำก่อน',
      sell_some: 'คุณตอบว่าจะขายบางส่วนเมื่อพอร์ตลด 20% ลองถามตัวเองว่าถ้าเห็นตัวเลขนี้จะยังสบายใจไหม',
      hold: 'คุณตอบว่าจะถือต่อเมื่อพอร์ตลด 20% · การถือต่อยังไม่รู้ผล อาจฟื้นหรือลดลงต่อได้ จึงใช้ได้กับเงินที่ไม่ต้องใช้ตามระยะเวลาในแผนของคุณเท่านั้น',
      add: 'คุณตอบว่าจะลงทุนเพิ่มเมื่อพอร์ตลด 20% ทำได้เฉพาะเมื่อเงินสำรองยังครบ',
      idle: 'คุณตอบว่าจะปล่อยไว้เฉยๆ เมื่อพอร์ตลด 20% · การไม่ขายตอนตกช่วยไม่ให้ขาดทุนจริง แต่ควรกลับมาทบทวนแผนเป็นระยะ ไม่ใช่ลืมไปเลย',
      unsure: 'คุณยังไม่แน่ใจว่าจะทำอย่างไรเมื่อพอร์ตลด 20% · ลองดูตัวเลขด้านบนแล้วถามตัวเองว่าจะยังสบายใจไหม ถ้าไม่แน่ใจ เริ่มจากสัดส่วนความเสี่ยงต่ำก่อน' }[p.drawdown];
    const li = (arr) => arr.map((x) => `<li>${esc(x)}</li>`).join('');
    return `<h2 class="sec-title">ทดสอบแรงสั่นสะเทือน</h2>
      <section class="card stress" aria-label="ทดสอบแรงสั่นสะเทือน">
        <div class="row between" style="align-items:flex-start;gap:8px"><h3 style="margin:0 0 4px">😟 ถ้าตกงาน ${j.months} เดือน</h3>${stressPyramid(j.enough, `${j.need}|${j.liquid}`)}</div>
        <div class="small" style="line-height:1.7">
          ทุกเดือนคุณต้องจ่าย ${b(j.burn)} (ค่าใช้จ่าย${j.debtIncluded && (+p.debt || 0) > 0 ? ' + ผ่อนหนี้' : ''})<br>
          เงินสำรอง ${b(j.liquid)} อยู่ได้ประมาณ <b class="${j.enough ? 'pos' : 'neg'}">${months} เดือน</b><br>
          ${j.enough ? `<b class="pos">✅ พอ</b> สำหรับ ${j.months} เดือน (ต้องใช้ ${b(j.need)})` : `<b class="neg">⚠️ ยังไม่พอ</b> ต้องใช้ ${b(j.need)} ขาดอีก <b>${b(j.shortfall)}</b>`}
        </div>
        <div class="tiny" style="margin-top:6px"><b>ควรทำต่อ</b></div><ul class="tiny" style="margin:2px 0 0 18px;padding:0;line-height:1.6">${li(jobNext)}</ul>
      </section>
      <section class="card stress" aria-label="ตลาดตก">
        <h3 style="margin:0 0 4px">📉 ถ้าตลาดตก ${pc(c.dropPct)}</h3>
        <label class="tiny" for="stress-inv">เงินลงทุน (บาท)</label>
        <input id="stress-inv" type="number" inputmode="numeric" min="0" step="1000" value="${Math.round(c.invested)}" data-stress="invested" style="width:100%;margin:4px 0 8px">
        <div class="small" style="line-height:1.7">
          เงินลงทุน ${b(c.invested)} จะเหลือ <b class="neg">${b(c.after)}</b> (ลดลง ${b(c.loss)})
        </div>
        <div class="tiny" style="margin-top:6px"><b>เทียบ 2 ทาง (ไม่มีทางไหนถูกเสมอ)</b></div>
        <ul class="tiny" style="margin:2px 0 0 18px;padding:0;line-height:1.6">
          <li><b>ขายตอนนี้:</b> ขาดทุนที่เกิดขึ้นจริง ${b(pg.sellNow.realizedLoss)} · รู้ผลแน่นอน แต่ถ้าราคาฟื้นภายหลังจะไม่ได้ส่วนนั้น</li>
          <li><b>ถือต่อ:</b> ยังไม่รู้ผล อาจฟื้นหรือลดลงต่อได้</li>
          <li>ตัดสินจากแผนของคุณ: ไม่ต้องใช้เงินก้อนนี้ <b>${esc(pg.horizonLabel)}</b> · เงินสำรอง ${pg.emergencyMonths.toFixed(1)} เดือน (ขั้นต่ำ ${pg.emergencyMin})</li>
        </ul>
        ${c.userGiven ? '' : `<div class="tiny muted" style="margin-top:4px">ตัวเลขตัวอย่าง: ${c.fromFloor ? "ตอนนี้ยังไม่มีเงินเหลือต่อเดือน จึงใช้ " + b(c.invested) : "เงินเหลือต่อเดือน × " + c.defaultMonths + " เดือน"} แก้เป็นตัวเลขของคุณได้</div>`}
        <div class="tiny" style="margin-top:6px"><b>ควรทำต่อ</b></div><ul class="tiny" style="margin:2px 0 0 18px;padding:0;line-height:1.6">${li([
          'ลงทุนเฉพาะเงินที่ไม่ต้องใช้ในอีกหลายปี ไม่ใช่เงินสำรองฉุกเฉิน',
          'กระจายเงินหลายสินทรัพย์ ไม่ใส่ทั้งหมดในที่เดียว (ดูบทเรียน "กระจายความเสี่ยง")',
          ...(dd ? [dd] : [])])}</ul>
        <div class="tiny muted" style="margin-top:6px">สมมติฐาน: ตกงาน = ไม่มีรายได้${j.debtIncluded ? ' แต่ยังผ่อนหนี้ตามเดิม' : ''} · ตลาดตก ${pc(c.dropPct)} ทันทีทั้งก้อน · ค่าทั้งหมดตั้งใน config ใช้เพื่อการเรียนรู้</div>
      </section>`;
  }

  /* =================== READY → TRINITY =================== */
  function ready() {
    const p = P(), st = E.status(p), crit = E.criteria(p);
    if (st.key !== 'ready') {
      const ex = E.explainStatus(p);
      return `${hero({ eyebrow: 'ระดับพร้อมลงทุน · INVESTING READY', title: 'ยังไม่ถึงยอดพีระมิด', sub: 'ทำตามแผนอีกนิด แล้วค่อยเปิดบัญชีลงทุน', back: 'home' })}
        <section class="card lift egypt" style="text-align:center">
          <div style="display:flex;justify-content:center">${pyramidSVG(st.score, st.key)}</div>
          <div class="pyr-score">${st.score}<small>/${C.status_bands.ready_min} คะแนนที่ต้องได้</small></div>
          <span class="pill ${st.key}">${esc(C.terms.level[st.key])}</span>
          ${readyNote('margin:8px 0 0')}
        </section>
        ${trinityBlocked(E.trinityEligibility(p))}
        <section class="card"><h2>${I.lock} สิ่งที่ยังขาด</h2>${ex.conditions.map((c) => `<div class="crit"><span class="badge fail">!</span><div><div class="t">${esc(c.text)}</div></div></div>`).join('')}${ex.actions.map((a) => `<div class="crit"><span class="badge near">→</span><div><div class="d">${esc(a.text)}</div></div></div>`).join('')}${catBars(p)}</section>
        <div class="callout gold small">"การลงทุนที่ดีไม่ใช่การรีบเริ่ม แต่คือการเริ่มต้นในเวลาที่เหมาะสม" · Everyone starts somewhere.</div>
        <div class="grid2" style="margin-top:12px"><button class="btn btn-ghost" data-go="health">ดูสุขภาพการเงิน</button><button class="btn btn-gold" data-ask="อยากเริ่มลงทุน ต้องทำอะไรก่อน">ขอแผนจาก AI</button></div>`;
    }
    const s1 = p.suitabilityDone ? 'done' : 'now', s2 = p.suitabilityDone ? 'now' : '';
    return `${hero({ eyebrow: 'INVESTING READY 🏆', title: 'คุณถึงยอดพีระมิดแล้ว!', sub: 'ขั้นต่อไปคือเปิดบัญชีลงทุนกับ Trinity Securities (ตามความสมัครใจ)', back: 'home' })}
      <section class="card lift egypt" style="text-align:center">
        <div style="display:flex;justify-content:center">${pyramidSVG(st.score, st.key)}</div>
        <div class="pyr-score">${st.score}<small>/100</small></div><span class="pill ready">Investing Ready</span>
        ${readyNote('margin:8px 0 0')}
      </section>
      <section class="card"><h2>ขั้นตอนต่อไป</h2>
        <div class="steps-v">
          <div class="sv ${s1}"><span class="n">${p.suitabilityDone ? '✓' : 1}</span><div><b>Suitability Test</b><div class="tiny">แบบประเมินมาตรฐาน ก.ล.ต. ผ่าน Trinity Securities</div>
            ${p.suitabilityDone ? `<div class="small pos">รับความเสี่ยงได้ระดับ ${p.riskLevel}</div>` : '<button class="btn btn-gold btn-sm" style="margin-top:6px" data-act="suit">เริ่มทำแบบประเมิน</button>'}</div></div>
          <div class="sv ${s2}"><span class="n">2</span><div><b>ยืนยันตัวตน e-KYC / NDID</b><div class="tiny">ยืนยันผ่านแอปธนาคาร ไม่ต้องไปสาขา</div></div></div>
          <div class="sv"><span class="n">3</span><div><b>เริ่มลงทุนตามแผน</b><div class="tiny">DCA ในกองทุนที่ไม่เกินระดับความเสี่ยงของคุณ</div></div></div>
        </div>
      </section>
      ${certificate(p)}
      ${trinityShareCard(p)}
      <button class="btn btn-ghost btn-block" style="margin-top:8px" data-go="home">ไว้ก่อน</button>
      <p class="tiny" style="text-align:center;margin-top:12px">⚠️ การลงทุนมีความเสี่ยง ผู้ลงทุนควรทำความเข้าใจลักษณะสินค้า เงื่อนไขผลตอบแทน และความเสี่ยงก่อนตัดสินใจลงทุน</p>`;
  }

  /** บทเรียนที่ผ่าน = ขั้นใน CashFaroh Learning ที่เรียนจบครบทุกบท (ชื่อขั้นเท่านั้น ไม่มีชื่อเล่นหรือจำนวนเงิน)
   *  เดิมนับจากควิซท้ายบท q12–q16 ซึ่งย้ายเป็นแบบฝึกแล้ว */
  function lessonsPassed() {
    return ROOM.levels.filter((L) => S.room.done[L.n]).map((L) => `ห้องเรียนขั้น ${L.n} · ${L.title}`);
  }
  const fieldRows = (fields) => fields.map((f) => `<tr><td>${esc(f.label)}</td><td><b>${esc(f.value)}</b></td></tr>`).join('');

  /** ใบจบการศึกษา: แสดงเมื่อผู้ใช้ถึง Investing Ready (จบพีระมิดครบ) · ตัวเลขจาก E.readinessProfile */
  function certificate(p) {
    const passed = lessonsPassed(), rp = E.readinessProfile(p, passed);
    if (!rp.ready) return '';
    const date = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
    return `<section class="card cert lift egypt" aria-label="ใบจบการศึกษา">
        <div class="cert-seal">𓂀</div>
        <div class="q-sec" style="text-align:center">CASHFAROH WEALTH JOURNEY</div>
        <h2 style="text-align:center;margin:2px 0 4px">🎓 ใบจบการศึกษา</h2>
        <p class="small" style="text-align:center;margin:0 0 10px;line-height:1.6">ผู้ใช้ CashFaroh ผ่านพีระมิดการเงินครบทั้ง 3 ขั้น<br>(ฐาน → กลาง → ยอด) และถึงสถานะ <span class="pill ready">${esc(rp.status.label)}</span></p>
        <div class="tbl"><table class="mini">${fieldRows(rp.fields.filter((f) => ['status', 'categories', 'saving_rate', 'dsr', 'emergency', 'quiz'].includes(f.key)))}</table></div>
        <div class="small" style="margin-top:10px"><b>📚 บทเรียนที่ผ่าน (${passed.length}/${D.lessons.length})</b></div>
        ${passed.length ? `<ul class="small" style="margin:4px 0 0 18px;padding:0;line-height:1.7">${passed.map((t) => `<li>✓ ${esc(t)}</li>`).join('')}</ul>` : `<p class="tiny" style="margin:4px 0 0">ยังไม่มีบทที่ตอบควิซท้ายบทถูก <button class="link" data-go="learn">ไปเรียน</button></p>`}
        <p class="small cert-not-suit" role="note" style="text-align:center;margin:10px 0 0"><b>⚠️ ${esc(C.certificate_not_suitability_text)}</b></p>
        ${readyNote('text-align:center;margin:6px 0 0')}
        <p class="tiny muted" style="text-align:center;margin:10px 0 0">ออกให้เมื่อ ${date} · ใบนี้ออกโดยแอปเพื่อการเรียนรู้ ไม่ใช่เอกสารรับรองทางการ</p>
      </section>`;
  }

  /** ส่งโปรไฟล์ความพร้อมให้ Trinity: ยินยอมแยก ไม่ติ๊กไว้ล่วงหน้า บอกชัดว่าส่งอะไร และถอนได้ */
  let trinityTick = false; // ไม่เก็บถาวร: เปิดหน้าใหม่ช่องยินยอมจะว่างเสมอ
  function trinityShareCard(p) {
    const rp = E.readinessProfile(p, lessonsPassed()), sh = S.trinityShare, el = E.trinityEligibility(p);
    if (!el.ok) return trinityBlocked(el); // hard rule: ส่งได้เฉพาะ Investing Ready (รับทราบความเสี่ยงข้ามขั้นไม่ปลดล็อก)
    if (sh) {
      return `<section class="card"><h2>📤 ส่งโปรไฟล์ความพร้อมให้ Trinity</h2>
        <p class="small" style="margin:0 0 10px">✅ คุณยินยอมแล้วเมื่อ ${new Date(sh.t).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
        <div class="grid2"><button class="btn btn-green btn-sm" data-go="trinity">ดูหน้าส่งต่อ</button><button class="btn btn-ghost btn-sm" data-act="trinity-withdraw">ถอนความยินยอม</button></div>
      </section>`;
    }
    return `<section class="card" aria-label="ส่งโปรไฟล์ความพร้อมให้ Trinity"><h2>📤 ส่งโปรไฟล์ความพร้อมให้ Trinity</h2>
        <p class="small" style="margin:0 0 8px">ถ้ายินยอม แอปจะส่งข้อมูลต่อไปนี้ให้ Trinity Securities เพื่อเริ่มขั้นตอนเปิดบัญชี (ตามความสมัครใจ)</p>
        <div class="tiny"><b>ข้อมูลที่ส่ง</b></div>
        <div class="tbl"><table class="mini">${fieldRows(rp.fields)}</table></div>
        <div class="tiny" style="margin-top:8px"><b>ข้อมูลที่ไม่ส่ง</b></div>
        <ul class="tiny" style="margin:2px 0 0 18px;padding:0;line-height:1.6">${rp.notSent.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <label class="consent" style="margin-top:10px"><input type="checkbox" id="trinity-consent" data-act="trinity-consent" ${trinityTick ? 'checked' : ''}><span>ฉันยินยอมให้ส่ง "โปรไฟล์ความพร้อม" ตามรายการข้างบนให้ Trinity Securities เพื่อเริ่มเปิดบัญชี (ความยินยอมนี้แยกจากความยินยอมใช้งานแอป) และรู้ว่าถอนความยินยอมได้ทุกเมื่อที่หน้านี้หรือ ⚙️ ตั้งค่า → PDPA</span></label>
        <button class="btn btn-green btn-block" style="margin-top:12px" data-act="trinity-send" ${trinityTick ? '' : 'disabled'} aria-describedby="trinity-handoff-note">ส่งโปรไฟล์ความพร้อมให้ Trinity</button>
        <p class="small" id="trinity-handoff-note" style="margin:8px 0 0;text-align:center">🪪 ${esc(C.trinity_handoff_text)}</p>
      </section>`;
  }

  /** หน้าจำลองหลังส่งโปรไฟล์ (ไม่มีการส่งข้อมูลจริง) */
  function trinity() {
    const sh = S.trinityShare, el = E.trinityEligibility(P());
    const banner = '<div class="demo-banner" role="note">🧪 หน้าจำลองสำหรับเดโม · ยังไม่มีการส่งข้อมูลจริง และไม่ได้เชื่อมต่อระบบของ Trinity Securities</div>';
    if (!el.ok) { // เช่น ยินยอมไว้แล้วแต่ภายหลังตัวเลขเปลี่ยนจนเข้าโหมดปกป้อง → ไม่ส่งต่อ แต่ยังถอนความยินยอมได้
      return `${hero({ eyebrow: 'TRINITY SECURITIES · DEMO', title: 'ยังส่งต่อ Trinity ไม่ได้', back: 'home' })}${banner}
        ${trinityBlocked(el)}
        ${sh ? '<section class="card"><h2>↩️ ถอนความยินยอม</h2><p class="small" style="margin:0 0 8px">คุณเคยยินยอมไว้ ถอนได้ทุกเมื่อ</p><button class="btn btn-ghost btn-block" data-act="trinity-withdraw">ถอนความยินยอมส่งโปรไฟล์</button></section>' : ''}
        <button class="btn btn-ghost btn-block" data-go="home">กลับหน้าหลัก</button>`;
    }
    if (!sh) {
      return `${hero({ eyebrow: 'TRINITY SECURITIES · DEMO', title: 'ยังไม่ได้ส่งโปรไฟล์', back: 'ready' })}${banner}
        <section class="card"><p class="small">ยังไม่มีความยินยอมให้ส่งโปรไฟล์ความพร้อม (หรือถอนความยินยอมแล้ว)</p><button class="btn btn-ghost btn-block" data-go="ready">กลับหน้าความพร้อม</button></section>`;
    }
    return `${hero({ eyebrow: 'TRINITY SECURITIES · DEMO', title: 'ส่งโปรไฟล์ความพร้อมแล้ว (จำลอง)', sub: 'ขั้นต่อไปคือเปิดบัญชีจริงกับ Trinity Securities', back: 'ready' })}
      ${banner}
      <section class="card"><h2>📋 โปรไฟล์ที่ Trinity จะได้รับ</h2>
        <div class="tbl"><table class="mini">${fieldRows(sh.fields)}</table></div>
        <p class="tiny" style="margin:6px 0 0">ยินยอมเมื่อ ${new Date(sh.t).toLocaleString('th-TH')} · บันทึกไว้ใน Audit Log</p>
      </section>
      <section class="card"><h2>🪪 เปิดบัญชีจริงต้องทำ e-KYC กับ Trinity</h2>
        <ul class="small" style="margin:0 0 0 18px;padding:0;line-height:1.7">
          <li>การเปิดบัญชีจริงต้องยืนยันตัวตน (e-KYC / NDID) กับ Trinity Securities โดยตรง CashFaroh ไม่ได้เปิดบัญชีให้</li>
          <li>Trinity จะให้ทำแบบประเมินความเหมาะสม (Suitability Test) ตามมาตรฐาน ก.ล.ต. อีกครั้ง</li>
          <li>คุณเลือกไม่เปิดบัญชีได้ ไม่มีผลกับการใช้ CashFaroh</li>
        </ul>
        <button class="btn btn-gold btn-block" style="margin-top:12px" data-act="openacct">ไปเปิดบัญชีจริง (e-KYC กับ Trinity)</button>
        <p class="small" style="margin:8px 0 0;text-align:center">🪪 ${esc(C.trinity_handoff_text)}</p>
      </section>
      <section class="card"><h2>↩️ ถอนความยินยอม</h2>
        <p class="small" style="margin:0 0 8px">ถอนได้ทุกเมื่อ ระบบจริงจะแจ้ง Trinity ให้หยุดใช้และลบโปรไฟล์ตามนโยบายของ Trinity</p>
        <button class="btn btn-ghost btn-block" data-act="trinity-withdraw">ถอนความยินยอมส่งโปรไฟล์</button>
      </section>
      <p class="tiny" style="text-align:center;margin-top:12px">⚠️ ${esc(C.risk_warning_text)}</p>`;
  }

  /* =================== SETTINGS =================== */
  function settings() {
    const a = S.ai;
    return `${hero({ eyebrow: 'ตั้งค่า & ความเป็นส่วนตัว', title: 'ข้อมูลของคุณ', back: 'home' })}
      <section class="card"><h2>🔄 เริ่มเดโมใหม่</h2>
        <p class="tiny" style="margin-top:-4px">กลับไปหน้าแรกเหมือนเพิ่งเปิดแอปครั้งแรก (หน้ายินยอม → แบบประเมิน) · ลบคำตอบ คะแนน แชท และความคืบหน้าทั้งหมดในเครื่องนี้</p>
        <button class="btn btn-lapis btn-block" data-act="demo-reset">เริ่มใหม่ตั้งแต่ต้น</button>
      </section>
      <section class="card lift egypt"><h2>${pharaoh(26)} ค้นข้อมูลออนไลน์</h2>
        <p class="tiny" style="margin-top:-4px">ให้ AI ฟาโรห์ตอบจากฐานความรู้ CashFaroh (มีแหล่งที่มาทุกคำตอบ) (ดูวิธีตั้งเซิร์ฟเวอร์ใน docs/MOBILE_SETUP.md) · แอปไม่มีราคาหุ้นหรือข่าวหุ้นจริง · ถ้าไม่ตั้งค่า แอปตอบได้เฉพาะเรื่องในเครื่อง (แผนการเงิน ศัพท์)</p>
        <form data-form="ai">
          <div class="field"><label for="ai-url">ลิงก์เซิร์ฟเวอร์ค้นข้อมูล</label><input class="input" id="ai-url" name="url" placeholder="https://cashfaroh-ai.xxx.workers.dev" value="${esc(a.url)}" style="font-size:14px;font-family:var(--font)" autocomplete="off"></div>
          <div class="field"><label for="ai-token">รหัสแอป (App Token) <span class="tiny">ถ้าตั้งไว้ในเซิร์ฟเวอร์</span></label><input class="input" id="ai-token" name="token" type="password" value="${esc(a.token)}" style="font-size:14px;font-family:var(--font)" autocomplete="off"></div>
          <p class="tiny" style="margin:-4px 0 12px">🔒 ส่งไปเฉพาะคำถามที่คุณพิมพ์ (และคำตอบก่อนหน้าจากเซิร์ฟเวอร์) ไม่ส่งตัวเลขที่กรอกในแอป · ถ้าพิมพ์ตัวเลขของตัวเองในคำถาม ข้อความนั้นจะถูกส่งไปด้วย</p>
          <div class="grid2"><button class="btn btn-gold" type="submit">บันทึก</button><button class="btn btn-ghost" type="button" data-act="ai-test">ทดสอบการเชื่อมต่อ</button></div>
          <div id="ai-status" class="tiny" style="margin-top:8px">${a.url ? '🟢 ตั้งค่าแล้ว · AI ตอบจากฐานความรู้ได้' : '⚪ ยังไม่ได้เชื่อมต่อ (ตอบได้เฉพาะเรื่องในเครื่อง)'}</div>
          ${a.url ? '<button class="link" type="button" data-act="ai-off">ปิดการค้นข้อมูลออนไลน์</button>' : ''}
        </form>
      </section>
      <section class="card guide-set"><h2>🐱 แนะนำปุ่มในแอป</h2>
        <div style="display:flex;align-items:center;gap:10px"><div style="flex:none">${window.CF_GUIDE ? window.CF_GUIDE.cat('wave', 56, 'set') : ''}</div><p class="tiny" style="margin:0">${window.CF_GUIDE ? window.CF_GUIDE.name : ''}จะพาดูทุกปุ่มในหน้าหลักทีละปุ่ม ว่าปุ่มนี้คืออะไร ใช้เมื่อไร</p></div>
        <button class="btn btn-gold btn-block" style="margin-top:10px" data-act="guide">ให้${window.CF_GUIDE ? window.CF_GUIDE.name : ''}พาทัวร์</button>
      </section>
      <section class="card nick-set"><h2>📜 ชื่อเล่นในห้องเรียน</h2>
        <form data-form="nick-edit"><div class="field"><label for="nick-set">ชื่อเล่น (ไม่บังคับ · ไม่เกิน ${C.classroom.nickname_max} ตัวอักษร)</label><input class="input" id="nick-set" name="nick" maxlength="${C.classroom.nickname_max}" value="${esc(S.nickname)}" placeholder="เว้นว่าง = ใช้คำว่า คุณ" autocomplete="off" style="font-size:15px;font-family:var(--font)"></div>
          <p class="tiny" style="margin:-4px 0 10px">🔒 เก็บในเครื่องนี้เท่านั้น ไม่ส่งให้ AI หรือทรีนีตี้ · ลบด้วยปุ่มลบข้อมูลทั้งหมดได้</p>
          <button class="btn btn-gold" type="submit">บันทึกชื่อเล่น</button></form>
      </section>
      <section class="card"><h2>👤 สลับข้อมูลตัวอย่าง (สาธิต)</h2>
        <p class="tiny">ใช้สาธิตว่าแผนของ AI เปลี่ยนไปตามผู้ใช้แต่ละแบบ (Adaptive)</p>
        ${Object.entries(D.personas).map(([k, v]) => `<button class="opt" data-persona="${k}"><span class="rd"></span>${v.label}</button>`).join('')}
      </section>
      <section class="card"><h2>🔒 ความเป็นส่วนตัวและข้อมูลของคุณ (PDPA)</h2>
        <div class="tbl"><table class="mini">
          <tr><th>ข้อมูล · ใช้ทำอะไร</th><th>เก็บที่ไหน · ใครเข้าถึงได้</th><th>นานเท่าไร · ลบอย่างไร</th></tr>
          <tr><td>รายได้ ค่าใช้จ่าย หนี้ เงินสำรอง คำตอบแบบประเมิน (รวมอาชีพที่พิมพ์เอง ถ้ามี และข้อ "รายได้เพียงพอใน 12 เดือนที่ผ่านมา") ตัวเลขจริงที่คุณเลือกกรอกเอง (รายได้ ผ่อนหนี้ เงินสำรอง · ไม่บังคับ) ควิซ · คำนวณสุขภาพการเงินและคะแนน 6 หมวด · <b>ไม่ส่งให้ AI</b></td><td><b>ในเครื่องคุณเท่านั้น</b> (localStorage ของเบราว์เซอร์) · เฉพาะคนที่ใช้เครื่อง/เบราว์เซอร์นี้ ทีม CashFaroh มองไม่เห็น</td><td>จนกว่าคุณจะลบ · ปุ่ม "ถอนความยินยอม + ลบทั้งหมด" ด้านล่าง หรือล้างข้อมูลเบราว์เซอร์</td></tr>
          <tr><td>ชื่อเล่น (ไม่บังคับ เก็บในเครื่อง) · ใช้เรียกคุณในเนื้อหาห้องเรียน · <b>ไม่ส่งให้ AI หรือทรีนีตี้</b></td><td><b>ในเครื่องคุณเท่านั้น</b></td><td>แก้หรือลบได้ในหน้านี้ · หรือปุ่มลบทั้งหมด</td></tr>
          <tr><td>ประวัติแชตกับ AI · แสดงบทสนทนาต่อเนื่อง</td><td>ในเครื่องคุณ</td><td>เก็บ 30 ข้อความล่าสุด · ลบด้วยปุ่มล้างแชต หรือปุ่มลบทั้งหมด</td></tr>
          <tr><td>บันทึกการทำงานของ AI (Audit Log) · ตรวจสอบย้อนหลังว่า AI ตอบอะไร</td><td>ในเครื่องคุณ</td><td>ลบอัตโนมัติเมื่อครบ ${AUDIT_DAYS} วัน · หรือปุ่มลบทั้งหมด</td></tr>
          <tr><td>คำถามที่พิมพ์ถาม AI ฟาโรห์ (เฉพาะคำถามที่ต้องค้นฐานความรู้)</td><td>ส่งผ่าน HTTPS ไปเซิร์ฟเวอร์ของทีม (Vercel) แล้วต่อไป <b>Cloudflare Workers AI</b> · ทีมผู้ดูแลเซิร์ฟเวอร์เห็นข้อความคำถาม 200 ตัวอักษรแรกใน log ของระบบ</td><td>เซิร์ฟเวอร์ไม่ได้เก็บลงฐานข้อมูล · log ของระบบเก็บตามระยะของ Vercel · ฝั่ง AI <b>เป็นไปตามเงื่อนไขของผู้ให้บริการ</b> (<a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noopener noreferrer">นโยบายข้อมูลของ Cloudflare Workers AI</a>)</td></tr>
          <tr><td><b>ส่งต่อ Trinity:</b> โปรไฟล์ความพร้อม (สถานะ คะแนนรวมและรายหมวด อัตราส่วนการออม DSR เดือนเงินสำรอง ควิซ บทเรียนที่ผ่าน ขั้นพีระมิด) · <b>ไม่มีจำนวนเงินบาท</b> · ใช้เริ่มขั้นตอนเปิดบัญชีเท่านั้น</td><td><b>ส่งเมื่อติ๊กยินยอมแยกเท่านั้น</b> (เฉพาะสถานะ Investing Ready) · เดโม: ไม่ได้ส่งจริง เก็บบันทึกการยินยอมในเครื่อง · ระบบจริง: Trinity Securities</td><td>ถอนได้ทุกเมื่อ: ปุ่ม "ถอนความยินยอม" ด้านล่าง หรือในหน้าส่งต่อ Trinity · ระบบจริง: Trinity ลบตามนโยบายของ Trinity</td></tr>
        </table></div>
        <div class="callout lapis small" style="margin-top:8px"><b>🤖 ส่งอะไรให้ Cloudflare Workers AI</b><ul style="margin:4px 0 0;padding-left:18px;line-height:1.6">
          <li>คำถามที่คุณพิมพ์ + บทสนทนาก่อนหน้าไม่เกิน 6 ข้อความ (เฉพาะคำถามที่คุณพิมพ์ และคำตอบที่มาจากเซิร์ฟเวอร์) + เนื้อหาจากฐานความรู้ CashFaroh</li>
          <li><b>ไม่ส่ง</b>ตัวเลขที่คุณกรอกในแอป และไม่ส่งคำตอบที่แอปคำนวณในเครื่อง (คะแนน DSR เงินสำรอง จำนวนบาท) · แต่ถ้าคุณ<b>พิมพ์ตัวเลขของตัวเองลงในคำถาม</b> ข้อความนั้นจะถูกส่งไปด้วย</li>
          <li>คำถามเรื่องตัวเลขของคุณ คะแนน แผน และศัพท์ในคลัง ตอบในเครื่อง ไม่ส่งออก · คำถามนอกเรื่องถูกกันที่เซิร์ฟเวอร์ ไม่ส่งให้ AI</li>
          <li>การเก็บข้อมูลฝั่งผู้ให้บริการ AI เป็นไปตามเงื่อนไขของผู้ให้บริการ (ลิงก์ในตาราง) · ทีมไม่นำข้อมูลไปฝึก AI สาธารณะ</li>
        </ul></div>
        <div class="callout ${S.trinityShare ? 'gold' : 'lapis'} small" style="margin-top:8px">📤 ส่งโปรไฟล์ความพร้อมให้ Trinity: ${S.trinityShare ? `<b>ยินยอมแล้ว</b> (${new Date(S.trinityShare.t).toLocaleDateString('th-TH')}) <button class="link" data-act="trinity-withdraw">ถอนความยินยอม</button>` : '<b>ยังไม่ได้ยินยอม</b>'}</div>
        <ul class="small" style="padding-left:18px;line-height:1.7;margin:8px 0 0">
          <li>ไม่มีบัญชีผู้ใช้ ไม่เก็บชื่อจริง เบอร์ หรือเลขบัตรประชาชนในแอป (ใช้ข้อมูลเท่าที่จำเป็น) · ชื่อเล่นในห้องเรียนเป็นตัวเลือก เก็บในเครื่องเท่านั้น</li>
          <li>โปรไฟล์ความพร้อมจะส่งให้ Trinity Securities ก็ต่อเมื่อคุณติ๊กยินยอมแยกในหน้าเปิดบัญชีเท่านั้น (ช่องไม่ติ๊กไว้ล่วงหน้า) และถอนได้ทุกเมื่อ</li>
          <li>ระบบจริง: เข้ารหัส AES-256 ขณะจัดเก็บ, TLS 1.3 ขณะส่ง, กำหนดสิทธิ์เข้าถึง</li>
        </ul>
        <div class="grid2" style="margin-top:12px">
          <button class="btn btn-ghost btn-sm" data-act="export">📥 ดาวน์โหลดข้อมูลของฉัน</button>
          <button class="btn btn-ghost btn-sm" data-act="reset">🗑️ ถอนความยินยอม + ลบทั้งหมด</button>
        </div>
        <p class="tiny" style="margin-top:6px">สิทธิของคุณตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล: ขอดู/รับสำเนา (ดาวน์โหลด) · ขอลบ · ถอนความยินยอมได้ทุกเมื่อ</p>
      </section>
      <section class="card"><h2>${I.clip} บันทึกการทำงานของ AI (Audit Log)</h2>
        ${S.audit.length ? `<table class="mini"><tr><th>เวลา</th><th>คำถาม</th><th>หัวข้อ</th></tr>${S.audit.slice(0, 20).map((a) => `<tr><td class="tiny">${new Date(a.t).toLocaleString('th-TH', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</td><td>${esc(a.q)}</td><td>${a.intent}${a.mode && a.mode !== 'offline' ? ' 🌐' : ''}${a.escalate ? ' ⚑' : ''}</td></tr>`).join('')}</table>` : '<p class="tiny">ยังไม่มีบันทึก</p>'}
        <p class="tiny">⚑ = คำถามนอกขอบเขต ส่งต่อเจ้าหน้าที่</p>
      </section>
      <section class="card"><h2>ℹ️ เกี่ยวกับ</h2><p class="small" style="margin:0;line-height:1.7"><b>CashFaroh: Wealth Journey Platform</b><br>ทีม CashFaroh, KMUTT · Trinity Hackathon 2026 · Track Wealth for Everyone<br><span class="tiny">เวอร์ชันต้นแบบ (Prototype) ข้อมูลกองทุนเป็นข้อมูลสมมติ ยังไม่ได้เชื่อมต่อบริการจริงของ Trinity Securities</span></p></section>`;
  }

  /* =================== WELCOME =================== */
  function welcome() {
    return `<div class="welcome fade-in">
      <div class="row">${logo(52)}<div class="brand-name" style="font-size:24px">Cash<span>Faroh</span></div></div>
      ${sphinx('welcome-art')}
      <h1 class="w-headline"><span>${esc(C.home_headline_lines[0])}</span><span class="w-gold">${esc(C.home_headline_lines[1])}</span></h1>
      <p class="lead">${esc(C.home_tagline.join(' '))}</p>
      <div class="w-card">
        <label class="consent" style="border:0;padding:0;background:none"><input type="checkbox" id="wconsent" ${S.consent ? 'checked' : ''}><span class="small">ฉันยินยอมให้แอปใช้ข้อมูลการเงินที่ฉันกรอก เพื่อวิเคราะห์ความพร้อม (เก็บในเครื่องเท่านั้น ตาม PDPA)</span></label>
        <button class="btn btn-gold btn-block" style="margin-top:12px" data-act="w-assess" ${S.consent ? '' : 'disabled'}>เริ่มประเมินความพร้อม</button>
        <button class="btn btn-ghost btn-block" style="margin-top:8px" data-act="w-demo" ${S.consent ? '' : 'disabled'}>ลองด้วยข้อมูลตัวอย่างก่อน</button>
      </div>
    </div>`;
  }

  /* =================== Sheets =================== */
  function sheetHTML() {
    const s = sheetState.open; if (!s) return '';
    let inner = '';
    if (s.type === 'jargon') {
      const j = D.jargon[s.key];
      inner = `<span class="pill building">📖 Jargon Buster</span><h3 style="margin-top:8px">${j.word}</h3><div class="tiny">${j.th}</div>
        <div class="callout gold small" style="margin-top:12px"><b>พูดง่ายๆ</b><br>${j.simple}</div>
        <div class="callout green small" style="margin-top:8px"><b>ตัวอย่าง</b><br>${j.example}</div>
        <div class="tiny" style="margin-top:10px">📚 อ้างอิง: ${j.source}</div>`;
    } else if (s.type === 'fund') {
      const f = D.funds.find((x) => x.id === s.id);
      inner = `<span class="pill building">Fund Factsheet (สรุป) · ข้อมูลสมมติ</span><h3 style="margin-top:8px">${f.name}</h3>
        <table class="mini"><tr><td>ประเภท</td><td>${f.typeTh}</td></tr><tr><td>นโยบายการลงทุน</td><td>${f.policy}</td></tr>
        <tr><td>ระดับความเสี่ยง <button class="link" data-jargon="risk">?</button></td><td>${f.risk} · ${D.riskNames[f.risk]}</td></tr>
        <tr><td>ค่าธรรมเนียมรวม/ปี <button class="link" data-jargon="fee">?</button></td><td>${f.fee.toFixed(2)}% (ลงทุน 10,000 ≈ ${fmt(f.fee * 100)} บาท/ปี)</td></tr>
        <tr><td>ผลตอบแทน 1 ปี / 5 ปี (ต่อปี)</td><td>${f.ret1y}% / ${f.ret5y}%</td></tr><tr><td>นโยบายปันผล</td><td>${f.dividend ? 'มี' : 'ไม่จ่าย'}</td></tr>
        <tr><td>ซื้อขั้นต่ำ</td><td>${fmt(f.min)} บาท</td></tr><tr><td>เหมาะกับ</td><td>${f.fit}</td></tr></table>
        <p class="tiny">ผลการดำเนินงานในอดีตมิได้เป็นสิ่งยืนยันถึงผลการดำเนินงานในอนาคต</p>
        ${riskBox()}
        <button class="btn btn-lapis btn-block" data-ask="กองทุนประเภท${f.typeTh}เหมาะกับใคร ความเสี่ยงระดับ ${f.risk} หมายถึงอะไร">${pharaoh(22)} ถาม AI เกี่ยวกับกองทุนประเภทนี้</button>`;
    } else if (s.type === 'skip') {
      const f = D.funds.find((x) => x.id === s.id), w = E.skipWarning(f, P());
      inner = `<span class="pill building">⚠️ ข้ามขั้นพีระมิด</span><h3 style="margin-top:8px">${f.name}</h3>
        <p class="small">กองทุนนี้อยู่ขั้น <b>${w.tier.th}</b> (ความเสี่ยงระดับ ${f.risk}) แต่ขั้นที่แนะนำสำหรับคุณตอนนี้คือ <b>${w.recommended.th}</b> (ไม่เกินระดับ ${w.recommended.max_risk})</p>
        <div class="callout red small"><b>ตัวเลขของคุณ</b><ul style="margin:6px 0 0;padding-left:18px">${w.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>
        <p class="tiny">แอปไม่ห้าม คุณดูข้อมูลต่อได้ แต่ควรสร้างฐานให้มั่นคงก่อน · การกดรับทราบจะถูกบันทึกใน Audit Log</p>
        <div class="callout lapis small" role="note">🔓 การรับทราบนี้ปลดล็อกได้แค่<b>การเรียนรู้</b>: บทเรียน ห้องเรียนกราฟ การจำลอง และการดูสรุปข้อมูลกองทุนนี้ · <b>ไม่ปลดล็อกการส่งต่อ Trinity</b> ซึ่งต้องถึง Investing Ready ก่อน</div>
        <button class="btn btn-gold btn-block" data-act="skip-ack" data-id="${f.id}" data-next="${s.next || 'fund'}">รับทราบความเสี่ยง และดูต่อ</button>
        <button class="btn btn-ghost btn-block" style="margin-top:8px" data-act="close">กลับไปขั้นที่แนะนำ</button>`;
    } else if (s.type === 'room') {
      const L = ROOM.levels.find((x) => x.n === s.n), p = P(), st = E.status(p), base = E.classroomOpenLevel(p);
      const why = st.key === 'ready' ? `ขั้น ${base + 1}–8 จะเปิดให้เองเมื่อไม่ต้องใช้เงินก้อนนี้อย่างน้อย ${C.pyramid.top_min_horizon_years} ปี และตอบว่าถือต่อหรือลงทุนเพิ่มเมื่อพอร์ตลด`
        : `ตอนนี้คุณอยู่${C.terms.level_short[st.key]} ห้องเรียนเปิดให้ถึงขั้น ${base}${st.reasons[0] ? ' · ' + st.reasons[0] : ''}`;
      inner = `<span class="pill building">⚠️ คำเตือนความเสี่ยง · สูงกว่าระดับที่แนะนำสำหรับคุณ</span><h3 style="margin-top:8px">ขั้น ${L.n} · ${esc(L.title)}</h3>
        <div class="riskbar" style="margin:6px 0 10px">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<i class="${i <= L.n ? 'f' + i : ''}"></i>`).join('')}</div>
        <p class="small">ขั้นนี้คือกองทุนความเสี่ยงระดับ ${L.n} (${esc(D.riskNames[L.n] || '')}) · ${esc(why)}</p>
        <div class="callout red small"><b>การลงทุนระดับนี้มีความเสี่ยง</b><br>ยิ่งระดับสูง ราคายิ่งขึ้นลงแรงและมีโอกาสขาดทุนเงินต้นมากขึ้น ถ้าเงินสำรองยังไม่พอ อาจต้องขายตอนขาดทุนเมื่อมีเรื่องฉุกเฉิน</div>
        <p class="small" style="margin-top:10px"><b>คุณยอมรับความเสี่ยงของการลงทุนระดับนี้ได้ไหม?</b></p>
        <div class="callout lapis small" role="note">กดรับทราบแล้วจะเข้าเรียน<b>เนื้อหาเรียนรู้</b>ขั้น ${base + 1}–${L.n} ได้เท่านั้น · กองทุนที่เสี่ยงเกินระดับยังเลือกไม่ได้ และการส่งต่อ Trinity ยังใช้เกณฑ์เดิม · บันทึกการรับทราบไว้ในบันทึกการใช้งาน (Audit Log)</div>
        <button class="btn btn-gold btn-block" data-act="room-unlock" data-n="${L.n}">รับทราบความเสี่ยง และเข้าเรียน</button>
        <button class="btn btn-ghost btn-block" style="margin-top:8px" data-act="close">ยังก่อน เรียนขั้นที่เปิดอยู่</button>`;
    } else if (s.type === 'compare') {
      // ผลเทียบแบบภาษาคน: 💬 ใต้แต่ละแถวสร้างจากโค้ด (ข้อความใน D.compareTalk · ตัวเลขค่าธรรมเนียมจาก E.feeGap10y) · ไม่สรุปว่ากองไหนดีกว่า
      const [a, c] = S.discover.compare.map((id) => D.funds.find((f) => f.id === id)), T = D.compareTalk;
      const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k]);
      const r = (l, fa, fc) => `<tr><td>${l}</td><td>${fa}</td><td>${fc}</td></tr>`;
      const say = (t) => `<tr class="cmp-say"><td colspan="3">💬 ${esc(t)}</td></tr>`;
      const hiR = a.risk === c.risk ? null : a.risk > c.risk ? a : c, loR = hiR === a ? c : a;
      const g = E.feeGap10y(a.fee, c.fee), hiF = a.fee === c.fee ? null : a.fee > c.fee ? a : c;
      inner = `<h3>เปรียบเทียบกองทุน</h3><div class="callout lapis small cmp-order">${esc(T.order)}</div>
        <table class="mini cmp-talk"><tr><th></th><th>${esc(a.name)}</th><th>${esc(c.name)}</th></tr>
        ${r('ประเภท', esc(a.typeTh), esc(c.typeTh))}
        ${r('ความเสี่ยง', a.risk, c.risk)}${say(hiR ? fill(T.risk_diff, { hi: hiR.name, rh: hiR.risk, rl: loR.risk }) : fill(T.risk_same, { r: a.risk }))}
        ${r('ค่าธรรมเนียม', a.fee.toFixed(2) + '%', c.fee.toFixed(2) + '%')}${say(hiF ? fill(T.fee_diff, { hi: hiF.name, d: g.diffPct.toFixed(2), amt: fmt(g.amount), y: g.years, gap: fmt(g.gap), ret: +(g.ret * 100).toFixed(2) }) : fill(T.fee_same, { f: a.fee.toFixed(2) }))}
        ${r('ผลตอบแทน 5 ปี*', a.ret5y + '%', c.ret5y + '%')}${say(T.ret)}
        ${r('ซื้อขั้นต่ำ', fmt(a.min), fmt(c.min))}${say(a.min === c.min ? fill(T.min_same, { m: fmt(a.min) }) : fill(T.min_diff, { a: fmt(a.min), c: fmt(c.min) }))}
        ${r('เหมาะกับ', esc(a.fit), esc(c.fit))}${say(T.fit)}</table>
        <p class="tiny cmp-foot">${esc(T.footer)} · *ผลการดำเนินงานในอดีตมิได้เป็นสิ่งยืนยันผลการดำเนินงานในอนาคต</p>`;
    } else if (s.type === 'nick') {
      inner = `<span class="pill building">📜 ห้องเรียนฟาโรห์</span><h3 style="margin-top:8px">ก่อนเริ่มเรียน ให้ฟาโรห์เรียกคุณว่าอะไรดี?</h3>
        <form data-form="nick" class="nick-form"><div class="field"><label for="nick-in">ชื่อเล่น</label><input class="input" id="nick-in" name="nick" maxlength="${C.classroom.nickname_max}" placeholder="เช่น บอส" autocomplete="off" style="font-size:16px;font-family:var(--font)"></div>
          <p class="tiny" style="margin:-4px 0 12px">🔒 ชื่อเล่นเก็บในเครื่องนี้เท่านั้น ไม่ส่งให้ AI หรือทรีนีตี้</p>
          <button class="btn btn-gold btn-block" type="submit">เริ่มเรียน</button></form>
        <button class="link nick-skip" style="display:block;margin:12px auto 0" data-act="nick-skip">ข้ามไปก่อน (ใช้คำว่า คุณ)</button>`;
    } else if (s.type === 'suit') {
      inner = `<h3>Suitability Test</h3><div class="callout gold small">ในระบบจริง แบบประเมินนี้ใช้ <b>แบบมาตรฐานของ ก.ล.ต.</b> ผ่าน Trinity Securities (อายุ ภาระการเงิน ประสบการณ์ ระยะเวลาลงทุน การรับมือเมื่อขาดทุน 10–20%) แอปไม่แต่งคำถามเอง</div>
        <p class="small">เวอร์ชันสาธิต: เลือกผลลัพธ์ระดับความเสี่ยงที่ได้รับ</p>
        <div class="seg">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<button data-suit="${i}">${i}</button>`).join('')}</div>`;
    } else if (s.type === 'info') {
      inner = `${s.demo ? '<div class="demo-banner" role="note">🧪 หน้าจำลองสำหรับเดโม · ยังไม่ได้เชื่อมต่อระบบจริง</div>' : ''}<h3>${s.title}</h3><p class="small" style="line-height:1.7">${s.body}</p><button class="btn btn-gold btn-block" data-act="close">เข้าใจแล้ว</button>`;
    }
    return `<div class="sheet-bg" data-act="close-bg"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${inner}</div></div>`;
  }
  function openSheet(s) { sheetState.open = s; render(); }

  /* =================== เรียนรู้ผลิตภัณฑ์เบื้องต้น (Investment Learning Center · CF_PLC) ===================
   * ต้นฉบับ docs/PRODUCT_LEARNING.md → scripts/build-product-learning.mjs → app/js/productlearn.js
   * 3 ชั้น: การ์ดหมวด (ในหน้าลงทุน) → รายการบทในหมวด → หน้าอ่านบท 7 ส่วน · S.plc = { read, cat, lesson }
   * ปุ่มย้อนกลับของเบราว์เซอร์/มือถือ: ทุกครั้งที่เปลี่ยนชั้นจะ pushState({ plc }) แล้ว popstate พากลับทีละชั้น
   * การอ่านบทชุดนี้ไม่เพิ่มคะแนน ไม่ปลดล็อกอะไร และไม่มีปุ่มพาไปซื้อหรือเปิดบัญชี */
  const PLC = window.CF_PLC;
  let plcQ = ''; // คำค้นหาบนชั้น 1 (ไม่บันทึก)
  const plcCat = (n) => PLC.categories.find((c) => c.n === +n);
  const plcLesson = (id) => PLC.lessons.find((l) => l.id === id);
  const plcOfCat = (n) => PLC.lessons.filter((l) => l.cat === +n);
  const plcProg = (ls) => E.plcProgress(ls.map((l) => l.id), S.plc.read);
  const plcOpen = (c) => E.plcCatOpen(c, S.onboarded ? E.status(P()).key : 'preparing'); // config.product_learning.lock_high_risk_until (ค่าเริ่มต้น null = เปิดทุกระดับ)
  const plcLOpen = (L) => E.plcLessonOpen(L, plcCat(L.cat), S.onboarded ? E.status(P()).key : 'preparing'); // บทเสี่ยงสูงเดี่ยว (et-7) ใช้ค่าล็อกเดียวกัน
  const PLC_LOCK = () => `<span class="plc-chip gray">เปิดเมื่อสถานะถึง ${C.product_learning.lock_high_risk_until === 'ready' ? 'Investing Ready' : 'Building'}</span>`;
  const PLC_HR = '<span class="plc-chip coral plc-hr">ความเสี่ยงสูง</span>';
  const plcNorm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  /** ข้อความในบท: **ตัวหนา** · `[ป้าย]` → chip · `โค้ด` · ขึ้นบรรทัดใหม่ · ลิงก์ https */
  function plcInline(text) {
    return esc(text)
      .replace(/`\[(CashFaroh อธิบายเพิ่ม)\]`/g, '<span class="plc-chip gray">$1</span>')
      .replace(/`\[(ข้อมูลเปลี่ยนตามปีภาษี)\]`/g, '<span class="plc-chip coral">$1</span>')
      .replace(/`\[(ตามต้นฉบับ[^\]`]*)\]`/g, '<span class="plc-chip gold">$1</span>') // ข้อมูลตามต้นฉบับ อาจเปลี่ยนแล้ว
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(https:\/\/[^\s<]+[^\s<.,)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      .replace(/\\([*.#])/g, '$1') // ตัวหนีของ markdown เช่น \* และ 1\.
      .replace(/\[\[เน้นสี:\s*([^\[\]]+?)\]\]/g, '<b class="plc-hl">$1</b>') // ป้ายสีในบรรทัด
      .replace(/\[\[ขึ้นเขียว:\s*([^\[\]]+?)\]\]/g, '<b class="plc-up">$1</b>')
      .replace(/\[\[ลงแดง:\s*([^\[\]]+?)\]\]/g, '<b class="plc-down">$1</b>')
      .replace(/\[\[ช่องสี \\?(#[0-9A-Fa-f]{6}):\s*([^\[\]]+?)\]\]/g, '<b class="plc-cell" style="--bg:$1">$2</b>') // ชิปสี่เหลี่ยมพื้นตามรหัสสี (ชื่อย่อ DW 5 ส่วน)
      .replace(/\[\[ระดับเสี่ยง ([1-8])\]\]/g, '<b class="plc-risk r$1" role="img" aria-label="ระดับความเสี่ยง $1">$1</b>') // ช่องระดับความเสี่ยง 1–8 ไล่สี mint → gold → coral
      .replace(/\[\[การ์ดสี[^\[\]]*\]\]\s*/g, '').replace(/\[\[(?:[^\[\]:]*:\s*)?([^\[\]]*)\]\]/g, '$1').replace(/\[\[|\]\]/g, '') // ป้ายผิดรูปแบบ → ข้อความธรรมดา ไม่มีวงเล็บ [[ ]]
      .replace(/\n/g, '<br>');
  }
  /** สูตร: ส่วน "(ตัวตั้ง) ÷ (ตัวหาร)" ท้ายสูตรแสดงเป็นเศษส่วนด้วย CSS · ^n เป็นตัวยก */
  function plcFormula(expr) {
    const sup = (s) => esc(s).replace(/\^([A-Za-z0-9]+)/g, '<sup>$1</sup>');
    const eq = expr.indexOf(' = '); if (eq < 0) return `<div class="plc-fx">${sup(expr)}</div>`;
    const lhs = expr.slice(0, eq), rhs = expr.slice(eq + 3);
    const m = rhs.match(/^(.*?)\(((?:[^()]|\([^()]*\))*)\)\s*÷\s*\(((?:[^()]|\([^()]*\))*)\)\s*$/);
    const right = m ? `${m[1] ? `<span>${sup(m[1].trim())}</span> ` : ''}<span class="plc-frac" role="math" aria-label="${esc(m[2])} หารด้วย ${esc(m[3])}"><span class="num">${sup(m[2])}</span><span class="den">${sup(m[3])}</span></span>` : `<span>${sup(rhs)}</span>`;
    return `<div class="plc-fx"><span class="plc-lhs">${sup(lhs)}</span><span class="plc-eq">=</span>${right}</div>`;
  }
  /** คำในกล่องศัพท์ที่มีใน Flashcard (CF_VOCAB) → ใช้นิยามเดียวกับ Flashcard */
  const plcVocabKey = (s) => plcNorm(s).replace(/s$/, '');
  // คีย์ = ชื่ออังกฤษ (แยก " / " และ " vs ") + ชื่อไทยที่ตรงทั้งคำ (เช่น "กองทุนรวมตลาดเงิน") · ชื่ออังกฤษมาก่อน
  const PLC_VMAP = (() => { const m = {}, T = window.CF_VOCAB.terms || [];
    T.forEach((t) => t.th.split(/\s*\/\s*/).forEach((x) => { if (x.trim()) m[plcVocabKey(x)] = t; }));
    T.forEach((t) => t.en.split(/\s+\/\s+|\s+vs\.?\s+/).forEach((x) => { if (x.trim()) m[plcVocabKey(x.replace(/\.$/, ''))] = t; })); return m; })();
  const plcVocabOf = (term) => [term.en, term.th, term.label].flatMap((x) => [PLC_VMAP[plcVocabKey(x)], PLC_VMAP[plcVocabKey(x + ' ratio')], PLC_VMAP[plcVocabKey(String(x).replace(/^total\s+/i, ''))]]).find(Boolean) || null; // "P/E" = "P/E Ratio" · "Total Expense Ratio" (TER) = "Expense Ratio"
  function plcBlock(b) {
    switch (b.t) {
      case 'p': return `<p>${plcInline(b.text)}</p>`;
      case 'ul': return `<ul class="plc-ul">${b.items.map((x, i) => `<li>${plcInline(x)}${b.sub && b.sub[i].length ? `<ul class="plc-ul">${b.sub[i].map((y) => `<li>${plcInline(y)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>`;
      case 'ol': return `<ol class="plc-ol">${b.items.map((x) => `<li>${plcInline(x.text)}${(x.more || []).map((m) => `<p class="plc-more">${plcInline(m)}</p>`).join('')}${x.table ? plcBlock(x.table) : ''}${x.sub.length ? `<ul class="plc-ul">${x.sub.map((s) => `<li>${plcInline(s)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>`;
      case 'table': return `<div class="plc-tbl${b.head.length <= 2 ? ' fit' : ''}" tabindex="0" role="region" aria-label="ตาราง"><table><thead><tr>${b.head.map((h) => `<th>${plcInline(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${plcInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      case 'formula': return `<div class="plc-formula"><div class="plc-fl">สูตร</div>${plcFormula(b.expr)}${b.body.map(plcBlock).join('')}</div>`;
      case 'fx': return plcFormula(b.expr); // สูตรที่ 2 ในกล่องสูตรเดียวกัน
      case 'gh': return `<h3 class="plc-gh${b.coral ? ' coral' : ''}">${plcInline(b.text)}</h3>`; // แถบหัวข้อไล่สี (ขั้น/ชั้น/ข้อเรียงกัน)
      case 'ccard': return /^#[0-9A-F]{6}$/i.test(b.color) ? `<div class="plc-ccard" style="--bar:${b.color}">${plcInline(b.text)}</div>` : `<p>${plcInline(b.text)}</p>`; // การ์ดสี: แถบซ้ายตามรหัสสี
      case 'warn': return b.hi ? `<div class="plc-warn hi" role="note" aria-label="คำเตือนความเสี่ยงสูง"><div>${plcInline(b.text)}</div></div>` // กล่องเตือนเสี่ยงสูง (ไอคอน ⚠️ อยู่ในข้อความ)
        : `<div class="plc-warn" role="note"><b class="plc-wi" aria-hidden="true">⚠️</b><div>${plcInline(b.text)}</div></div>`;
      case 'jargon': return `<div class="plc-jargon"><div class="plc-jh">📖 Jargon Buster · ศัพท์ในบทนี้</div><dl>${b.terms.map((t) => { const v = plcVocabOf(t);
        return `<div class="plc-term"><dt>${esc(t.label)}</dt><dd>${v ? `${esc(v.th)}: ${esc(v.desc)} <span class="plc-same tiny">นิยามเดียวกับ Flashcard</span> <button class="link" data-plc="vocab" data-cat="${v.cat}">🃏 ฝึกคำนี้ใน Flashcard</button>` : plcInline(t.def)}</dd></div>`; }).join('')}</dl></div>`;
      default: return '';
    }
  }
  /** ไปชั้นใหม่ + เพิ่มประวัติให้ปุ่มย้อนกลับของเบราว์เซอร์/มือถือย้อนทีละชั้น */
  function plcNav(cat, lesson) {
    if (!(history.state && history.state.plc)) history.replaceState({ plc: { cat: S.plc.cat, lesson: S.plc.lesson } }, '', '#discover');
    S.plc.cat = cat; S.plc.lesson = lesson; save();
    history.pushState({ plc: { cat, lesson } }, '', '#discover');
    if (route !== 'discover') { route = 'discover'; }
    renderedRoute = null; render(); setScrollNow(0);
  }
  window.addEventListener('popstate', (e) => {
    const st = e.state && e.state.plc; if (!st || !S.onboarded) return;
    S.plc.cat = st.cat && plcCat(st.cat) && plcCat(st.cat).ready ? st.cat : null; S.plc.lesson = st.lesson && plcLesson(st.lesson) ? st.lesson : null; save();
    route = 'discover'; renderedRoute = null; render(); setScrollNow(0);
  });
  function plcMarkRead(id) { if (!plcLesson(id) || S.plc.read[id]) return; S.plc.read[id] = Date.now(); save(); }
  /** ชั้น 1 (อยู่ในหน้าลงทุน): ความคืบหน้ารวม · ค้นหา · การ์ด 10 หมวด */
  function plcHome() {
    const pr = plcProg(PLC.lessons);
    return `<h2 class="sec-title" id="plc"><span class="glyph">𓏛</span>📚 เรียนรู้ผลิตภัณฑ์เบื้องต้น</h2>
    <section class="card plc-top">
      <div class="row between small"><span>อ่านแล้ว <b>${pr.done}</b> จาก ${pr.total} บท</span><b class="num">${pr.pct}%</b></div>
      <div class="progress-mini" role="progressbar" aria-valuemin="0" aria-valuemax="${pr.total}" aria-valuenow="${pr.done}" aria-label="อ่านแล้ว ${pr.done} จาก ${pr.total} บท"><i style="width:${pr.pct}%"></i></div>
      <label class="plc-search"><span aria-hidden="true">🔍</span><input type="search" data-plcq value="${esc(plcQ)}" placeholder="ค้นหาบท หมวด" aria-label="ค้นหาบทเรียน หมวด หรือคำศัพท์"></label>
      <div class="plc-results" aria-live="polite">${plcResults(plcQ)}</div>
    </section>
    <div class="plc-cats" role="list">${PLC.categories.map((c) => { const ls = plcOfCat(c.n), cp = plcProg(ls);
      const inner = `<span class="plc-ic" aria-hidden="true">${c.icon}</span><b>${esc(c.name)}</b>`; // การ์ดหมวด: แสดงเฉพาะชื่อหมวด ไม่มีคำอธิบายใต้หัวข้อ (เจ้าของงานสั่ง 10 ธ.ค. 2569) · คำอธิบายยังอยู่ในหน้าหมวดและใช้ค้นหา
      if (c.ready && !plcOpen(c)) return `<div role="listitem" class="plc-cat off hr" aria-disabled="true">${inner}${PLC_HR}${PLC_LOCK()}</div>`;
      if (c.ready && c.directLesson) { const L = plcLesson(c.directLesson); // หมวดบทเดียว: กดแล้วเปิดหน้าบทตรง ไม่แสดงจำนวนบท/แถบความคืบหน้า
        return `<button role="listitem" class="plc-cat${c.highRisk ? ' hr' : ''}" data-plc="cat" data-cat="${c.n}">${inner}${c.highRisk ? PLC_HR : ''}<span class="tiny plc-cp">อ่านประมาณ ${L.minutes} นาที${S.plc.read[L.id] ? ' · ✓ อ่านแล้ว' : ''}</span></button>`; }
      return c.ready ? `<button role="listitem" class="plc-cat${c.highRisk ? ' hr' : ''}" data-plc="cat" data-cat="${c.n}">${inner}${c.highRisk ? PLC_HR : ''}<span class="tiny plc-cp">อ่านแล้ว ${cp.done}/${cp.total} บท</span><span class="progress-mini"><i style="width:${cp.pct}%"></i></span></button>`
        : `<div role="listitem" class="plc-cat off" aria-disabled="true" aria-label="${esc(c.name)} กำลังจัดทำ">${inner}<span class="plc-chip gray">กำลังจัดทำ</span></div>`; }).join('')}</div>
    <p class="tiny" style="margin:10px 0 0">${esc(PLC.credit)} · เนื้อหาเพื่อการศึกษา ไม่ใช่คำแนะนำการลงทุนเฉพาะบุคคล · การอ่านไม่นับคะแนนความพร้อม</p>`;
  }
  /** ผลค้นหา: ชื่อบท · ชื่อต้นฉบับ · ชื่อหมวด · คำในกล่องศัพท์ · หัวข้อเฉพาะบท/แถบไล่สี/ชื่อการ์ดสี (ไทย/อังกฤษ ไม่สนตัวพิมพ์) */
  function plcResults(q) {
    const k = plcNorm(q); if (!k) return '';
    const hit = PLC.lessons.filter((l) => plcNorm([l.title, l.origTitle, plcCat(l.cat).name, ...l.terms.flatMap((t) => [t.label, t.th, t.en]), ...(l.kw || [])].join(' | ')).includes(k));
    const soon = PLC.categories.filter((c) => !c.ready && plcNorm(c.name + ' ' + c.desc).includes(k));
    if (!hit.length && !soon.length) return `<p class="small plc-none">ไม่พบบทที่ตรงกับ "${esc(q)}"</p>`;
    return `<p class="tiny" style="margin:8px 0 4px">พบ ${hit.length} บท</p>${hit.map((l) => `<button class="plc-row" data-plc="lesson" data-id="${l.id}"><span class="plc-rn">${l.no}</span><span class="plc-rt"><b>${esc(l.title)}</b><span class="tiny">${plcCat(l.cat).icon} ${esc(plcCat(l.cat).name)} · อ่านประมาณ ${l.minutes} นาที</span></span>${S.plc.read[l.id] ? '<span class="plc-ok" aria-label="อ่านแล้ว">✓</span>' : ''}<span class="plc-chev" aria-hidden="true">›</span></button>`).join('')}
      ${soon.map((c) => `<div class="plc-row off"><span class="plc-rn">${c.icon}</span><span class="plc-rt"><b>หมวด ${esc(c.name)}</b><span class="tiny">กำลังจัดทำ</span></span></div>`).join('')}`;
  }
  /** ชั้น 2: รายการบทในหมวด */
  function plcCatPage(n) {
    const c = plcCat(n), ls = plcOfCat(n), pr = plcProg(ls);
    if (c.directLesson) return plcLessonPage(plcLesson(c.directLesson)); // หมวดบทเดียว ไม่มีหน้ารายการ
    return `${hero({ eyebrow: `เรียนรู้ผลิตภัณฑ์เบื้องต้น · หมวด ${c.n}`, title: `${c.icon} ${esc(c.name)}`, sub: esc(c.desc) })}
    <button class="btn btn-ghost btn-sm" style="margin:0 0 12px" data-plc="home">← กลับหมวดทั้งหมด</button>
    <section class="card plc-top"><div class="row between small"><span>อ่านแล้ว <b>${pr.done}</b> จาก ${pr.total} บท</span><b class="num">${pr.pct}%</b></div>
      <div class="progress-mini"><i style="width:${pr.pct}%"></i></div></section>
    <div class="plc-list">${ls.map((l) => !plcLOpen(l) ? `<div class="plc-row off" aria-disabled="true"><span class="plc-rn">${l.no}</span><span class="plc-rt"><b>${esc(l.title)}</b><span class="tiny">${PLC_HR} ${PLC_LOCK()}</span></span></div>` : `<button class="plc-row" data-plc="lesson" data-id="${l.id}"><span class="plc-rn">${l.no}</span><span class="plc-rt"><b>${esc(l.title)}</b><span class="tiny">อ่านประมาณ ${l.minutes} นาที${l.taxYear ? ' · ข้อมูลเปลี่ยนตามปีภาษี' : ''}${l.highRisk && !plcCat(l.cat).highRisk ? ' · ความเสี่ยงสูง' : ''}</span></span>${S.plc.read[l.id] ? '<span class="plc-ok" aria-label="อ่านแล้ว">✓</span>' : ''}<span class="plc-chev" aria-hidden="true">›</span></button>`).join('')}</div>
    <p class="tiny" style="margin-top:12px">${esc(PLC.credit)} · เนื้อหาเพื่อการศึกษา ไม่ใช่คำแนะนำการลงทุนเฉพาะบุคคล</p>`;
  }
  /** ชั้น 3: หน้าอ่านบท (แหล่งที่มา → ส่วน 1–7 → อ่านจบแล้ว → บทถัดไป/บทที่เกี่ยวข้อง → ข้อความท้ายบท) */
  function plcLessonPage(L) {
    const c = plcCat(L.cat), ls = plcOfCat(L.cat), next = ls[ls.indexOf(L) + 1], read = !!S.plc.read[L.id], direct = c.directLesson === L.id;
    const back = direct ? '<button class="btn btn-ghost btn-sm" style="margin:0 0 10px" data-plc="home">← กลับหมวดทั้งหมด</button>' : `<button class="btn btn-ghost btn-sm" style="margin:0 0 10px" data-plc="cat" data-cat="${c.n}">← กลับหมวด${esc(c.name)}</button>`;
    const SEC = [['intro', 'บทนำ'], ['concepts', 'หลักการสำคัญ'], ['how', 'วิธีการทำงาน'], ['formulas', 'สูตรและตัวอย่างคำนวณ'], ['consider', 'สิ่งที่ควรรู้ก่อนตัดสินใจ'], ['takeaways', 'สรุปสิ่งที่ควรจำ']];
    const keys = L.order || SEC.map(([k]) => k).filter((k) => L.sections[k]), def = Object.fromEntries(SEC); // ลำดับส่วนตามไฟล์ (หัวข้อเฉพาะบท s<n> แสดงตามชื่อในไฟล์)
    const secs = keys.map((k) => [k, def[k]]).map(([k, def], i) => `<section class="card plc-sec" data-sec="${k}"${k === 'takeaways' ? ` data-plcread="${L.id}"` : ''}>
        <h2><span class="plc-no">${i + 1}</span><span>${plcInline(L.heads[k] || def)}</span></h2>${L.sections[k].map(plcBlock).join('')}</section>`).join('');
    const refs = `<section class="card plc-sec" data-sec="refs"><h2><span class="plc-no">${keys.length + 1}</span>แหล่งอ้างอิง</h2>
        <ul class="plc-ul">${L.refs.map((r) => `<li>${esc(r.by)}. "${esc(r.title)}"${r.kind ? ` (${esc(r.kind)})` : ''} <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)}</a> (เปิดอ่าน ${esc(r.accessed)})</li>`).join('')}</ul>
        ${L.refNotes.map((x) => `<p class="small">${plcInline(x)}</p>`).join('')}<p class="small plc-credit">${esc(L.credit)}</p></section>`;
    const rel = L.related.map(plcLesson).filter(Boolean).slice(0, 3);
    return `${hero({ eyebrow: `หมวด ${c.n} · ${esc(c.name)} · บทที่ ${L.no}`, title: esc(L.title), sub: `อ่านประมาณ ${L.minutes} นาที` })}
    ${back}
    <div class="plc-tags">${L.highRisk ? PLC_HR : ''}${L.taxYear ? '<span class="plc-chip coral">ข้อมูลเปลี่ยนตามปีภาษี</span>' : ''}${read ? '<span class="plc-chip mint">✓ อ่านแล้ว</span>' : ''}</div>
    ${L.pre.filter((b) => b.hi).map(plcBlock).join('')}
    <section class="callout small plc-src"><b>ข้อมูลแหล่งที่มา</b><br>${L.source.map(plcInline).join('<br>')}</section>
    ${L.pre.filter((b) => !b.hi).map(plcBlock).join('')}
    ${secs}${refs}
    <div class="plc-done" data-plcdone>${read ? '<span class="plc-chip mint">✓ อ่านบทนี้แล้ว</span>' : `<button class="btn btn-green btn-block" data-plc="done" data-id="${L.id}">อ่านจบแล้ว ✓</button>`}</div>
    ${direct ? '<div class="plc-nav"><button class="btn btn-ghost btn-block" data-plc="home">← กลับหมวดทั้งหมด</button></div>' : `<div class="grid2 plc-nav"><button class="btn btn-ghost" data-plc="cat" data-cat="${c.n}">← กลับหมวด${esc(c.name)}</button>${next ? `<button class="btn btn-gold" data-plc="lesson" data-id="${next.id}">บทถัดไป →</button>` : `<button class="btn btn-gold" data-plc="home">หมวดทั้งหมด →</button>`}</div>`}
    ${rel.length ? `<h2 class="sec-title"><span class="glyph">𓏛</span>บทที่เกี่ยวข้อง</h2><div class="plc-list">${rel.map((r) => `<button class="plc-row" data-plc="lesson" data-id="${r.id}"><span class="plc-rn">${r.no}</span><span class="plc-rt"><b>${esc(r.title)}</b><span class="tiny">อ่านประมาณ ${r.minutes} นาที</span></span>${S.plc.read[r.id] ? '<span class="plc-ok" aria-label="อ่านแล้ว">✓</span>' : ''}<span class="plc-chev" aria-hidden="true">›</span></button>`).join('')}</div>` : ''}
    <section class="callout small plc-foot" role="note">${esc(L.footer)}</section>`;
  }
  /** บันทึก "อ่านแล้ว" เมื่อเลื่อนถึงส่วน "สรุปสิ่งที่ควรจำ" */
  function watchPlcRead() {
    const el = $app.querySelector('[data-plcread]'), sc = $app.querySelector('.screen');
    if (!el || !sc || !('IntersectionObserver' in window) || S.plc.read[el.dataset.plcread]) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some((x) => x.isIntersecting)) return;
      io.disconnect(); plcMarkRead(el.dataset.plcread); plcShowRead();
    }, { root: sc });
    io.observe(el);
  }
  function plcShowRead() {
    const box = $app.querySelector('[data-plcdone]'); if (box) box.innerHTML = '<span class="plc-chip mint">✓ อ่านบทนี้แล้ว</span>';
    const tags = $app.querySelector('.plc-tags'); if (tags && !tags.querySelector('.mint')) tags.insertAdjacentHTML('beforeend', '<span class="plc-chip mint">✓ อ่านแล้ว</span>');
  }
  function plcAct(d) {
    switch (d.plc) {
      case 'cat': { const c = plcCat(d.cat); if (!c || !c.ready || !plcOpen(c)) return undefined; return c.directLesson ? (plcLOpen(plcLesson(c.directLesson)) ? plcNav(c.n, c.directLesson) : undefined) : plcNav(c.n, null); } // หมวดบทเดียว → หน้าบทตรง
      case 'lesson': { const L = plcLesson(d.id); return L && plcLOpen(L) ? plcNav(L.cat, L.id) : undefined; }
      case 'home': plcNav(null, null); { const h = $app.querySelector('#plc'); if (h) h.scrollIntoView(); } return undefined;
      case 'done': plcMarkRead(d.id); plcShowRead(); return toast('บันทึกว่าอ่านบทนี้แล้ว');
      case 'vocab': S.vocab.view = 'statcat'; S.vocab.statCat = +d.cat; save(); return go('vocab');
      default: return undefined;
    }
  }

  /* =================== Flashcard คำศัพท์การเงิน (CF_VOCAB · 100 คำ 12 หมวด) ===================
   * โหมดพื้นฐาน 'all' = 100 คำสุ่มสลับทุกหมวด · โหมดหมวด 'c1'..'c12' = เฉพาะหมวด สุ่มในหมวด · 'review' = ทบทวนคำที่ยังจำไม่ได้
   * สถานะความจำ S.vocab.st { id: r/l/n } ใช้ร่วมกันทุกโหมด · รอบที่ค้างอยู่ S.vocab.sess[key] กลับมาเรียนต่อได้
   * สุ่มลำดับ/นับสถานะ = engine (E.vocabShuffle · E.vocabCounts) · เก็บในเครื่องเท่านั้น */
  const VOC = window.CF_VOCAB, FC = C.flashcard, FCT = FC.status_text;
  const vTerm = (id) => VOC.terms.find((t) => t.id === id);
  const vCat = (n) => VOC.cats.find((c) => c.n === +n);
  const vCatOf = (id) => (vTerm(id) || {}).cat;
  const vDeckIds = (key) => key === 'all' ? VOC.terms.map((t) => t.id) : /^c\d+$/.test(key) ? VOC.terms.filter((t) => t.cat === +key.slice(1)).map((t) => t.id) : [];
  const vDeckName = (key) => key === 'all' ? `ทุกหมวด ${VOC.total} คำ (สุ่มสลับ)` : key === 'review' ? 'ทบทวนคำที่ยังจำไม่ได้' : `หมวด ${esc(vCat(key.slice(1)).name)}`;
  const vNotYet = (ids) => ids.filter((id) => S.vocab.st[id] === 'n');
  /** เริ่มรอบใหม่ของชุดคำ: สุ่มลำดับใหม่ทุกครั้ง · review ใช้เฉพาะคำที่ยังจำไม่ได้ของชุดแม่ */
  function vStart(key, parent) {
    const ids = key === 'review' ? vNotYet(vDeckIds(parent)) : vDeckIds(key);
    if (!ids.length) return;
    S.vocab.sess[key] = { key, parent: key === 'review' ? parent : key, ids: E.vocabShuffle(ids, vCatOf), i: 0, ans: {}, paused: false, t0: Date.now() };
    S.vocab.cur = key; S.vocab.view = 'card'; save();
  }
  function vFinish(ss) {
    const r = Object.values(ss.ans).filter((x) => x === 'r').length, n = Object.values(ss.ans).filter((x) => x === 'n').length;
    S.vocab.hist = [{ t: Date.now(), key: ss.key, parent: ss.parent, total: ss.ids.length, r, n }, ...(S.vocab.hist || [])].slice(0, FC.hist_max);
    delete S.vocab.sess[ss.key]; S.vocab.cur = ss.parent; S.vocab.view = 'sum';
  }
  const vBar = (c) => `<div class="fc-stack" role="img" aria-label="${FCT.r} ${c.r} คำ · ${FCT.l} ${c.l} คำ · ${FCT.n} ${c.n} คำ จาก ${c.total} คำ">
      <i class="r" style="width:${(c.r / Math.max(1, c.total)) * 100}%"></i><i class="l" style="width:${(c.l / Math.max(1, c.total)) * 100}%"></i><i class="n" style="width:${(c.n / Math.max(1, c.total)) * 100}%"></i></div>`;
  const vLegend = (c) => `<div class="fc-legend tiny"><span><b class="dot r"></b>${FCT.r} ${c.r}</span><span><b class="dot l"></b>${FCT.l} ${c.l}</span><span><b class="dot n"></b>${FCT.n} ${c.n}</span><span class="muted">ยังไม่เรียน ${c.total - c.seen}</span></div>`;
  const vPill = (id) => { const k = S.vocab.st[id]; return k ? `<span class="pill fc-st ${k}">${FCT[k]}</span>` : '<span class="pill fc-st">ยังไม่เรียน</span>'; };
  /** รายละเอียดคำ (ด้านหลังการ์ด / รายการทบทวน): ความหมายไทย · คำอธิบาย · สูตร · ตัวอย่าง · ข้อควรรู้ · หมวด */
  function vDetail(t, head = true) {
    const sub = []; let ex = null;
    const blocks = t.items.map((x) => {
      if (x.k === 'ตัวอย่าง') { ex = { t: x.t, more: [] }; return ex; }
      if (ex && !/^สูตร|^ข้อควรรู้/.test(x.k)) { ex.more.push(x); return null; }
      return x;
    }).filter(Boolean);
    const box = (x) => x.more ? `<div class="fc-ex"><b>ตัวอย่าง</b><p>${esc(x.t)}</p>${x.more.map((m) => `<p>• ${m.k ? `<b>${esc(m.k)}:</b> ` : ''}${esc(m.t)}</p>`).join('')}</div>`
      : /^สูตร/.test(x.k) ? `<div class="fc-formula"><b>${esc(x.k)}</b><p>${esc(x.t)}</p></div>`
      : x.k === 'ข้อควรรู้' ? `<div class="fc-note"><b>ข้อควรรู้</b><p>${esc(x.t)}</p></div>`
      : `<p class="fc-point">• ${x.k ? `<b>${esc(x.k)}:</b> ` : ''}${esc(x.t)}</p>`;
    sub.push(head ? `<div class="fc-en sm">${esc(t.en)}</div>${t.full ? `<div class="tiny muted">${esc(t.full)}</div>` : ''}` : '');
    return `${sub.join('')}<div class="fc-th">${esc(t.th)}</div><p class="fc-desc">${esc(t.desc)}</p>${blocks.map(box).join('')}
      <div class="fc-cat tiny">📂 หมวด ${t.cat} · ${esc(vCat(t.cat).name)}</div>`;
  }

  function vocab() {
    const v = S.vocab;
    if (v.view === 'card' && v.sess[v.cur]) return vCard(v.sess[v.cur]);
    if (v.view === 'sum' && v.cur && v.cur !== 'review') return vSummary(v.cur);
    if (v.view === 'stats') return vStats();
    if (v.view === 'cats') return vCats();
    if (v.view === 'statcat' && vCat(v.statCat)) return vStatCat(+v.statCat);
    return vHome();
  }
  /** ปุ่มหมวด (การ์ดไอคอน) · ไอคอนอยู่ใน config.flashcard.cat_icons */
  const vTile = (k) => { const ids = vDeckIds(k.id), cc = E.vocabCounts(ids, S.vocab.st), ss = S.vocab.sess[k.id];
    return `<button role="listitem" class="fc-tile2" data-fc="${ss ? 'resume' : 'start'}" data-key="${k.id}" aria-label="หมวด ${k.n} ${esc(k.name)} ${ids.length} คำ ${FCT.r} ${cc.r} คำ${ss ? ` ค้างข้อ ${ss.i + 1}` : ''}">
      <span class="fc-ti" aria-hidden="true">${FC.cat_icons[k.n - 1] || '📘'}</span><b>${esc(k.name)}</b><span class="tiny">${ids.length} คำ${cc.r ? ` · ${FCT.r} ${cc.r}` : ''}${ss ? ` · ค้างข้อ ${ss.i + 1}` : ''}</span></button>`; };
  /** หน้าแรก Flashcard: โหมดพื้นฐาน · สถิติย่อ (ดูทั้งหมด) · เลือกตามหมวด (แสดง config.flashcard.cats_preview หมวด · ดูทุกหมวด) */
  function vHome() {
    const all = vDeckIds('all'), c = E.vocabCounts(all, S.vocab.st), ss = S.vocab.sess.all, nNot = vNotYet(all).length;
    const resume = Object.values(S.vocab.sess).filter((x) => x.key !== 'all' && !/^c\d+$/.test(x.key)), unseen = c.total - c.seen, w = (x) => (x / Math.max(1, c.total)) * 100;
    return `${hero({ eyebrow: 'FLASHCARD · คำศัพท์การเงิน', title: 'ฝึกจำคำศัพท์การเงิน', sub: `${VOC.total} คำ ${VOC.cats.length} หมวด · ดูคำภาษาอังกฤษ นึกความหมาย แล้วพลิกการ์ดดูคำตอบ`, back: 'discover' })}
    <h2 class="fc-sec">โหมดพื้นฐาน <span>ไม่กดดัน ฝึกไปเรื่อยๆ</span></h2>
    <button class="fc-rowbtn" data-fc="${ss ? 'resume' : 'start'}" data-key="all"><span class="fc-ri" aria-hidden="true">🃏</span>
      <span class="fc-rm"><b>แฟลชการ์ด</b><span>${ss ? `ค้างไว้ที่ข้อ ${ss.i + 1}/${ss.ids.length} · แตะเพื่อเรียนต่อ` : `พลิกดูคำแปล ไม่จับเวลา · ${VOC.total} คำ สุ่มสลับทุกหมวด`}</span>
      ${ss ? `<span class="progress-mini"><i style="width:${(ss.i / ss.ids.length) * 100}%"></i></span>` : ''}</span><span class="fc-chev" aria-hidden="true">›</span></button>
    ${ss ? '<button class="link fc-newround" data-fc="start" data-key="all" data-confirm="1">เริ่มรอบใหม่ (สุ่มลำดับใหม่)</button>' : ''}
    ${nNot ? `<button class="fc-rowbtn" data-fc="sum" data-key="all"><span class="fc-ri n" aria-hidden="true">🔁</span><span class="fc-rm"><b>ทบทวนคำที่ยังจำไม่ได้</b><span>${nNot} คำ · ดูรายการพร้อมความหมาย แล้วทบทวนเฉพาะคำเหล่านี้</span></span><span class="fc-chev" aria-hidden="true">›</span></button>` : ''}
    ${resume.map((x) => `<button class="fc-rowbtn" data-fc="resume" data-key="${x.key}"><span class="fc-ri" aria-hidden="true">⏸</span><span class="fc-rm"><b>${vDeckName(x.key)}</b><span>ค้างไว้ข้อ ${x.i + 1}/${x.ids.length} · แตะเพื่อเรียนต่อ</span></span><span class="fc-chev" aria-hidden="true">›</span></button>`).join('')}
    <section class="card fc-statcard">
      <div class="row between"><h2 style="margin:0">สถิติคำศัพท์ของคุณ</h2><button class="link fc-more" data-fc="stats">ดูทั้งหมด ›</button></div>
      <div class="fc-big3"><div class="s"><b class="num">${c.seen}</b><span>เจอไปแล้ว</span></div><div class="r"><b class="num">${c.r}</b><span>${FCT.r}</span></div><div class="n"><b class="num">${c.n}</b><span>${FCT.n}</span></div></div>
      <div class="small fc-ratio">สัดส่วนความจำ <span class="muted">จาก ${c.total} คำในคลัง</span></div>
      <div class="fc-stack big" role="img" aria-label="${FCT.r} ${c.r} คำ · ${FCT.l} ${c.l} คำ · ${FCT.n} ${c.n} คำ · ยังไม่เจอ ${unseen} คำ จาก ${c.total} คำ"><i class="r" style="width:${w(c.r)}%"></i><i class="l" style="width:${w(c.l)}%"></i><i class="n" style="width:${w(c.n)}%"></i>${unseen ? `<em>ยังไม่เจอ ${unseen}</em>` : ''}</div>
      <div class="fc-legend tiny"><span><b class="dot r"></b>${FCT.r}</span><span><b class="dot l"></b>${FCT.l}</span><span><b class="dot n"></b>${FCT.n}</span></div>
    </section>
    <div class="row between fc-sechead"><h2 class="sec-title" style="margin:0"><span class="glyph">𓏛</span>เลือกตามหมวด</h2><button class="link fc-more" data-fc="cats">ดูทุกหมวด ›</button></div>
    <div class="fc-tiles" role="list">${VOC.cats.slice(0, FC.cats_preview).map(vTile).join('')}</div>
    <p class="tiny" style="margin-top:12px">* คำศัพท์และตัวอย่างเพื่อการเรียนรู้ ตัวเลขในตัวอย่างเป็นตัวอย่างประกอบ ไม่ใช่ข้อมูลตลาดจริงหรือคำแนะนำให้ลงทุน · ความคืบหน้าเก็บในเครื่องนี้เท่านั้น</p>`;
  }
  /** ทุกหมวด (กด "ดูทุกหมวด") */
  function vCats() {
    return `${hero({ eyebrow: 'FLASHCARD · เลือกตามหมวด', title: 'ทุกหมวด', sub: `${VOC.cats.length} หมวด ${VOC.total} คำ · สุ่มลำดับในหมวด` })}
    <button class="btn btn-ghost btn-sm" style="margin:0 0 12px" data-fc="home">← หน้า Flashcard</button>
    <div class="fc-tiles" role="list">${VOC.cats.map(vTile).join('')}</div>`;
  }
  /** การ์ด 1 ใบ: ด้านหน้า = คำอังกฤษ + ให้นึกความหมาย · เลือก ยังจำไม่ได้/จำได้ → พลิกดูด้านหลัง → คำถัดไป */
  function vCard(ss) {
    const id = ss.ids[ss.i], t = vTerm(id), ans = ss.ans[id], n = ss.ids.length;
    if (!ans && !S.vocab.st[id]) { S.vocab.st = E.vocabOpen(S.vocab.st, id); save(); }
    const r = Object.values(ss.ans).filter((x) => x === 'r').length, nn = Object.values(ss.ans).filter((x) => x === 'n').length;
    const last = ss.i === n - 1;
    const top = `<div class="fc-top"><button class="btn btn-ghost btn-sm" data-fc="exit">← ออก (บันทึกไว้)</button><span class="fc-deck tiny">${vDeckName(ss.key)}</span>
      <button class="btn btn-ghost btn-sm" data-fc="${ss.paused ? 'play' : 'pause'}" aria-label="${ss.paused ? 'เรียนต่อ' : 'หยุดพัก'}">${ss.paused ? '▶ เรียนต่อ' : '⏸ พัก'}</button></div>
      <div class="row between fc-count"><b class="num">${ss.i + 1}/${n}</b><span class="tiny"><span class="fc-c r">${FCT.r} ${r}</span> · <span class="fc-c n">${FCT.n} ${nn}</span></span></div>
      <div class="fc-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${ss.i + (ans ? 1 : 0)}" aria-label="ความคืบหน้า ${ss.i + (ans ? 1 : 0)} จาก ${n} คำ"><i style="width:${((ss.i + (ans ? 1 : 0)) / n) * 100}%"></i></div>`;
    if (ss.paused) return `<div class="fc-screen">${top}<section class="card fc-paused"><div class="fc-pz">⏸</div><h2>พักอยู่ · ข้อ ${ss.i + 1}/${n}</h2>
      <p class="small">ความคืบหน้าบันทึกไว้แล้ว ออกจากหน้านี้แล้วกลับมาเรียนต่อได้</p>
      <button class="btn btn-green btn-block" data-fc="play">▶ เรียนต่อ</button><button class="btn btn-ghost btn-block" style="margin-top:8px" data-fc="exit">ออกไปก่อน</button></section></div>`;
    return `<div class="fc-screen">${top}
      <div class="fc-card${ans ? ' flipped' : ''}" data-fcid="${id}" data-fc="flip" role="button" tabindex="0" aria-pressed="${ans ? 'true' : 'false'}" aria-label="การ์ดคำศัพท์ ${esc(t.en)} · แตะเพื่อพลิกดูความหมาย">
        <div class="fc-inner">
          <section class="fc-face fc-front" ${ans ? 'aria-hidden="true"' : ''}>
            <div class="fc-en">${esc(t.en)}</div>
            <div class="fc-kind">FINANCIAL TERM</div>
            <p class="fc-hint">ลองนึกดูว่าคำศัพท์นี้มีความหมายว่าอะไร</p>
            <span class="fc-tap tiny">👆 แตะการ์ดเพื่อพลิกดูความหมาย</span>
          </section>
          <section class="fc-face fc-back" ${ans ? '' : 'aria-hidden="true"'}>
            <div class="fc-yours" data-fcyours>${ans ? `คุณตอบว่า: <b class="fc-c ${ans}">${FCT[ans]}</b>` : ''}</div>
            ${vDetail(t)}
            <span class="fc-tap tiny">↺ แตะการ์ดเพื่อพลิกกลับ</span>
          </section>
        </div>
      </div>
      <div class="fc-actions" data-fcbtns>${ans
        ? `<button class="btn btn-gold btn-block" data-fc="next">${last ? 'ดูสรุปผล →' : 'คำถัดไป →'}</button>`
        : `<div class="grid2"><button class="btn fc-no" data-fc="ans" data-a="n">ยังจำไม่ได้</button><button class="btn fc-yes" data-fc="ans" data-a="r">จำได้</button></div>`}</div>
    </div>`;
  }
  /** สรุปผลของชุดคำ (100 คำ หรือหมวด) + รายการคำที่ยังจำไม่ได้ + ปุ่มทบทวน */
  function vSummary(key) {
    const ids = vDeckIds(key), c = E.vocabCounts(ids, S.vocab.st), not = vNotYet(ids), h = (S.vocab.hist || [])[0];
    return `${hero({ eyebrow: 'สรุปผล FLASHCARD', title: vDeckName(key), sub: h && h.parent === key ? `รอบล่าสุด (${h.key === 'review' ? 'ทบทวน' : 'เรียน'} ${h.total} คำ): ${FCT.r} ${h.r} · ${FCT.n} ${h.n}` : '' })}
    <section class="card fc-sum">
      <div class="fc-sum-total"><b class="num">${c.total}</b><span>คำศัพท์ทั้งหมด</span></div>
      <div class="fc-sum-grid"><div class="r"><b class="num">${c.r}</b><span>${FCT.r}</span></div><div class="n"><b class="num">${c.n}</b><span>${FCT.n}</span></div><div class="l"><b class="num">${c.l}</b><span>${FCT.l}</span></div></div>
      ${vBar(c)}
      <div class="row between tiny" style="margin-top:6px"><span>ความคืบหน้าการจำ</span><b>${c.pct}%</b></div>
      ${c.total - c.seen ? `<p class="tiny" style="margin:6px 0 0">ยังไม่เรียน ${c.total - c.seen} คำ</p>` : ''}
    </section>
    <h2 class="sec-title"><span class="glyph">𓂀</span>คำศัพท์ที่คุณยังจำไม่ได้ <span class="tiny">${not.length} คำ</span></h2>
    ${not.length ? `<button class="btn btn-green btn-block" data-fc="review" data-key="${key}" style="margin-bottom:12px">🔁 ทบทวนคำศัพท์เหล่านี้ (${not.length} คำ)</button>
      <div class="fc-list">${not.map((id) => `<article class="card fc-item">${vDetail(vTerm(id))}</article>`).join('')}</div>`
      : `<section class="card fc-allgood"><div class="fc-pz">🎉</div><b>ยอดเยี่ยม! คุณจำคำศัพท์ได้ครบทุกคำแล้ว</b>${c.total - c.seen ? `<p class="tiny">ไม่มีคำที่ยังจำไม่ได้ · ยังมีคำที่ยังไม่ได้เรียน ${c.total - c.seen} คำ</p>` : ''}</section>`}
    <div class="grid2" style="margin-top:12px"><button class="btn btn-ghost" data-fc="start" data-key="${key}">เริ่มรอบใหม่</button><button class="btn btn-ghost" data-fc="home">หน้า Flashcard</button></div>`;
  }
  /** สถิติคำศัพท์: ภาพรวม + รายหมวด (แตะดูรายละเอียด) + ประวัติรอบเรียน */
  function vStats() {
    const all = vDeckIds('all'), c = E.vocabCounts(all, S.vocab.st), H = (S.vocab.hist || []).slice(0, 8);
    return `${hero({ eyebrow: 'FLASHCARD · สถิติ', title: 'สถิติคำศัพท์', sub: `จากทั้งหมด ${VOC.total} คำ` })}
    <button class="btn btn-ghost btn-sm" style="margin:0 0 12px" data-fc="home">← หน้า Flashcard</button>
    <section class="card fc-sum">
      <div class="fc-sum-grid four"><div><b class="num">${c.seen}</b><span>เคยเรียน</span></div><div class="r"><b class="num">${c.r}</b><span>${FCT.r}</span></div><div class="n"><b class="num">${c.n}</b><span>${FCT.n}</span></div><div class="l"><b class="num">${c.l}</b><span>${FCT.l}</span></div></div>
      ${vBar(c)}<div class="row between tiny" style="margin-top:6px"><span>เปอร์เซ็นต์การจดจำ (จำได้ ÷ ${c.total} คำ)</span><b>${c.pct}%</b></div>
    </section>
    <h2 class="sec-title"><span class="glyph">𓏛</span>ความคืบหน้ารายหมวด</h2>
    <div class="fc-cats" role="list">${VOC.cats.map((k) => { const ids = vDeckIds(k.id), cc = E.vocabCounts(ids, S.vocab.st);
      return `<button role="listitem" class="fc-catbtn" data-fc="statcat" data-cat="${k.n}"><span class="fc-cn">${k.n}</span><span class="fc-cm"><b>${esc(k.name)}</b><span class="tiny">${FCT.r} ${cc.r} · ${FCT.l} ${cc.l} · ${FCT.n} ${cc.n} · ยังไม่เรียน ${cc.total - cc.seen} (จาก ${cc.total})</span>${vBar(cc)}</span><span class="fc-go" aria-hidden="true">${cc.pct}%</span></button>`; }).join('')}</div>
    <h2 class="sec-title"><span class="glyph">𓉐</span>ประวัติการเรียน</h2>
    <section class="card">${H.length ? `<ul class="fc-hist">${H.map((x) => `<li><span>${new Date(x.t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })} · ${x.key === 'review' ? `ทบทวน (${vDeckName(x.parent)})` : vDeckName(x.key)}</span><b>${FCT.r} ${x.r}/${x.total}</b></li>`).join('')}</ul>` : '<p class="small" style="margin:0">ยังไม่มีรอบที่เรียนจบ</p>'}</section>`;
  }
  function vStatCat(n) {
    const k = vCat(n), ids = vDeckIds(k.id), cc = E.vocabCounts(ids, S.vocab.st);
    return `${hero({ eyebrow: `FLASHCARD · หมวด ${n}`, title: esc(k.name), sub: `${ids.length} คำ · ${FCT.r} ${cc.r} คำ (${cc.pct}%)` })}
    <button class="btn btn-ghost btn-sm" style="margin:0 0 12px" data-fc="stats">← สถิติคำศัพท์</button>
    <section class="card"><p class="small" style="margin:0 0 8px">${esc(k.intro)}</p>${vBar(cc)}${vLegend(cc)}
      <button class="btn btn-green btn-block" style="margin-top:10px" data-fc="${S.vocab.sess[k.id] ? 'resume' : 'start'}" data-key="${k.id}">${S.vocab.sess[k.id] ? '▶ เรียนต่อหมวดนี้' : 'ฝึกหมวดนี้ →'}</button></section>
    <div class="fc-list">${ids.map((id) => { const t = vTerm(id); return `<details class="card fc-row"><summary><span class="fc-rn"><b>${esc(t.en)}</b><span class="tiny">${esc(t.th)}</span></span>${vPill(id)}</summary>${vDetail(t, false)}</details>`; }).join('')}</div>`;
  }
  /** ปุ่มทั้งหมดของ Flashcard (data-fc) */
  function fcAct(d) {
    const v = S.vocab, ss = v.sess[v.cur];
    switch (d.fc) {
      case 'start':
        if (d.confirm && !confirm('เริ่มรอบใหม่และสุ่มลำดับใหม่? (สถานะความจำที่บันทึกไว้ยังอยู่)')) return;
        vStart(d.key); return go('vocab');
      case 'resume': if (!v.sess[d.key]) return; v.cur = d.key; v.view = 'card'; v.sess[d.key].paused = false; save(); return go('vocab');
      case 'review': vStart('review', d.key); return go('vocab');
      case 'ans': {
        if (!ss || ss.paused) return;
        const id = ss.ids[ss.i]; if (ss.ans[id]) return;
        ss.ans[id] = d.a; v.st = E.vocabAnswer(v.st, id, d.a); save();
        // พลิกการ์ดในหน้าเดิม (ไม่วาดหน้าใหม่ ให้เห็นการพลิก)
        const card = $app.querySelector('.fc-card'), btns = $app.querySelector('[data-fcbtns]');
        if (!card || !btns) return render();
        card.classList.add('flipped'); card.setAttribute('aria-pressed', 'true');
        card.querySelector('.fc-front').setAttribute('aria-hidden', 'true'); card.querySelector('.fc-back').removeAttribute('aria-hidden');
        card.querySelector('[data-fcyours]').innerHTML = `คุณตอบว่า: <b class="fc-c ${d.a}">${FCT[d.a]}</b>`;
        btns.innerHTML = `<button class="btn btn-gold btn-block" data-fc="next">${ss.i === ss.ids.length - 1 ? 'ดูสรุปผล →' : 'คำถัดไป →'}</button>`;
        const r = Object.values(ss.ans).filter((x) => x === 'r').length, nn = Object.values(ss.ans).filter((x) => x === 'n').length, cnt = $app.querySelector('.fc-count .tiny');
        if (cnt) cnt.innerHTML = `<span class="fc-c r">${FCT.r} ${r}</span> · <span class="fc-c n">${FCT.n} ${nn}</span>`;
        const pb = $app.querySelector('.fc-progress'); if (pb) { pb.setAttribute('aria-valuenow', ss.i + 1); pb.firstElementChild.style.width = `${((ss.i + 1) / ss.ids.length) * 100}%`; }
        const nx = btns.querySelector('button'); if (nx) nx.focus({ preventScroll: true });
        return;
      }
      case 'next':
        if (!ss || !ss.ans[ss.ids[ss.i]]) return;
        if (ss.i >= ss.ids.length - 1) vFinish(ss); else ss.i += 1;
        save(); return go('vocab');
      case 'pause': if (ss) { ss.paused = true; save(); } return keepScroll();
      case 'play': if (ss) { ss.paused = false; save(); } return keepScroll();
      case 'exit': if (ss) ss.paused = false; v.view = 'home'; save(); return go('vocab');
      case 'sum': v.cur = d.key; v.view = 'sum'; save(); return go('vocab');
      case 'stats': v.view = 'stats'; save(); return go('vocab');
      case 'statcat': v.view = 'statcat'; v.statCat = +d.cat; save(); return go('vocab');
      case 'home': v.view = 'home'; save(); return go('vocab');
      case 'cats': v.view = 'cats'; save(); return go('vocab');
      case 'flip': { // แตะการ์ดเพื่อพลิกดูความหมาย / พลิกกลับ (ยังตอบ จำได้/ยังจำไม่ได้ ได้ตามเดิม)
        const card = $app.querySelector('.fc-card'); if (!card || (ss && ss.paused)) return;
        const on = card.classList.toggle('flipped'); card.setAttribute('aria-pressed', on ? 'true' : 'false');
        card.querySelector('.fc-front').toggleAttribute('aria-hidden', on); card.querySelector('.fc-back').toggleAttribute('aria-hidden', !on);
        return;
      }
      default: return undefined;
    }
  }

  /* =================== Render =================== */
  const SCREENS = { home, levels, mylevel, health, assess, learn, coach, discover, sim, ready, trinity, settings, vocab };
  let renderedRoute = null;
  /** ตั้งตำแหน่งเลื่อนทันที (ปิด scroll-behavior: smooth ชั่วคราว ไม่งั้นจะเห็นหน้าเด้งขึ้นบนแล้วไหลกลับลงมา) */
  function setScrollNow(y) {
    const n = document.querySelector('.screen'); if (!n) return;
    n.style.scrollBehavior = 'auto'; n.scrollTop = y;
    requestAnimationFrame(() => { n.style.scrollBehavior = ''; });
  }
  function render() {
    if (!S.onboarded) { renderedRoute = null; $app.innerHTML = welcome(); return; }
    const fn = SCREENS[route] || home;
    const showNav = route !== 'assess';
    // อยู่หน้าเดิม (กดปุ่ม เปิด/ปิดแผ่นข้อมูล ติ๊กช่อง) → คงตำแหน่งเลื่อนไว้ ไม่เด้งกลับด้านบน · เปลี่ยนหน้า → go() เลื่อนไปบนสุดเอง
    const old = route === renderedRoute ? document.querySelector('.screen') : null, y = old ? old.scrollTop : 0;
    $app.innerHTML = `<main class="screen" data-route="${route}">${fn()}</main>${route === 'coach' ? '<div class="chat-rail" aria-hidden="true"><div class="chat-thumb"></div></div>' : ''}${showNav ? nav() : ''}${sheetHTML()}`;
    renderedRoute = route;
    if (y) setScrollNow(y);
    if (route === 'coach') chatRail();
    watchChapterEnd();
    watchPlcRead();
    guideCheck();
    if (location.hash.slice(1) !== route) history.replaceState(null, '', '#' + route);
  }

  /** เนียวโรพาทัวร์ (guide.js): เปิดเองครั้งแรกที่ถึงหน้าหลักหลังเริ่มใช้แอป · ออกจากหน้าหลักระหว่างทัวร์ = ปิดทัวร์ */
  function guideCheck() {
    const G = window.CF_GUIDE; if (!G) return;
    if (G.active() && route !== 'home') return G.end();
    if (route === 'home' && S.guide.pending && !G.active() && !sheetState.open) startGuide();
  }
  function startGuide() {
    const G = window.CF_GUIDE; if (!G) return;
    G.start({ onEnd: () => { S.guide = { pending: false, done: Date.now() }; save(); } });
  }

  /** แถบเลื่อนแนวตั้งด้านขวาของหน้าแชท (ทำเอง เพราะมือถือซ่อนแถบเลื่อนของระบบ) · ลากหรือแตะรางเพื่อเลื่อนได้ */
  function chatRail() {
    const sc = document.querySelector('.screen'), rail = $app.querySelector('.chat-rail'), th = rail && rail.firstElementChild;
    if (!sc || !th) return;
    const upd = () => {
      const h = sc.scrollHeight, v = sc.clientHeight, rh = rail.clientHeight;
      rail.classList.toggle('off', h <= v + 4);
      const tH = Math.max(36, rh * v / h), max = h - v;
      th.style.height = tH + 'px';
      th.style.transform = `translateY(${max > 0 ? (sc.scrollTop / max) * (rh - tH) : 0}px)`;
    };
    const toScroll = (clientY, grab) => {
      const r = rail.getBoundingClientRect(), tH = th.offsetHeight, max = sc.scrollHeight - sc.clientHeight;
      const pos = Math.min(Math.max(clientY - r.top - grab, 0), r.height - tH);
      sc.style.scrollBehavior = 'auto'; sc.scrollTop = (pos / Math.max(1, r.height - tH)) * max;
    };
    let grab = null;
    rail.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const tr = th.getBoundingClientRect();
      grab = e.clientY >= tr.top && e.clientY <= tr.bottom ? e.clientY - tr.top : th.offsetHeight / 2;
      rail.setPointerCapture(e.pointerId); rail.classList.add('drag'); toScroll(e.clientY, grab);
    });
    rail.addEventListener('pointermove', (e) => { if (grab != null) toScroll(e.clientY, grab); });
    const end = () => { grab = null; rail.classList.remove('drag'); sc.style.scrollBehavior = ''; };
    rail.addEventListener('pointerup', end); rail.addEventListener('pointercancel', end);
    sc.addEventListener('scroll', upd, { passive: true });
    const chat = sc.querySelector('#chat');
    if (chat && window.ResizeObserver) new ResizeObserver(upd).observe(chat);
    upd();
  }

  /* =================== Events =================== */
  $app.addEventListener('toggle', (e) => { const d = e.target; if (d.dataset && d.dataset.fold) FOLD[d.dataset.fold] = d.open; }, true);
  // การ์ด Flashcard เป็นปุ่มพลิก: กด Enter/เว้นวรรค ก็พลิกได้
  $app.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.fc-card[data-fc="flip"]')) { e.preventDefault(); fcAct({ fc: 'flip' }); } });
  $app.addEventListener('click', (e) => {
    const t = e.target.closest('[data-qwhy],[data-go],[data-act],[data-ask],[data-why],[data-jargon],[data-fund],[data-qo],[data-qm],[data-ftype],[data-extra],[data-ret],[data-persona],[data-suit],[data-lq],[data-pq],[data-lesson],[data-dcat],[data-room],[data-lqz],[data-rch],[data-cls],[data-layer],[data-cguess],[data-xstart],[data-xgo],[data-xfin],[data-xclose],[data-xclip],[data-xpick],[data-xscam],[data-fc],[data-plc]');
    if (!t) return;
    const d = t.dataset;
    if (d.fc) return fcAct(d); // Flashcard คำศัพท์
    if (d.plc) return plcAct(d); // เรียนรู้ผลิตภัณฑ์เบื้องต้น
    // อนิเมชั่นอธิบายในหน้าลงทุน
    if (d.xstart) { S.discover.xp = { key: d.xstart, i: 0 }; save(); keepScroll(); return xScrollTo(); }
    if (d.xgo !== undefined && S.discover.xp) { const n = D.explainers[S.discover.xp.key].steps.length; S.discover.xp.i = Math.max(0, Math.min(n - 1, +d.xgo)); save(); keepScroll(); return xScrollTo(); }
    if (d.xfin) { S.discover.xdone = Object.assign({}, S.discover.xdone, { [d.xfin]: true }); S.discover.xp = null; save(); toast('ดูจบแล้ว 🎉 ลองถาม AI ฟาโรห์หรืออ่านการ์ดความรู้ต่อได้'); return keepScroll(); }
    if (d.xclose) { S.discover.xp = null; save(); return keepScroll(); }
    if (d.xclip) { S.discover.clip = S.discover.clip === d.xclip ? null : d.xclip; save(); return keepScroll(); }
    if (d.xpick !== undefined || d.xscam !== undefined) {
      const x = S.discover.xp, st = xStep(); if (!x || !st) return;
      const mem = xState(x.key, x.i), box = t.closest('.xp');
      if (d.xpick !== undefined) {
        mem.pick = +d.xpick; save();
        box.querySelectorAll('[data-xpick]').forEach((b) => { const on = b === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
        const it = st.viz.items[mem.pick]; box.querySelector('[data-xout]').innerHTML = `<b>${esc(it.h)}</b> · ${esc(it.d)}`;
        return;
      }
      mem.seen = [...new Set([...(mem.seen || []), +d.xscam])]; save();
      box.querySelector('.xp-stage').innerHTML = xWidget(st.w, x.key, x.i);
      return;
    }
    // ห้องเรียนกราฟ (ข้อมูลจำลอง)
    if (d.cls) { S.discover.cls.sc = d.cls; save(); return keepScroll(); }
    if (d.layer) { S.discover.cls.layer = d.layer; save(); return keepScroll(); }
    if (d.cguess) { S.discover.cls.guess[S.discover.cls.sc] = d.cguess; save(); return keepScroll(); }
    if (d.act === 'ai-off') { S.ai.url = ''; S.ai.manualOff = true; save(); toast('ปิด AI ออนไลน์แล้ว'); return keepScroll(); }
    if (d.act === 'ai-test') {
      const f = t.closest('form'), url = f.url.value.trim(), st = document.getElementById('ai-status');
      if (!/^https:\/\/|^http:\/\/localhost/.test(url)) { st.textContent = '⚠️ ลิงก์ต้องขึ้นต้นด้วย https://'; return; }
      st.textContent = '⏳ กำลังทดสอบ…';
      AI.health({ url }).then((h) => {
        st.innerHTML = h.mode !== 'search' || !h.version
          ? '<span class="neg">⚠️ เซิร์ฟเวอร์ยังเป็นโค้ดรุ่นเก่า ให้วางโค้ดจาก server/worker.js ใหม่ใน Cloudflare แล้วกด Deploy</span>'
          : `✅ เชื่อมต่อได้ · ฐานความรู้ ${h.kbDocs || 0} เรื่อง${h.tokenRequired ? ' · ต้องใส่ App Token' : ''}<br>${h.ai ? `✅ AI ฟาโรห์: พร้อมใช้ · ขอบเขต: ${h.aiScope === 'all' ? 'ตอบทุกเรื่อง' : 'เฉพาะการเงิน'}` : '<span class="neg">⚠️ AI ฟาโรห์: ยังไม่ได้เพิ่ม Workers AI (Bindings → Workers AI → ชื่อ AI)</span>'}<br>กด "บันทึก" ได้เลย`;
      }).catch((err) => { st.innerHTML = `<span class="neg">❌ เชื่อมต่อไม่ได้: ${esc(err.message)}</span>`; });
      return;
    }
    if (d.act === 'close-bg' && e.target !== t) return;
    if (d.go) { sheetState.open = null; if (d.go === 'assess') startAssess(); if (d.go === 'discover') { S.plc.cat = null; S.plc.lesson = null; S.discover.cat = d.gocat || null; if (d.gocat) S.room.lv = null; } return go(d.go); }
    if (d.ask) { sheetState.open = null; return askCoach(d.ask); }
    if (d.why) { const i = +d.why; openWhy.has(i) ? openWhy.delete(i) : openWhy.add(i); return render(); }
    if (d.jargon) return openSheet({ type: 'jargon', key: d.jargon });
    if (d.fund) {
      const f = D.funds.find((x) => x.id === d.fund);
      if (!E.isProductAllowed(f, P())) return toast('กองทุนนี้ถูกล็อกตามระดับความเสี่ยงที่คุณรับได้'); // Risk Lock: hard rule
      return openSheet(needsSkipAck(f, P()) ? { type: 'skip', id: f.id, next: 'fund' } : { type: 'fund', id: f.id });
    }
    if (d.lq) {
      const p = P(); p.quizAnswers = { ...(p.quizAnswers || {}), [d.lq]: d.la };
      const sc = E.quizScore(p.quizAnswers, D.lessonQuiz);
      if (sc != null) { p.quizCorrect = sc; toast(`ควิซครบแล้ว ถูก ${sc}/${C.quiz_total}${sc >= C.quiz_pass ? ' · ผ่านเกณฑ์ความรู้' : ''}`); }
      save(); return keepScroll();
    }
    if (d.pq) { const p = P(); p.practiceAnswers = { ...(p.practiceAnswers || {}), [d.pq]: d.la }; save(); return keepScroll(); } // แบบฝึก: ไม่แตะ quizAnswers/quizCorrect
    if (d.lesson) { sheetState.open = null; go('learn'); const el = document.getElementById('lesson-' + d.lesson), sc = document.querySelector('.screen'); if (el && sc) setScrollNow(el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 12); return; }
    if (d.room !== undefined) { // ห้องเรียนของฉัน: ขั้นที่เปิดแล้ว → อ่าน · ขั้นที่ล็อก → หน้าเตือนก่อนปลดล็อกเอง · บทปิดท้ายเปิดเสมอ
      const n = d.room === 'final' ? 'final' : +d.room; sheetState.open = null;
      if (n !== 'final' && n > roomOpen(P())) return openSheet({ type: 'room', n });
      const dest = { n, ch: d.ch ? +d.ch : null, view: d.view || null, test: !!d.test };
      S.room.fromPlan = d.fromplan ? { back: d.fromplan, at: `${n}:${dest.ch}` } : null; // มาจากแผน 3 ข้อ → บทนั้นมีปุ่มกลับแผน
      if (!S.nickname && !S.nickSkip) return openSheet({ type: 'nick', dest }); // ขอชื่อเล่นครั้งแรกที่เข้าห้องเรียน
      return roomGo(dest);
    }
    if (d.rch) { // เปลี่ยนบท · บทปิดท้าย: ปุ่ม "บทถัดไป" นับบทปัจจุบันว่าอ่านแล้ว · ขั้น 1–8: จำบทล่าสุด (เรียนจบต้องกดทำเครื่องหมายเอง)
      if (d.mark) S.room.read[d.mark] = true;
      const [n, c] = d.rch.split(':'); S.room.lv = n === 'final' ? 'final' : +n; S.room.ch = +c; S.room.view = null; markOpened(S.room.lv, S.room.ch); save(); return roomNav();
    }
    if (d.lqz) { // แบบทดสอบท้ายบท: "ขั้น.บท:ลำดับข้อ:คำตอบ" · บันทึกคำตอบ (คะแนนคำนวณจาก E.roomQuizResult) · ไม่ตัดสินผ่าน/ไม่ผ่าน
      const [k, i, a] = d.lqz.split(':'), [n, c] = k.split('.').map(Number), ch = roomUnit(n) && roomUnit(n).chapters.find((x) => x.n === c);
      if (!ch) return;
      S.room.lq[k] = { ...(S.room.lq[k] || {}), [i]: a }; S.room.read[k] = true; S.room.last = k;
      const res = E.roomQuizResult(S.room.lq[k], ch.quiz);
      if (res.done) toast(`แบบทดสอบบทที่ ${c} ได้ ${res.correct}/${ch.quiz.length} ข้อ`);
      save(); return keepScroll();
    }
    if (d.dcat !== undefined) { S.plc.cat = null; S.plc.lesson = null; S.room.lv = null; S.room.ch = null; S.room.view = null; if (d.dcat === 'funds') roomHintHidden = false; S.discover.cat = d.dcat || null; save(); renderedRoute = null; render(); const sc = document.querySelector('.screen'); if (sc) setScrollNow(0); return; } // เปลี่ยนหมวด → เริ่มบนสุด
    if (d.ftype) { S.discover.type = d.ftype; save(); return render(); }
    if (d.extra) { S.sim.extra = +d.extra; save(); return keepScroll(); }
    if (d.ret) { S.sim.ret = +d.ret; save(); return keepScroll(); }
    if (d.persona) {
      S.profile = { ...D.personas[d.persona].data, riskLevel: C.default_risk_level, suitabilityDone: false };
      S.tasksDone = {}; S.chat = []; S.readyConsent = false; S.trinityShare = null; trinityTick = false; S.skipAck = {}; S.room.unlock = 0; delete S.assessDraft; save(); toast('เปลี่ยนเป็น ' + D.personas[d.persona].label); return go('home');
    }
    if (d.suit) { P().riskLevel = +d.suit; P().suitabilityDone = true; save(); sheetState.open = null; toast(`บันทึกผล: รับความเสี่ยงได้ระดับ ${d.suit}`); return render(); }
    if (d.qwhy) { const w = document.getElementById('qw-' + d.qwhy); if (w) { w.hidden = !w.hidden; t.setAttribute('aria-expanded', String(!w.hidden)); } return; }
    if (d.qo !== undefined) { // ปุ่มเลือกข้อเดียว: "key:ลำดับตัวเลือก"
      const [key, k] = d.qo.split(':');
      AS.ans[key] = +k;
      if (EXACT_KEYS.includes(key)) { delete AS.exact[key]; delete AS.note[key]; } // เลือกช่วง → ล้างตัวเลขที่กรอกเอง
      if (key === 'expHas' && +k === 0) AS.multi.experienceTypes = [];
      saveDraft(); return keepScroll(); // ไม่เลื่อน/ไม่ข้ามหน้าอัตโนมัติ · ผู้ใช้กด "หน้าถัดไป" เอง
    }
    if (d.qm !== undefined) { // ติ๊กได้หลายข้อ: "key:ค่า" · ไม่เลื่อนอัตโนมัติ
      const [key, val] = d.qm.split(':'), on = AS.multi[key] || [];
      const order = key === 'incomeType' ? QK.incomeType.options.map((o) => o.set.incomeType) : QK.experience.types.map(([t]) => t);
      AS.multi[key] = order.filter((x) => (x === val ? !on.includes(val) : on.includes(x)));
      saveDraft(); return keepScroll();
    }
    switch (d.act) {
      case 'close': case 'close-bg': sheetState.open = null; return render();
      case 'room-unlock': { // ผู้ใช้ตอบรับคำเตือน → ปลดล็อกขั้นนี้และขั้นที่ต่ำกว่า เพื่อเรียนรู้เท่านั้น · บันทึก Audit Log
        const n = +d.n, p = P(), base = E.classroomOpenLevel(p);
        S.room.unlock = Math.max(S.room.unlock || 0, n);
        audit({ t: Date.now(), q: `รับทราบความเสี่ยง: ปลดล็อกห้องเรียนขั้น ${base + 1}–${n} (กองทุนความเสี่ยงระดับ ${n}) เพื่อเรียนรู้`, intent: 'รับทราบความเสี่ยง (ห้องเรียน)',
          status: E.status(p).key, open: base, unlock: n });
        sheetState.open = null; S.discover.cat = null; S.room.lv = n; S.room.ch = null; S.room.view = null; save(); toast(`รับทราบความเสี่ยงแล้ว · เข้าเรียนขั้น ${n}`);
        if (route !== 'discover') return go('discover');
        renderedRoute = null; render(); const sc = document.querySelector('.screen'); if (sc) setScrollNow(0); return;
      }
      case 'plan-back': { const back = (S.room.fromPlan && S.room.fromPlan.back) || 'mylevel'; S.room.fromPlan = null; S.room.lv = null; S.room.ch = null; S.room.view = null; save(); return go(back); }
      case 'room-back': S.room.lv = null; S.room.ch = null; S.room.view = null; save(); return roomNav();
      case 'room-ch-back': S.room.ch = null; S.room.view = null; save(); return roomNav();
      case 'room-ch-done': { // บทปิดท้าย บทสุดท้าย: นับว่าอ่านแล้ว → แบบทดสอบพร้อมลงทุน
        S.room.read[d.mark] = true; S.room.ch = null; S.room.view = null; save(); roomNav();
        scrollToId('final-test');
        return;
      }
      case 'room-done': { // ทำเครื่องหมายว่าเรียนจบแล้ว: บันทึกครั้งเดียวต่อบท (key "ขั้น.บท") · ขั้นที่จบครบทุกบท → S.room.done[ขั้น]
        const k = d.k, [n, c] = String(k).split('.').map(Number);
        if (!roomUnit(n) || !roomUnit(n).chapters.some((x) => x.n === c)) return;
        if (!S.room.ld[k]) S.room.ld[k] = Date.now();
        S.room.read[k] = true; S.room.last = k;
        const pr = courseProg(), stp = pr.steps[n - 1], newly = stp.key === 'done' && !S.room.done[n];
        pr.steps.forEach((x) => { if (x.key === 'done' && !S.room.done[x.n]) S.room.done[x.n] = Date.now(); });
        save(); toast(newly ? `เรียนจบขั้น ${n} ครบ ${stp.total} บทแล้ว 🎉` : `บันทึกแล้ว · เรียนจบ ${pr.done}/${pr.total} บท (${pr.pct}%)`);
        return keepScroll();
      }
      case 'lq-retry': delete S.room.lq[d.k]; save(); return keepScroll();
      case 'lq-jump': return scrollToId('lesson-quiz');
      case 'room-try': { // ลองเทียบกองในขั้นนี้: ระบบเลือก 2 กองที่ผ่าน Risk Lock + ไม่ติดคำเตือนข้ามขั้น แล้วเปิดหน้าเทียบ
        const r = E.tryComparePair(D.funds, +d.n, P(), S.skipAck);
        if (r.locked) return keepScroll();
        S.discover.compare = r.pair.map((f) => f.id); save(); return openSheet({ type: 'compare' });
      }
      case 'room-hint-hide': roomHintHidden = true; return keepScroll(); // ซ่อนเฉพาะรอบนี้ ไม่บันทึก
      case 'nick-skip': { const dest = sheetState.open && sheetState.open.dest; S.nickSkip = true; sheetState.open = null; save(); return dest ? roomGo(dest) : render(); }
      case 'quiz-reset': P().quizAnswers = {}; P().practiceAnswers = {}; save(); return render();
      case 'skip-ack': {
        // ผู้ใช้เลือกข้ามขั้นพีระมิด หลังเห็นคำเตือนตามตัวเลขของตัวเอง → บันทึกลง Audit Log
        const f = D.funds.find((x) => x.id === d.id), w = E.skipWarning(f, P());
        if (!E.isProductAllowed(f, P())) { sheetState.open = null; return render(); } // Risk Lock ข้ามไม่ได้
        S.skipAck[f.id] = Date.now();
        audit({ t: Date.now(), q: `รับทราบความเสี่ยง: ข้ามขั้น${w ? w.tier.th : ''} → ${f.name} (เสี่ยงระดับ ${f.risk})`, intent: 'รับทราบความเสี่ยง (ข้ามขั้น)', kind: 'skip-ack',
          fund: f.id, tier: w && w.tier.key, recommended: w && w.recommended.key, status: E.status(P()).key, reasons: w ? w.reasons : [] });
        if (d.next === 'cmp') { const c = S.discover.compare; if (!c.includes(f.id)) { if (c.length >= 2) c.shift(); c.push(f.id); } sheetState.open = null; save(); return keepScroll(); }
        save(); return openSheet({ type: 'fund', id: f.id });
      }
      case 'edit': editing = !editing; return render();
      case 'qprev': AS.page = Math.max(0, AS.page - 1); saveDraft(); return go('assess');
      case 'qnext':
        if (!D.assessPages[AS.page].every(answered)) return keepScroll();
        if (AS.page === D.assessPages.length - 1) { finishAssess(); return go('assess'); }
        AS.page++; saveDraft(); return go('assess');
      case 'clearchat': S.chat = []; openWhy.clear(); save(); return render();
      case 'ai-retry': { const m = S.chat[+d.i]; return m && m.q ? askCoach(m.q) : undefined; }
      case 'handoff': return openSheet({ type: 'info', demo: true, title: '👤 ส่งต่อเจ้าหน้าที่', body: 'ระบบได้บันทึกคำถามของคุณใน Audit Log แล้ว ในเวอร์ชันจริง เจ้าหน้าที่ผู้แนะนำการลงทุนที่ได้รับใบอนุญาตของ Trinity Securities จะติดต่อกลับภายใน 1 วันทำการ' });
      case 'compare': return openSheet({ type: 'compare' });
      case 'drop': S.sim.incomeDrop = !S.sim.incomeDrop; save(); return keepScroll();
      case 'crash': S.sim.crash = !S.sim.crash; save(); return keepScroll();
      case 'suit': return openSheet({ type: 'suit' });
      case 'trinity-send': {
        if (!trinityTick) return; // ต้องติ๊กยินยอมเองก่อนทุกครั้ง
        const el = E.trinityEligibility(P());
        if (!el.ok) { // hard rule: โหมดปกป้อง/ยังไม่ Ready ส่งไม่ได้ (skipAck ไม่มีผล)
          trinityTick = false;
          audit({ t: Date.now(), q: 'พยายามส่งโปรไฟล์ให้ Trinity แต่ระบบไม่อนุญาต: ' + el.reasons.join(' · '), intent: 'ส่งต่อ Trinity ถูกปฏิเสธ', kind: 'consent' });
          save(); toast(el.protect ? 'โหมดปกป้องการเงิน: ส่งต่อ Trinity ไม่ได้' : 'ต้องถึง Investing Ready ก่อน'); return render();
        }
        const rp = E.readinessProfile(P(), lessonsPassed());
        S.trinityShare = { t: Date.now(), fields: rp.fields, demo: true };
        trinityTick = false;
        audit({ t: Date.now(), q: 'ยินยอมส่งโปรไฟล์ความพร้อมให้ Trinity (หน้าจำลอง ไม่ได้ส่งจริง)', intent: 'PDPA: ให้ความยินยอม', kind: 'consent' });
        save(); toast('บันทึกความยินยอมแล้ว (เดโม)'); return go('trinity');
      }
      case 'v12-dismiss': S.v12InviteDone = true; save(); return keepScroll();
      case 'ask-adequacy': startAssess(); AS.page = Math.max(0, D.assessPages.findIndex((pg) => pg.includes('adequacy'))); return go('assess');
      case 'trinity-withdraw':
        S.trinityShare = null; trinityTick = false;
        audit({ t: Date.now(), q: 'ถอนความยินยอมส่งโปรไฟล์ความพร้อมให้ Trinity', intent: 'PDPA: ถอนความยินยอม', kind: 'consent' });
        save(); toast('ถอนความยินยอมแล้ว'); return route === 'trinity' ? go('ready') : keepScroll();
      case 'openacct': return openSheet({ type: 'info', demo: true, title: '🔗 เชื่อมต่อ Trinity Securities', body: 'ในเวอร์ชันจริง ปุ่มนี้จะพาคุณไปยังขั้นตอนเปิดบัญชีของ Trinity Securities พร้อมยืนยันตัวตนผ่าน e-KYC / NDID โดยส่งเฉพาะข้อมูลที่คุณยินยอม · ตอนนี้เป็นการสาธิต ยังไม่ได้ส่งข้อมูลใดๆ ออกไป' });
      case 'export': {
        const data = { app: 'CashFaroh', exportedAt: new Date().toISOString(), profile: S.profile, consent: S.consent, trinityShare: S.trinityShare, chat: S.chat, audit: S.audit, aiServer: S.ai.url ? '(ตั้งค่าไว้)' : '' };
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        a.download = 'cashfaroh-my-data.json'; a.click(); URL.revokeObjectURL(a.href);
        toast('ดาวน์โหลดสำเนาข้อมูลของคุณแล้ว'); return;
      }
      // เริ่มเดโมใหม่: ลบข้อมูลในเครื่องแล้วโหลดหน้าใหม่ (เชื่อม AI อัตโนมัติอีกครั้ง · กลับหน้ายินยอม)
      case 'demo-reset': if (confirm('เริ่มเดโมใหม่ตั้งแต่หน้าแรก? ข้อมูลทั้งหมดในเครื่องนี้จะถูกลบ')) { localStorage.removeItem(KEY); location.replace(location.pathname + location.search); } return;
      case 'reset': if (confirm('ถอนความยินยอมและลบข้อมูลทั้งหมดในเครื่องนี้? (ย้อนกลับไม่ได้)')) { localStorage.removeItem(KEY); S = defaults(); route = 'home'; render(); } return;
      case 'guide': S.guide.pending = true; save(); return go('home');
      case 'w-demo': S.onboarded = true; S.guide.pending = true; save(); return go('home');
      case 'w-assess': S.onboarded = true; S.guide.pending = true; save(); startAssess(); return go('assess');
    }
  });
  function keepScroll() { render(); } // render() คงตำแหน่งเลื่อนเองเมื่ออยู่หน้าเดิม

  // ช่องพิมพ์อาชีพในแบบประเมิน: เก็บค่าระหว่างพิมพ์ ไม่วาดหน้าใหม่ (ไม่ให้เคอร์เซอร์หลุด)
  $app.addEventListener('input', (e) => {
    // ค้นหาในเรียนรู้ผลิตภัณฑ์เบื้องต้น: อัปเดตเฉพาะกล่องผลค้นหา (ไม่วาดหน้าใหม่ เคอร์เซอร์ไม่หลุด)
    if (e.target.dataset && e.target.dataset.plcq !== undefined) { plcQ = e.target.value; const box = $app.querySelector('.plc-results'); if (box) box.innerHTML = plcResults(plcQ); return; }
    // กรอบตัวเลขจริง (ผ่อนหนี้ / เงินสำรอง): ตัวเลขเท่านั้น ไม่รับค่าติดลบ · นอกช่วงที่เลือก → ย้ายการเลือกไปช่วงที่ตรง พร้อมบอกผู้ใช้
    if (e.target.dataset && e.target.dataset.qx) {
      const k = e.target.dataset.qx, el = e.target, neg = /-/.test(el.value), digits = el.value.replace(/[^\d]/g, '').slice(0, 9);
      const f = digits ? fmt(+digits) : '';
      if (el.value !== f) { const pos = el.value.length - (el.selectionEnd ?? el.value.length); el.value = f; try { const c = Math.max(0, f.length - pos); el.setSelectionRange(c, c); } catch { /* ไม่ใช่ทุกเบราว์เซอร์ */ } }
      AS.exact[k] = digits;
      let note = neg ? 'ไม่รับค่าติดลบ ใส่ได้เฉพาะตัวเลข 0 ขึ้นไป' : '';
      if (digits) {
        const n = +digits, i = rangeOf(k, n);
        if (i >= 0 && i !== AS.ans[k]) {
          AS.ans[k] = i;
          note = `ตัวเลข ${fmt(n)} บาท อยู่ในช่วง "${QK[k].options[i].l}" จึงเปลี่ยนช่วงที่เลือกให้แล้ว`;
          document.querySelectorAll(`[data-qo^="${k}:"]`).forEach((b) => { const on = +b.dataset.qo.split(':')[1] === i; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
        }
      }
      if (note) AS.note[k] = note; else if (!digits) delete AS.note[k];
      const nt = document.getElementById('qxn-' + k); if (nt) nt.textContent = AS.note[k] || '';
      saveDraft(); assessPatch();
      return;
    }
    if (e.target.dataset && e.target.dataset.qdetail) { AS.detail = e.target.value; saveDraft(); }
    // แบบประเมิน: ตัวเลขรายได้ที่กรอกเอง / รายจ่ายแยกหมวด → อัปเดตยอดรวมและแถบความคืบหน้า (ไม่วาดหน้าใหม่)
    if (e.target.dataset && (e.target.dataset.qexact || e.target.dataset.qpart)) {
      const raw = e.target.value.replace(/[^\d]/g, '').slice(0, 9);
      if (e.target.value !== raw && !e.target.dataset.qexact) e.target.value = raw;
      if (e.target.dataset.qexact) {
        AS.exact.income = raw;
        const n = exactNum(), k = n > 0 ? matchOption(QK.income.options, 'income', { income: n }) : -1;
        if (n > 0) AS.ans.income = k >= 0 ? k : undefined;
        if (AS.ans.income === undefined) delete AS.ans.income;
        document.querySelectorAll('[data-qo^="income:"]').forEach((b) => { const on = n > 0 && +b.dataset.qo.split(':')[1] === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      } else {
        AS.parts[e.target.dataset.qpart] = raw ? +raw : 0;
        const t = document.querySelector('[data-qtotal]'); if (t) t.textContent = fmt(partsSum(AS.parts));
      }
      saveDraft(); assessPatch();
    }
    // ตัวทดลองในอนิเมชั่นอธิบาย: อัปเดตเฉพาะผลลัพธ์ (ไม่วาดหน้าใหม่ แถบเลื่อนจึงไม่หลุดมือ)
    if (e.target.dataset && e.target.dataset.xw !== undefined) {
      const x = S.discover.xp, st = xStep(), box = e.target.closest('[data-xwid]'); if (!x || !st || !st.w || !box) return;
      const mem = xState(x.key, x.i); mem.v = Object.assign({}, mem.v, { [e.target.dataset.xw]: Math.max(+e.target.min || 0, +e.target.value || 0) });
      const v = xVals(st.w, x.key, x.i), lab = box.querySelector(`[data-xv="${e.target.dataset.xw}"]`);
      if (lab) lab.textContent = { n: fmt, asset: signPct, fx: signPct, chg: signPct, times: (q) => q + ' เท่า' }[e.target.dataset.xw]?.(v[e.target.dataset.xw]) ?? v[e.target.dataset.xw];
      box.querySelector('[data-xout]').innerHTML = xOut(st.w, v);
      save();
    }
  });
  function xScrollTo() { const el = document.querySelector('.xp'); if (el && el.getBoundingClientRect().top < 60) el.scrollIntoView({ block: 'start' }); }
  $app.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'wconsent') { S.consent = t.checked; save(); return render(); }
    if (t.dataset.task) { S.tasksDone[t.dataset.task] = t.checked; save(); if (t.checked) toast('เยี่ยม! อีกก้าวสู่ยอดพีระมิด 𓉴'); return keepScroll(); }
    if (t.dataset.cmp) {
      const c = S.discover.compare, id = t.dataset.cmp, f = D.funds.find((x) => x.id === id);
      if (t.checked && !E.isProductAllowed(f, P())) { t.checked = false; return; } // Risk Lock
      if (t.checked && needsSkipAck(f, P())) { t.checked = false; return openSheet({ type: 'skip', id, next: 'cmp' }); }
      if (t.checked) { if (c.length >= 2) c.shift(); c.push(id); } else S.discover.compare = c.filter((x) => x !== id);
      save(); return keepScroll();
    }
    if (t.dataset.act === 'consent') { S.readyConsent = t.checked; save(); return keepScroll(); }
    if (t.dataset.act === 'trinity-consent') { trinityTick = t.checked; return keepScroll(); }
    // slider: คำนวณใหม่เมื่อปล่อยนิ้ว (re-render ระหว่างลากจะทำให้ลากต่อไม่ได้)
    if (t.dataset.range) { S.sim[t.dataset.range] = +t.value; save(); return keepScroll(); }
    if (t.dataset.sim === 'extra') { const v = String(t.value).replace(/[^\d]/g, '').slice(0, 9); S.sim.extra = Math.min(C.sim.extra_max, v === '' ? 0 : +v); save(); return keepScroll(); }
    if (t.dataset.stress === 'invested') { const v = String(t.value).replace(/[^\d.]/g, ''); S.sim.invested = v === '' ? null : Math.max(0, +v); save(); return keepScroll(); }
  });
  $app.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.dataset.form === 'ask') { const q = f.q.value; f.q.value = ''; askCoach(q); }
    if (f.dataset.form === 'nick' || f.dataset.form === 'nick-edit') { // ชื่อเล่น: ตัดช่องว่าง · ไม่เกิน config · เก็บในเครื่องเท่านั้น
      const v = String(f.nick.value || '').trim().slice(0, C.classroom.nickname_max), dest = sheetState.open && sheetState.open.dest;
      S.nickname = v; if (!v && f.dataset.form === 'nick') S.nickSkip = true;
      sheetState.open = null; save();
      if (f.dataset.form === 'nick-edit') { toast(v ? `บันทึกแล้ว · ห้องเรียนจะเรียกคุณว่า "${v}"` : 'ลบชื่อเล่นแล้ว · ใช้คำว่า "คุณ"'); return keepScroll(); }
      return dest ? roomGo(dest) : render();
    }
    if (f.dataset.form === 'ai') {
      const url = f.url.value.trim();
      if (url && !/^https:\/\/|^http:\/\/localhost/.test(url)) { document.getElementById('ai-status').textContent = '⚠️ ลิงก์ต้องขึ้นต้นด้วย https://'; return; }
      S.ai = { url, token: f.token.value.trim(), provider: 'search', shareFacts: false, manualOff: !url };
      save(); toast(url ? 'บันทึกแล้ว · AI ออนไลน์พร้อมใช้' : 'บันทึกแล้ว · โหมดออฟไลน์'); return keepScroll();
    }
    if (f.dataset.form === 'edit') {
      const fd = new FormData(f);
      for (const k of ['income', 'expenses', 'debt', 'liquid']) if (fd.has(k)) P()[k] = +String(fd.get(k)).replace(/[^\d]/g, '') || 0;
      if (C.scoring.dsr.use_debt_status) { P().unpaidCard = fd.has('unpaidCard'); P().arrears = fd.has('arrears'); } // ช่องติ๊กสถานะหนี้ (แบบประเมินข้อ 4)
      editing = false; S.tasksDone = {}; save(); toast('คำนวณใหม่แล้ว'); render();
    }
  });

  /* ---------------- Start ---------------- */
  // ย้ายข้อมูลครั้งเดียว: ควิซความรู้เดิม (q12–q16) ถูกแทนด้วยแบบทดสอบพร้อมลงทุน (r1–r5 บทปิดท้ายห้องเรียน)
  // ผู้ใช้ที่เคยตอบ q12–q16 → ล้างคำตอบและผลควิซ (ให้ทำแบบทดสอบใหม่) + บันทึก Audit Log 1 บรรทัด · ข้อมูลตัวอย่าง (persona) ไม่แตะ
  if (!S.migr.quizR) {
    const qa = P().quizAnswers || {};
    if (['q12', 'q13', 'q14', 'q15', 'q16'].some((k) => qa[k] != null)) {
      P().quizAnswers = {}; P().quizCorrect = null;
      audit({ t: Date.now(), q: 'ระบบเปลี่ยนควิซความรู้เดิม 5 ข้อเป็นแบบทดสอบพร้อมลงทุน (บทปิดท้ายห้องเรียน) · ล้างคำตอบเดิมให้ทำใหม่', intent: 'ย้ายข้อมูลแบบทดสอบ', kind: 'migrate' });
    }
    S.migr.quizR = Date.now(); save();
  }
  // ย้ายข้อมูลครั้งเดียว: ห้องเรียนเดิม (ผ่านควิซท้ายขั้น) → หลักสูตร 32 บท · ขั้นที่ผ่านแล้วนับทุกบทของขั้นนั้นว่าเรียนจบ (ไม่ต้องเรียนซ้ำ)
  // ล้างคำตอบควิซท้ายขั้นแบบเดิม (ไม่มีแล้ว) · มีขั้นที่ย้าย → Audit Log 1 บรรทัด · ข้อมูลอื่นไม่แตะ
  const hadCourse4 = !!S.migr.course4; // ข้อมูลจากหลักสูตร 32 บทรุ่นก่อน (ใช้ตัดสินว่าต้องย้ายลำดับบทไหม)
  if (!S.migr.course4) {
    const moved = ROOM.levels.filter((L) => S.room.done[L.n]);
    moved.forEach((L) => L.chapters.forEach((c) => { const k = `${L.n}.${c.n}`; if (!S.room.ld[k]) S.room.ld[k] = S.room.done[L.n]; }));
    S.room.quiz = {}; if (S.room.view === 'quiz') S.room.view = null;
    if (moved.length) audit({ t: Date.now(), q: `ระบบเปลี่ยนห้องเรียนเป็นหลักสูตรใหม่ 32 บท · ขั้นที่ผ่านแล้ว (${moved.map((L) => L.n).join(', ')}) นับว่าเรียนจบทุกบท`, intent: 'ย้ายข้อมูลห้องเรียน', kind: 'migrate' });
    S.migr.course4 = Date.now(); save();
  }
  // ย้ายข้อมูลครั้งเดียว (10 ธ.ค.): ทีมจัดลำดับบทในขั้น 2 3 4 5 7 ใหม่ (เนื้อหาเดิม) → ย้ายความคืบหน้า/คำตอบแบบทดสอบ/บทล่าสุด ไปตามบท
  // ROOM_REORDER[ขั้น][บทเดิม] = บทใหม่ · ข้อมูลอื่นไม่แตะ
  if (!S.migr.order1012 && hadCourse4) {
    const ROOM_REORDER = { 2: { 2: 4, 4: 2 }, 3: { 3: 4, 4: 3 }, 4: { 2: 4, 3: 2, 4: 3 }, 5: { 2: 4, 4: 2 }, 7: { 2: 3, 3: 2 } };
    const mv = (k) => { const [n, c] = String(k).split('.'); const to = ROOM_REORDER[n] && ROOM_REORDER[n][c]; return to ? `${n}.${to}` : k; };
    let moved = 0;
    for (const bag of ['ld', 'read', 'lq']) {
      const o = S.room[bag] || {}, nx = {};
      for (const k of Object.keys(o)) { const t = mv(k); if (t !== k) moved++; nx[t] = o[k]; }
      S.room[bag] = nx;
    }
    if (S.room.last) S.room.last = mv(S.room.last);
    if (S.room.ch && ROOM_REORDER[S.room.lv]) S.room.ch = ROOM_REORDER[S.room.lv][S.room.ch] || S.room.ch;
    if (moved) audit({ t: Date.now(), q: 'ระบบจัดลำดับบทในห้องเรียนขั้น 2 3 4 5 7 ใหม่ตามทีม · ย้ายความคืบหน้าไปตามบทเดิม', intent: 'ย้ายข้อมูลห้องเรียน', kind: 'migrate' });
    S.migr.order1012 = Date.now(); save();
  } else if (!S.migr.order1012) { S.migr.order1012 = Date.now(); save(); } // ผู้ใช้ใหม่: ลำดับใหม่อยู่แล้ว
  const initial = location.hash.slice(1);
  if (SCREENS[initial]) route = initial;
  if (route === 'assess') startAssess();
  render();

  // เปิดจากเว็บที่มีเซิร์ฟเวอร์ /api ในโดเมนเดียวกัน (เช่น Vercel) → เชื่อมต่อให้อัตโนมัติ ไม่ต้องตั้งค่าเอง
  if (!S.ai.url && !S.ai.manualOff && location.protocol === 'https:') {
    AI.health({ url: location.origin }).then((h) => {
      if (h && h.ok && h.version && !S.ai.url) { S.ai.url = location.origin; save(); keepScroll(); }
    }).catch(() => {});
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
