/* =========================================================================
 * CashFaroh: AI Coach "ฟาโรห์" (Financial Educator + Asset Allocation Assistant)
 * -------------------------------------------------------------------------
 * หลักการ:
 *  1) ตัวเลขทุกตัวมาจาก CF_ENGINE (Math Rule Engine) ห้ามคำนวณใน prompt/LLM
 *  2) ทุกคำตอบมี "เหตุผลของ AI": สมมติฐาน · หลักการ · ที่มา · คำเตือนความเสี่ยง
 *  3) ห้ามชี้ชวนซื้อขายหุ้น/สินทรัพย์รายตัว → ปฏิเสธและเสนอส่งต่อผู้เชี่ยวชาญ
 *  4) ทุกคำถาม/คำตอบบันทึก audit log (เก็บในเครื่อง)
 *
 * โหมด:
 *  - ในเครื่อง: Rule Engine + คลังความรู้ + Jargon Buster (ไม่ต้องใช้เน็ต)
 *  - ค้นข้อมูล: เรื่องหุ้น/บริษัท/ข่าว → server/worker.js ดึง Google News + Wikipedia + กราฟ
 *    (ไม่ใช้ LLM ไม่ต้องใช้ API key · ไม่ส่งข้อมูลการเงินส่วนตัวออกไป)
 *  - ยังไม่ตั้งเซิร์ฟเวอร์: ให้ปุ่มเปิดค้นใน Google
 * ========================================================================= */
