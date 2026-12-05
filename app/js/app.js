/* =========================================================================
 * CashFaroh: UI (vanilla JS, ไม่ต้อง build)
 * หน้าจอ: home · health · assess · coach · discover · sim · ready · settings
 * ========================================================================= */
(function () {
  const E = window.CF_ENGINE, C = window.CF_CONFIG, D = window.CF_DATA, AI = window.CF_COACH;
  const b = E.baht, pc = E.pct;
  const $app = document.getElementById('app');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Math.round(n).toLocaleString('en-US');

  /* ---------------- State (เก็บในเครื่องเท่านั้น) ---------------- */
  const KEY = 'cashfaroh.v1';
  const defaults = () => ({
    onboarded: false, consent: false,
    profile: { ...D.personas.sample.data, riskLevel: C.default_risk_level, suitabilityDone: false },
    tasksDone: {}, chat: [], audit: [], lastAssessed: null,
    sim: { extra: 500, crash: false, crashPct: 20, incomeDrop: false, dropPct: 20, ret: 5 },
    discover: { type: 'all', compare: [], symbol: '', market: 'th' },
    readyConsent: false, skipAck: {},
    ai: { url: '', token: '', provider: 'search', shareFacts: false },
    alerts: [], alertsDismissed: [], marketSeen: {}, notify: false,
  });
  let S;
  try { S = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { S = defaults(); }
  S.chat = (S.chat || []).filter((c) => !c.typing);
  S.ai = Object.assign(defaults().ai, S.ai || {}, { provider: 'search', shareFacts: false });
  S.audit = (S.audit || []).filter((a) => a.t >= Date.now() - 90 * 864e5); // PDPA: ลบ log ที่เก่ากว่า 90 วันทุกครั้งที่เปิดแอป
  S.discover = Object.assign(defaults().discover, S.discover || {});
  S.skipAck = S.skipAck || {};
  const save = () => localStorage.setItem(KEY, JSON.stringify({ ...S, chat: S.chat.filter((c) => !c.typing) }));
  const P = () => S.profile;

  /* ---------------- Icons ---------------- */
  const I = {
    home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 20h20L12 4z"/><path d="M9 20v-5h6v5"/></svg>',
    health: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2-5 4 10 2-5h6"/></svg>',
    invest: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M16 16l5 5" stroke-linecap="round"/></svg>',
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

  function go(r) { route = r; render(); const sc = document.querySelector('.screen'); if (sc) sc.scrollTop = 0; }
  window.addEventListener('hashchange', () => {
    const r = location.hash.slice(1);
    if (r && r !== route && SCREENS[r]) { if (r === 'assess') startAssess(); go(r); }
  });

  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $app.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  function nav() {
    const items = [['home', 'หน้าหลัก', I.home], ['health', 'สุขภาพ', I.health], ['coach', 'AI ฟาโรห์', pharaoh(30)], ['discover', 'ลงทุน', I.invest], ['sim', 'จำลอง', I.sim]];
    return `<nav class="nav" aria-label="เมนูหลัก">${items.map(([r, l, ic]) =>
      `<button data-go="${r}" class="${r === 'coach' ? 'mid' : ''} ${route === r ? 'on' : ''}" ${route === r ? 'aria-current="page"' : ''}>${r === 'coach' ? `<span class="bub">${ic}</span>` : ic}${l}</button>`).join('')}</nav>`;
  }

  function hero({ eyebrow, title, sub, back, extra = '', art = false }) {
    return `<header class="hero ${art ? 'with-art' : ''}">${art ? sphinx('hero-art') : ''}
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
   * - แนะนำช่องทางช่วยเหลือทางการ: คลินิกแก้หนี้ และ ศคง. ธปท. 1213 */
  function protectNote(st, where = 'discover') {
    if (st.key !== 'preparing') return '';
    return `<section class="callout protect" style="margin-bottom:12px">
      <b>🛡️ โหมดปกป้องการเงินเปิดอยู่</b><br>
      <span class="small">สถานะของคุณคือ <b>Preparing</b> (${esc(st.reasons[0] || '')}) แอปจะ<b>ยังไม่ชวนลงทุนหรือเปิดบัญชี</b>จนกว่าพื้นฐานการเงินจะพร้อม${where === 'discover' ? ' ข้อมูลตลาดด้านล่างดูได้เพื่อการเรียนรู้เท่านั้น' : ''}</span>
      <div class="row" style="flex-wrap:wrap;gap:8px;margin-top:8px">
        <button class="btn btn-gold btn-sm" data-ask="จัดการหนี้ยังไงดี">📋 แผนจัดการหนี้ของฉัน</button>
        <a class="btn btn-ghost btn-sm" href="https://www.debtclinicbysam.com/" target="_blank" rel="noopener noreferrer">🏥 คลินิกแก้หนี้</a>
        <a class="btn btn-ghost btn-sm" href="tel:1213">☎ ศคง. ธปท. 1213</a>
      </div></section>`;
  }

  /* =================== HOME =================== */
  function home() {
    const p = P(), st = E.status(p), m = E.metrics(p), tasks = E.weeklyTasks(p);
    const stepIdx = { preparing: 0, building: 1, ready: 3 }[st.key] + (st.key === 'building' && p.quizCorrect >= C.quiz_pass ? 1 : 0);
    const steps = ['ตรวจสุขภาพการเงิน', 'สร้างความพร้อม', 'เรียนรู้การลงทุน', 'ลงทุน & ติดตามผล'];
    const efPct = Math.min(100, (m.liquid / Math.max(1, m.emergency_target)) * 100);
    const due = S.lastAssessed ? Math.max(0, C.reassess_months * 30 - Math.floor((Date.now() - S.lastAssessed) / 864e5)) : null;
    const nm = { preparing: 'ฐานพีระมิดยังต้องเสริม เริ่มจากจัดการหนี้และกระแสเงินสด', building: 'คุณกำลังก่อพีระมิดขึ้นไป เติมเงินสำรองและความรู้อีกนิด', ready: 'ยอดพีระมิดทองคำพร้อมแล้ว! ไปขั้นตอน Suitability ได้เลย' }[st.key];
    return `${hero({ title: 'สวัสดีครับ 👋', sub: 'วันนี้คุณพร้อมสร้างความมั่งคั่งแล้วหรือยัง?', art: true })}
    <section class="card lift egypt fade-in">
      <div class="pyramid-wrap">
        ${pyramidSVG(st.score, st.key)}
        <div>
          <div class="tiny">Investment Readiness Score</div>
          <div class="pyr-score">${st.score}<small>/100</small></div>
          <span class="pill ${st.key}">● ${st.label}</span>
          <ul class="tiers">
            <li class="t-ready ${st.key === 'ready' ? 'on' : ''}"><i class="dot"></i><b>Investing Ready</b> ≥${C.status_bands.ready_min}</li>
            <li class="t-building ${st.key === 'building' ? 'on' : ''}"><i class="dot"></i><b>Building</b> ${C.status_bands.building_min}–${C.status_bands.ready_min - 1}</li>
            <li class="t-preparing ${st.key === 'preparing' ? 'on' : ''}"><i class="dot"></i><b>Preparing</b> &lt;${C.status_bands.building_min}</li>
          </ul>
        </div>
      </div>
      <p class="small muted" style="margin:12px 0">${nm}</p>
      <div class="grid2">
        <button class="btn btn-gold" data-go="health">ดูสุขภาพการเงิน</button>
        <button class="btn btn-ghost" data-go="assess">ประเมินอีกครั้ง</button>
      </div>
      ${st.key === 'ready' ? '<button class="btn btn-green btn-block" style="margin-top:10px" data-go="ready">🏆 ไปขั้นตอนเปิดบัญชีลงทุน</button>' : ''}
    </section>

    ${protectNote(st, 'home')}
    ${(checkScheduleChanges(), alertsHTML())}
    <button class="card mkt-mini" data-go="discover">${['SET', 'US'].map((k) => { const st = E.marketStatus(k); return `<span><b>${k === 'SET' ? '🇹🇭 SET' : '🇺🇸 US'}</b> <span class="pill ${st.state === 'open' ? 'ready' : st.state === 'closed' ? 'closed' : 'building'}">● ${st.label}</span><span class="tiny">${st.regularTH} น.</span></span>`; }).join('')}<span class="tiny link">ราคาสด · ข่าว · ค่าเงิน →</span></button>

    <h2 class="sec-title"><span class="glyph">𓉴</span>My Wealth Journey</h2>
    <section class="card">
      <div class="journey">
        ${steps.map((s, i) => `<div class="j-step ${i < stepIdx ? 'done' : i === stepIdx ? 'now' : ''}" style="width:${100 - i * 11}%"><span class="n">${i < stepIdx ? '✓' : i + 1}</span>${s}</div>`).join('')}
      </div>
      <p class="tiny" style="text-align:center;margin:10px 0 0">ไต่ขึ้นทีละขั้น จากฐานสู่ยอดพีระมิด</p>
      <button class="btn btn-lapis btn-block btn-sm" style="margin-top:10px" data-go="learn">${I.book} บทเรียน + ควิซความรู้ 5 ข้อ ${p.quizCorrect == null ? '(ยังไม่ได้ทำ)' : `(ถูก ${p.quizCorrect}/${C.quiz_total})`}</button>
    </section>

    <section class="card">
      <div class="row between"><h2 style="margin:0"><span class="glyph">𓊝</span>เงินสำรองฉุกเฉิน</h2><span class="tiny">เป้า ${C.emergency_months_target} เดือน</span></div>
      <div class="row between" style="margin:10px 0 6px"><b class="num" style="font-size:20px">${fmt(m.liquid)}</b><span class="small muted">/ ${fmt(m.emergency_target)} บาท</span></div>
      <div class="bar green"><i style="width:${efPct}%"></i></div>
      <div class="tiny" style="margin-top:6px">มีแล้ว ${m.emergency_months.toFixed(1)} เดือน · ขาดอีก ${b(m.emergency_gap)}</div>
    </section>

    <section class="card">
      <h2><span class="glyph">𓋹</span>ภารกิจสัปดาห์นี้</h2>
      ${tasks.map((t) => `<label class="task ${S.tasksDone[t.id] ? 'done' : ''}"><input type="checkbox" data-task="${t.id}" ${S.tasksDone[t.id] ? 'checked' : ''}><span>${esc(t.text)}</span></label>`).join('')}
    </section>

    <h2 class="sec-title"><span class="glyph">𓇳</span>เครื่องมือของคุณ</h2>
    <div class="tiles">
      <button class="tile" style="--c:var(--orange)" data-go="health"><span class="ic">${I.health}</span><b>Health Check</b><span>ตรวจรายรับ รายจ่าย หนี้ เงินสำรอง</span></button>
      <button class="tile" style="--c:var(--lapis)" data-go="coach"><span class="ic" style="background:#FFF3D1">${pharaoh(30)}</span><b>AI ฟาโรห์</b><span>แผนเฉพาะคุณ พร้อมเหตุผล</span></button>
      <button class="tile" style="--c:var(--gold)" data-go="discover"><span class="ic">${I.invest}</span><b>Discover</b><span>เทียบกองทุน + Jargon Buster</span></button>
      <button class="tile" style="--c:var(--green)" data-go="sim"><span class="ic">${I.sim}</span><b>Simulator</b><span>คุณ vs Financial Twin</span></button>
    </div>
    <div class="callout gold small" style="margin-top:14px">⏰ ${due == null ? 'ยังไม่เคยทำแบบประเมิน 10 ข้อ (ประมาณ 2 นาที) ลองทำเพื่อให้ผลแม่นขึ้น' : `ประเมินใหม่อีก ${due} วัน (ทุก ${C.reassess_months} เดือน)`} <button class="link" data-go="assess">ทำแบบประเมิน →</button></div>`;
  }

  /* =================== HEALTH CHECK =================== */
  let editing = false;
  function health() {
    const p = P(), m = E.metrics(p), crit = E.criteria(p), pl = E.plan(p), st = E.status(p);
    const max = Math.max(m.income, 1);
    const rows = [['รายได้', m.income, 'var(--green)'], ['ค่าใช้จ่าย', m.expenses, 'var(--orange)'], ['ผ่อนหนี้', m.debt, 'var(--red)'], ['เหลือออม', Math.max(m.leftover, 0), 'var(--gold)']];
    const label = { pass: 'ผ่าน', near: 'ใกล้แล้ว', fail: 'ยังไม่ผ่าน', todo: 'ยังไม่ทำ' };
    const sym = { pass: '✓', near: '!', fail: '✕', todo: '…' };
    const dtiDeg = Math.min(1, m.dti / 0.8) * 180;
    return `${hero({ eyebrow: '01 · FINANCIAL HEALTH CHECK', title: 'สุขภาพการเงินของคุณ', sub: 'ตัวเลขทั้งหมดคำนวณโดย Math Rule Engine' })}
    <section class="card lift egypt">
      <div class="row between"><h2 style="margin:0">กระแสเงินสดต่อเดือน</h2><button class="link" data-act="edit">${editing ? 'ปิด' : '✎ แก้ไขตัวเลข'}</button></div>
      ${editing ? editForm(p) : ''}
      <div class="flow" style="margin-top:12px">
        ${rows.map(([n, v, c]) => `<div class="flow-row"><span>${n}</span><div class="bar"><i style="width:${(v / max) * 100}%;background:${c}"></i></div><span class="v">${fmt(v)}</span></div>`).join('')}
      </div>
      ${m.leftover < 0 ? `<div class="callout red small" style="margin-top:10px">⚠️ รายจ่ายรวมผ่อนหนี้เกินรายได้ ${b(-m.leftover)}/เดือน</div>` : ''}
    </section>
    <div class="gauges">
      <div class="gauge">
        <svg viewBox="0 0 120 70" width="120" height="70"><path d="M10 64 A50 50 0 0 1 110 64" fill="none" stroke="#FCE9C4" stroke-width="12" stroke-linecap="round"/>
        <path d="M10 64 A50 50 0 0 1 110 64" fill="none" stroke="${m.dti > C.max_dti ? '#D9452F' : '#12A374'}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(dtiDeg / 180) * 157} 200"/>
        <line x1="60" y1="64" x2="${60 + 44 * Math.cos(Math.PI - (C.max_dti / 0.8) * Math.PI)}" y2="${64 - 44 * Math.sin((C.max_dti / 0.8) * Math.PI)}" stroke="#3A2412" stroke-width="1.5" stroke-dasharray="3 3"/></svg>
        <div class="num ${m.dti > C.max_dti ? 'neg' : 'pos'}">${pc(m.dti)}</div><div class="tiny">DTI · เกณฑ์ ≤ ${pc(C.max_dti)}</div>
        <button class="link" data-jargon="dti">DTI คืออะไร?</button>
      </div>
      <div class="gauge">
        <div style="display:flex;gap:4px;justify-content:center;align-items:flex-end;height:70px">
          ${Array.from({ length: C.emergency_months_target }, (_, i) => `<i style="width:14px;height:${20 + i * 8}px;border-radius:4px;background:${i < Math.floor(m.emergency_months) ? 'var(--green)' : 'var(--sand-2)'}"></i>`).join('')}
        </div>
        <div class="num">${m.emergency_months.toFixed(1)}<span class="small muted">/${C.emergency_months_target}</span></div><div class="tiny">เดือน เงินสำรอง</div>
        <button class="link" data-jargon="emergency">ทำไม ${C.emergency_months_target} เดือน?</button>
      </div>
    </div>
    <div class="gauges" style="margin-top:10px">
      <div class="gauge"><div class="num ${m.saving_rate >= C.min_saving_rate ? 'pos' : ''}">${pc(m.saving_rate)}</div><div class="tiny">อัตราการออม · เป้า ${pc(C.min_saving_rate)}</div></div>
      <div class="gauge"><div class="num">${st.score}</div><div class="tiny">Readiness · <span class="st-${st.key}">${st.label}</span></div></div>
    </div>

    <h2 class="sec-title"><span class="glyph">𓂀</span>เกณฑ์ความพร้อม 6 ข้อ</h2>
    <section class="card">
      ${crit.map((c) => `<div class="crit"><span class="badge ${c.state}">${sym[c.state]}</span><div><div class="t">${c.name}</div><div class="d">${c.rule}</div><div class="d"><b>${c.value}</b></div></div><span class="s st-${c.state === 'pass' ? 'ready' : c.state === 'fail' ? 'preparing' : 'building'}">${label[c.state]}</span></div>`).join('')}
    </section>

    <section class="callout gold">
      <b>🧭 ควรเริ่มจาก: ${esc(pl.steps[0]?.title || 'ทำ Suitability')}</b><br>${esc(pl.steps[0]?.detail || '')}
      <div style="margin-top:10px" class="row"><button class="btn btn-lapis btn-sm" data-ask="อยากเริ่มลงทุน ต้องทำอะไรก่อน">${pharaoh(22)} ให้ AI ฟาโรห์อธิบาย</button></div>
    </section>`;
  }

  function editForm(p) {
    const f = [['income', 'รายได้/เดือน (หลังภาษี)'], ['expenses', 'ค่าใช้จ่ายจำเป็น/เดือน'], ['debt', 'ผ่อนหนี้รวม/เดือน'], ['liquid', 'เงินที่ถอนได้ทันที']];
    return `<form data-form="edit" style="margin-top:12px">${f.map(([k, l]) => `<div class="field"><label for="f-${k}">${l}</label><div class="input-wrap"><input class="input" id="f-${k}" name="${k}" inputmode="numeric" value="${p[k]}"><span class="unit">บาท</span></div></div>`).join('')}
      <button class="btn btn-green btn-block" type="submit">บันทึกและคำนวณใหม่</button></form>`;
  }

  /* =================== ASSESSMENT (10 ข้อ · ปุ่มกดเลือกช่วง ≈ 2 นาที) =================== */
  const AS = { i: 0, ans: {}, pre: {}, done: false };
  /** ตัวเลือกที่ตรงกับโปรไฟล์ปัจจุบัน (ทำซ้ำได้เร็ว) */
  function matchOption(q, p) {
    return q.options.findIndex((o) => o.range
      ? p[q.key] != null && +p[q.key] >= o.range[0] && +p[q.key] < o.range[1]
      : Object.entries(o.set).every(([k, v]) => p[k] === v));
  }
  function startAssess() {
    const p = P();
    AS.i = 0; AS.done = false; AS.ans = {}; AS.pre = {};
    if (S.lastAssessed) D.questions.forEach((q) => { const k = matchOption(q, p); if (k >= 0) AS.ans[q.key] = AS.pre[q.key] = k; });
  }
  function assess() {
    if (AS.done) return assessResult();
    const total = D.questions.length, q = D.questions[AS.i], sec = D.sections.find((s) => s.id === q.sec);
    const v = AS.ans[q.key];
    const answered = D.questions.filter((x) => AS.ans[x.key] != null).length;
    const left = Math.max(0, total - AS.i) * D.SECONDS_PER_QUESTION;
    return `${hero({ eyebrow: `แบบประเมินความพร้อม · ข้อ ${q.n}/${total}`, title: `${sec.icon} ${sec.name}`, back: 'home' })}
      <section class="card lift egypt">
        <div class="q-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${answered}" aria-label="ความคืบหน้า"><i style="width:${(answered / total) * 100}%"></i></div>
        <div class="row between tiny" style="margin:6px 0 12px"><span>ตอบแล้ว ${answered}/${total}</span><span>เหลือประมาณ ${left >= 60 ? Math.ceil(left / 60) + ' นาที' : left + ' วินาที'}</span></div>
        <div class="q-title">${q.q}</div>
        ${q.unit ? `<p class="tiny" style="margin:-4px 0 10px">หน่วย: ${q.unit} · เลือกช่วงที่ใกล้เคียง</p>` : ''}
        <div class="opt-grid ${q.options.length > 4 ? 'two' : ''}">${q.options.map((o, k) => `<button class="opt ${v === k ? 'on' : ''}" data-opt="${k}" aria-pressed="${v === k}"><span class="rd"></span>${o.l}</button>`).join('')}</div>
        ${q.hint ? `<p class="tiny" style="margin-top:8px">💡 ${q.hint}</p>` : ''}
      </section>
      <div class="grid2">
        <button class="btn btn-ghost" data-act="qprev" ${AS.i === 0 ? 'disabled' : ''}>← ย้อนกลับ</button>
        <button class="btn btn-gold" data-act="qnext" id="qnext" ${v != null ? '' : 'disabled'}>${AS.i === total - 1 ? 'ดูผลลัพธ์ ✓' : 'ถัดไป →'}</button>
      </div>
      <p class="tiny" style="text-align:center;margin-top:12px">${total} ข้อ ใช้เวลาประมาณ ${Math.ceil((total * D.SECONDS_PER_QUESTION) / 60)} นาที · ควิซความรู้อยู่ในหน้าบทเรียน · Suitability ทำเมื่อถึง Investing Ready</p>`;
  }
  function finishAssess() {
    const p = P();
    // ข้อที่ไม่ได้เปลี่ยนคำตอบ เก็บตัวเลขเดิมไว้ (อาจเป็นตัวเลขจริงที่แก้ในหน้าสุขภาพการเงิน)
    D.questions.forEach((q) => { const k = AS.ans[q.key]; if (k != null && k !== AS.pre[q.key]) Object.assign(p, q.options[k].set); });
    ['saving', 'overspend', 'survive', 'insurance', 'goalAmount'].forEach((k) => delete p[k]); // คำถามชุดเก่า ไม่ใช้แล้ว
    S.lastAssessed = Date.now(); S.tasksDone = {}; S.skipAck = {};
    save(); AS.done = true;
  }
  function assessResult() {
    const p = P(), st = E.status(p), m = E.metrics(p), rec = E.recommendedTier(p);
    return `${hero({ eyebrow: 'ผลการประเมิน', title: 'พีระมิดความพร้อมของคุณ', back: 'home' })}
      <section class="card lift egypt" style="text-align:center">
        <div style="display:flex;justify-content:center">${pyramidSVG(st.score, st.key)}</div>
        <div class="pyr-score" style="margin-top:6px">${st.score}<small>/100</small></div>
        <span class="pill ${st.key}">${st.label} · ${st.th}</span>
        <ul style="text-align:left;font-size:13px;margin:12px 0 0;padding-left:18px">${st.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <p class="tiny" style="margin:10px 0 0">ตัวเลขมาจากช่วงที่คุณเลือก (ค่ากลางของช่วง) · DTI ${pc(m.dti)} · เงินสำรอง ${m.emergency_months.toFixed(1)} เดือน (ขั้นต่ำ ${m.emergency_min_months}${m.irregular ? ' เพราะรายได้ไม่แน่นอน' : ''}) · <button class="link" data-go="health">แก้เป็นตัวเลขจริง</button></p>
      </section>
      <section class="card"><h2><span class="glyph">𓉴</span>เริ่มเล็ก โตตามฐาน</h2>
        <p class="small" style="margin:0">ขั้นที่แนะนำตอนนี้: <b>${rec.th}</b> (กองทุนความเสี่ยงไม่เกินระดับ ${rec.max_risk}) · ${esc(rec.desc)}</p></section>
      ${p.quizCorrect == null || p.quizCorrect < C.quiz_pass ? `<section class="callout lapis small"><b>📚 ควิซความรู้ 5 ข้อ</b> ย้ายไปอยู่ในหน้าบทเรียนแล้ว ${p.quizCorrect == null ? 'ยังไม่ได้ทำ' : `ล่าสุดถูก ${p.quizCorrect}/${C.quiz_total}`} · ต้องผ่านจึงจะถึง Investing Ready<br><button class="btn btn-lapis btn-sm" style="margin-top:8px" data-go="learn">ไปหน้าบทเรียน →</button></section>` : ''}
      ${p.horizon === 'lt1' ? '<div class="callout gold small">💡 เป้าหมายของคุณต้องใช้เงินภายใน 1 ปี แนะนำให้ "ออม" ในที่ปลอดภัยแทนการลงทุน</div>' : ''}
      <div class="grid2" style="margin-top:12px">
        <button class="btn btn-ghost" data-go="health">ดูรายละเอียด</button>
        <button class="btn btn-gold" data-ask="อยากเริ่มลงทุน ต้องทำอะไรก่อน">รับแผนจาก AI</button>
      </div>`;
  }

  /* =================== LEARN: บทเรียน + ควิซความรู้ 5 ข้อ =================== */
  function learn() {
    const p = P(), qa = p.quizAnswers || {}, quiz = D.lessonQuiz;
    const done = E.quizScore(qa, quiz);
    return `${hero({ eyebrow: 'บทเรียน · LEARN', title: 'พื้นฐานก่อนลงทุน', sub: 'อ่านศัพท์สำคัญ แล้วทำควิซ 5 ข้อ (ผ่าน ' + C.quiz_pass + '/' + C.quiz_total + ' = เกณฑ์ความรู้)', back: 'home' })}
      <section class="card"><h2><span class="glyph">𓏛</span>ศัพท์ที่ควรรู้</h2>
        <div class="chips">${['risk', 'diversify', 'nav', 'equity', 'bond', 'inflation', 'fee', 'dca', 'emergency', 'dti', 'factsheet', 'suitability'].map((k) => `<button class="jargon-chip" data-jargon="${k}">${D.jargon[k].word}</button>`).join('')}</div></section>
      <h2 class="sec-title"><span class="glyph">𓂀</span>ควิซความรู้ ${done == null ? '' : `· ถูก ${done}/${C.quiz_total} ${done >= C.quiz_pass ? '<span class="pill ready">ผ่าน</span>' : '<span class="pill building">ยังไม่ผ่าน</span>'}`}</h2>
      ${quiz.map((q, i) => { const a = qa[q.key]; return `<section class="card"><div class="q-sec">ข้อ ${i + 1}</div><div class="q-title" style="font-size:16px">${q.q}</div>
        ${q.options.map(([k, l]) => `<button class="opt ${a == null ? '' : k === q.answer ? 'ok' : k === a ? 'bad' : ''}" data-lq="${q.key}" data-la="${k}" ${a != null ? 'disabled' : ''}><span class="rd"></span>${l}</button>`).join('')}
        ${a != null ? `<div class="callout ${a === q.answer ? 'green' : 'lapis'} small">${a === q.answer ? '✓ ถูกต้อง' : '✕ ยังไม่ถูก'} · ${q.explain} <button class="link" data-jargon="${q.jargon}">📖 Jargon Buster</button></div>` : ''}</section>`; }).join('')}
      ${Object.keys(qa).length ? '<button class="btn btn-ghost btn-block" data-act="quiz-reset">ทำควิซใหม่</button>' : ''}
      <p class="tiny" style="text-align:center;margin-top:10px">คำอธิบายสรุปจาก Jargon Buster ของแอป · ดูแหล่งอ้างอิงในแต่ละคำ</p>`;
  }

  /* =================== AI COACH =================== */
  const openWhy = new Set();
  function coach() {
    if (!S.chat.length) {
      S.chat.push({ role: 'ai', typing: true });
      AI.ask('อยากเริ่มลงทุน ต้องทำอะไรก่อน', P(), audit).then((ans) => { S.chat[0] = { role: 'ai', ans, intro: true }; save(); if (route === 'coach') keepScroll(); });
    }
    const quick = S.ai.url
      ? ['แนวรับ PTT', 'หุ้น PTT ทำธุรกิจอะไร ไตรมาสล่าสุดเป็นยังไง', 'ดอกเบี้ยขึ้นส่งผลกับหุ้นยังไง', 'P/E คืออะไร', 'DCA คืออะไร', 'ทำไมคะแนนผมได้เท่านี้', 'หุ้นตัวไหนดี']
      : ['ทำไมคะแนนผมได้เท่านี้', 'เงินสำรองควรมีเท่าไร', 'P/E คืออะไร', 'EPS คืออะไร', 'ช่วยจัดสัดส่วนพอร์ตให้หน่อย', 'หุ้นตัวไหนดี'];
    const mode = S.ai.url ? '🤖 ออนไลน์ · AI การเงิน + ข้อมูลตลาดล่าสุด' : 'ออฟไลน์ · Rule Engine + คลังความรู้';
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
    if (c.typing) return `<div class="msg ai"><span class="ava-s">${pharaoh(26)}</span><div class="bubble typing"><span></span><span></span><span></span></div></div>`;
    const a = c.ans, open = openWhy.has(i);
    const r = a.reasoning;
    return `<div class="msg ai fade-in"><span class="ava-s">${pharaoh(26)}</span><div class="bubble">
      ${a.online ? `<div class="online-tag">${{ ai: '🤖 AI ฟาโรห์ · ตอบจากฐานความรู้ CashFaroh พร้อมแหล่งที่มา', 'kb-miss': '📚 ยังไม่มีข้อมูลนี้ในฐานความรู้', sr: '📐 คำนวณจากกราฟราคาจริง (Math Rule Engine)' }[a.online.provider] || '📰 ข่าวล่าสุด · ข่าว ไม่ใช่คำแนะนำ'}</div>` : ''}
      ${a.blocks.map((bk) => `<div class="blk"><h4>${bk.h}</h4><div>${bk.body}</div></div>`).join('')}
      ${a.chart ? chartBox(a.chart, !!a.chartSR, a.chartRange || '') : ''}
      ${a.plan ? `<div class="plan"><div class="plan-title">𓉴 แผนเฉพาะคุณ (Adaptive Plan)</div>${a.plan.map((s, k) => `<div class="plan-step"><span class="n">${k + 1}</span><div><b>${esc(s.title)}</b><div class="d">${esc(s.detail)}</div><div class="w">เหตุผล: ${esc(s.why)}</div></div></div>`).join('')}</div>` : ''}
      ${a.link ? `<button class="btn btn-green btn-sm" style="margin-top:10px" data-go="${a.link.route}">${a.link.label}</button>` : ''}
      ${a.escalate ? '<button class="btn btn-ghost btn-sm" style="margin-top:10px" data-act="handoff">👤 ขอคุยกับเจ้าหน้าที่</button>' : ''}
      <div><button class="why-btn" data-why="${i}" aria-expanded="${open}">${I.eye} ${open ? 'ซ่อนเหตุผลของ AI' : 'ดูเหตุผลของ AI'}</button></div>
      ${open ? `<div class="why fade-in">
        <div><b>สมมติฐาน</b><ul>${r.assumptions.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div><b>หลักการ</b><ul>${r.principles.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div><b>ที่มา</b><ul>${r.sources.map((x) => `<li>${x}</li>`).join('')}</ul></div>
        <div class="risk"><b>คำเตือนความเสี่ยง</b>${r.risk}</div></div>` : ''}
      ${a.followups?.length ? `<div class="followups">${a.followups.map((f) => `<button data-ask="${f}">${f}</button>`).join('')}</div>` : ''}
    </div></div>`;
  }
  /** Audit log: เก็บไม่เกิน 90 วัน (PDPA: จำกัดระยะเวลาเก็บ) และไม่เกิน 200 รายการ */
  const AUDIT_DAYS = 90;
  function pruneAudit() { const cut = Date.now() - AUDIT_DAYS * 864e5; S.audit = (S.audit || []).filter((a) => a.t >= cut).slice(0, 200); }
  function audit(entry) { S.audit.unshift(entry); pruneAudit(); }
  const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); };
  function chatHistory() {
    return S.chat.filter((c) => !c.typing).slice(-6).map((c) => ({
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
    let ans;
    try { ans = await AI.ask(q, P(), audit, S.ai, history); }
    catch (e) { ans = { blocks: [{ h: 'เกิดข้อผิดพลาด', body: esc(String(e.message || e)) }], reasoning: { assumptions: [], principles: [], sources: [], risk: '' } }; }
    if (Date.now() - t0 < 500) await new Promise((r) => setTimeout(r, 500));
    // ข้อมูลราคาย้อนหลังใช้วาดเส้นแนวรับบนกราฟ · เก็บในหน่วยความจำ ไม่บันทึกลงเครื่อง (ไฟล์จะใหญ่)
    if (ans.ohlc) { techCache[ans.chart] = { ohlc: ans.ohlc, at: Date.now() }; delete ans.ohlc; }
    S.chat[idx] = { role: 'ai', ans };
    S.chat = S.chat.slice(-30); busy = false; save();
    if (route === 'coach') { render(); scrollChat(true); }
  }

  /* ---------------- กราฟหุ้น ---------------- */
  const chartCache = {}, chartRange = {};
  const RANGE_LABEL = [['1d', 'วันนี้'], ['5d', '5 วัน'], ['1mo', '1 ด.'], ['6mo', '6 ด.'], ['1y', '1 ปี'], ['5y', '5 ปี']];
  function chartBox(symbol, withSR = false, defRange = '') {
    const range = chartRange[symbol] || defRange || (withSR ? '1d' : '1y');
    return `<div class="stock-chart" data-symbol="${esc(symbol)}" data-range="${range}" data-sr="${withSR ? '1' : ''}">
      <div class="sc-head"><b>📈 ${esc(symbol)}</b><span class="sc-meta tiny">กำลังโหลด…</span></div>
      <div class="sc-body"><div class="sc-skel"></div></div>
      <div class="seg sc-ranges" style="grid-template-columns:repeat(6,1fr)">${RANGE_LABEL.map(([r, l]) => `<button class="${r === range ? 'on' : ''}" data-crange="${r}" data-csym="${esc(symbol)}">${l}</button>`).join('')}</div>
    </div>`;
  }
  function drawChart(el, d) {
    const pts = d.points;
    if (!pts || pts.length < 2) { el.querySelector('.sc-body').innerHTML = '<p class="tiny">ยังไม่มีข้อมูลราคาในช่วงนี้ (ตลาดอาจยังไม่เปิด)</p>'; el.querySelector('.sc-meta') && (el.querySelector('.sc-meta').textContent = ''); return; }
    const intraday = d.range === '1d' || d.range === '5d';
    const W = 320, H = 160, vals = pts.map((p) => p[1]);
    let min = Math.min(...vals), max = Math.max(...vals);
    // เส้นแนวรับ/แนวต้านที่ใกล้ที่สุด + ราคาปิดเมื่อวาน (ถ้าอยู่ไม่ไกลจากกราฟ)
    const lines = [];
    const sym = el.dataset.symbol, tc = techCache[sym];
    if (el.dataset.sr && tc && tc.ohlc) {
      const L = E.technicalLevels(tc.ohlc, (live.quotes[sym] || {}).price || d.price || vals[vals.length - 1]);
      if (L) {
        L.supports.forEach((s, i) => lines.push({ v: s.price, c: ['#12A374', '#0E8A60', '#0A6B4A'][i], t: `แนวรับ ${i + 1}${i === L.supports.length - 1 && i >= 2 ? ' (ลึกสุด)' : ''}` }));
        if (L.resistances[0]) lines.push({ v: L.resistances[0].price, c: '#D9452F', t: 'แนวต้าน 1' });
      }
    }
    if (d.range === '1d' && d.prevClose) lines.push({ v: d.prevClose, c: '#A88A68', t: 'ปิดเมื่อวาน' });
    const span0 = max - min || max * 0.02;
    lines.forEach((l) => { if (l.v >= min - span0 * 1.2 && l.v <= max + span0 * 1.2) { min = Math.min(min, l.v); max = Math.max(max, l.v); l.show = true; } });
    const span = max - min || 1;
    const Y = (v) => 10 + (1 - (v - min) / span) * (H - 32);
    const xy = pts.map((p, i) => [(i / (pts.length - 1)) * (W - 8) + 4, Y(p[1])]);
    const line = xy.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
    const base = d.range === '1d' && d.prevClose ? d.prevClose : vals[0];
    const last = vals[vals.length - 1], chg = ((last - base) / base) * 100;
    const up = chg >= 0, col = up ? '#12A374' : '#D9452F';
    const dfmt = (t) => intraday
      ? new Date(t * 1000).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', ...(d.range === '5d' ? { day: 'numeric', month: 'short' } : {}) })
      : new Date(t * 1000).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
    const gid = 'cg' + Math.random().toString(36).slice(2, 7);
    el.querySelector('.sc-head').innerHTML = `<div><b>📈 ${esc(d.symbol)}</b><div class="tiny">${esc(d.name)} · ${esc(d.exchange)}</div></div>
      <div style="text-align:right"><b class="num" style="font-size:18px">${fmtN(d.price)}</b> <span class="tiny">${esc(d.currency)}</span>
      <div class="${up ? 'pos' : 'neg'} small">${up ? '▲' : '▼'} ${Math.abs(chg).toFixed(2)}% <span class="tiny">${d.range === '1d' ? 'จากปิดเมื่อวาน' : 'ในช่วงนี้'}</span></div></div>`;
    el.querySelector('.sc-body').innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="กราฟราคา ${esc(d.symbol)}">
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".3"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
      ${[0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="${W}" y1="${10 + f * (H - 32)}" y2="${10 + f * (H - 32)}" stroke="#F0DDB8" stroke-dasharray="3 4"/>`).join('')}
      ${lines.filter((l) => l.show).map((l) => `<line x1="0" x2="${W}" y1="${Y(l.v).toFixed(1)}" y2="${Y(l.v).toFixed(1)}" stroke="${l.c}" stroke-width="1.2" stroke-dasharray="6 4"/><text x="4" y="${(Y(l.v) - 3).toFixed(1)}" font-size="9" font-weight="600" fill="${l.c}">${l.t} ${fmtN(l.v)}</text>`).join('')}
      <polygon points="4,${H - 22} ${line} ${W - 4},${H - 22}" fill="url(#${gid})"/>
      <polyline points="${line}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="${xy[xy.length - 1][0]}" cy="${xy[xy.length - 1][1]}" r="3.5" fill="${col}" class="${intraday ? 'pulse' : ''}"/>
      <text x="${W - 4}" y="${H - 8}" text-anchor="end" font-size="9" fill="#A88A68">${dfmt(pts[pts.length - 1][0])}</text><text x="4" y="${H - 8}" font-size="9" fill="#A88A68">${dfmt(pts[0][0])}</text>
    </svg><p class="tiny" style="margin:4px 0 0">สูงสุด ${fmtN(Math.max(...vals))} · ต่ำสุด ${fmtN(Math.min(...vals))} · ${esc(d.source)} · ราคาในอดีตไม่ได้บอกอนาคต</p>`;
  }
  function hydrateCharts() {
    document.querySelectorAll('.stock-chart').forEach((el) => {
      const sym = el.dataset.symbol, range = el.dataset.range, key = sym + '|' + range;
      if (!S.ai.url) { el.querySelector('.sc-body').innerHTML = '<p class="tiny">ต้องเชื่อมเซิร์ฟเวอร์ก่อนจึงจะดูกราฟได้ (⚙️ ตั้งค่า)</p>'; el.querySelector('.sc-meta') && (el.querySelector('.sc-meta').textContent = ''); return; }
      if (el.dataset.sr && !techCache[sym]) loadTech(sym);
      const c = chartCache[key];
      if (c && c.data) drawChart(el, c.data);
      else if (c && c.error) { el.querySelector('.sc-body').innerHTML = `<p class="tiny neg">${esc(c.error)}</p>`; }
      const stale = c && c.data && range === '1d' && Date.now() - c.at > C.live_refresh_seconds * 1000;
      if ((c && (c.loading || c.error)) || (c && c.data && !stale)) return;
      chartCache[key] = { ...(c || {}), loading: true };
      AI.chart(S.ai, sym, range)
        .then((data) => { chartCache[key] = { data, at: Date.now() }; })
        .catch((e) => { chartCache[key] = c && c.data ? { ...c, loading: false } : { error: String(e.message || e) }; })
        .finally(() => hydrateCharts());
    });
  }
  function scrollChat(toLastAi) {
    const sc = document.querySelector('.screen'); if (!sc) return;
    if (toLastAi) { const ms = sc.querySelectorAll('.msg'); const last = ms[ms.length - 1]; if (last) { sc.scrollTop = last.offsetTop - 120; return; } }
    sc.scrollTop = sc.scrollHeight;
  }

  /* ---------------- ข้อมูลตลาดแบบสด (อัปเดตอัตโนมัติ) ---------------- */
  const live = { quotes: {}, at: 0, err: '', timer: null, loading: false };
  const techCache = {}, newsCache = {};
  const fx = { thb: 1000 };
  const fmtN = (v, dgt = 2) => (v == null || isNaN(v) ? '–' : (+v).toLocaleString('en-US', { minimumFractionDigits: dgt, maximumFractionDigits: dgt }));
  const timeTH = (t) => new Date(t * 1000).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const countdown = (d) => { const m = Math.max(0, Math.round((d - Date.now()) / 60000)); return m >= 60 ? `อีก ${Math.floor(m / 60)} ชม. ${m % 60} นาที` : `อีก ${m} นาที`; };
  const SKEL = (h = 60) => `<div class="sc-skel" style="height:${h}px"></div>`;
  const NEED_SERVER = (what) => `<p class="tiny">ต้องเชื่อมเซิร์ฟเวอร์ก่อนจึงจะดู${what}ได้ <button class="link" data-go="settings">⚙️ ตั้งค่า</button></p>`;
  const liveSymbols = () => [C.markets.SET.index, C.markets.US.index, 'THB=X', ...(S.discover.symbol ? [S.discover.symbol] : [])];
  const marketOf = (sym) => (/\.BK$/.test(sym) ? 'SET' : 'US');

  /** แจ้งเตือน: เก็บในแอป + แสดง Notification ของระบบ (ถ้าอนุญาต) */
  function addAlert(id, text) {
    if (S.alerts.some((a) => a.id === id) || S.alertsDismissed.includes(id)) return;
    S.alerts.unshift({ id, text, t: Date.now() }); S.alerts = S.alerts.slice(0, 10); save();
    try { if (S.notify && 'Notification' in window && Notification.permission === 'granted') new Notification('CashFaroh · ตลาดหุ้น', { body: text, icon: 'icons/icon-192.png' }); } catch { /* บางเบราว์เซอร์ไม่รองรับ */ }
  }
  /** ตรวจการเปลี่ยนเวลาเปิด-ปิดตลาด: (1) ข้อมูลจริงจากตลาดต่างจากตารางปกติ (2) เวลาไทยเปลี่ยนจากที่เคยเห็น เช่น สหรัฐฯ ปรับ Daylight Saving */
  function checkScheduleChanges() {
    for (const key of ['SET', 'US']) {
      const mk = C.markets[key], q = live.quotes[mk.index];
      const st = E.marketStatus(key, new Date(), q && q.regular);
      if (st.change) addAlert(`chg-${key}-${st.liveDay}-${st.change.actual}`, `⚠️ ${mk.name}: เวลาซื้อขายวัน${st.liveDay} คือ ${st.change.actual} น. (ปกติ ${st.change.expected} น.) ตามข้อมูลล่าสุดจากตลาด`);
      const seen = S.marketSeen[key];
      if (seen && seen !== st.regularTH) addAlert(`th-${key}-${st.regularTH}`, `🕒 ${mk.name}: เวลาเปิด-ปิดตามเวลาไทยเปลี่ยนจาก ${seen} เป็น ${st.regularTH} น.${key === 'US' ? ' (สหรัฐฯ ปรับเวลา Daylight Saving)' : ''}`);
      if (seen !== st.regularTH) { S.marketSeen[key] = st.regularTH; save(); }
    }
  }
  function alertsHTML() {
    const list = S.alerts.filter((a) => !S.alertsDismissed.includes(a.id));
    const canNotify = 'Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied';
    return list.map((a) => `<div class="callout red small alert-row"><span>${esc(a.text)}<br><span class="tiny">${new Date(a.t).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></span><button class="icon-x" data-act="alert-x" data-id="${esc(a.id)}" aria-label="ปิดการแจ้งเตือน">✕</button></div>`).join('')
      + (canNotify && !S.notify ? '<button class="btn btn-ghost btn-sm btn-block" data-act="notify" style="margin-bottom:12px">🔔 เปิดการแจ้งเตือนเมื่อเวลาตลาดเปลี่ยน</button>' : '');
  }

  function marketRow(key) {
    const mk = C.markets[key], q = live.quotes[mk.index];
    const st = E.marketStatus(key, new Date(), q && q.regular);
    const cls = st.state === 'open' ? 'ready' : st.state === 'closed' ? 'closed' : 'building';
    const now = new Date();
    const nextOpen = (!st.weekend && (st.sessions.find((s) => s.type === 'open' && s.start > now) || {}).start) || st.next;
    const when = st.state === 'open'
      ? `${key === 'SET' && E.thTime(st.until) === '12:30' ? 'พักกลางวัน' : 'ปิดตลาด'} ${E.thTime(st.until)} น. (${countdown(st.until)})`
      : nextOpen ? `เปิดซื้อขาย${E.thDay(nextOpen) === E.thDay(now) ? 'วันนี้' : ' ' + E.thDay(nextOpen)} ${E.thTime(nextOpen)} น. (${countdown(nextOpen)})` : '';
    const chg = q && q.prevClose ? q.price - q.prevClose : null;
    return `<div class="mkt-row">
      <div class="row between"><b class="small">${key === 'SET' ? '🇹🇭' : '🇺🇸'} ${mk.name}</b><span class="pill ${cls}">● ${st.label}</span></div>
      <div class="tiny">${when}</div>
      <div class="tiny">เวลาซื้อขาย (เวลาไทย): <b>${st.regularTH} น.</b>${key === 'US' ? ` · นิวยอร์กตอนนี้ UTC${st.utcOffset / 60}` : ' · จันทร์–ศุกร์'}</div>
      ${st.change ? `<div class="callout red small" style="margin-top:6px">⚠️ เวลาซื้อขายวัน${st.liveDay}: <b>${st.change.actual} น.</b> ต่างจากปกติ (${st.change.expected} น.)</div>` : ''}
      ${q ? `<div class="row between small" style="margin-top:6px"><span>${key === 'SET' ? 'ดัชนี SET' : 'ดัชนี S&P 500'}</span><span><b class="num">${fmtN(q.price)}</b> <span class="${chg >= 0 ? 'pos' : 'neg'}">${chg >= 0 ? '▲' : '▼'} ${fmtN(Math.abs(chg))} (${((chg / q.prevClose) * 100).toFixed(2)}%)</span></span></div>` : ''}
      ${key === 'SET' ? `<details class="tiny sess"><summary>ดูช่วงเวลาซื้อขายทั้งหมด</summary>${st.sessions.map((s) => `<div class="row between"><span>${s.label}</span><b>${s.th} น.</b></div>`).join('')}<div class="muted" style="margin-top:4px">วันหยุดนักขัตฤกษ์ตลาดปิด · ตรวจปฏิทินวันหยุดที่ set.or.th</div></details>` : ''}
    </div>`;
  }
  function marketInner() {
    return `<div class="row between"><h2 style="margin:0">🕰️ ตลาดหุ้นตอนนี้</h2><span class="tiny">${new Date().toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' })} น. (ไทย)</span></div>
      ${marketRow('SET')}${marketRow('US')}
      <div class="tiny" style="margin-top:6px">${S.ai.url ? (live.err ? `<span class="neg">อัปเดตไม่สำเร็จ: ${esc(live.err)}</span>` : live.at ? `ดัชนีอัปเดต ${timeTH(live.at)} · อัปเดตอัตโนมัติทุก ${C.live_refresh_seconds} วินาที` : 'กำลังโหลดข้อมูลสด…') : 'เวลาคำนวณในเครื่อง · เชื่อมเซิร์ฟเวอร์เพื่อดูดัชนีและตรวจเวลาที่ตลาดประกาศจริง'}</div>`;
  }
  function fxInner() {
    if (!S.ai.url) return NEED_SERVER('อัตราแลกเปลี่ยนสด');
    const q = live.quotes['THB=X'];
    if (!q) return SKEL(90);
    const rate = q.price, chg = q.price - q.prevClose;
    return `<div class="row between"><div><div class="tiny">1 ดอลลาร์สหรัฐ (USD) =</div><b class="num" style="font-size:26px">${fmtN(rate, 3)}</b> <span class="small">บาท</span></div>
        <div style="text-align:right"><div class="tiny">1 บาท =</div><b class="num">${(1 / rate).toFixed(5)}</b> <span class="tiny">USD</span>
        <div class="${chg <= 0 ? 'pos' : 'neg'} tiny">${chg <= 0 ? 'บาทแข็งค่า' : 'บาทอ่อนค่า'} ${fmtN(Math.abs(chg), 3)} จากวันก่อน</div></div></div>
      <div class="grid2" style="margin-top:10px">
        <label class="tiny">บาท (THB)<input class="input" id="fx-thb" inputmode="decimal" value="${fx.thb}"></label>
        <label class="tiny">ดอลลาร์ (USD)<input class="input" id="fx-usd" inputmode="decimal" value="${(fx.thb / rate).toFixed(2)}"></label></div>
      <div class="tiny" style="margin-top:6px"><i class="live-dot on"></i>อัตรา ณ ${timeTH(q.time)} · อัปเดตอัตโนมัติ · อัตรากลางตลาด (Yahoo Finance) ธนาคารจริงมีส่วนต่างซื้อ-ขาย</div>`;
  }
  function quoteInner(sym) {
    if (!S.ai.url) return NEED_SERVER('ราคาหุ้นสด');
    const q = live.quotes[sym];
    if (!q) return live.err ? `<p class="tiny neg">${esc(live.err)}</p>` : SKEL(80);
    const chg = q.price - q.prevClose, pc = (chg / q.prevClose) * 100;
    const st = E.marketStatus(marketOf(sym), new Date(), (live.quotes[C.markets[marketOf(sym)].index] || {}).regular);
    const open = st.state === 'open';
    return `<div class="row between"><div><b style="font-size:18px">${esc(sym.replace(/\.BK$/, ''))}</b><div class="tiny">${esc(q.name)} · ${esc(q.exchange)}</div></div>
        <div style="text-align:right"><b class="num" style="font-size:28px">${fmtN(q.price)}</b> <span class="tiny">${esc(q.currency)}</span>
        <div class="${chg >= 0 ? 'pos' : 'neg'} small">${chg >= 0 ? '▲' : '▼'} ${fmtN(Math.abs(chg))} (${pc >= 0 ? '+' : ''}${pc.toFixed(2)}%)</div></div></div>
      <div class="grid3 tiny" style="margin-top:8px"><div>สูงสุดวันนี้<b class="num">${fmtN(q.dayHigh)}</b></div><div>ต่ำสุดวันนี้<b class="num">${fmtN(q.dayLow)}</b></div><div>ปิดวันก่อน<b class="num">${fmtN(q.prevClose)}</b></div></div>
      <div class="tiny" style="margin-top:6px"><i class="live-dot ${open ? 'on' : ''}"></i>${open ? `ตลาดเปิด · อัปเดตอัตโนมัติทุก ${C.live_refresh_seconds} วินาที` : `ตลาด${st.label} · แสดงราคาล่าสุด`} · ราคา ณ ${timeTH(q.time)}<br>แหล่งข้อมูลฟรี (Yahoo Finance) ราคาหุ้นอาจล่าช้าได้ถึงประมาณ 15 นาที</div>`;
  }
  function srInner(sym) {
    if (!S.ai.url) return '';
    const t = techCache[sym];
    if (!t || t.loading) return `<p class="tiny">กำลังคำนวณแนวรับ-แนวต้าน…</p>${SKEL(120)}`;
    if (t.error) return `<p class="tiny neg">คำนวณแนวรับ-แนวต้านไม่ได้: ${esc(t.error)}</p>`;
    const q = live.quotes[sym];
    const price = (q && q.price) || t.ohlc[t.ohlc.length - 1][4];
    const L = E.technicalLevels(t.ohlc, price);
    if (!L) return '<p class="tiny">ข้อมูลย้อนหลังไม่พอสำหรับคำนวณ</p>';
    const row = (lv, kind, i) => `<div class="lv lv-${kind}"><div><b>${kind === 'r' ? 'แนวต้าน' : 'แนวรับ'} ${i + 1}</b> <span class="stars" title="ยิ่งหลายดาว ยิ่งมีหลายวิธีคำนวณชี้มาที่ราคานี้">${'★'.repeat(Math.min(3, lv.strength))}</span><div class="tiny">${esc(lv.src)}</div></div><div style="text-align:right"><b class="num">${fmtN(lv.price)}</b><div class="tiny">${lv.distPct >= 0 ? '+' : ''}${lv.distPct.toFixed(1)}%</div></div></div>`;
    return `<div class="row between"><h5 style="margin:0">📐 แนวรับ–แนวต้าน (คำนวณอัตโนมัติ)</h5><span class="tiny">อัปเดตตามราคาล่าสุด</span></div>
      <div class="ladder">
        ${L.resistances.slice().reverse().map((lv, i, a) => row(lv, 'r', a.length - 1 - i)).join('') || '<div class="tiny muted">ไม่มีแนวต้านใกล้ราคาปัจจุบัน (ใกล้จุดสูงสุดรอบปี)</div>'}
        <div class="lv lv-now"><b>ราคาล่าสุด</b><b class="num">${fmtN(price)}</b></div>
        ${L.supports.map((lv, i) => row(lv, 's', i)).join('') || '<div class="tiny muted">ไม่มีแนวรับใกล้ราคาปัจจุบัน (ใกล้จุดต่ำสุดรอบปี)</div>'}
      </div>
      <div class="grid3 tiny" style="margin-top:8px"><div>MA50<b class="num">${fmtN(L.ma50)}</b></div><div>MA200<b class="num">${fmtN(L.ma200)}</b></div><div>กรอบ 52 สัปดาห์<b class="num">${fmtN(L.lo52)}–${fmtN(L.hi52)}</b></div></div>
      <details class="tiny sess"><summary>คำนวณยังไง?</summary>
        <p><b>แนวรับ</b> = ระดับราคาที่เคยมีแรงซื้อเข้ามาพยุงไม่ให้ราคาลงต่อ · <b>แนวต้าน</b> = ระดับที่เคยมีแรงขายกดไม่ให้ราคาขึ้นต่อ</p>
        <p>แอปใช้ 4 วิธีมาตรฐาน: Pivot Point จากราคาสูง-ต่ำ-ปิดของวันทำการล่าสุด (P = (สูง+ต่ำ+ปิด)/3), จุดกลับตัวในรอบ 120 วัน, เส้นค่าเฉลี่ย 50/200 วัน และกรอบสูงสุด-ต่ำสุด 52 สัปดาห์ · ระดับที่หลายวิธีชี้ตรงกันจะได้ดาวมากขึ้น</p>
        <p>คำนวณโดย Math Rule Engine ในแอป (ไม่ใช่ AI) จากราคาปิดถึง ${new Date(L.asOf * 1000).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })}</p></details>
      <div class="chips" style="margin-top:6px">${['sr', 'pivot', 'ma'].map((k) => `<button class="jargon-chip" data-jargon="${k}">📖 ${D.jargon[k].word}</button>`).join('')}</div>
      <p class="tiny warn">⚠️ แนวรับ-แนวต้านเป็นข้อมูลทางเทคนิคเพื่อการเรียนรู้ ราคาอาจทะลุผ่านได้เสมอ <b>ไม่ใช่สัญญาณหรือคำแนะนำให้ซื้อขาย</b></p>`;
  }
  function loadTech(sym) {
    if (!S.ai.url || (techCache[sym] && (techCache[sym].ohlc || techCache[sym].loading) && Date.now() - (techCache[sym].at || Date.now()) < 30 * 60000)) return;
    techCache[sym] = { loading: true };
    AI.api(S.ai, `/api/chart?symbol=${encodeURIComponent(sym)}&range=1y`)
      .then((d) => { techCache[sym] = { ohlc: d.ohlc, at: Date.now() }; })
      .catch((e) => { techCache[sym] = { error: String(e.message || e), at: Date.now() }; })
      .finally(() => { paintLive(); delete chartCache[sym + '|' + (chartRange[sym] || '1d')]; hydrateCharts(); });
  }

  /* ---------------- รวมข่าวหุ้น ---------------- */
  const newsDate = (t) => new Date(t * 1000).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', weekday: 'short', day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  function newsListHTML(q) {
    if (!S.ai.url) return NEED_SERVER('ข่าว') + `<a class="btn btn-ghost btn-sm g-btn" href="https://news.google.com/search?q=${encodeURIComponent(q)}&hl=th&gl=TH&ceid=TH:th" target="_blank" rel="noopener noreferrer">📰 เปิดใน Google News</a>`;
    const c = newsCache[q];
    if (!c || c.loading) return SKEL(120);
    if (c.error) return `<p class="tiny neg">โหลดข่าวไม่สำเร็จ: ${esc(c.error)}</p>`;
    if (!c.items.length) return `<p class="tiny">ไม่พบข่าวสำหรับ "${esc(q)}" ลองคำค้นที่สั้นลง เช่น ชื่อย่อหุ้น หรือเปิดใน Google News</p><a class="btn btn-ghost btn-sm g-btn" href="https://news.google.com/search?q=${encodeURIComponent(q)}&hl=th&gl=TH&ceid=TH:th" target="_blank" rel="noopener noreferrer">📰 เปิดใน Google News</a>`;
    return `<p class="tiny" style="margin:0 0 6px"><span class="pill">📰 ข่าว ไม่ใช่คำแนะนำ</span></p><ul class="news">${c.items.map((n) => `<li><a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><div class="tiny">📰 ${esc(n.source || 'ไม่ระบุแหล่ง')} · 🗓️ ${n.date ? newsDate(n.date) : 'ไม่ทราบวันที่'}</div></li>`).join('')}</ul>
      <p class="tiny">รวมข่าวจาก ${esc(c.via || 'Google News')} เรียงจากใหม่ไปเก่า · อัปเดต ${new Date(c.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.${c.hidden ? ` · 🛡️ ซ่อน ${c.hidden} ข่าวที่เป็นคำแนะนำซื้อขาย/ราคาเป้าหมาย` : ''} · ข่าวเป็นข้อมูลจากสื่อภายนอก ไม่ใช่คำแนะนำของ CashFaroh</p>`;
  }
  function paintNews() {
    document.querySelectorAll('[data-news]').forEach((el) => {
      const q = el.dataset.news, c = newsCache[q];
      if (S.ai.url && (!c || (!c.loading && Date.now() - c.at > 5 * 60000))) {
        newsCache[q] = { ...(c || {}), loading: !c || !c.items, at: c ? c.at : 0, items: c ? c.items : null };
        AI.api(S.ai, '/api/news?q=' + encodeURIComponent(q))
          .then((r) => ({ items: r.items, hidden: r.hiddenReco, via: r.source }))
          // เซิร์ฟเวอร์รุ่นเก่าไม่มี /api/news → ใช้ข่าวจาก /api/search แทน
          .catch(() => AI.api(S.ai, '/api/search?q=' + encodeURIComponent(q)).then((r) => ({ items: (r.news || []).map((n) => ({ ...n, date: typeof n.date === 'string' ? Math.floor(Date.parse(n.date) / 1000) || null : n.date })), hidden: r.hiddenReco || 0 })))
          .then((r) => { newsCache[q] = { ...r, at: Date.now() }; })
          .catch((e) => { newsCache[q] = { error: friendlyErr(e), at: Date.now() }; })
          .finally(() => paintNews());
      }
      el.innerHTML = newsListHTML(q);
    });
  }

  /** แปลข้อความ error ให้คนทั่วไปเข้าใจ */
  function friendlyErr(e) {
    const m = String((e && e.message) || e);
    if (/not found|404/i.test(m)) return 'เซิร์ฟเวอร์ยังเป็นโค้ดรุ่นเก่า ให้วางโค้ดใหม่จาก server/worker.js ใน Cloudflare แล้วกด Deploy';
    if (/token/i.test(m)) return m + ' (ตรวจรหัสแอปในหน้า ⚙️)';
    if (/failed to fetch|network/i.test(m)) return 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตหรือลิงก์เซิร์ฟเวอร์ในหน้า ⚙️';
    return m;
  }
  /** ตรวจรุ่นของเซิร์ฟเวอร์ครั้งเดียวต่อการเปิดแอป · รุ่นเก่าไม่มีราคาสด/ข่าว/AI */
  const server = { checked: '', old: false, ai: true };
  function checkServer() {
    if (!S.ai.url || server.checked === S.ai.url) return;
    server.checked = S.ai.url;
    AI.health(S.ai).then((h) => { server.old = !h.version; server.ai = !!h.ai; }).catch(() => {}).finally(() => {
      const el = document.getElementById('server-note'); if (el) el.innerHTML = serverNote();
    });
  }
  const serverNote = () => (S.ai.url && server.old
    ? '<div class="callout red small" style="margin-bottom:12px">⚠️ <b>เซิร์ฟเวอร์ยังเป็นโค้ดรุ่นเก่า</b> ราคาหุ้นสด ค่าเงิน กราฟวันนี้ และ AI ตอบทุกเรื่องจะยังใช้ไม่ได้<br>วิธีแก้: Cloudflare → Worker → Edit code → วางโค้ดใหม่จาก <b>server/worker.js</b> → Deploy</div>'
    : '');

  /** วาดเฉพาะส่วนที่เป็นข้อมูลสด (ไม่ render ทั้งหน้า จะได้ไม่รบกวนการพิมพ์) */
  function paintLive() {
    const set = (id, html) => { const el = document.getElementById(id); if (el && !el.contains(document.activeElement)) el.innerHTML = html; };
    set('mkt-card', marketInner());
    set('fx-card', fxInner());
    if (S.discover.symbol) { set('quote-card', quoteInner(S.discover.symbol)); set('sr-card', srInner(S.discover.symbol)); }
    const al = document.getElementById('alerts'); if (al) al.innerHTML = alertsHTML();
  }
  async function refreshLive() {
    checkScheduleChanges();
    if (!S.ai.url || live.loading || document.hidden) { paintLive(); return; }
    live.loading = true;
    try {
      const r = await AI.api(S.ai, '/api/quote?symbols=' + encodeURIComponent(liveSymbols().join(',')));
      r.quotes.forEach((q) => { if (!q.error) live.quotes[q.symbol] = q; });
      live.at = r.fetchedAt; live.err = '';
      checkScheduleChanges();
    } catch (e) { live.err = friendlyErr(e); }
    live.loading = false;
    if (route !== 'discover') return;
    paintLive();
    hydrateCharts();
  }
  function startLive() { if (!live.timer) { refreshLive(); live.timer = setInterval(refreshLive, C.live_refresh_seconds * 1000); } }
  function stopLive() { if (live.timer) { clearInterval(live.timer); live.timer = null; } }

  /* =================== DISCOVER =================== */
  function discover() {
    const p = P(), lvl = p.riskLevel || C.default_risk_level, t = S.discover.type;
    const list = D.funds.filter((f) => t === 'all' || f.type === t);
    const cmp = S.discover.compare;
    const sym = S.discover.symbol, tk = sym ? sym.replace(/\.BK$/, '') : '';
    const newsQ = S.discover.newsQ || 'ตลาดหุ้นไทย SET';
    return `${hero({ eyebrow: '03 · SMART INVESTMENT DISCOVERY', title: 'ตลาดหุ้น & การลงทุน', sub: 'ราคาสด แนวรับ-แนวต้าน ข่าว อัตราแลกเปลี่ยน และกองทุนตามความเสี่ยง' })}
      <section class="card lift egypt" id="mkt-card">${marketInner()}</section>
      ${protectNote(E.status(p))}
      <div id="server-note">${serverNote()}</div>
      <div id="alerts">${alertsHTML()}</div>

      <h2 class="sec-title"><span class="glyph">𓋹</span>อัตราแลกเปลี่ยน บาท ⇄ ดอลลาร์สหรัฐ</h2>
      <section class="card" id="fx-card">${fxInner()}</section>

      <h2 class="sec-title"><span class="glyph">𓁹</span>หุ้นรายตัว: ราคาสด กราฟ แนวรับ-แนวต้าน</h2>
      <section class="card">
        <div class="chips" style="padding:0">${[['th', '🇹🇭 หุ้นไทย (SET)'], ['us', '🌎 หุ้นต่างประเทศ']].map(([k, l]) => `<button type="button" class="chip ${S.discover.market === k ? 'on' : ''}" data-mkt="${k}">${l}</button>`).join('')}</div>
        <form data-form="stock" class="row" style="gap:8px;margin-top:8px">
          <input class="input" name="sym" placeholder="${S.discover.market === 'th' ? 'เช่น PTT, CPALL, AOT' : 'เช่น AAPL, NVDA, MSFT'}" value="${esc(tk)}" autocapitalize="characters" autocomplete="off" style="text-transform:uppercase;font-size:16px" aria-label="ชื่อย่อหุ้น">
          <button class="btn btn-gold" type="submit" style="flex:none">ดูหุ้น</button>
        </form>
        ${sym ? `<div id="quote-card" class="quote">${quoteInner(sym)}</div>
          ${chartBox(sym, true)}
          <div id="sr-card" class="sr">${srInner(sym)}</div>
          <h5 class="sub-h">📰 ข่าวล่าสุดของ ${esc(tk)}</h5>
          <div data-news="${esc(tk)}"></div>
          <div class="grid2" style="margin-top:10px">
            <button class="btn btn-lapis btn-sm" data-ask="หุ้น ${esc(tk)} ทำธุรกิจอะไร ผลประกอบการไตรมาสล่าสุดเป็นอย่างไร อธิบายให้เข้าใจง่าย">${pharaoh(20)} AI อธิบายบริษัท</button>
            <button class="btn btn-ghost btn-sm" data-ask="อธิบายความเคลื่อนไหวของราคาหุ้น ${esc(tk)} ช่วงนี้ มีข่าวหรือปัจจัยอะไรเกี่ยวข้อง">อธิบายความเคลื่อนไหว</button>
          </div>` : `<p class="tiny" style="margin:8px 0 0">พิมพ์ชื่อย่อหุ้น เพื่อดูราคาสด กราฟวันนี้ แนวรับ-แนวต้าน และข่าวล่าสุด</p>
          <div class="chips" style="margin-top:6px">${(S.discover.market === 'th' ? ['PTT', 'CPALL', 'AOT', 'KBANK', 'ADVANC'] : ['AAPL', 'NVDA', 'MSFT', 'TSLA']).map((s) => `<button class="chip" data-quick-sym="${s}">${s}</button>`).join('')}</div>`}
      </section>

      <h2 class="sec-title"><span class="glyph">𓂀</span>รวมข่าวหุ้น</h2>
      <section class="card">
        <form data-form="news" class="row" style="gap:8px">
          <input class="input" name="nq" placeholder="ค้นข่าว เช่น PTT, ดอกเบี้ย, หุ้นธนาคาร" value="${esc(S.discover.newsQ || '')}" autocomplete="off" style="font-size:15px;font-family:var(--font)" aria-label="ค้นข่าวหุ้น">
          <button class="btn btn-gold" type="submit" style="flex:none">ค้นข่าว</button>
        </form>
        <div class="chips" style="margin-top:8px">${['ตลาดหุ้นไทย SET', 'SET50', 'หุ้นสหรัฐ', 'ดอกเบี้ยนโยบาย', 'ค่าเงินบาท', 'ทองคำ'].map((x) => `<button class="chip ${newsQ === x ? 'on' : ''}" data-nq="${x}">${x}</button>`).join('')}</div>
        <h5 class="sub-h">ผลข่าว: ${esc(newsQ)}</h5>
        <div data-news="${esc(newsQ)}"></div>
      </section>

      <h2 class="sec-title"><span class="glyph">𓉴</span>เริ่มเล็ก โตตามฐาน</h2>
      <section class="card">${pyramidGuide(p)}</section>
      <h2 class="sec-title"><span class="glyph">𓉐</span>กองทุนตามระดับความเสี่ยง</h2>
      <section class="card">
        <div class="risk-banner"><span class="lvl">${lvl}</span><div><b>ความเสี่ยงที่คุณรับได้: ระดับ ${lvl}</b><div class="tiny">${p.suitabilityDone ? 'จากแบบประเมิน Suitability' : 'ค่าสาธิต · จะแม่นยำเมื่อทำ Suitability Test'}</div>
        <div class="riskbar" style="margin-top:6px">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<i class="${i <= lvl ? 'f' + i : ''}"></i>`).join('')}</div></div></div>
      </section>
      <h2 class="sec-title"><span class="glyph">𓏛</span>Jargon Buster <span class="tiny">แตะคำที่ไม่เข้าใจ</span></h2>
      <div class="chips">${['sr', 'pivot', 'ma', 'nav', 'fee', 'risk', 'pe', 'eps', 'roe', 'dividend', 'yoy', 'marketcap', 'financials', 'margin', 'volatility', 'etf', 'factsheet', 'dca', 'diversify', 'bond', 'equity', 'suitability'].map((k) => `<button class="jargon-chip" data-jargon="${k}">${D.jargon[k].word}</button>`).join('')}</div>
      <div class="chips" style="margin:10px 0">${D.fundTypes.map(([k, l]) => `<button class="chip ${t === k ? 'on' : ''}" data-ftype="${k}">${l}</button>`).join('')}</div>
      ${cmp.length ? `<div class="callout lapis small row between" style="margin-bottom:12px"><span>เลือกเปรียบเทียบ ${cmp.length}/2 กอง</span><button class="btn btn-lapis btn-sm" data-act="compare" ${cmp.length < 2 ? 'disabled' : ''}>เปรียบเทียบ</button></div>` : ''}
      ${list.map((f) => fundCard(f, p)).join('')}
      <p class="tiny">* กองทุนทั้งหมดเป็นข้อมูลสมมติเพื่อสาธิต ไม่ใช่กองทุนจริง · ผลการดำเนินงานในอดีตมิได้เป็นสิ่งยืนยันผลในอนาคต</p>
      ${E.status(p).key === 'ready'
        ? '<section class="callout green" style="margin-top:10px"><b>คุณถึง Investing Ready แล้ว</b><br><span class="small">ถ้าสนใจ ดูขั้นตอนเปิดบัญชีกับ Trinity Securities ได้ (ตามความสมัครใจ ไม่มีกำหนดเวลา)</span><br><button class="btn btn-green btn-sm" style="margin-top:8px" data-go="ready">ดูขั้นตอนเปิดบัญชี →</button></section>'
        : `<section class="callout gold small" style="margin-top:10px">🔒 ปุ่มเปิดบัญชีจะปรากฏเมื่อคุณถึง <b>Investing Ready</b> · ตอนนี้โฟกัสที่ ${esc(E.plan(p).steps[0] ? E.plan(p).steps[0].title : 'แผนของคุณ')} ก่อน</section>`}`;
  }
  /** พีระมิด ฐาน → กลาง → ยอด: แสดงขั้นที่แนะนำตามตัวเลขของผู้ใช้ (คำนวณใน engine) */
  function pyramidGuide(p) {
    const rec = E.recommendedTier(p), tiers = C.pyramid.tiers, ri = tiers.indexOf(rec);
    return `<p class="small" style="margin:0 0 10px">แนะนำให้ไต่ทีละขั้นจากฐาน ขั้นที่เหมาะกับคุณตอนนี้: <b>${rec.th}</b> · ขั้นที่สูงกว่าดูได้ แต่ต้องกดรับทราบความเสี่ยงก่อน</p>
      <div class="pyr-tiers">${[...tiers].reverse().map((t) => { const i = tiers.indexOf(t), lo = i ? tiers[i - 1].max_risk + 1 : 1;
        return `<div class="pt ${i <= ri ? 'ok' : 'skip'} ${t === rec ? 'now' : ''}" style="width:${60 + (tiers.length - 1 - i) * 20}%"><b>${t.th}</b> · เสี่ยง ${lo}–${t.max_risk}${t === rec ? ' · แนะนำ' : i > ri ? ' · ⚠️ ข้ามขั้น' : ' ✓'}<div class="tiny">${esc(t.desc)}</div></div>`; }).join('')}</div>
      <p class="tiny" style="margin:8px 0 0">🔒 Risk Lock ยังทำงานแยกกัน: กองทุนที่เสี่ยงเกินระดับ ${p.riskLevel || C.default_risk_level} ที่คุณรับได้ถูกล็อกเสมอ</p>`;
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
    </article>`;
  }

  /* =================== SIMULATOR =================== */
  function sim() {
    const p = P(), m = E.metrics(p), s = S.sim;
    const baseSave = Math.max(0, m.leftover);
    const drop = s.incomeDrop ? m.income * s.dropPct / 100 : 0;
    const baseMonthly = Math.max(0, baseSave - drop);
    const ann = s.ret / 100;
    const crash = s.crash ? s.crashPct / 100 : 0;
    const base = E.simulate({ monthly: baseMonthly, annualReturn: ann, years: C.sim.years, crashPct: crash });
    const twin = E.simulate({ monthly: baseMonthly + s.extra, annualReturn: ann, years: C.sim.years, crashPct: crash });
    const W = 340, H = 170, max = Math.max(twin.end, base.end, 1) * 1.08;
    const pts = (arr) => arr.filter((_, i) => i % 3 === 0 || i === arr.length - 1).map((v, i, a) => `${((i / (a.length - 1)) * (W - 10) + 5).toFixed(1)},${(H - 20 - (v / max) * (H - 30)).toFixed(1)}`).join(' ');
    const tp = pts(twin.pts), bp = pts(base.pts);
    const crashX = 5 + (C.sim.crash_month / (C.sim.years * 12)) * (W - 10);
    return `${hero({ eyebrow: '04 · WEALTH SIMULATOR', title: 'คุณ vs Financial Twin', sub: 'ลองเปลี่ยนการตัดสินใจวันนี้ แล้วดูผลใน 10 ปี' })}
      <section class="card lift egypt">
        <div class="sim-out">
          <div class="box you"><span class="tiny">คุณ (ออมแบบเดิม)</span><span class="num">${fmt(base.end)}</span><span class="tiny">ออม ${fmt(baseMonthly)}/เดือน</span></div>
          <div class="box twin"><span class="tiny" style="color:var(--green)">Financial Twin 𓀀</span><span class="num pos">${fmt(twin.end)}</span><span class="tiny">ออม ${fmt(baseMonthly + s.extra)}/เดือน</span></div>
        </div>
        <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="กราฟเปรียบเทียบเงินสะสม 10 ปี">
          <defs><linearGradient id="tw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2FE0A6" stop-opacity=".35"/><stop offset="1" stop-color="#2FE0A6" stop-opacity="0"/></linearGradient></defs>
          ${[0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="${W}" y1="${H - 20 - f * (H - 30)}" y2="${H - 20 - f * (H - 30)}" stroke="#F0DDB8" stroke-dasharray="3 4"/>`).join('')}
          <line x1="0" x2="${W}" y1="${H - 20}" y2="${H - 20}" stroke="#E4C894"/>
          ${s.crash ? `<line x1="${crashX}" x2="${crashX}" y1="10" y2="${H - 20}" stroke="#D9452F" stroke-dasharray="4 3"/><text x="${crashX + 4}" y="20" font-size="10" fill="#D9452F">ตลาดตก ${s.crashPct}%</text>` : ''}
          <polygon points="5,${H - 20} ${tp} ${W - 5},${H - 20}" fill="url(#tw)"/>
          <polyline points="${bp}" fill="none" stroke="#B8740A" stroke-width="2.5" stroke-dasharray="6 5" stroke-linejoin="round"/>
          <polyline points="${tp}" fill="none" stroke="#12A374" stroke-width="3" stroke-linejoin="round"/>
          <text x="5" y="${H - 5}" font-size="10" fill="#A88A68">วันนี้</text><text x="${W / 2 - 10}" y="${H - 5}" font-size="10" fill="#A88A68">5 ปี</text><text x="${W - 30}" y="${H - 5}" font-size="10" fill="#A88A68">10 ปี</text>
        </svg>
        <div class="small" style="line-height:1.6">ต่างกัน <b class="pos">${b(twin.end - base.end)}</b> ${s.crash ? `แม้ตลาดตก ${s.crashPct}% ในปีที่ 4 การออมต่อเนื่องช่วยให้พอร์ตฟื้นได้` : `จากการออมเพิ่มเพียงเดือนละ ${fmt(s.extra)} บาท`}</div>
        <div class="tiny" style="margin-top:4px">Twin ใส่เงินจริง ${b(twin.contributed)} · ดอกผล ${b(twin.growth)}</div>
      </section>

      <h2 class="sec-title">ออมเพิ่มต่อเดือน</h2>
      <div class="seg">${[0, 500, 1000, 2000].map((x) => `<button class="${s.extra === x ? 'on' : ''}" data-extra="${x}" aria-pressed="${s.extra === x}">${x ? '+' + fmt(x) : '0'}</button>`).join('')}</div>
      <input type="range" min="0" max="5000" step="100" value="${s.extra}" data-range="extra" aria-label="ออมเพิ่มต่อเดือน">

      <h2 class="sec-title">ผลตอบแทนเฉลี่ยที่สมมติ</h2>
      <div class="seg" style="grid-template-columns:repeat(3,1fr)">${[[2, 'ระมัดระวัง 2%'], [5, 'กลาง 5%'], [7, 'เติบโต 7%']].map(([r, l]) => `<button class="${s.ret === r ? 'on' : ''}" data-ret="${r}" style="font-size:12.5px">${l}</button>`).join('')}</div>

      <h2 class="sec-title">ทดสอบสถานการณ์</h2>
      <button class="toggle inc" data-act="drop" aria-pressed="${s.incomeDrop}"><span class="small"><b>ถ้ารายได้ลดลง ${s.dropPct}%</b><br><span class="muted">รายได้หายไป ${b(m.income * s.dropPct / 100)}/เดือน → ออมได้เหลือ ${b(Math.max(0, baseSave - m.income * s.dropPct / 100))}</span></span><span class="switch"></span></button>
      ${s.incomeDrop ? `<input type="range" min="5" max="50" step="5" value="${s.dropPct}" data-range="dropPct" aria-label="รายได้ลดลงกี่เปอร์เซ็นต์">` : ''}
      <div style="height:10px"></div>
      <button class="toggle" data-act="crash" aria-pressed="${s.crash}"><span class="small"><b>ถ้าตลาดหุ้นลดลง ${s.crashPct}%</b><br><span class="muted">จำลองตลาดตกในปีที่ 4</span></span><span class="switch"></span></button>
      ${s.crash ? `<input type="range" min="10" max="50" step="5" value="${s.crashPct}" data-range="crashPct" aria-label="ตลาดตกกี่เปอร์เซ็นต์">` : ''}

      <section class="callout lapis small" style="margin-top:14px">
        <b>🧠 Present Bias</b> · เรามักให้ความสำคัญกับความต้องการวันนี้มากกว่าเป้าหมายระยะยาว ตัวจำลองช่วยให้เห็นผลของการตัดสินใจวันนี้ชัดขึ้น
        <div class="tiny" style="margin-top:6px">สมมติฐาน: ออมเดิม ${fmt(baseSave)} บาท/เดือน (จากรายได้−ค่าใช้จ่าย−ผ่อนหนี้) · ผลตอบแทนเฉลี่ย ${s.ret}%/ปี ทบต้นรายเดือน · ใช้เพื่อการเรียนรู้เท่านั้น ไม่ใช่การรับประกันผลตอบแทน</div>
        <button class="btn btn-lapis btn-sm" style="margin-top:8px" data-ask="Financial Twin กับ Simulator คืออะไร">ให้ AI ฟาโรห์อธิบายผลนี้</button>
      </section>`;
  }

  /* =================== READY → TRINITY =================== */
  function ready() {
    const p = P(), st = E.status(p), crit = E.criteria(p);
    if (st.key !== 'ready') {
      const miss = crit.filter((c) => c.id !== 'suitability' && c.state !== 'pass');
      return `${hero({ eyebrow: 'INVESTING READY', title: 'ยังไม่ถึงยอดพีระมิด', sub: 'ทำตามแผนอีกนิด แล้วค่อยเปิดบัญชีลงทุน', back: 'home' })}
        <section class="card lift egypt" style="text-align:center">
          <div style="display:flex;justify-content:center">${pyramidSVG(st.score, st.key)}</div>
          <div class="pyr-score">${st.score}<small>/${C.status_bands.ready_min} ที่ต้องการ</small></div>
          <span class="pill ${st.key}">${st.label}</span>
        </section>
        <section class="card"><h2>${I.lock} สิ่งที่ยังขาด</h2>${miss.map((c) => `<div class="crit"><span class="badge ${c.state}">!</span><div><div class="t">${c.name}</div><div class="d">${c.rule} · ตอนนี้: <b>${c.value}</b></div></div></div>`).join('')}</section>
        <div class="callout gold small">"การลงทุนที่ดีไม่ใช่การรีบเริ่ม แต่คือการเริ่มต้นในเวลาที่เหมาะสม" · Everyone starts somewhere.</div>
        <div class="grid2" style="margin-top:12px"><button class="btn btn-ghost" data-go="health">ดูสุขภาพการเงิน</button><button class="btn btn-gold" data-ask="อยากเริ่มลงทุน ต้องทำอะไรก่อน">ขอแผนจาก AI</button></div>`;
    }
    const s1 = p.suitabilityDone ? 'done' : 'now', s2 = p.suitabilityDone ? 'now' : '';
    return `${hero({ eyebrow: 'INVESTING READY 🏆', title: 'คุณถึงยอดพีระมิดแล้ว!', sub: 'ขั้นต่อไปคือเปิดบัญชีลงทุนกับ Trinity Securities (ตามความสมัครใจ)', back: 'home' })}
      <section class="card lift egypt" style="text-align:center">
        <div style="display:flex;justify-content:center">${pyramidSVG(st.score, st.key)}</div>
        <div class="pyr-score">${st.score}<small>/100</small></div><span class="pill ready">Investing Ready</span>
      </section>
      <section class="card"><h2>ขั้นตอนต่อไป</h2>
        <div class="steps-v">
          <div class="sv ${s1}"><span class="n">${p.suitabilityDone ? '✓' : 1}</span><div><b>Suitability Test</b><div class="tiny">แบบประเมินมาตรฐาน ก.ล.ต. ผ่าน Trinity Securities</div>
            ${p.suitabilityDone ? `<div class="small pos">รับความเสี่ยงได้ระดับ ${p.riskLevel}</div>` : '<button class="btn btn-gold btn-sm" style="margin-top:6px" data-act="suit">เริ่มทำแบบประเมิน</button>'}</div></div>
          <div class="sv ${s2}"><span class="n">2</span><div><b>ยืนยันตัวตน e-KYC / NDID</b><div class="tiny">ยืนยันผ่านแอปธนาคาร ไม่ต้องไปสาขา</div></div></div>
          <div class="sv"><span class="n">3</span><div><b>เริ่มลงทุนตามแผน</b><div class="tiny">DCA ในกองทุนที่ไม่เกินระดับความเสี่ยงของคุณ</div></div></div>
        </div>
      </section>
      <label class="consent"><input type="checkbox" data-act="consent" ${S.readyConsent ? 'checked' : ''}><span>ฉันยินยอมให้ส่งข้อมูลที่จำเป็น (ชื่อ ผลประเมินความพร้อม) ไปยัง Trinity Securities เพื่อเปิดบัญชี ตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล (PDPA) และสามารถถอนความยินยอมได้ทุกเมื่อ</span></label>
      <button class="btn btn-green btn-block" style="margin-top:12px" data-act="openacct" ${S.readyConsent ? '' : 'disabled'}>ไปเปิดบัญชีกับ Trinity Securities</button>
      <button class="btn btn-ghost btn-block" style="margin-top:8px" data-go="home">ไว้ก่อน</button>
      <p class="tiny" style="text-align:center;margin-top:12px">⚠️ การลงทุนมีความเสี่ยง ผู้ลงทุนควรทำความเข้าใจลักษณะสินค้า เงื่อนไขผลตอบแทน และความเสี่ยงก่อนตัดสินใจลงทุน</p>`;
  }

  /* =================== SETTINGS =================== */
  function settings() {
    const a = S.ai;
    return `${hero({ eyebrow: 'ตั้งค่า & ความเป็นส่วนตัว', title: 'ข้อมูลของคุณ', back: 'home' })}
      <section class="card lift egypt"><h2>${pharaoh(26)} ค้นข้อมูลออนไลน์</h2>
        <p class="tiny" style="margin-top:-4px">ให้ AI ฟาโรห์ตอบจากฐานความรู้ CashFaroh (มีแหล่งที่มาทุกคำตอบ) พร้อมข่าวหุ้นและกราฟราคาในแอป (ดูวิธีตั้งเซิร์ฟเวอร์ใน docs/MOBILE_SETUP.md) · ถ้าไม่ตั้งค่า แอปจะให้ปุ่มเปิดค้นใน Google แทน</p>
        <form data-form="ai">
          <div class="field"><label for="ai-url">ลิงก์เซิร์ฟเวอร์ค้นข้อมูล</label><input class="input" id="ai-url" name="url" placeholder="https://cashfaroh-ai.xxx.workers.dev" value="${esc(a.url)}" style="font-size:14px;font-family:var(--font)" autocomplete="off"></div>
          <div class="field"><label for="ai-token">รหัสแอป (App Token) <span class="tiny">ถ้าตั้งไว้ในเซิร์ฟเวอร์</span></label><input class="input" id="ai-token" name="token" type="password" value="${esc(a.token)}" style="font-size:14px;font-family:var(--font)" autocomplete="off"></div>
          <p class="tiny" style="margin:-4px 0 12px">🔒 ส่งไปเฉพาะคำถาม ไม่ส่งตัวเลขการเงินส่วนตัวของคุณ</p>
          <div class="grid2"><button class="btn btn-gold" type="submit">บันทึก</button><button class="btn btn-ghost" type="button" data-act="ai-test">ทดสอบการเชื่อมต่อ</button></div>
          <div id="ai-status" class="tiny" style="margin-top:8px">${a.url ? '🟢 ตั้งค่าแล้ว · ค้นข้อมูลในแอปได้' : '⚪ ยังไม่ได้เชื่อมต่อ (เรื่องหุ้นจะเปิดค้นใน Google)'}</div>
          ${a.url ? '<button class="link" type="button" data-act="ai-off">ปิดการค้นข้อมูลออนไลน์</button>' : ''}
        </form>
      </section>
      <section class="card"><h2>👤 สลับข้อมูลตัวอย่าง (สาธิต)</h2>
        <p class="tiny">ใช้สาธิตว่าแผนของ AI เปลี่ยนไปตามผู้ใช้แต่ละแบบ (Adaptive)</p>
        ${Object.entries(D.personas).map(([k, v]) => `<button class="opt" data-persona="${k}"><span class="rd"></span>${v.label}</button>`).join('')}
      </section>
      <section class="card"><h2>🔒 ความเป็นส่วนตัวและข้อมูลของคุณ (PDPA)</h2>
        <div class="tbl"><table class="mini">
          <tr><th>ข้อมูล</th><th>ใช้ทำอะไร</th><th>เก็บที่ไหน / นานเท่าไร</th></tr>
          <tr><td>รายได้ ค่าใช้จ่าย หนี้ เงินสำรอง คำตอบแบบประเมิน</td><td>คำนวณสุขภาพการเงินและคะแนน</td><td><b>ในเครื่องคุณเท่านั้น</b> · จนกว่าคุณจะลบ</td></tr>
          <tr><td>ประวัติแชตกับ AI</td><td>แสดงบทสนทนาต่อเนื่อง</td><td>ในเครื่อง · 30 ข้อความล่าสุด</td></tr>
          <tr><td>บันทึกการทำงานของ AI (Audit Log)</td><td>ตรวจสอบย้อนหลังว่า AI ตอบอะไร</td><td>ในเครื่อง · ลบอัตโนมัติเมื่อครบ ${AUDIT_DAYS} วัน</td></tr>
          <tr><td>คำถามที่พิมพ์ถาม AI</td><td>ส่งไปค้นข้อมูล/ให้ AI ตอบ</td><td>ส่งผ่าน HTTPS · <b>ไม่แนบตัวเลขการเงินของคุณ</b> · ไม่ใช้ฝึก AI สาธารณะ</td></tr>
        </table></div>
        <ul class="small" style="padding-left:18px;line-height:1.7;margin:8px 0 0">
          <li>ไม่มีบัญชีผู้ใช้ ไม่เก็บชื่อ เบอร์ หรือเลขบัตรประชาชนในแอป (ใช้ข้อมูลเท่าที่จำเป็น)</li>
          <li>เปิดบัญชีกับ Trinity Securities จะส่งข้อมูลก็ต่อเมื่อคุณติ๊กยินยอมในหน้าเปิดบัญชีเท่านั้น</li>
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
      <h1>เปลี่ยนเงินออม<br>สู่ความมั่งคั่งที่ทุกคนเข้าถึงได้</h1>
      <p class="lead">แอปทั่วไปถามว่า "อยากซื้ออะไร" แต่เราถามว่า <b>"วันนี้คุณพร้อมสร้างความมั่งคั่งแล้วหรือยัง?"</b> มาก่อพีระมิดการเงินของคุณทีละขั้น ตั้งแต่ฐานไปจนถึงยอดทองคำ</p>
      <div class="w-card">
        <label class="consent" style="border:0;padding:0;background:none"><input type="checkbox" id="wconsent" ${S.consent ? 'checked' : ''}><span class="small">ฉันยินยอมให้แอปใช้ข้อมูลการเงินที่ฉันกรอก เพื่อวิเคราะห์ความพร้อม (เก็บในเครื่องเท่านั้น ตาม PDPA)</span></label>
        <button class="btn btn-gold btn-block" style="margin-top:12px" data-act="w-assess" ${S.consent ? '' : 'disabled'}>เริ่มประเมินความพร้อม (ประมาณ 2 นาที)</button>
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
        <button class="btn btn-lapis btn-block" data-ask="กองทุนประเภท${f.typeTh}เหมาะกับใคร ความเสี่ยงระดับ ${f.risk} หมายถึงอะไร">${pharaoh(22)} ถาม AI เกี่ยวกับกองทุนประเภทนี้</button>`;
    } else if (s.type === 'skip') {
      const f = D.funds.find((x) => x.id === s.id), w = E.skipWarning(f, P());
      inner = `<span class="pill building">⚠️ ข้ามขั้นพีระมิด</span><h3 style="margin-top:8px">${f.name}</h3>
        <p class="small">กองทุนนี้อยู่ขั้น <b>${w.tier.th}</b> (ความเสี่ยงระดับ ${f.risk}) แต่ขั้นที่แนะนำสำหรับคุณตอนนี้คือ <b>${w.recommended.th}</b> (ไม่เกินระดับ ${w.recommended.max_risk})</p>
        <div class="callout red small"><b>ตัวเลขของคุณ</b><ul style="margin:6px 0 0;padding-left:18px">${w.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>
        <p class="tiny">แอปไม่ห้าม คุณดูข้อมูลต่อได้ แต่ควรสร้างฐานให้มั่นคงก่อน · การกดรับทราบจะถูกบันทึกใน Audit Log</p>
        <button class="btn btn-gold btn-block" data-act="skip-ack" data-id="${f.id}" data-next="${s.next || 'fund'}">รับทราบความเสี่ยง และดูต่อ</button>
        <button class="btn btn-ghost btn-block" style="margin-top:8px" data-act="close">กลับไปขั้นที่แนะนำ</button>`;
    } else if (s.type === 'compare') {
      const [a, c] = S.discover.compare.map((id) => D.funds.find((f) => f.id === id));
      const r = (l, fa, fc, better) => `<tr><td>${l}</td><td class="${better === 'a' ? 'pos' : ''}">${fa}</td><td class="${better === 'c' ? 'pos' : ''}">${fc}</td></tr>`;
      inner = `<h3>เปรียบเทียบกองทุน</h3><table class="mini"><tr><th></th><th>${a.name}</th><th>${c.name}</th></tr>
        ${r('ประเภท', a.typeTh, c.typeTh)}${r('ความเสี่ยง', a.risk, c.risk, a.risk < c.risk ? 'a' : c.risk < a.risk ? 'c' : '')}
        ${r('ค่าธรรมเนียม', a.fee.toFixed(2) + '%', c.fee.toFixed(2) + '%', a.fee < c.fee ? 'a' : c.fee < a.fee ? 'c' : '')}
        ${r('ผลตอบแทน 5 ปี*', a.ret5y + '%', c.ret5y + '%')}${r('ซื้อขั้นต่ำ', fmt(a.min), fmt(c.min))}${r('เหมาะกับ', a.fit, c.fit)}</table>
        <div class="callout lapis small"><b>${pharaoh(18)} AI ฟาโรห์ช่วยอ่าน:</b> ค่าธรรมเนียมต่างกัน ${Math.abs(a.fee - c.fee).toFixed(2)}% ต่อปี ถ้าลงทุน 100,000 บาท 10 ปี อาจต่างกันประมาณ ${b(100000 * (Math.pow(1.05, 10) - Math.pow(1.05 - Math.abs(a.fee - c.fee) / 100, 10)))} (สมมติผลตอบแทนก่อนหักค่าธรรมเนียม 5%/ปี) · ไม่ใช่การแนะนำให้ซื้อกองใดกองหนึ่ง</div>`;
    } else if (s.type === 'suit') {
      inner = `<h3>Suitability Test</h3><div class="callout gold small">ในระบบจริง แบบประเมินนี้ใช้ <b>แบบมาตรฐานของ ก.ล.ต.</b> ผ่าน Trinity Securities (อายุ ภาระการเงิน ประสบการณ์ ระยะเวลาลงทุน การรับมือเมื่อขาดทุน 10–20%) แอปไม่แต่งคำถามเอง</div>
        <p class="small">เวอร์ชันสาธิต: เลือกผลลัพธ์ระดับความเสี่ยงที่ได้รับ</p>
        <div class="seg">${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<button data-suit="${i}">${i}</button>`).join('')}</div>`;
    } else if (s.type === 'info') {
      inner = `<h3>${s.title}</h3><p class="small" style="line-height:1.7">${s.body}</p><button class="btn btn-gold btn-block" data-act="close">เข้าใจแล้ว</button>`;
    }
    return `<div class="sheet-bg" data-act="close-bg"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${inner}</div></div>`;
  }
  function openSheet(s) { sheetState.open = s; render(); }

  /* =================== Render =================== */
  const SCREENS = { home, health, assess, learn, coach, discover, sim, ready, settings };
  function render() {
    if (!S.onboarded) { $app.innerHTML = welcome(); return; }
    const fn = SCREENS[route] || home;
    const showNav = route !== 'assess';
    $app.innerHTML = `<main class="screen" data-route="${route}">${fn()}</main>${showNav ? nav() : ''}${sheetHTML()}`;
    hydrateCharts();
    if (route === 'discover') {
      checkServer();
      if (S.discover.symbol) loadTech(S.discover.symbol);
      paintNews();
      startLive();
    } else stopLive();
    if (location.hash.slice(1) !== route) history.replaceState(null, '', '#' + route);
  }

  /* =================== Events =================== */
  $app.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go],[data-act],[data-ask],[data-why],[data-jargon],[data-fund],[data-opt],[data-ftype],[data-extra],[data-ret],[data-persona],[data-suit],[data-crange],[data-mkt],[data-nq],[data-quick-sym],[data-lq]');
    if (!t) return;
    const d = t.dataset;
    if (d.nq) { S.discover.newsQ = d.nq; save(); return keepScroll(); }
    if (d.quickSym) { S.discover.symbol = S.discover.market === 'th' ? d.quickSym + '.BK' : d.quickSym; save(); keepScroll(); return refreshLive(); }
    if (d.act === 'alert-x') { S.alertsDismissed.push(d.id); S.alertsDismissed = S.alertsDismissed.slice(-50); save(); return keepScroll(); }
    if (d.act === 'notify') {
      Notification.requestPermission().then((perm) => { S.notify = perm === 'granted'; save(); toast(S.notify ? 'เปิดการแจ้งเตือนแล้ว (แจ้งเตือนขณะเปิดแอปอยู่)' : 'ไม่ได้อนุญาตการแจ้งเตือน'); keepScroll(); });
      return;
    }
    if (d.crange) { chartRange[d.csym] = d.crange; return keepScroll(); }
    if (d.mkt) { S.discover.market = d.mkt; save(); return keepScroll(); }
    if (d.act === 'ai-off') { S.ai.url = ''; S.ai.manualOff = true; save(); toast('ปิด AI ออนไลน์แล้ว'); return keepScroll(); }
    if (d.act === 'ai-test') {
      const f = t.closest('form'), url = f.url.value.trim(), st = document.getElementById('ai-status');
      if (!/^https:\/\/|^http:\/\/localhost/.test(url)) { st.textContent = '⚠️ ลิงก์ต้องขึ้นต้นด้วย https://'; return; }
      st.textContent = '⏳ กำลังทดสอบ…';
      AI.health({ url }).then((h) => {
        st.innerHTML = h.mode !== 'search' || !h.version
          ? '<span class="neg">⚠️ เซิร์ฟเวอร์ยังเป็นโค้ดรุ่นเก่า ให้วางโค้ดจาก server/worker.js ใหม่ใน Cloudflare แล้วกด Deploy</span>'
          : `✅ เชื่อมต่อได้ · ราคาหุ้น ข่าว ค่าเงิน พร้อมใช้${h.tokenRequired ? ' · ต้องใส่ App Token' : ''}<br>${h.ai ? `✅ AI ฟาโรห์: พร้อมใช้ · ขอบเขต: ${h.aiScope === 'all' ? 'ตอบทุกเรื่อง' : 'เฉพาะการเงิน'}` : '<span class="neg">⚠️ AI ฟาโรห์: ยังไม่ได้เพิ่ม Workers AI (Bindings → Workers AI → ชื่อ AI)</span>'}<br>กด "บันทึก" ได้เลย`;
      }).catch((err) => { st.innerHTML = `<span class="neg">❌ เชื่อมต่อไม่ได้: ${esc(err.message)}</span>`; });
      return;
    }
    if (d.act === 'close-bg' && e.target !== t) return;
    if (d.go) { sheetState.open = null; if (d.go === 'assess') startAssess(); return go(d.go); }
    if (d.ask) { sheetState.open = null; return askCoach(d.ask); }
    if (d.why) { const i = +d.why; openWhy.has(i) ? openWhy.delete(i) : openWhy.add(i); const y = document.querySelector('.screen').scrollTop; render(); document.querySelector('.screen').scrollTop = y; return; }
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
    if (d.ftype) { S.discover.type = d.ftype; save(); return render(); }
    if (d.extra) { S.sim.extra = +d.extra; save(); return keepScroll(); }
    if (d.ret) { S.sim.ret = +d.ret; save(); return keepScroll(); }
    if (d.persona) {
      S.profile = { ...D.personas[d.persona].data, riskLevel: C.default_risk_level, suitabilityDone: false };
      S.tasksDone = {}; S.chat = []; S.readyConsent = false; S.skipAck = {}; save(); toast('เปลี่ยนเป็น ' + D.personas[d.persona].label); return go('home');
    }
    if (d.suit) { P().riskLevel = +d.suit; P().suitabilityDone = true; save(); sheetState.open = null; toast(`บันทึกผล: รับความเสี่ยงได้ระดับ ${d.suit}`); return render(); }
    if (d.opt !== undefined) {
      const q = D.questions[AS.i]; AS.ans[q.key] = +d.opt; render();
      // กดเลือกแล้วไปข้อถัดไปอัตโนมัติ (ข้อสุดท้ายให้กด "ดูผลลัพธ์" เอง)
      if (AS.i < D.questions.length - 1) { const at = AS.i; setTimeout(() => { if (route === 'assess' && !AS.done && AS.i === at) { AS.i++; go('assess'); } }, 220); }
      return;
    }
    switch (d.act) {
      case 'close': case 'close-bg': sheetState.open = null; return render();
      case 'quiz-reset': P().quizAnswers = {}; save(); return render();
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
      case 'qprev': AS.i = Math.max(0, AS.i - 1); return render();
      case 'qnext':
        if (AS.i === D.questions.length - 1) { finishAssess(); return go('assess'); }
        AS.i++; return go('assess');
      case 'clearchat': S.chat = []; openWhy.clear(); save(); return render();
      case 'handoff': return openSheet({ type: 'info', title: '👤 ส่งต่อเจ้าหน้าที่', body: 'ระบบได้บันทึกคำถามของคุณใน Audit Log แล้ว ในเวอร์ชันจริง เจ้าหน้าที่ผู้แนะนำการลงทุนที่ได้รับใบอนุญาตของ Trinity Securities จะติดต่อกลับภายใน 1 วันทำการ (สาธิต: ยังไม่ได้เชื่อมต่อจริง)' });
      case 'compare': return openSheet({ type: 'compare' });
      case 'drop': S.sim.incomeDrop = !S.sim.incomeDrop; save(); return keepScroll();
      case 'crash': S.sim.crash = !S.sim.crash; save(); return keepScroll();
      case 'suit': return openSheet({ type: 'suit' });
      case 'openacct': return openSheet({ type: 'info', title: '🔗 เชื่อมต่อ Trinity Securities', body: 'ในเวอร์ชันจริง ปุ่มนี้จะพาคุณไปยังขั้นตอนเปิดบัญชีของ Trinity Securities พร้อมยืนยันตัวตนผ่าน e-KYC / NDID โดยส่งเฉพาะข้อมูลที่คุณยินยอม · ตอนนี้เป็นการสาธิต ยังไม่ได้ส่งข้อมูลใดๆ ออกไป' });
      case 'export': {
        const data = { app: 'CashFaroh', exportedAt: new Date().toISOString(), profile: S.profile, consent: S.consent, chat: S.chat, audit: S.audit, aiServer: S.ai.url ? '(ตั้งค่าไว้)' : '' };
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        a.download = 'cashfaroh-my-data.json'; a.click(); URL.revokeObjectURL(a.href);
        toast('ดาวน์โหลดสำเนาข้อมูลของคุณแล้ว'); return;
      }
      case 'reset': if (confirm('ถอนความยินยอมและลบข้อมูลทั้งหมดในเครื่องนี้? (ย้อนกลับไม่ได้)')) { localStorage.removeItem(KEY); S = defaults(); route = 'home'; render(); } return;
      case 'w-demo': S.onboarded = true; save(); return go('home');
      case 'w-assess': S.onboarded = true; save(); startAssess(); return go('assess');
    }
  });
  function keepScroll() { const sc = document.querySelector('.screen'); const y = sc ? sc.scrollTop : 0; render(); const n = document.querySelector('.screen'); if (n) n.scrollTop = y; }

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
    // slider: คำนวณใหม่เมื่อปล่อยนิ้ว (re-render ระหว่างลากจะทำให้ลากต่อไม่ได้)
    if (t.dataset.range) { S.sim[t.dataset.range] = +t.value; save(); return keepScroll(); }
  });
  $app.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'fx-thb' || t.id === 'fx-usd') {
      const q = live.quotes['THB=X'], v = parseFloat(t.value.replace(/,/g, ''));
      if (!q || isNaN(v)) return;
      if (t.id === 'fx-thb') { fx.thb = v; document.getElementById('fx-usd').value = (v / q.price).toFixed(2); }
      else { fx.thb = +(v * q.price).toFixed(2); document.getElementById('fx-thb').value = fx.thb; }
      return;
    }
    if (t.id === 'qnum') {
      const q = D.questions[AS.i]; const v = t.value.replace(/[^\d]/g, ''); t.value = v ? (+v).toLocaleString('en-US') : '';
      AS.ans[q.key] = v === '' ? '' : +v; document.getElementById('qnext').disabled = v === '';
    }
  });
  $app.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.dataset.form === 'ask') { const q = f.q.value; f.q.value = ''; askCoach(q); }
    if (f.dataset.form === 'stock') {
      let s = f.sym.value.trim().toUpperCase().replace(/[^A-Z0-9.^\-]/g, '');
      if (!s) return;
      if (S.discover.market === 'th' && !s.includes('.') && !s.startsWith('^')) s += '.BK';
      S.discover.symbol = s; save(); keepScroll(); return refreshLive();
    }
    if (f.dataset.form === 'news') {
      const q = f.nq.value.trim();
      S.discover.newsQ = q; save(); return keepScroll();
    }
    if (f.dataset.form === 'ai') {
      const url = f.url.value.trim();
      if (url && !/^https:\/\/|^http:\/\/localhost/.test(url)) { document.getElementById('ai-status').textContent = '⚠️ ลิงก์ต้องขึ้นต้นด้วย https://'; return; }
      S.ai = { url, token: f.token.value.trim(), provider: 'search', shareFacts: false, manualOff: !url };
      save(); toast(url ? 'บันทึกแล้ว · AI ออนไลน์พร้อมใช้' : 'บันทึกแล้ว · โหมดออฟไลน์'); return keepScroll();
    }
    if (f.dataset.form === 'edit') {
      const fd = new FormData(f);
      for (const [k, v] of fd) P()[k] = +String(v).replace(/[^\d]/g, '') || 0;
      editing = false; S.tasksDone = {}; save(); toast('คำนวณใหม่แล้ว'); render();
    }
  });
  $app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'qnum' && !document.getElementById('qnext').disabled) document.getElementById('qnext').click(); });

  /* ---------------- Start ---------------- */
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