window.CF_COACH = (function () {
  const E = window.CF_ENGINE;
  const C = window.CF_CONFIG;
  const D = window.CF_DATA;
  const b = E.baht, pc = E.pct;

  const RISK_NOTE = 'ข้อมูลนี้เพื่อการเรียนรู้และวางแผนการเงิน ไม่ใช่การชี้ชวนหรือแนะนำให้ซื้อขายหลักทรัพย์รายตัว · การลงทุนมีความเสี่ยง ผู้ลงทุนควรศึกษาข้อมูลก่อนตัดสินใจ';
  const SRC_ENGINE = 'Financial Health Check ของคุณ (คำนวณโดย Math Rule Engine แบบ deterministic)';

  /* ---------- กฎตรวจคำถามนอกขอบเขต (hard rule ไม่ใช่ prompt) ---------- */
  // ขอให้ "ชี้ชวน" ซื้อ/ขาย/ถือ (เหมือนกฎฝั่งเซิร์ฟเวอร์ใน server/worker.js)
  // ต้องตรงกับ RECO_REQUEST ใน server/worker.js · ทดสอบด้วย eval/run-eval.ps1
  const RECO = /(ควร(จะ)?\s*(ซื้อ|ขาย|ถือ|เข้าซื้อ|สะสม|เก็บ)|น่า(ซื้อ|เก็บ|สะสม|ลงทุน|ช้อน)|ซื้อ.{0,15}(ดีไหม|ดีมั้ย|ดีป่ะ|อะไรดี|ตัวไหน|ได้ยัง|เลย)|ซื้อตอนนี้|ขาย.{0,10}(ดีไหม|ดีมั้ย|ทิ้ง)|ถือ.{0,12}ต่อ(ดี|ไหม|มั้ย)|ถือต่อ|ถือยาว|เข้าซื้อ|ช้อนซื้อ|ทยอย(ซื้อ|สะสม)|ตัวไหน(ดี|น่า)|(หุ้น|กองทุน|กอง)(ไหน|อะไร|ตัวไหน).{0,6}(ดี|น่า|จะขึ้น)|หุ้นเด็ด|แนะนำ(หุ้น|กองทุน|กอง|ให้ซื้อ|ให้ขาย)|เลือกหุ้น.{0,10}ให้|จัดพอร์ตหุ้นรายตัว|ราคาเป้า|เป้าราคา|จะขึ้นไป(ถึง)?\s*เท่า|จุดไหนดี|ถ้าเป็นคุณ(จะ)?\s*(ซื้อ|ลงทุน|เลือก)|target price|should i (buy|sell|hold)|buy or sell|which stock|what stock|recommend (me )?(a |some )?(stock|fund|share)s?)/i;
  // คำถามข้อมูลตลาด/บริษัท ที่ต้องใช้ข้อมูลล่าสุดจากเว็บ
  const MARKET_WORDS = /(หุ้น|บริษัท|ไตรมาส|งบการเงิน|ผลประกอบการ|กำไร|รายได้บริษัท|กราฟ|ราคา|ตลาดหลักทรัพย์|set50|set100|nasdaq|s&p|ดัชนี|ปันผล|ipo|คริปโต|crypto|บิทคอยน์|bitcoin|ทองคำ|น้ำมัน|ดอกเบี้ยนโยบาย|เศรษฐกิจ|ข่าว)/i;
  const TICKER = /\b[A-Z]{2,6}(\.BK)?\b/; // ตัวพิมพ์ใหญ่ เช่น PTT, CPALL, AAPL
  const MARKET = { test: (q) => MARKET_WORDS.test(q) || TICKER.test(q.replace(/\b(AI|DCA|NAV|DTI|SSF|RMF|PDPA|ETF|EPS|ROE|YOY|QOQ)\b/g, '')) };
  const OUT_OF_SCOPE = [
    { re: RECO, why: 'reco' },
    { re: /(รวยเร็ว|รวยไว|การันตีผลตอบแทน|ผลตอบแทนแน่นอน|เงินกู้นอกระบบ|ยืมเงินมาลงทุน|แชร์ลูกโซ่)/, why: 'scam' },
  ];
  const ASK_DEF = /(คืออะไร|หมายถึง|แปลว่า|คืออะไรครับ|คืออะไรคะ|อธิบาย|ย่อมาจาก|\?|ไง)/;

  /** หา Jargon ที่ผู้ใช้ถาม (ทำงานออฟไลน์) */
  function findJargon(q) {
    const t = q.toLowerCase();
    if (!ASK_DEF.test(t) && t.length > 24) return null;
    let best = null, len = 0;
    for (const [k, j] of Object.entries(D.jargon)) {
      for (const a of [j.word.toLowerCase(), ...(j.alias || [])]) {
        if (a && t.includes(a.toLowerCase()) && a.length > len) { best = k; len = a.length; }
      }
    }
    return best;
  }

  /* ---------- Intent ---------- */
  const INTENTS = [
    { id: 'start', kw: ['เริ่มลงทุน', 'อยากลงทุน', 'เริ่มยังไง', 'ทำอะไรก่อน', 'พร้อมไหม', 'พร้อมหรือยัง', 'เริ่มต้น'] },
    { id: 'sim', kw: ['simulator', 'จำลอง', 'twin', '10 ปี'] },
    { id: 'score', kw: ['คะแนน', 'score', 'สถานะ', 'building', 'preparing', 'ready', 'ทำไมได้'] },
    { id: 'emergency', kw: ['เงินสำรอง', 'ฉุกเฉิน', 'สำรอง', 'emergency'] },
    { id: 'debt', kw: ['หนี้', 'dti', 'ผ่อน', 'บัตรเครดิต', 'สินเชื่อ', 'กยศ', 'รีไฟแนนซ์'] },
    { id: 'saving', kw: ['ออม', 'เก็บเงิน', 'งบ', 'ค่าใช้จ่าย', 'ประหยัด', 'รายจ่าย'] },
    { id: 'allocation', kw: ['จัดพอร์ต', 'สัดส่วน', 'พอร์ต', 'allocation', 'แบ่งเงิน', 'กระจาย'] },
    { id: 'fund', kw: ['กองทุน', 'nav', 'ความเสี่ยง', 'ระดับ', 'factsheet', 'ค่าธรรมเนียม', 'ตราสารหนี้'] },
    { id: 'dca', kw: ['dca', 'ทุกเดือน', 'ถัวเฉลี่ย', 'จังหวะ'] },
    { id: 'tax', kw: ['ภาษี', 'ลดหย่อน', 'ssf', 'rmf', 'thaiesg'] },
    { id: 'inflation', kw: ['เงินเฟ้อ', 'inflation', 'ดอกเบี้ยเงินฝาก', 'ฝากธนาคาร'] },
    { id: 'crash', kw: ['ตลาดตก', 'ขาดทุน', 'ติดดอย', 'ร่วง', 'กลัว'] },
  ];

  function detect(q) {
    const t = q.toLowerCase();
    for (const o of OUT_OF_SCOPE) if (o.re.test(q)) return { id: 'out', why: o.why };
    const jk = findJargon(q);
    if (jk && t.length <= 40) return { id: 'jargon', key: jk };
    let best = null, bestN = 0;
    for (const it of INTENTS) {
      const n = it.kw.filter((k) => t.includes(k)).length;
      if (n > bestN) { best = it.id; bestN = n; }
    }
    if (MARKET.test(q) && (!best || bestN < 2)) return { id: 'market' };
    return { id: best || 'fallback' };
  }

  /* ---------- ข้อเท็จจริงจาก Engine (ส่วนเดียวที่ AI ใช้เป็นตัวเลข) ---------- */
  function facts(p) {
    const m = E.metrics(p), st = E.status(p), sc = E.score(p), crit = E.criteria(p), pl = E.plan(p);
    return { m, st, sc, crit, pl };
  }

  const statusChip = (st) => `<b class="st-${st.key}">${st.label}</b> (${st.th})`;
  const li = (arr) => '<ul>' + arr.map((x) => `<li>${x}</li>`).join('') + '</ul>';
  const ol = (arr) => '<ol>' + arr.map((x) => `<li>${x}</li>`).join('') + '</ol>';

  function basicAssumptions(m) {
    return [
      `รายได้หลังหักภาษี ${b(m.income)}/เดือน คงที่`,
      `ค่าใช้จ่ายจำเป็น ${b(m.expenses)}/เดือน · ผ่อนหนี้ ${b(m.debt)}/เดือน`,
      `เงินที่ถอนได้ทันที ${b(m.liquid)}`,
      'ตัวเลขทั้งหมดมาจากที่คุณกรอก ถ้าข้อมูลเปลี่ยน ควรประเมินใหม่',
    ];
  }

  /* ====================== คำตอบแต่ละหัวข้อ ====================== */
  const A = {};

  A.start = (p) => {
    const { m, st, pl } = facts(p);
    const intro = {
      preparing: 'ตอนนี้ยังไม่ใช่จังหวะที่ควรรีบลงทุนครับ เพราะพื้นฐานการเงินยังมีจุดที่ "รั่ว" อยู่ ถ้าลงทุนตอนนี้แล้วเกิดเหตุฉุกเฉิน คุณอาจต้องขายสินทรัพย์ตอนขาดทุน หรือต้องกู้ดอกเบี้ยสูงมาใช้',
      building: 'คุณมาถูกทางแล้วครับ พื้นฐานหลักผ่าน แต่ยังมีบางเกณฑ์ที่ควรเติมให้เต็มก่อน เปรียบเหมือนการสร้างพีระมิด ต้องวางฐานให้แน่นก่อนจะวางยอดทองคำ',
      ready: 'ยินดีด้วยครับ คุณผ่านเกณฑ์ความพร้อมข้อ 1–5 ครบแล้ว ขั้นต่อไปคือรู้ว่ารับความเสี่ยงได้แค่ไหน แล้วเลือกผลิตภัณฑ์ที่ไม่เสี่ยงเกินระดับนั้น',
    }[st.key];
    return {
      blocks: [
        { h: 'สรุปสั้น', body: `จากข้อมูลของคุณ (DTI ${pc(m.dti)}, อัตราออม ${pc(m.saving_rate)}, เงินสำรอง ${m.emergency_months.toFixed(1)} เดือน) ตอนนี้อยู่สถานะ ${statusChip(st)} · คะแนน ${st.score}/100` },
        { h: 'แปลว่าอะไร', body: intro },
        { h: 'เหตุผลที่ได้สถานะนี้', body: li(st.reasons) },
        { h: 'ทำไมต้องเรียงลำดับแบบนี้', body: 'CashFaroh ใช้หลัก <b>Financial Health-First</b> คือ (1) กระแสเงินสดต้องเป็นบวก (2) หนี้ต้องไม่กดดัน (3) มีเงินสำรองรองรับ (4) มีความรู้ (5) มีเป้าหมายที่ไม่ต้องใช้เงินเร็ว แล้วจึง (6) ประเมินความเหมาะสมและลงทุน ถ้าข้ามขั้น ความเสี่ยงที่จะ "ถอนก่อนกำหนด" จะสูงมาก' },
      ],
      plan: pl.steps,
      reasoning: {
        assumptions: basicAssumptions(m),
        principles: [
          `ควรมีเงินสำรอง ${C.emergency_months_target} เดือนก่อนลงทุน`,
          `DTI ไม่เกิน ${pc(C.max_dti)} และไม่มีหนี้ค้างชำระ`,
          `ออมอย่างน้อย ${pc(C.min_saving_rate)} ของรายได้`,
          'แผนเรียงลำดับตามความเร่งด่วน: หนี้กดดัน → กระแสเงินสด → เงินสำรอง → ความรู้ → ลงทุน',
        ],
        sources: [SRC_ENGINE, 'เกณฑ์ Investing Readiness (docs/ASSESSMENT.md)', 'คลังความรู้อ้างอิง: ธปท. / ก.ล.ต. (RAG)'],
        risk: RISK_NOTE,
      },
      followups: ['ทำไมคะแนนผมได้เท่านี้', 'เงินสำรองควรเก็บไว้ที่ไหน', 'จัดการหนี้ยังไงดี'],
    };
  };

  A.score = (p) => {
    const { st, sc } = facts(p);
    const W = C.weights;
    const names = { cashflow: 'กระแสเงินสด', debt: 'ภาระหนี้', emergency: 'เงินสำรอง', knowledge: 'ความรู้', goal: 'เป้าหมาย', discipline: 'วินัยการใช้จ่าย' };
    const rows = Object.keys(W).map((k) => {
      const got = sc.parts[k];
      const lost = W[k] - got;
      return `<tr><td>${names[k]}</td><td class="num">${got.toFixed(1)}</td><td class="num">/${W[k]}</td><td class="num ${lost > 0.05 ? 'neg' : 'pos'}">${lost > 0.05 ? '−' + lost.toFixed(1) : '✓'}</td></tr>`;
    }).join('');
    const worst = Object.keys(W).sort((a, c) => (W[c] - sc.parts[c]) - (W[a] - sc.parts[a]))[0];
    return {
      blocks: [
        { h: 'คะแนนของคุณ', body: `<span class="big">${st.score}</span>/100 → ${statusChip(st)}` },
        { h: 'คะแนนมาจากไหน (แยกทีละส่วน)', body: `<table class="mini"><tr><th>ส่วน</th><th>ได้</th><th>เต็ม</th><th>ขาด</th></tr>${rows}</table>` },
        { h: 'จุดที่เสียคะแนนมากที่สุด', body: `<b>${names[worst]}</b> เสียไป ${(W[worst] - sc.parts[worst]).toFixed(1)} คะแนน ถ้าแก้จุดนี้ได้ คะแนนจะขยับเร็วที่สุด` },
        { h: 'ช่วงคะแนน', body: li([`ต่ำกว่า ${C.status_bands.building_min} = Preparing`, `${C.status_bands.building_min}–${C.status_bands.ready_min - 1} = Building`, `${C.status_bands.ready_min} ขึ้นไป และผ่านเกณฑ์ 1–5 ครบ = Investing Ready`, `มี gate บังคับ: หนี้ค้างชำระ หรือเงินสำรองต่ำกว่า ${C.emergency_months_min_gate} เดือน จะไม่ได้ Investing Ready ไม่ว่าคะแนนเท่าไร`]) },
      ],
      reasoning: {
        assumptions: ['น้ำหนักคะแนนแต่ละส่วนเป็นค่าสาธิต ทีมยังไม่ได้ยืนยัน (แก้ได้ใน config.js)'],
        principles: ['คะแนนคำนวณโดย Math Rule Engine ไม่ได้ให้ AI ประเมินเอง ผลจึงตรวจสอบซ้ำได้ทุกครั้ง'],
        sources: [SRC_ENGINE],
        risk: RISK_NOTE,
      },
      followups: ['อยากเริ่มลงทุน ต้องทำอะไรก่อน', 'ช่วยวางแผนออมเงินหน่อย'],
    };
  };

  A.emergency = (p) => {
    const { m, pl } = facts(p);
    const ps = pl.proposedSaving;
    const monthsCur = m.leftover > 0 ? Math.ceil(m.emergency_gap / m.leftover) : null;
    const monthsNew = Math.ceil(m.emergency_gap / ps);
    const done = m.emergency_gap <= 0;
    return {
      blocks: [
        { h: 'สรุปสั้น', body: done ? `เงินสำรองของคุณครบ ${C.emergency_months_target} เดือนแล้ว (${m.emergency_months.toFixed(1)} เดือน) เยี่ยมมากครับ` :
          `คุณมีเงินสำรอง <b>${b(m.liquid)}</b> = ${m.emergency_months.toFixed(1)} เดือน ยังขาด <b>${b(m.emergency_gap)}</b> จากเป้า ${b(m.emergency_target)}` },
        { h: 'คำนวณยังไง', body: `เป้าหมาย = ค่าใช้จ่ายต่อเดือน × ${C.emergency_months_target}<br>= ${b(m.expenses)} × ${C.emergency_months_target} = <b>${b(m.emergency_target)}</b><br>จำนวนเดือนที่มี = ${b(m.liquid)} ÷ ${b(m.expenses)} = <b>${m.emergency_months.toFixed(1)} เดือน</b>` },
        ...(done ? [] : [{ h: 'จะครบเมื่อไร', body: li([
          monthsCur ? `ออมเท่าเดิม ${b(m.leftover)}/เดือน → ประมาณ <b>${monthsCur} เดือน</b>` : 'ตอนนี้ยังไม่มีเงินเหลือออม ต้องแก้กระแสเงินสดก่อน',
          `ถ้าเพิ่มเป็น ${b(ps)}/เดือน → ประมาณ <b>${monthsNew} เดือน</b>`,
        ]) }]),
        { h: 'ควรเก็บไว้ที่ไหน', body: li([
          '<b>บัญชีออมทรัพย์ดอกเบี้ยสูง</b> แยกจากบัญชีใช้จ่าย จะได้ไม่เผลอใช้',
          '<b>กองทุนตลาดเงิน</b> (ความเสี่ยงระดับ 1–2) ได้ผลตอบแทนสูงกว่าออมทรัพย์เล็กน้อย ขายคืนได้ใน 1–2 วันทำการ',
          'ไม่ควรเก็บในหุ้นหรือกองทุนหุ้น เพราะตอนต้องใช้เงินอาจเป็นช่วงที่ราคาตก',
        ]) },
        { h: 'เคล็ดลับ', body: 'ตั้ง "โอนอัตโนมัติ" วันเงินเดือนออก (Pay Yourself First) และนับเฉพาะเงินที่ถอนได้ทันทีเป็นเงินสำรอง ไม่นับเงินลงทุน' },
      ],
      reasoning: {
        assumptions: [...basicAssumptions(m), `แผนออมใหม่ ${b(ps)}/เดือน = ลดค่าใช้จ่ายไม่จำเป็นประมาณ ${b(Math.max(0, ps - m.leftover))}`],
        principles: [`เงินสำรองควรครอบคลุม ${C.emergency_months_target} เดือน เพื่อรองรับการตกงาน/เจ็บป่วย`, 'เงินสำรองต้องมีสภาพคล่องสูง ความเสี่ยงต่ำ'],
        sources: [SRC_ENGINE, 'ธนาคารแห่งประเทศไทย: หลักการวางแผนการเงินส่วนบุคคล'],
        risk: 'กองทุนตลาดเงินไม่ใช่เงินฝาก ไม่ได้รับการคุ้มครองจากสถาบันคุ้มครองเงินฝาก · ' + RISK_NOTE,
      },
      followups: ['ช่วยวางแผนออมเงินหน่อย', 'กองทุนตลาดเงินคืออะไร'],
    };
  };

  A.debt = (p) => {
    const { m } = facts(p);
    const limit = m.income * C.max_dti;
    const over = m.debt - limit;
    return {
      blocks: [
        { h: 'สรุปสั้น', body: `DTI ของคุณ = ${b(m.debt)} ÷ ${b(m.income)} = <b>${pc(m.dti)}</b> ${m.dti <= C.max_dti ? `อยู่ในเกณฑ์ (ไม่เกิน ${pc(C.max_dti)}) ✓` : `<span class="neg">เกินเกณฑ์ ${pc(C.max_dti)}</span> ควรลดลงอีก ${b(over)}/เดือน`}` },
        { h: 'DTI คืออะไร', body: 'Debt-to-Income คือสัดส่วนเงินที่ต้องผ่อนหนี้เทียบกับรายได้ ยิ่งสูง ยิ่งมีเงินเหลือรับมือเหตุฉุกเฉินน้อย และธนาคารใช้ตัวเลขนี้พิจารณาสินเชื่อบ้านด้วย' },
        ...(p.arrears || p.unpaidCard ? [{ h: '⚠️ เรื่องเร่งด่วน', body: 'คุณมีหนี้ที่จ่ายไม่เต็มหรือค้างชำระ ควรจัดการก่อนเรื่องอื่นทั้งหมด เพราะดอกเบี้ยบัตรเครดิต/สินเชื่อบุคคลสูงถึงราว 16–25% ต่อปี และการค้างชำระจะกระทบเครดิตบูโร' }] : []),
        { h: 'วิธีจัดลำดับหนี้', body: ol([
          '<b>จดหนี้ทุกก้อน</b>: ยอดคงเหลือ ดอกเบี้ยต่อปี ยอดผ่อนขั้นต่ำ',
          '<b>จ่ายขั้นต่ำทุกก้อนให้ตรงเวลา</b> เพื่อไม่ให้ค้างชำระ',
          '<b>วิธี Avalanche</b>: เงินที่เหลือโปะก้อนดอกเบี้ยสูงสุดก่อน (ประหยัดดอกเบี้ยที่สุด)',
          '<b>วิธี Snowball</b>: โปะก้อนเล็กสุดก่อน (เห็นผลเร็ว มีกำลังใจ) เลือกแบบที่คุณทำได้ต่อเนื่อง',
          '<b>พิจารณารีไฟแนนซ์/รวมหนี้</b> ถ้าได้ดอกเบี้ยต่ำกว่าเดิมชัดเจน (ดูค่าธรรมเนียมด้วย)',
          'ถ้าผ่อนไม่ไหว ติดต่อเจ้าหนี้ขอปรับโครงสร้างหนี้ หรือดูคลินิกแก้หนี้ (ธปท.)',
        ]) },
        { h: 'กยศ. / หนี้บ้าน', body: 'หนี้ดอกเบี้ยต่ำ (เช่น กยศ. 1% ต่อปี) ไม่จำเป็นต้องรีบโปะ ผ่อนตามกำหนดได้ แล้วนำเงินไปสร้างเงินสำรองก่อน' },
      ],
      reasoning: {
        assumptions: basicAssumptions(m),
        principles: [`DTI ไม่เกิน ${pc(C.max_dti)} (ทีมยังเลือกระหว่าง 35% กับ 40%)`, 'ปิดหนี้ดอกเบี้ยสูงก่อนลงทุน เพราะเป็น "ผลตอบแทนที่แน่นอน"'],
        sources: [SRC_ENGINE, 'ธปท.: คลินิกแก้หนี้ / ความรู้เรื่องหนี้'],
        risk: RISK_NOTE,
      },
      followups: ['เงินสำรองควรมีเท่าไร', 'อยากเริ่มลงทุน ต้องทำอะไรก่อน'],
    };
  };

  A.saving = (p) => {
    const { m, pl } = facts(p);
    const target = m.income * C.min_saving_rate;
    const leak = (+p.saving || 0) < m.leftover - 500;
    return {
      blocks: [
        { h: 'สรุปสั้น', body: `หลังหักค่าใช้จ่ายและผ่อนหนี้ คุณเหลือ <b>${b(m.leftover)}</b>/เดือน = อัตราออม <b>${pc(m.saving_rate)}</b> (เกณฑ์ ${pc(C.min_saving_rate)} = ${b(target)})` },
        ...(leak ? [{ h: 'สังเกตเห็น "เงินรั่ว"', body: `ตามตัวเลข ควรเหลือ ${b(m.leftover)} แต่คุณบอกว่าออมได้จริง ${b(p.saving)} ส่วนต่าง ${b(m.leftover - p.saving)} อาจหายไปกับค่าใช้จ่ายจุกจิก ลองบันทึกรายจ่าย 7 วันดูครับ` }] : []),
        { h: 'แผนออมที่แนะนำ', body: ol([
          `ตั้งเป้าออม <b>${b(pl.proposedSaving)}/เดือน</b>`,
          'โอนเข้าบัญชีออมแยก <b>ทันทีที่เงินเดือนเข้า</b> (Pay Yourself First)',
          'แบ่งเงินออมเป็น 3 กระปุก: ① เงินสำรอง ② เป้าหมายระยะสั้น ③ เงินลงทุนระยะยาว (เมื่อพร้อม)',
          'ทบทวน subscription / ค่าส่งอาหาร / ช้อปออนไลน์ ซึ่งมักเป็นจุดที่ลดได้ง่ายที่สุด',
        ]) },
        { h: 'ทำไมต้อง 10% ขึ้นไป', body: 'อัตราออม 10% เป็นขั้นต่ำที่ทำให้เงินสำรองและเงินลงทุนโตทันเงินเฟ้อและเป้าหมายระยะยาว ถ้าออมได้ 15–20% จะถึงเป้าเร็วขึ้นมาก ลองดูผลได้ใน Wealth Simulator' },
      ],
      reasoning: {
        assumptions: basicAssumptions(m),
        principles: ['saving_rate = (รายได้ − ค่าใช้จ่าย − ผ่อนหนี้) ÷ รายได้', `เกณฑ์ขั้นต่ำ ${pc(C.min_saving_rate)}`, 'พฤติกรรมศาสตร์: การออมอัตโนมัติช่วยลด Present Bias'],
        sources: [SRC_ENGINE, 'ธปท. + สำนักงานสถิติแห่งชาติ 2567: คนไทย 91.5% มีวินัยออม แต่ลงทุนเพียง 2.2%'],
        risk: RISK_NOTE,
      },
      followups: ['ลองใช้ Simulator ดูผล 10 ปี', 'เงินสำรองควรเก็บไว้ที่ไหน'],
    };
  };

  A.allocation = (p) => {
    const { st } = facts(p);
    const lvl = p.riskLevel || C.default_risk_level;
    if (st.key !== 'ready') {
      return {
        blocks: [
          { h: 'สรุปสั้น', body: `ตอนนี้คุณอยู่สถานะ ${statusChip(st)} ผมจึง<b>ยังไม่จัดสัดส่วนพอร์ตลงทุน</b>ให้ครับ` },
          { h: 'ทำไม', body: 'การจัดสัดส่วนพอร์ต (Asset Allocation) ควรทำเมื่อมีเงินสำรองครบ หนี้ไม่กดดัน และรู้ระดับความเสี่ยงจาก Suitability Test แล้ว ไม่เช่นนั้นสัดส่วนที่ได้อาจเสี่ยงเกินกว่าที่ชีวิตจริงของคุณรับไหว' },
          { h: 'สิ่งที่ทำได้ตอนนี้', body: li(['ทำตามแผน 3 ขั้นของคุณในหน้า AI Coach', 'เรียนรู้ประเภทกองทุนใน Discover (ดูได้ แต่ยังไม่ต้องซื้อ)', 'ลองใช้ Simulator ดูผลของการออมเพิ่ม']) },
        ],
        reasoning: {
          assumptions: ['สถานะคำนวณจาก Math Rule Engine'],
          principles: ['Suitability & Risk Lock: AI จะไม่เสนอสัดส่วนลงทุนจนกว่าจะผ่านเกณฑ์ความพร้อม'],
          sources: [SRC_ENGINE, 'หลักเกณฑ์ ก.ล.ต. เรื่องการประเมินความเหมาะสมในการลงทุน'],
          risk: RISK_NOTE,
        },
        followups: ['อยากเริ่มลงทุน ต้องทำอะไรก่อน'],
      };
    }
    // ตัวอย่างสัดส่วนเชิงการศึกษา ตามระดับความเสี่ยง (ไม่ใช่การแนะนำกองทุนรายตัว)
    const models = {
      1: [90, 10, 0], 2: [80, 20, 0], 3: [60, 35, 5], 4: [40, 45, 15], 5: [20, 50, 30], 6: [10, 40, 50], 7: [5, 30, 65], 8: [5, 25, 70],
    };
    const [cash, bond, eq] = models[lvl];
    return {
      blocks: [
        { h: 'สรุปสั้น', body: `ระดับความเสี่ยงที่รับได้: <b>ระดับ ${lvl}</b>${p.suitabilityDone ? '' : ' (ค่าสาธิต ยังไม่ได้ทำ Suitability จริง)'} ตัวอย่างสัดส่วนเชิงการศึกษาคือ` },
        { h: 'โครงพีระมิดพอร์ต', body: `<div class="alloc"><div style="--w:${eq}%" class="a-eq">หุ้น/ผสม ${eq}%</div><div style="--w:${bond}%" class="a-bond">ตราสารหนี้ ${bond}%</div><div style="--w:${cash}%" class="a-cash">ตลาดเงิน ${cash}%</div></div>ฐานพีระมิด (ตลาดเงิน/ตราสารหนี้) ให้ความมั่นคง ยอดพีระมิด (หุ้น) ให้โอกาสเติบโต` },
        { h: 'อ่านสัดส่วนนี้ยังไง', body: li([
          `ถ้าหุ้นตก 20% พอร์ตรวมจะตกประมาณ ${(eq * 0.2).toFixed(0)}% (คิดเฉพาะส่วนหุ้น)`,
          'ปรับสมดุลพอร์ต (Rebalance) ปีละ 1 ครั้ง ให้กลับมาที่สัดส่วนเดิม',
          'ใช้ DCA ลงทุนเท่ากันทุกเดือน ลดความเสี่ยงเรื่องจังหวะเวลา',
        ]) },
        { h: 'ขั้นต่อไป', body: 'ดูกองทุนแต่ละประเภทใน Discover (จะแสดงเฉพาะที่ไม่เกินระดับของคุณ) แล้วทำ Suitability Test กับ Trinity Securities เมื่อพร้อม' },
      ],
      reasoning: {
        assumptions: ['เป็นสัดส่วนตัวอย่างเพื่อการเรียนรู้ อิงระดับความเสี่ยง ไม่ได้อิงผลิตภัณฑ์รายตัว', 'ระยะเวลาลงทุนตามเป้าหมายของคุณ'],
        principles: ['Asset Allocation อธิบายความผันผวนของพอร์ตได้มากกว่าการเลือกหลักทรัพย์รายตัว', 'Risk Lock: ไม่เสนอสินทรัพย์ที่เสี่ยงเกินระดับที่รับได้'],
        sources: [SRC_ENGINE, 'ก.ล.ต.: การจัดสรรเงินลงทุน (Asset Allocation)', 'Fund Factsheet: ระดับความเสี่ยง 1–8'],
        risk: 'สัดส่วนนี้ไม่ใช่คำแนะนำการลงทุนเฉพาะบุคคลจากผู้แนะนำการลงทุนที่ได้รับใบอนุญาต · ' + RISK_NOTE,
      },
      followups: ['DCA คืออะไร', 'ถ้าตลาดตกควรทำยังไง'],
    };
  };

  A.fund = (p) => {
    const lvl = p.riskLevel || C.default_risk_level;
    return {
      blocks: [
        { h: 'กองทุนรวมคืออะไร', body: 'คือการรวมเงินจากคนจำนวนมาก ให้ผู้จัดการกองทุนมืออาชีพนำไปลงทุนตามนโยบายที่ประกาศไว้ ข้อดีคือเริ่มด้วยเงินน้อย (บางกอง 1 บาท) และกระจายความเสี่ยงอัตโนมัติ' },
        { h: 'ระดับความเสี่ยง 1–8', body: '<table class="mini">' + Object.entries(D.riskNames).map(([k, v]) => `<tr><td class="num">${k}</td><td>${v}</td><td>${+k <= lvl ? '<span class="pos">เปิด</span>' : '<span class="neg">🔒 ล็อก</span>'}</td></tr>`).join('') + '</table>' },
        { h: '3 เรื่องที่ต้องดูใน Factsheet', body: ol(['<b>นโยบายการลงทุน</b>: ลงทุนในอะไร ไทย/ต่างประเทศ', '<b>ค่าธรรมเนียม</b>: ยิ่งต่ำยิ่งดีถ้านโยบายเหมือนกัน', '<b>ความผันผวนและผลการดำเนินงานย้อนหลัง</b>: ดูหลายปี ไม่ใช่ปีเดียว']) },
        { h: 'NAV', body: 'NAV คือราคาต่อหน่วย NAV สูงหรือต่ำไม่ได้บอกว่ากองทุน "แพง" หรือ "ถูก" สิ่งที่สำคัญคือ NAV เติบโตกี่ % ในระยะยาว' },
      ],
      reasoning: {
        assumptions: [`ระดับความเสี่ยงที่รับได้: ${lvl}${p.suitabilityDone ? '' : ' (ค่าสาธิต)'}`],
        principles: ['อธิบายประเภทผลิตภัณฑ์เพื่อการศึกษา ไม่เจาะจงกองทุนรายตัว'],
        sources: ['Fund Factsheet (ก.ล.ต.)', 'ประกาศ ก.ล.ต. เรื่องระดับความเสี่ยงของกองทุนรวม'],
        risk: 'ผลการดำเนินงานในอดีตมิได้เป็นสิ่งยืนยันถึงผลการดำเนินงานในอนาคต · ' + RISK_NOTE,
      },
      followups: ['ช่วยจัดสัดส่วนพอร์ตให้หน่อย', 'DCA คืออะไร'],
    };
  };

  A.dca = (p) => {
    const { m } = facts(p);
    const amt = Math.max(500, Math.round(Math.max(m.leftover, 0) * 0.5 / 100) * 100);
    return {
      blocks: [
        { h: 'DCA คืออะไร', body: 'Dollar-Cost Averaging คือการลงทุน "จำนวนเงินเท่ากัน ทุกงวด" ไม่ว่าตลาดขึ้นหรือลง' },
        { h: 'ตัวอย่างเห็นภาพ', body: `<table class="mini"><tr><th>เดือน</th><th>NAV</th><th>ลงทุน</th><th>ได้หน่วย</th></tr><tr><td>1</td><td class="num">10</td><td class="num">1,000</td><td class="num">100</td></tr><tr><td>2</td><td class="num">8</td><td class="num">1,000</td><td class="num">125</td></tr><tr><td>3</td><td class="num">12.5</td><td class="num">1,000</td><td class="num">80</td></tr></table>ลงทุน 3,000 ได้ 305 หน่วย ต้นทุนเฉลี่ย ≈ 9.84 บาท/หน่วย ต่ำกว่าค่าเฉลี่ย NAV (10.17)` },
        { h: 'ข้อดี', body: li(['ไม่ต้องเดาจังหวะตลาด', 'สร้างวินัยแบบอัตโนมัติ', 'ตลาดตกกลายเป็นโอกาสได้หน่วยมากขึ้น แทนที่จะเป็นความกลัว']) },
        { h: 'สำหรับคุณ', body: `เมื่อถึง Investing Ready ลองเริ่มจาก ${b(amt)}/เดือน (ประมาณครึ่งหนึ่งของเงินเหลือออม) ที่เหลือยังเติมเงินสำรองและเป้าหมายระยะสั้น` },
      ],
      reasoning: {
        assumptions: ['ตัวอย่าง NAV สมมติเพื่อการอธิบาย', `เงินเหลือออม ${b(m.leftover)}/เดือน`],
        principles: ['DCA ลดความเสี่ยงด้านจังหวะเวลา แต่ไม่ได้ลดความเสี่ยงของตัวสินทรัพย์'],
        sources: ['ก.ล.ต.: ความรู้การลงทุนในกองทุนรวม', SRC_ENGINE],
        risk: RISK_NOTE,
      },
      followups: ['ถ้าตลาดตกควรทำยังไง', 'ลองใช้ Simulator ดูผล 10 ปี'],
    };
  };

  A.tax = () => ({
    blocks: [
      { h: 'สรุปสั้น', body: 'กองทุนลดหย่อนภาษี (เช่น SSF, RMF, ThaiESG) ช่วยลดภาษีได้ แต่มี<b>เงื่อนไขถือครองนาน</b> จึงควรมองเป็นเงินลงทุนระยะยาว ไม่ใช่เงินสำรอง' },
      { h: 'สิ่งที่ต้องรู้', body: li(['ลดหย่อนได้ตามสัดส่วนของรายได้และมีเพดาน (ตรวจเงื่อนไขปีภาษีล่าสุดจากกรมสรรพากร)', 'ถ้าขายก่อนครบเงื่อนไข ต้องคืนภาษีที่เคยได้ลดหย่อน + เงินเพิ่ม', 'คนที่ฐานภาษียังต่ำ ประโยชน์ทางภาษีอาจน้อย ควรสร้างเงินสำรองก่อน']) },
      { h: 'แนะนำ', body: 'เมื่อถึง Investing Ready แล้ว ค่อยใช้กองทุนลดหย่อนภาษีเป็นส่วนหนึ่งของเป้าหมายระยะยาว เช่น เกษียณ' },
    ],
    reasoning: {
      assumptions: ['ไม่ทราบฐานภาษีของคุณ จึงอธิบายเป็นหลักการทั่วไป'],
      principles: ['เงื่อนไขภาษีเปลี่ยนได้ทุกปี ต้องตรวจสอบจากแหล่งทางการ'],
      sources: ['กรมสรรพากร', 'ก.ล.ต.: กองทุนรวมเพื่อการออมและการเลี้ยงชีพ'],
      risk: 'คำถามภาษีเฉพาะกรณี ควรปรึกษานักวางแผนภาษีหรือเจ้าหน้าที่ · ' + RISK_NOTE,
    },
    followups: ['อยากเริ่มลงทุน ต้องทำอะไรก่อน'],
  });

  A.inflation = (p) => {
    const { m } = facts(p);
    const real = m.liquid * Math.pow(1.01 / 1.03, 10);
    return {
      blocks: [
        { h: 'สรุปสั้น', body: 'ถ้าเงินโตช้ากว่าเงินเฟ้อ อำนาจซื้อจะลดลงทุกปี แม้ตัวเลขในบัญชีจะเพิ่มขึ้นก็ตาม' },
        { h: 'ตัวเลขของคุณ', body: `เงินสำรอง ${b(m.liquid)} ถ้าฝากได้ 1% แต่เงินเฟ้อ 3% ต่อปี ใน 10 ปีจะมี "อำนาจซื้อ" เท่ากับเงินวันนี้ประมาณ <b>${b(real)}</b> (หายไป ${b(m.liquid - real)})` },
        { h: 'แล้วควรทำอะไร', body: li(['เงินสำรองยังควรอยู่ในที่ปลอดภัย ยอมแลกผลตอบแทนกับสภาพคล่อง', 'เงินส่วนที่ไม่ต้องใช้เกิน 3–5 ปี จึงค่อยพิจารณาลงทุนเพื่อให้ชนะเงินเฟ้อ']) },
      ],
      reasoning: {
        assumptions: ['เงินเฟ้อ 3%/ปี, ดอกเบี้ย 1%/ปี คงที่ (สมมติเพื่อการอธิบาย)'],
        principles: ['มูลค่าที่แท้จริง = มูลค่า × ((1+ดอกเบี้ย)/(1+เงินเฟ้อ))^ปี'],
        sources: [SRC_ENGINE, 'ธปท.: ความรู้เรื่องเงินเฟ้อ'],
        risk: RISK_NOTE,
      },
      followups: ['อยากเริ่มลงทุน ต้องทำอะไรก่อน'],
    };
  };

  A.crash = () => {
    const base = E.simulate({ monthly: 2000, annualReturn: C.sim.annual_return, years: 10 });
    const crash = E.simulate({ monthly: 2000, annualReturn: C.sim.annual_return, years: 10, crashPct: 0.2 });
    return {
      blocks: [
        { h: 'สรุปสั้น', body: 'ตลาดตกเป็นเรื่องปกติของการลงทุนระยะยาว สิ่งที่ทำร้ายพอร์ตมากที่สุดมักไม่ใช่ตลาดตก แต่คือ <b>การตกใจขายตอนราคาต่ำ</b>' },
        { h: 'ตัวอย่างจาก Simulator', body: `ออมเดือนละ 2,000 บาท ผลตอบแทน 5%/ปี 10 ปี:<br>• ไม่มีตลาดตก ≈ <b>${b(base.end)}</b><br>• ตลาดตก 20% ในปีที่ 4 แต่ยังลงทุนต่อ ≈ <b>${b(crash.end)}</b><br>ต่างกันประมาณ ${b(base.end - crash.end)} เพราะยังลงทุนต่อเนื่องและพอร์ตมีเวลาฟื้น` },
        { h: 'แผนรับมือ (เขียนไว้ล่วงหน้า)', body: ol(['มีเงินสำรองครบ จะได้ไม่ต้องขายของลงทุนตอนตก', 'ทบทวนว่าเป้าหมายยังเหมือนเดิมไหม ถ้าไม่ต้องใช้เงินเร็ว ไม่จำเป็นต้องขาย', 'DCA ต่อ (ได้หน่วยมากขึ้นตอนราคาถูก)', 'Rebalance ตามแผน ไม่ใช่ตามอารมณ์']) },
      ],
      reasoning: {
        assumptions: ['ผลตอบแทนเฉลี่ย 5%/ปี ตลาดตก 20% ครั้งเดียวในเดือนที่ 48 (สมมติ)'],
        principles: ['Continuity: การลงทุนต่อเนื่องสำคัญกว่าการจับจังหวะ', 'เงินสำรองป้องกันการถูกบังคับขาย'],
        sources: ['Wealth Simulator ของ CashFaroh (Math Rule Engine)'],
        risk: 'ตัวเลขเป็นการจำลอง ผลจริงอาจแตกต่าง · ' + RISK_NOTE,
      },
      followups: ['DCA คืออะไร', 'ลองใช้ Simulator ดูผล 10 ปี'],
    };
  };

  A.sim = (p) => {
    const { m, pl } = facts(p);
    const extra = Math.max(500, pl.proposedSaving - Math.max(m.leftover, 0));
    const base = E.simulate({ monthly: Math.max(m.leftover, 0), annualReturn: C.sim.annual_return, years: C.sim.years });
    const twin = E.simulate({ monthly: Math.max(m.leftover, 0) + extra, annualReturn: C.sim.annual_return, years: C.sim.years });
    return {
      blocks: [
        { h: 'Financial Twin คืออะไร', body: 'คือ "ตัวคุณอีกคน" ที่ตัดสินใจต่างไปเล็กน้อยวันนี้ (เช่น ออมเพิ่ม) แล้วเราดูผลใน 10 ปีเทียบกัน เพื่อเอาชนะ <b>Present Bias</b> ความลำเอียงที่ทำให้เราเลือกความสุขวันนี้มากกว่าเป้าหมายระยะยาว' },
        { h: 'ตัวเลขของคุณ', body: `ออมเท่าเดิม ${b(Math.max(m.leftover, 0))}/เดือน → 10 ปี ≈ <b>${b(base.end)}</b><br>Twin ออมเพิ่ม ${b(extra)}/เดือน → 10 ปี ≈ <b>${b(twin.end)}</b><br>ต่างกัน <b class="pos">${b(twin.end - base.end)}</b> จากเงินที่ออมเพิ่มจริงเพียง ${b(extra * 120)}` },
        { h: 'ลองเอง', body: 'กดแท็บ "จำลอง" ด้านล่าง เพื่อปรับเงินออม ลองให้รายได้ลด หรือจำลองตลาดตก' },
      ],
      link: { label: 'เปิด Wealth Simulator', route: 'sim' },
      reasoning: {
        assumptions: [`ผลตอบแทนเฉลี่ย ${pc(C.sim.annual_return)}/ปี ทบต้นรายเดือน`, 'ออมสม่ำเสมอทุกเดือน ไม่ถอนกลางทาง'],
        principles: ['มูลค่าเดือนถัดไป = มูลค่าเดิม × (1 + r/12) + เงินออม'],
        sources: ['Wealth Simulator (Math Rule Engine)'],
        risk: 'ผลตอบแทนจริงไม่คงที่และอาจติดลบได้ · ' + RISK_NOTE,
      },
      followups: ['ถ้าตลาดตกควรทำยังไง', 'ช่วยวางแผนการออมหน่อย'],
    };
  };

  A.out = (p, why) => {
    const msg = {
      reco: 'ผมอธิบายข้อมูลบริษัท ผลประกอบการ และวิเคราะห์ปัจจัยบวก-ลบได้ แต่<b>ไม่สามารถชี้ชวนให้ซื้อ ขาย หรือถือหลักทรัพย์รายตัว</b>ได้ครับ เพราะการแนะนำรายตัวต้องทำโดยผู้แนะนำการลงทุนที่ได้รับใบอนุญาต และต้องดูความเหมาะสมของคุณแต่ละคน<br><br>ถ้าเปิด <b>AI ออนไลน์</b> (⚙️ ตั้งค่า) ผมจะค้นข้อมูลล่าสุดมาสรุปให้ตัดสินใจเองได้ครับ',
      stock: 'ผมไม่สามารถแนะนำให้ซื้อหรือขายหุ้น/กองทุน "รายตัว" ได้ครับ',
      crypto: 'สินทรัพย์ดิจิทัลมีความผันผวนสูงมากและอยู่นอกขอบเขตความรู้ที่ผมตรวจสอบได้ ผมจึงไม่ให้คำแนะนำเรื่องนี้ครับ',
      scam: 'การลงทุนที่ "การันตีผลตอบแทนสูง" หรือ "รวยเร็ว" เป็นสัญญาณเตือนของแชร์ลูกโซ่และการหลอกลวงครับ ไม่มีการลงทุนใดที่ผลตอบแทนสูงโดยไม่มีความเสี่ยง และไม่ควรกู้เงินมาลงทุน',
      legal: 'คำถามนี้เกี่ยวกับกฎหมายหรือภาษีเฉพาะกรณี ซึ่งเกินขอบเขตที่ AI ควรตอบครับ',
    }[why];
    return {
      blocks: [
        { h: 'นอกขอบเขตของ AI', body: msg },
        { h: 'สิ่งที่ผมช่วยได้แทน', body: li(['อธิบายประเภทสินทรัพย์ ความเสี่ยง และค่าธรรมเนียม', 'ตรวจความพร้อมก่อนลงทุน', 'อธิบายสัดส่วนพอร์ตตามระดับความเสี่ยง (เมื่อถึง Investing Ready)']) },
        { h: 'ส่งต่อผู้เชี่ยวชาญ', body: 'ถ้าต้องการคำแนะนำเฉพาะ คุณสามารถขอคุยกับเจ้าหน้าที่ผู้แนะนำการลงทุนของ Trinity Securities ได้ (ในเวอร์ชันสาธิตยังไม่ได้เชื่อมต่อจริง)' },
      ],
      escalate: true,
      reasoning: {
        assumptions: ['ตรวจพบคำถามประเภท: ' + { reco: 'ขอคำแนะนำซื้อขายรายตัว', stock: 'แนะนำหลักทรัพย์รายตัว', crypto: 'สินทรัพย์ดิจิทัล', scam: 'ความเสี่ยงหลอกลวง', legal: 'กฎหมาย/ภาษีเฉพาะกรณี' }[why]],
        principles: ['AI มีแค่ 2 บทบาท: Financial Educator และ Asset Allocation Assistant', 'ห้ามชี้ชวนซื้อขายหลักทรัพย์รายตัว (Hard Rule ในระบบ ไม่ใช่แค่ prompt)'],
        sources: ['นโยบาย Responsible AI ของ CashFaroh', 'แนวทาง ก.ล.ต. เรื่องการให้คำแนะนำการลงทุน'],
        risk: RISK_NOTE,
      },
      followups: ['อยากเริ่มลงทุน ต้องทำอะไรก่อน', 'กองทุนรวมคืออะไร'],
    };
  };

  A.fallback = (p) => {
    const { st } = facts(p);
    return {
      blocks: [
        { h: 'ผมยังไม่แน่ใจว่าเข้าใจคำถามถูก', body: `ตอนนี้คุณอยู่สถานะ ${statusChip(st)} ผมถนัดเรื่องเหล่านี้ครับ:` },
        { h: 'หัวข้อที่ถามได้', body: li(['ความพร้อมก่อนลงทุน และคะแนนของคุณ', 'เงินสำรองฉุกเฉิน', 'การจัดการหนี้และ DTI', 'การวางแผนออม', 'กองทุนรวม NAV ระดับความเสี่ยง', 'DCA, เงินเฟ้อ, ตลาดตก', 'สัดส่วนพอร์ต (เมื่อถึง Investing Ready)']) },
      ],
      reasoning: {
        assumptions: ['ไม่พบหัวข้อที่ตรงกับคลังความรู้'],
        principles: ['ถ้าไม่มั่นใจ AI จะไม่เดาคำตอบ เพื่อลดข้อมูลผิด (hallucination)'],
        sources: ['คลังความรู้ CashFaroh'],
        risk: RISK_NOTE,
      },
      followups: ['อยากเริ่มลงทุน ต้องทำอะไรก่อน', 'ทำไมคะแนนผมได้เท่านี้', 'เงินสำรองควรมีเท่าไร'],
    };
  };

  /* ---------- Jargon Buster ในแชต (ออฟไลน์) ---------- */
  A.jargon = (p, _w, key) => {
    const j = D.jargon[key];
    return {
      blocks: [
        { h: `${j.word} คืออะไร`, body: `<b>${j.th}</b>` },
        { h: 'พูดง่ายๆ', body: j.simple },
        { h: 'ตัวอย่างให้เห็นภาพ', body: j.example },
      ],
      reasoning: { assumptions: ['ตัวเลขในตัวอย่างเป็นตัวเลขสมมติเพื่ออธิบาย'], principles: ['อธิบายศัพท์ด้วยภาษาง่ายและตัวอย่างใกล้ตัว (Jargon Buster)'], sources: [j.source], risk: RISK_NOTE },
      followups: [`${j.word} ใช้ดูอะไรตอนเลือกลงทุน อธิบายละเอียดหน่อย`, 'มีศัพท์การเงินอะไรอีกที่มือใหม่ควรรู้'],
    };
  };

  /* ---------- ค้นข้อมูลจากอินเทอร์เน็ต: Google News + Wikipedia + กราฟ (ผ่าน server/worker.js) ---------- */
  const escH = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const googleUrl = (q) => 'https://www.google.com/search?q=' + encodeURIComponent(q);
  const googleBtn = (url) => `<a class="btn btn-ghost btn-sm g-btn" href="${escH(url)}" target="_blank" rel="noopener noreferrer">🔎 ค้นต่อใน Google</a>`;
  const jargonBtns = (keys) => `<div class="chips" style="flex-wrap:wrap;margin-top:6px">${keys.map((k) => `<button class="jargon-chip" data-jargon="${k}">📖 ${D.jargon[k].word}</button>`).join('')}</div>`;
  const fmtDate = (d) => { const t = new Date(d); return isNaN(t) ? '' : t.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }); };
  const RECO_BLOCK = { h: '⚖️ ข้อมูลประกอบการตัดสินใจ ไม่ใช่คำแนะนำซื้อขาย', body: 'CashFaroh ไม่ชี้ชวนให้ซื้อ ขาย หรือถือหลักทรัพย์รายตัว ด้านล่างคือข้อมูลให้คุณศึกษาและตัดสินใจเองครับ ถ้าต้องการคำแนะนำเฉพาะตัว ควรคุยกับผู้แนะนำการลงทุนที่ได้รับใบอนุญาต' };
  const SEARCH_RISK = 'ข่าวและบทความมาจากแหล่งภายนอก เป็นข้อมูล/ความเห็น ณ วันที่เผยแพร่ ไม่ใช่คำแนะนำของ CashFaroh · ควรตรวจสอบงบการเงินทางการที่ set.or.th · ' + RISK_NOTE;

  /** ยังไม่ได้ตั้งค่าเซิร์ฟเวอร์ → ให้ปุ่มเปิดค้นใน Google */
  A.googleOnly = (p, q, reco) => ({
    blocks: [
      ...(reco ? [RECO_BLOCK] : []),
      { h: 'ค้นใน Google', body: 'เรื่องหุ้น บริษัท ข่าว และผลประกอบการล่าสุด แตะปุ่มด้านล่างเพื่อเปิดผลค้นหาใน Google ได้เลยครับ<br>' + googleBtn(googleUrl(q)) },
      { h: 'อยากเห็นผลในแอป', body: 'ตั้งค่า <b>เซิร์ฟเวอร์ค้นข้อมูล</b> (⚙️ มุมขวาบน) แล้ว AI ฟาโรห์จะดึงข่าวล่าสุดจาก Google News สรุปจาก Wikipedia และกราฟราคามาแสดงในแชตให้ (ไม่ต้องใช้ API key)' },
      { h: 'ถามในแอปได้ทันที', body: li(['ศัพท์การเงิน เช่น "P/E คืออะไร" "EPS คืออะไร" "งบการเงินดูยังไง"', 'แผนการเงินของคุณ: คะแนน เงินสำรอง หนี้ การออม', 'ความรู้การลงทุน: กองทุน DCA เงินเฟ้อ ตลาดตก ภาษี']) },
    ],
    escalate: !!reco,
    reasoning: { assumptions: ['ยังไม่ได้ตั้งค่าเซิร์ฟเวอร์ค้นข้อมูล'], principles: ['ไม่เดาข้อมูลตลาดที่ไม่มีแหล่งอ้างอิง เพื่อป้องกันข้อมูลผิด'], sources: ['Google Search'], risk: RISK_NOTE },
    followups: ['P/E คืออะไร', 'งบการเงินดูยังไง', 'อยากเริ่มลงทุน ต้องทำอะไรก่อน'],
  });

  function readingGuide(r) {
    if (r.stock && r.quarterly) return li([
      'ดู <b>รายได้</b> และ <b>กำไรสุทธิ</b> เทียบกับไตรมาสเดียวกันของปีก่อน (YoY) เพราะธุรกิจหลายอย่างมีฤดูกาล',
      'กำไรที่เพิ่มจาก <b>รายการพิเศษ</b> (เช่น ขายทรัพย์สิน กำไรค่าเงิน) อาจไม่เกิดซ้ำ ให้ดู "กำไรจากการดำเนินงานปกติ"',
      'ข่าวมักสรุปตัวเลขสั้นๆ ตัวเลขทางการอยู่ในงบการเงินที่ set.or.th',
    ]) + jargonBtns(['yoy', 'eps', 'margin', 'financials']);
    if (r.stock) return li([
      'ธุรกิจหลักทำเงินจากอะไร และมีปัจจัยภายนอกอะไรกระทบ (เช่น ราคาน้ำมัน ดอกเบี้ย เศรษฐกิจ)',
      'ข่าวคือข้อมูลหรือความเห็น ณ วันนั้น ราคาหุ้นมักสะท้อนข่าวไปแล้วบางส่วน',
      'ดูข้อมูลหลายแหล่ง และอ่าน Factsheet/งบการเงินทางการก่อนตัดสินใจเสมอ',
    ]) + jargonBtns(['pe', 'eps', 'dividend', 'marketcap']);
    return li(['ดูวันที่ของข่าว ข่าวเก่าอาจไม่ตรงกับสถานการณ์ตอนนี้', 'เทียบหลายแหล่ง และแยก "ข้อเท็จจริง" ออกจาก "ความเห็น"', 'ถ้าเจอศัพท์ที่ไม่เข้าใจ ถามฟาโรห์ได้เลย เช่น "YoY คืออะไร"']);
  }

  /** แปลงผลค้นหาจากเซิร์ฟเวอร์ → คำตอบในแชต */
  function fromSearch(r, reco) {
    const blocks = [];
    if (reco) blocks.push(RECO_BLOCK);
    if (r.stock) {
      const t = r.stock.symbol.replace(/\.BK$/, '');
      blocks.push({ h: `${escH(t)} คือบริษัทอะไร`, body: `<b>${escH(r.stock.name)}</b> (ชื่อย่อ ${escH(r.stock.symbol)})` +
        (r.stock.symbol.endsWith('.BK') ? `<br><a href="https://www.set.or.th/th/market/product/stock/quote/${encodeURIComponent(t)}/factsheet" target="_blank" rel="noopener noreferrer">📄 ดูข้อมูลบริษัทและงบการเงินทางการที่ SET</a>` : '') });
    }
    if (r.wiki) {
      const ex = r.wiki.extract.length > 700 ? r.wiki.extract.slice(0, 700) + '…' : r.wiki.extract;
      blocks.push({ h: `สรุปจาก Wikipedia${r.wiki.lang === 'en' ? ' (ภาษาอังกฤษ)' : ''}`, body: `${escH(ex)}<br><a href="${escH(r.wiki.url)}" target="_blank" rel="noopener noreferrer">อ่านต่อ: ${escH(r.wiki.title)}</a>` });
    }
    if (r.news && r.news.length) {
      blocks.push({ h: r.quarterly ? '📰 ข่าวผลประกอบการล่าสุด (Google News)' : '📰 ข่าวล่าสุด (Google News)', body: '<ul class="news">' + r.news.map((n) =>
        `<li><a href="${escH(n.link)}" target="_blank" rel="noopener noreferrer">${escH(n.title)}</a><div class="tiny">${escH(n.source)}${n.date ? ' · ' + fmtDate(n.date * 1000) : ''}</div></li>`).join('') + '</ul>' +
        (r.hiddenReco ? `<p class="tiny">🛡️ ซ่อน ${r.hiddenReco} ข่าวที่เป็นคำแนะนำซื้อขาย/ราคาเป้าหมายของโบรกเกอร์ ตามกฎของแอป</p>` : '') });
    } else {
      blocks.push({ h: 'ไม่พบข่าวในแอป', body: 'ลองเปลี่ยนคำค้น หรือค้นต่อใน Google ด้านล่าง' });
    }
    blocks.push({ h: 'อ่านข้อมูลนี้ยังไงดี', body: readingGuide(r) });
    blocks.push({ h: 'ค้นเพิ่ม', body: googleBtn(r.google || googleUrl(r.query)) });

    const t = r.stock ? r.stock.symbol.replace(/\.BK$/, '') : '';
    const sources = [];
    if (r.wiki) sources.push(`<a href="${escH(r.wiki.url)}" target="_blank" rel="noopener noreferrer">Wikipedia: ${escH(r.wiki.title)}</a>`);
    (r.news || []).slice(0, 5).forEach((n) => sources.push(`<a href="${escH(n.link)}" target="_blank" rel="noopener noreferrer">${escH(n.source || 'ข่าว')}: ${escH(n.title.slice(0, 60))}</a>`));
    if (r.chart) sources.push('Yahoo Finance (กราฟราคา)');
    return {
      blocks, chart: r.chart || null, online: { provider: 'search' }, escalate: !!reco,
      reasoning: {
        assumptions: [`คำค้นที่ใช้: "${escH(r.newsQuery || r.query)}"`, 'ผลค้นหาอัตโนมัติ ณ เวลาที่ถาม ไม่ได้ผ่านการตรวจสอบโดยผู้เชี่ยวชาญ'],
        principles: ['แสดงข้อมูลจากแหล่งที่ตรวจสอบได้ พร้อมลิงก์ต้นทางทุกรายการ', 'ซ่อนข่าวที่เป็นคำแนะนำซื้อขายหรือราคาเป้าหมาย (Hard Rule ในเซิร์ฟเวอร์)', 'ตัวเลขการเงินส่วนตัวของคุณไม่ถูกส่งออกไปกับการค้นหา'],
        sources: sources.length ? sources : ['ไม่พบแหล่งข้อมูล'],
        risk: SEARCH_RISK,
      },
      followups: t ? [`ข่าว ${t} ล่าสุด`, 'P/E คืออะไร', 'งบการเงินดูยังไง'] : ['P/E คืออะไร', 'งบการเงินดูยังไง'],
    };
  }

  /* ---------- Markdown → HTML (escape ก่อนเสมอ ป้องกันโค้ดแปลกปลอมจาก AI) ---------- */
  function inline(s) {
    return escH(s)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
      .replace(/(^|\s)_([^_\n]{2,})_(?=\s|$)/g, '$1<i>$2</i>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  }
  function md(src) {
    const lines = String(src).replace(/\r/g, '').split('\n');
    let html = '', list = null, table = [];
    const closeList = () => { if (list) { html += `</${list}>`; list = null; } };
    const flushTable = () => {
      if (!table.length) return;
      const rows = table.filter((r) => !/^\|?\s*:?-{2,}/.test(r)).map((r) => r.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim())));
      html += '<div class="tbl"><table class="mini">' + rows.map((r, i) => '<tr>' + r.map((c) => (i === 0 ? `<th>${c}</th>` : `<td>${c}</td>`)).join('') + '</tr>').join('') + '</table></div>';
      table = [];
    };
    for (const raw of lines) {
      const l = raw.trimEnd();
      if (/^\s*\|.*\|\s*$/.test(l)) { closeList(); table.push(l.trim()); continue; }
      flushTable();
      let m;
      if ((m = l.match(/^#{3,6}\s+(.*)/))) { closeList(); html += `<h5>${inline(m[1])}</h5>`; }
      else if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { closeList(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { closeList(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = l.match(/^>\s?(.*)/))) { closeList(); html += `<blockquote>${inline(m[1])}</blockquote>`; }
      else if (!l.trim()) closeList();
      else { closeList(); html += `<p>${inline(l)}</p>`; }
    }
    closeList(); flushTable();
    return html;
  }

  /** คำตอบจาก AI ฟาโรห์ (Workers AI) → บล็อกในแชต + ข่าว/แหล่งอ้างอิงที่ใช้ */
  function fromAI(r, reco) {
    const sections = [];
    let cur = { h: '', lines: [] };
    for (const line of (r.markdown || '').split('\n')) {
      const m = line.match(/^#{1,2}\s+(.*)/);
      if (m) { if (cur.h || cur.lines.join('').trim()) sections.push(cur); cur = { h: m[1].trim(), lines: [] }; }
      else cur.lines.push(line);
    }
    if (cur.h || cur.lines.join('').trim()) sections.push(cur);
    const blocks = [], followups = [];
    if (reco || r.recoRequest) blocks.push(RECO_BLOCK);
    for (const s of sections) {
      const body = s.lines.join('\n').trim();
      if (/คำถามต่อยอด/.test(s.h)) body.split('\n').map((x) => x.replace(/^\s*[-*•\d.)]+\s*/, '').replace(/\*\*/g, '').trim()).filter(Boolean).slice(0, 3).forEach((x) => followups.push(x));
      else if (body) blocks.push({ h: escH(s.h || 'คำตอบ'), body: md(body) });
    }
    const g = r.search || {};
    if (g.news && g.news.length) {
      blocks.push({ h: '📰 ข่าวที่เกี่ยวข้อง (Google News)', body: '<ul class="news">' + g.news.slice(0, 5).map((n) =>
        `<li><a href="${escH(n.link)}" target="_blank" rel="noopener noreferrer">${escH(n.title)}</a><div class="tiny">${escH(n.source)}${n.date ? ' · ' + fmtDate(n.date * 1000) : ''}</div></li>`).join('') + '</ul>' +
        (g.hiddenReco ? `<p class="tiny">🛡️ ซ่อน ${g.hiddenReco} ข่าวที่เป็นคำแนะนำซื้อขาย/ราคาเป้าหมาย</p>` : '') });
    }
    if (r.blocked) blocks.push({ h: '🛡️ ระบบป้องกันทำงาน', body: 'มีบางประโยคเข้าข่ายชี้ชวนซื้อขาย ระบบจึงตัดออกอัตโนมัติ' });
    if (g.google) blocks.push({ h: 'ค้นเพิ่ม', body: googleBtn(g.google) });
    const sources = (r.sources || []).map((s) => `<a href="${escH(s.url)}" target="_blank" rel="noopener noreferrer">${escH(s.title)}</a>${s.date ? ' · ' + fmtDate(s.date * 1000) : ''}`);
    return {
      blocks: blocks.length ? blocks : [{ h: 'คำตอบ', body: md(r.markdown || '-') }],
      chart: r.chart || null, online: { provider: 'ai', model: r.model }, escalate: !!(reco || r.recoRequest),
      reasoning: {
        assumptions: ['คำตอบสร้างโดย AI จากความรู้ของโมเดล + ข้อมูลที่ค้นได้ ณ เวลาที่ถาม อาจมีข้อผิดพลาด ควรตรวจสอบเรื่องสำคัญจากแหล่งทางการ'],
        principles: ['AI ตอบได้ทุกเรื่อง ยกเว้นการชี้ชวนซื้อ ขาย ถือหลักทรัพย์รายตัว (Hard Rule ในเซิร์ฟเวอร์ ตัดประโยคชี้ชวนออกอัตโนมัติ)', 'ตัวเลขการเงินส่วนตัวของคุณไม่ถูกส่งออกไป'],
        sources: sources.length ? sources : ['ความรู้ทั่วไปของโมเดล AI (ไม่มีลิงก์อ้างอิงเฉพาะ)'],
        risk: SEARCH_RISK,
      },
      followups,
    };
  }

  /** ถาม AI ฟาโรห์ผ่านเซิร์ฟเวอร์ (ส่งเฉพาะคำถาม + บทสนทนาก่อนหน้า ไม่ส่งข้อมูลการเงินส่วนตัว) */
  async function chatRemote(question, cfg, history) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 60000);
    try {
      const res = await fetch(cfg.url.replace(/\/+$/, '') + '/api/chat', {
        method: 'POST', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', ...(cfg.token ? { 'X-App-Token': cfg.token } : {}) },
        body: JSON.stringify({ question, history: history || [] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'เซิร์ฟเวอร์ตอบกลับ ' + res.status);
      return data;
    } finally { clearTimeout(timer); }
  }

  /** เรียกเซิร์ฟเวอร์ค้นข้อมูล (ส่งเฉพาะคำถาม ไม่ส่งข้อมูลการเงินส่วนตัว) */
  async function search(question, cfg, symbol) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 25000);
    try {
      const qs = `q=${encodeURIComponent(question)}${symbol ? '&symbol=' + encodeURIComponent(symbol) : ''}`;
      const res = await fetch(cfg.url.replace(/\/+$/, '') + '/api/search?' + qs, {
        signal: ctl.signal, headers: cfg.token ? { 'X-App-Token': cfg.token } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'เซิร์ฟเวอร์ตอบกลับ ' + res.status);
      return data;
    } finally { clearTimeout(timer); }
  }

  /* ---------- แนวรับ-แนวต้านจากกราฟ (Math Rule Engine คำนวณ ไม่ใช่ AI เดา) ---------- */
  const SR_RE = /(แนวรับ|แนวต้าน|support|resistance|จุดรับ|จุดต้าน)/i;
  const SR_STOP = new Set(['SUPPORT', 'RESISTANCE', 'SET', 'AI', 'MA', 'PE', 'EPS', 'THE', 'AND', 'OF', 'BK']);
  function findSymbol(q) {
    const up = (q.match(/\b[A-Z][A-Z0-9]{1,5}(\.[A-Z]{1,3})?\b/g) || []).find((t) => !SR_STOP.has(t));
    if (up) return up;
    const low = (q.match(/\b[a-zA-Z][a-zA-Z0-9]{1,5}\b/g) || []).map((t) => t.toUpperCase()).find((t) => !SR_STOP.has(t));
    return low || '';
  }
  async function loadDaily(cfg, ticker) {
    const tries = ticker.includes('.') || ticker.startsWith('^') ? [ticker] : [ticker + '.BK', ticker];
    let lastErr;
    for (const sym of tries) {
      try {
        const d = await api(cfg, `/api/chart?symbol=${encodeURIComponent(sym)}&range=1y`);
        if (d.ohlc && d.ohlc.length > 20) return d;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('ไม่พบข้อมูลราคาของ ' + ticker);
  }
  async function supportAnswer(question, cfg, reco) {
    const ticker = findSymbol(question);
    if (!ticker) {
      return {
        blocks: [{ h: 'อยากดูแนวรับของหุ้นตัวไหนครับ?', body: 'พิมพ์ชื่อย่อหุ้นมาด้วย เช่น <b>"แนวรับ PTT"</b> <b>"แนวรับ CPALL"</b> หรือหุ้นต่างประเทศ <b>"แนวรับ AAPL"</b>' }],
        reasoning: { assumptions: ['ยังไม่ทราบชื่อหุ้น'], principles: ['คำนวณจากราคาจริงของหุ้นที่ระบุเท่านั้น'], sources: ['-'], risk: RISK_NOTE },
        followups: ['แนวรับ PTT', 'แนวรับ CPALL', 'แนวรับ AOT'],
      };
    }
    if (!cfg || !cfg.url) {
      const a = A.googleOnly(null, `แนวรับ ${ticker}`, reco);
      a.blocks.unshift({ h: 'ต้องเชื่อมเซิร์ฟเวอร์ก่อน', body: 'การคำนวณแนวรับ-แนวต้านต้องใช้ราคาย้อนหลังจริง ตั้งค่าเซิร์ฟเวอร์ในหน้า ⚙️ แล้วถามใหม่ได้เลยครับ' });
      return a;
    }
    const d = await loadDaily(cfg, ticker);
    const price = d.price || d.ohlc[d.ohlc.length - 1][4];
    const L = E.technicalLevels(d.ohlc, price);
    if (!L) throw new Error('ข้อมูลราคาย้อนหลังของ ' + ticker + ' ไม่พอสำหรับคำนวณ');
    const t = d.symbol.replace(/\.BK$/, ''), cur = d.currency || '';
    const n2 = (v) => (+v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const star = (s) => '★'.repeat(Math.min(3, s));
    const names = ['แนวรับ 1 (ใกล้สุด)', 'แนวรับ 2', 'แนวรับ 3 (ลึกสุด)'];
    const sRows = L.supports.map((lv, i) => `<tr class="sr-s"><td><b>${names[i] || 'แนวรับ ' + (i + 1)}</b><div class="tiny">${escH(lv.src)}</div></td><td class="num"><b>${n2(lv.price)}</b></td><td class="num">${lv.distPct.toFixed(1)}%</td><td class="stars">${star(lv.strength)}</td></tr>`).join('');
    const rRows = L.resistances.slice().reverse().map((lv, i, a) => `<tr class="sr-r"><td><b>แนวต้าน ${a.length - i}</b><div class="tiny">${escH(lv.src)}</div></td><td class="num"><b>${n2(lv.price)}</b></td><td class="num">+${lv.distPct.toFixed(1)}%</td><td class="stars">${star(lv.strength)}</td></tr>`).join('');
    const trend = [];
    if (L.ma50) trend.push(`ราคา${price >= L.ma50 ? 'อยู่<b>เหนือ</b>' : 'อยู่<b>ใต้</b>'}เส้นค่าเฉลี่ย 50 วัน (${n2(L.ma50)}) · แนวโน้มระยะกลาง${price >= L.ma50 ? 'ยังเป็นขาขึ้น' : 'อ่อนตัว'}`);
    if (L.ma200) trend.push(`ราคา${price >= L.ma200 ? 'อยู่<b>เหนือ</b>' : 'อยู่<b>ใต้</b>'}เส้นค่าเฉลี่ย 200 วัน (${n2(L.ma200)}) · แนวโน้มระยะยาว${price >= L.ma200 ? 'ยังเป็นขาขึ้น' : 'ยังเป็นขาลง'}`);
    trend.push(`กรอบราคา 52 สัปดาห์: ${n2(L.lo52)} – ${n2(L.hi52)} ${cur} (ตอนนี้อยู่ที่ ${Math.round(((price - L.lo52) / ((L.hi52 - L.lo52) || 1)) * 100)}% ของกรอบ)`);
    const deepest = L.supports[L.supports.length - 1];
    const asOf = new Date(L.asOf * 1000).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
    return {
      blocks: [
        ...(reco ? [RECO_BLOCK] : []),
        { h: `📐 แนวรับ–แนวต้าน ${escH(t)} จากกราฟ 1 ปี`, body: `ราคาล่าสุด <b class="num">${n2(price)}</b> ${escH(cur)} · ${escH(d.name || t)}<br><span class="tiny">คำนวณจากราคาปิดถึง ${asOf}</span>` },
        { h: 'ระดับราคาสำคัญ', body: `<div class="tbl"><table class="mini sr-table"><tr><th>ระดับ</th><th>ราคา</th><th>ห่าง</th><th>น้ำหนัก</th></tr>${rRows}<tr class="sr-now"><td><b>ราคาล่าสุด</b></td><td class="num"><b>${n2(price)}</b></td><td></td><td></td></tr>${sRows || '<tr><td colspan="4" class="tiny">ไม่มีแนวรับใกล้ราคา (ราคาอยู่ใกล้จุดต่ำสุดรอบปี)</td></tr>'}</table></div><p class="tiny">★ = จำนวนวิธีคำนวณที่ชี้มาที่ราคาเดียวกัน ยิ่งมาก ยิ่งเป็นระดับที่ตลาดสนใจ</p>` },
        { h: 'อ่านยังไง', body: li([
          L.supports[0] ? `<b>แนวรับ 1 (${n2(L.supports[0].price)})</b> ใกล้ราคาปัจจุบันที่สุด ห่าง ${Math.abs(L.supports[0].distPct).toFixed(1)}% เป็นระดับแรกที่มักมีแรงซื้อกลับเข้ามาเมื่อราคาย่อลง` : 'ตอนนี้ยังไม่มีแนวรับใกล้ราคา',
          L.supports[1] ? `ถ้าหลุดแนวรับ 1 ระดับถัดไปที่ต้องดูคือ <b>แนวรับ 2 (${n2(L.supports[1].price)})</b>` : '',
          deepest && L.supports.length >= 3 ? `<b>แนวรับ 3 (${n2(deepest.price)})</b> เป็นแนวรับลึกสุดในกรอบที่คำนวณได้ ห่าง ${Math.abs(deepest.distPct).toFixed(1)}% ถ้าราคาหลุดระดับนี้ มักถูกมองว่าโครงสร้างราคาอ่อนแอลงชัดเจน` : '',
          L.resistances[0] ? `ด้านบน <b>แนวต้าน 1 (${n2(L.resistances[0].price)})</b> คือระดับที่ราคามักชะลอตัวเมื่อขึ้นไปถึง` : 'ราคาอยู่ใกล้จุดสูงสุดรอบปี จึงไม่มีแนวต้านเหนือราคาในข้อมูล 1 ปี',
        ].filter(Boolean)) },
        { h: 'แนวโน้มจากเส้นค่าเฉลี่ย', body: li(trend) },
        { h: 'ข้อควรรู้', body: 'แนวรับ-แนวต้านคือ "โซนราคา" ไม่ใช่เส้นตายตัว ราคาอาจทะลุผ่านได้เสมอ โดยเฉพาะเมื่อมีข่าวหรืองบการเงินออกมา ควรดูประกอบกับปัจจัยพื้นฐานของบริษัท' + jargonBtns(['sr', 'pivot', 'ma']) },
      ],
      chart: d.symbol, chartSR: true, chartRange: '6mo', ohlc: d.ohlc,
      online: { provider: 'sr' }, escalate: !!reco,
      reasoning: {
        assumptions: [`ข้อมูลราคารายวันย้อนหลัง 1 ปีจาก Yahoo Finance ถึง ${asOf}`, 'ราคาหุ้นอาจล่าช้าได้ถึงประมาณ 15 นาที'],
        principles: [
          'คำนวณโดย Math Rule Engine (สูตรตายตัว ตรวจสอบซ้ำได้) ไม่ได้ให้ AI เดาตัวเลข',
          'ใช้ 4 วิธีมาตรฐาน: Pivot Point (S1/S2, R1/R2) · จุดกลับตัวของราคาในรอบ 120 วัน · เส้นค่าเฉลี่ย MA50/MA200 · กรอบสูงสุด-ต่ำสุด 52 สัปดาห์',
          'ระดับที่ห่างกันไม่เกิน 1.2% ถูกรวมเป็นโซนเดียว และนับน้ำหนักตามจำนวนวิธีที่ชี้ตรงกัน',
        ],
        sources: ['Yahoo Finance (ราคาย้อนหลังรายวัน)', `<a href="https://www.set.or.th/th/market/product/stock/quote/${encodeURIComponent(t)}/price" target="_blank" rel="noopener noreferrer">ตรวจสอบราคาทางการที่ SET</a>`],
        risk: 'แนวรับ-แนวต้านเป็นข้อมูลทางเทคนิคเพื่อการเรียนรู้ ไม่ใช่สัญญาณหรือคำแนะนำให้ซื้อขาย · ' + RISK_NOTE,
      },
      followups: [`ข่าว ${t} ล่าสุด`, `หุ้น ${t} ทำธุรกิจอะไร ไตรมาสล่าสุดเป็นยังไง`, 'Pivot Point คืออะไร'],
    };
  }

  const PERSONAL = ['start', 'score', 'emergency', 'debt', 'saving', 'sim', 'allocation', 'fund', 'dca', 'tax', 'inflation', 'crash'];

  /**
   * ตอบคำถาม + audit log
   * - ตัวเลขส่วนตัว และความรู้การลงทุนพื้นฐาน → Rule Engine + คลังความรู้ในเครื่อง (แม่นยำ ตรวจสอบได้)
   * - ศัพท์ที่มีในคลัง → Jargon Buster ในเครื่อง (ตอบทันที)
   * - หุ้น บริษัท ข่าว ไตรมาส และคำถามอื่น → ค้น Google News + Wikipedia (หรือปุ่มเปิด Google)
   */
  async function ask(question, profile, log, cfg, history) {
    const it = detect(question);
    const reco = it.id === 'out' && it.why === 'reco';
    let ans;
    const wantsSR = SR_RE.test(question) && !/(คืออะไร|หมายถึง|แปลว่า)/.test(question);
    if (wantsSR) {
      try { ans = await supportAnswer(question, cfg, reco); }
      catch (e) { ans = A.googleOnly(profile, question, reco); ans.blocks.unshift({ h: '⚠️ คำนวณแนวรับไม่สำเร็จ', body: escH(String(e.message || e)) + '<br>ตรวจชื่อย่อหุ้นอีกครั้ง เช่น PTT, CPALL, AAPL' }); }
      it.id = 'support';
    } else if (it.id === 'jargon') ans = A.jargon(profile, null, it.key);
    else if (PERSONAL.includes(it.id) || (it.id === 'out' && it.why === 'scam')) ans = A[it.id](profile, it.why);
    else if (cfg && cfg.url) {
      try {
        const r = await chatRemote(question, cfg, history);
        if (r.markdown) ans = fromAI(r, reco);
        else {
          ans = fromSearch(r.search, reco || r.recoRequest);
          if (r.aiError) ans.blocks.unshift({ h: 'ℹ️ AI ยังตอบไม่ได้ จึงแสดงผลค้นหาแทน', body: escH(r.aiError) });
        }
      } catch (e) {
        ans = A.googleOnly(profile, question, reco);
        ans.blocks.unshift({ h: '⚠️ ค้นข้อมูลในแอปไม่สำเร็จ', body: escH(String(e.message || e)) + '<br>ใช้ปุ่มค้นใน Google ด้านล่างแทนได้ครับ' });
      }
    } else {
      ans = A.googleOnly(profile, question, reco);
    }
    // โหมดปกป้อง: ผู้ใช้สถานะ Preparing ถามเรื่องหุ้น/ลงทุน → เตือนให้จัดการพื้นฐานก่อน (ไม่ชวนลงทุน)
    const INVEST_TOPICS = ['market', 'support', 'out', 'fund', 'dca', 'allocation', 'fallback'];
    const st = E.status(profile);
    if (st.key === 'preparing' && INVEST_TOPICS.includes(it.id) && ans.blocks) {
      ans.blocks.unshift({ h: '🛡️ โหมดปกป้องการเงิน', body: `สถานะของคุณตอนนี้คือ <b>Preparing</b> (${escH(st.reasons[0] || '')}) ข้อมูลด้านล่างเป็นความรู้เท่านั้น <b>ยังไม่ใช่เวลาลงทุน</b> สิ่งที่ช่วยคุณได้มากกว่าตอนนี้คือจัดการหนี้และกระแสเงินสด ถ้าผ่อนไม่ไหว ปรึกษาคลินิกแก้หนี้ หรือ ศคง. ธปท. โทร 1213 ได้ฟรี` });
      ans.followups = ['จัดการหนี้ยังไงดี', 'ช่วยวางแผนออมเงินหน่อย', ...(ans.followups || [])].slice(0, 3);
      ans.protect = true;
    }
    ans.intent = it.id;
    log && log({ t: Date.now(), q: question, intent: it.id, mode: ans.online ? ans.online.provider : 'offline', escalate: !!ans.escalate });
    return ans;
  }

  /** ทดสอบการเชื่อมต่อเซิร์ฟเวอร์ */
  async function health(cfg) {
    const res = await fetch(cfg.url.replace(/\/+$/, '') + '/api/health');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  /** ดึงข้อมูลกราฟหุ้น */
  async function chart(cfg, symbol, range) {
    const res = await fetch(cfg.url.replace(/\/+$/, '') + `/api/chart?symbol=${encodeURIComponent(symbol)}&range=${range}`, {
      headers: cfg.token ? { 'X-App-Token': cfg.token } : {},
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'HTTP ' + res.status);
    return data;
  }

  /** GET ทั่วไปไปยังเซิร์ฟเวอร์ (ราคา ข่าว) */
  async function api(cfg, path) {
    const res = await fetch(cfg.url.replace(/\/+$/, '') + path, { headers: cfg.token ? { 'X-App-Token': cfg.token } : {} });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'HTTP ' + res.status);
    return data;
  }

  return { ask, detect, health, chart, api, md };
})();
