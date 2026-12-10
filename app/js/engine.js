/* =========================================================================
 * CashFaroh: Math Rule Engine (deterministic)
 * -------------------------------------------------------------------------
 * ตัวเลข การคำนวณ และการตัดสินสถานะ "ทั้งหมด" มาจากไฟล์นี้
 * AI Coach (coach.js) ห้ามคำนวณเอง ทำได้แค่หยิบผลจากที่นี่ไปอธิบาย
 *
 * ในระบบจริง ส่วนนี้ควรย้ายไปอยู่ฝั่ง backend (Python FastAPI) และ
 * Risk Lock (isProductAllowed) ต้องบังคับใช้ที่ backend เป็น hard rule
 * ========================================================================= */
(function () {
  const C = window.CF_CONFIG;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const safeDiv = (a, b) => (b > 0 ? a / b : 0);
  /** ตัวเลขเงินจากผู้ใช้: ไม่ใช่ตัวเลข / ติดลบ / Infinity → 0 (กันหารด้วยศูนย์ NaN และ Infinity) */
  const money = (v) => { const n = +v; return Number.isFinite(n) && n > 0 ? n : 0; };

  /** ตัดเศษจากการหาร (กัน 0.1 กลายเป็น 0.0999…) ก่อนเทียบกับขอบช่วง */
  const R9 = (x) => Math.round(x * 1e9) / 1e9;

  /**
   * ตัวชี้วัดพื้นฐาน (สูตรตาม docs/ASSESSMENT.md · ค่าเกณฑ์ใน config.js) · กรณีพิเศษ:
   * - รายได้ 0 → อัตราส่วนการออมและ DSR แสดงเป็น 0 (หารไม่ได้) แต่ noIncome = true · ตอนตัดสินถือว่าออมติดลบ (facts)
   * - มีหนี้แต่รายได้ 0 → dsrUnknown = true · ตอนตัดสินถือว่า DSR เกิน 50%
   * - รายจ่าย + ผ่อนหนี้ = 0 → สภาพคล่องคิดเป็นเดือนไม่ได้ (emergency_months = 0, noBurn = true) → 0 คะแนนจนกว่าจะกรอกรายจ่าย
   */
  /** สถานะหนี้ (ค้างชำระ / บัตรจ่ายไม่เต็ม) ใช้คิดคะแนนหรือไม่ · ปิดอยู่ = ภาระหนี้คิดจาก DSR ข้อ 4 อย่างเดียว */
  function debtStatusOn() { return !!(C.scoring && C.scoring.dsr && C.scoring.dsr.use_debt_status); }
  function hasDebtStatus(p) { return debtStatusOn() && !!(p.arrears || p.unpaidCard); }

  function metrics(p) {
    const income = money(p.income);
    const expenses = money(p.expenses);
    const debt = money(p.debt);
    const liquid = money(p.liquid);
    const leftover = income - expenses - debt;
    const burn = expenses + debt;                         // รายจ่ายจำเป็น + ผ่อนหนี้ ต่อเดือน
    const noIncome = income <= 0;
    const saving_rate = noIncome ? 0 : R9(leftover / income); // Saving Ratio
    const dsr = noIncome ? 0 : R9(debt / income);             // DSR
    const emergency_months = burn > 0 ? R9(liquid / burn) : 0; // Basic Liquidity Ratio (เดือน)
    const rule = emergencyRule(p);
    const emergency_target = rule.target * burn;
    return {
      income, expenses, debt, liquid, leftover, burn,
      saving_rate, dsr, dti: dsr, dsrUnknown: noIncome && debt > 0,
      emergency_months, liquidity_months: emergency_months, emergency_target,
      emergency_gap: Math.max(0, emergency_target - liquid),
      emergency_min_months: rule.min, emergency_target_months: rule.target, irregular: rule.irregular,
      noIncome, noExpenses: expenses <= 0, noBurn: burn <= 0,
    };
  }

  /** เกณฑ์เงินสำรองตามประเภทรายได้ (รายได้ไม่แน่นอน → ขั้นต่ำสูงขึ้น) */
  function emergencyRule(p) {
    const irregular = C.irregular_income_types.includes(p.incomeType);
    const min = irregular ? C.emergency_months_min_irregular : C.emergency_months_min_gate;
    return { irregular, min, target: Math.max(C.emergency_months_target, min) };
  }

  const HORIZON_YEARS = { lt1: 0.5, y1_3: 2, y3_5: 4, gt5: 7 };
  const HORIZON_LABEL = { lt1: 'ภายใน 1 ปี', y1_3: '1–3 ปี', y3_5: '3–5 ปี', gt5: 'มากกว่า 5 ปี' };
  const ADEQUACY_LABEL = {
    surplus: 'เพียงพอ และยังมีเงินเหลือเก็บทุกเดือน', tight: 'เพียงพอ แต่แทบไม่มีเงินเหลือ', some_short: 'บางเดือนมีเงินไม่เพียงพอ',
    mostly_short: 'ส่วนใหญ่มีเงินไม่เพียงพอ', borrow: 'ต้องกู้ยืมหรือใช้บัตรเครดิตเพื่อให้เพียงพอต่อค่าใช้จ่าย',
  };
  const DRAWDOWN_LABEL = { sell_all: 'ขายทั้งหมด', sell_some: 'ขายบางส่วน', hold: 'ถือต่อตามแผน', add: 'ลงทุนเพิ่ม' , idle: 'ปล่อยไว้เฉยๆ', unsure: 'ยังไม่แน่ใจ'};

  /** ค่าที่ใช้ "ตัดสิน" (ต่างจากค่าแสดงผลในกรณีหารด้วยศูนย์) · ชื่อ field ตรงกับ C.hard_rules */
  function facts(p, m = metrics(p)) {
    return {
      income: m.income,
      saving_ratio: m.noIncome ? -1 : m.saving_rate,        // I = 0 → ถือว่าติดลบ
      dsr: m.dsrUnknown ? Number.MAX_VALUE : m.dsr,          // มีหนี้แต่ I = 0 → ถือว่าเกินทุกขั้น
      liquidity_months: m.emergency_months,
      arrears: debtStatusOn() && !!p.arrears, unpaidCard: debtStatusOn() && !!p.unpaidCard,
      adequacy: p.adequacy || null,                          // ยังไม่ได้ตอบ → เงื่อนไขของข้อนี้ไม่ทำงาน
      quiz: p.quizCorrect == null ? 0 : +p.quizCorrect,      // ยังไม่ทำควิซ = ยังไม่ผ่าน
      horizon_years: HORIZON_YEARS[p.horizon] || 0,
    };
  }
  /** ตารางช่วง (C.scoring.*.bands): { max } = ≤ · { lt } = < · ไม่มีทั้งสอง = ที่เหลือ */
  function band(x, bands) {
    for (const b of bands) {
      if ('max' in b) { if (x <= b.max) return b.pts; } else if ('lt' in b) { if (x < b.lt) return b.pts; } else return b.pts;
    }
    return 0;
  }

  /** คะแนน 0–100 แยก 6 หมวด (ให้ AI นำไปอธิบายได้) · ตารางทั้งหมดใน C.scoring */
  function score(p) {
    const m = metrics(p), f = facts(p, m), S = C.scoring;
    const saving = band(f.saving_ratio, S.saving_ratio.bands);
    const adequacy = S.adequacy.pts[p.adequacy] ?? 0;
    let debt = band(f.dsr, S.dsr.bands);
    if (S.dsr.use_debt_status) { if (p.arrears) debt = S.dsr.arrears_pts; else if (p.unpaidCard) debt *= S.dsr.unpaid_card_factor; }
    const emergency = m.noBurn ? 0 : band(m.emergency_months, m.irregular ? S.liquidity.bands_irregular : S.liquidity.bands);
    const knowledge = p.quizCorrect == null ? 0 : clamp(+p.quizCorrect / C.quiz_total, 0, 1) * S.knowledge.max;
    const horizon = S.horizon.pts[p.horizon] ?? 0;
    const drawdown = S.drawdown.pts[p.drawdown] ?? 0;
    const parts = { cashflow: saving + adequacy, debt, emergency, knowledge, horizon, drawdown };
    const total = clamp(Math.floor(Object.values(parts).reduce((a, b) => a + b, 0)), 0, 100);
    return {
      total, parts, sub: { saving, adequacy }, adequacyMissing: !p.adequacy,
      categories: S.categories.map((c) => ({ key: c.key, th: c.th, en: c.en, max: c.max, got: parts[c.key] })),
    };
  }

  /** ค่าเกณฑ์ของเงื่อนไข (ref → config หรือ metrics) */
  const ruleLimit = (r, m) => (r.ref ? (r.ref in m ? m[r.ref] : C[r.ref]) : r.value);
  function ruleHit(r, f, m) {
    const v = f[r.field], t = ruleLimit(r, m);
    if (v == null) return false;
    return r.op === '<' ? v < t : r.op === '<=' ? v <= t : r.op === '>' ? v > t : v === t;
  }
  function limitText(r, m) {
    const t = ruleLimit(r, m);
    return r.fmt === 'pct' ? pct(t) : r.fmt === 'months' ? `${t} เดือน${m.irregular ? ' (รายได้ไม่แน่นอน)' : ''}` : r.fmt === 'quiz' ? `${t}/${C.quiz_total} ข้อ` : r.fmt === 'years' ? `${t} ปี` : String(t);
  }
  /** ข้อความเงื่อนไข (ภาษาง่าย พร้อมค่าเกณฑ์) สำหรับตารางเกณฑ์ */
  function ruleLabel(r, p) { return r.th.replace('{t}', limitText(r, metrics(p))); }
  /** ค่าของผู้ใช้ที่ทำให้เงื่อนไขทำงาน (ภาษาง่าย) */
  function ruleValue(id, p, m) {
    switch (id) {
      case 'no_income': return 'รายได้ = 0';
      case 'deficit': return m.leftover < 0 ? `ใช้เกินรายได้ ${baht(-m.leftover)}/เดือน` : 'เงินเหลือ 0 บาท/เดือน';
      case 'arrears': return 'ตอบว่ามีหนี้ค้างชำระเกิน 30 วัน';
      case 'dsr_high': case 'dsr_over': return m.dsrUnknown ? `ผ่อน ${baht(m.debt)}/เดือน แต่รายได้ = 0` : `ผ่อน ${baht(m.debt)} จากรายได้ ${baht(m.income)} = ${pct(m.dsr)}`;
      case 'borrow': case 'mostly_short': return `ตอบว่า "${ADEQUACY_LABEL[p.adequacy]}"`;
      case 'liquidity_low': return m.noBurn ? 'ยังไม่ได้กรอกรายจ่ายจำเป็น จึงคิดเป็นเดือนไม่ได้' : `มี ${baht(m.liquid)} = ${m.emergency_months.toFixed(1)} เดือน`;
      case 'saving_low': return m.noIncome ? 'ยังไม่มีรายได้' : `ออมได้ ${pct(m.saving_rate)}`;
      case 'unpaid_card': return 'ตอบว่าจ่ายบัตร/สินเชื่อไม่เต็มจำนวน (เช่น จ่ายขั้นต่ำ)';
      case 'quiz': return p.quizCorrect == null ? 'ยังไม่ได้ทำควิซ' : `ถูก ${p.quizCorrect}/${C.quiz_total}`;
      case 'horizon_short': return p.horizon ? HORIZON_LABEL[p.horizon] : 'ยังไม่ได้ระบุ';
      default: return '';
    }
  }
  /** เงื่อนไขที่ทำงาน: { preparing: [...], cap: [...] } · แต่ละข้อ { id, cause, text } (text = เหตุผลภาษาง่าย + ค่าของผู้ใช้) */
  function levelRules(p, m = metrics(p)) {
    const f = facts(p, m), H = C.hard_rules;
    const run = (list) => {
      const hits = list.filter((r) => ruleHit(r, f, m));
      return hits.filter((r) => !(r.skip_if && hits.some((x) => x.id === r.skip_if)))
        .map((r) => ({ id: r.id, cause: r.cause || null, text: `${r.th.replace('{t}', limitText(r, m))} (ของคุณ: ${ruleValue(r.id, p, m)})` }));
    };
    return { preparing: run(H.preparing), cap: run(H.cap_building) };
  }

  /**
   * สถานะ: Preparing | Building | Investing Ready
   * 1) เงื่อนไขระดับสร้างรากฐาน (C.hard_rules.preparing) → Preparing + โหมดปกป้อง
   * 2) คะแนน < building_min → Preparing · 3) คะแนน ≥ ready_min และไม่ติดเงื่อนไขสูงสุดกลาง → Investing Ready · อื่น ๆ → Building
   * reasons: เงื่อนไขมาก่อนคะแนนเสมอ · protectCauses: debt (แสดงช่องทางแก้หนี้) / budget (แผนจัดงบ) / score (คะแนนต่ำอย่างเดียว)
   */
  function status(p) {
    const m = metrics(p), sc = score(p).total, rules = levelRules(p, m), B = C.status_bands;
    const scoreTxt = (min) => `คะแนนรวม ${sc}/100 ${sc >= min ? 'ถึง' : 'ยังไม่ถึง'} ${min}`;
    if (rules.preparing.length || sc < B.building_min) {
      const causes = rules.preparing.length ? [...new Set(rules.preparing.map((r) => r.cause))] : ['score'];
      const reasons = rules.preparing.length ? rules.preparing.map((r) => r.text) : [scoreTxt(B.building_min) + ' (ระดับ Building)'];
      return { key: 'preparing', label: 'Preparing', th: 'เตรียมพื้นฐาน', reasons, score: sc, rules, protectCauses: causes, debtHelp: causes.includes('debt') || (causes[0] === 'score' && ((debtStatusOn() && !!p.unpaidCard) || m.dsr > C.max_dti)) };
    }
    if (sc >= B.ready_min && !rules.cap.length) {
      return { key: 'ready', label: 'Investing Ready', th: 'พร้อมลงทุน', reasons: [`${scoreTxt(B.ready_min)} และไม่ติดเงื่อนไขจำกัดระดับ`], score: sc, rules, protectCauses: [], debtHelp: false };
    }
    const reasons = rules.cap.map((r) => r.text);
    if (sc < B.ready_min) reasons.push(scoreTxt(B.ready_min) + ` (${C.terms.level.ready})`);
    else reasons.push(`${scoreTxt(B.ready_min)} แต่ยังมีเรื่องที่ต้องแก้ด้านบน จึง${C.terms.cap_prefix}`);
    return { key: 'building', label: 'Building', th: 'กำลังสร้างความพร้อม', reasons, score: sc, rules, protectCauses: [], debtHelp: false };
  }

  /**
   * คะแนนกับระดับไม่ตรงกัน (เช่น 59 คะแนนแต่เป็น Preparing): ระดับที่คะแนนอย่างเดียวจะได้ (status_bands)
   * + เงื่อนไขที่กดระดับลง · ใช้อธิบายผู้ใช้ในหน้าแรก/ผลประเมิน/สุขภาพการเงิน
   */
  function levelGap(p) {
    const st = status(p), B = C.status_bands, ord = { preparing: 0, building: 1, ready: 2 };
    const scoreKey = st.score >= B.ready_min ? 'ready' : st.score >= B.building_min ? 'building' : 'preparing';
    const limited = ord[scoreKey] > ord[st.key];
    const rules = !limited ? [] : (st.key === 'preparing' ? st.rules.preparing : st.rules.cap).map((r) => r.text);
    return { key: st.key, score: st.score, scoreKey, limited, rules };
  }

  /**
   * ตารางเกณฑ์ 6 หมวด (หน้าสุขภาพการเงิน + "ทำไมได้ระดับนี้") · สร้างจาก C.scoring ทั้งหมด
   * state: pass = เต็มหมวด · near = ได้บางส่วน · fail = 0 คะแนน · todo = ยังไม่ได้ตอบ/ยังไม่ทำ
   */
  function criteria(p) {
    const m = metrics(p), sc = score(p), S = C.scoring, cat = Object.fromEntries(sc.categories.map((c) => [c.key, c]));
    const bandTxt = (bands, f) => { let prev = null, incl = false; return bands.map((b) => {
      const t = 'max' in b ? (prev == null ? `≤ ${f(b.max)}` : `>${f(prev)}–${f(b.max)}`) : 'lt' in b ? (prev == null ? `< ${f(b.lt)}` : `${incl ? '>' : ''}${f(prev)}–<${f(b.lt)}`) : `${incl ? '>' : '≥'} ${f(prev)}`;
      incl = 'max' in b; prev = 'max' in b ? b.max : b.lt; return `${t} → ${b.pts}`; }).join(' · '); };
    const ptsOf = (o, L) => Object.entries(o).map(([k, v]) => `${L[k]} ${v}`).join(' · ');
    const row = (key, extra) => { const c = cat[key]; return { id: key, name: c.th, en: c.en, max: c.max, got: c.got, state: extra.todo ? 'todo' : c.got >= c.max ? 'pass' : c.got > 0 ? 'near' : 'fail', ...extra }; };
    const savingVal = m.noIncome ? 'ยังไม่มีรายได้ (ถือว่าติดลบ)' : `(${baht(m.income)} − ${baht(m.expenses)} − ${baht(m.debt)}) ÷ ${baht(m.income)} = ${pct(m.saving_rate)}`;
    return [
      row('cashflow', {
        formula: 'เงินเหลือเก็บต่อรายได้ (อัตราการออม) = (รายได้ − รายจ่ายจำเป็น − ผ่อนหนี้) ÷ รายได้ · บวกความเพียงพอของรายได้ใน 12 เดือน (แบบประเมินข้อ 5)',
        rule: `เงินเหลือเก็บต่อรายได้ (${S.saving_ratio.max}): ${bandTxt(S.saving_ratio.bands, pct)} · ความเพียงพอของรายได้ (${S.adequacy.max}): ${ptsOf(S.adequacy.pts, ADEQUACY_LABEL)}`,
        short: `${m.noIncome ? 'ยังไม่มีรายได้' : `เงินเหลือเก็บ ${pct(m.saving_rate)} ของรายได้`} · ${p.adequacy ? `รายได้ใน 12 เดือน: ${ADEQUACY_LABEL[p.adequacy]}` : 'ยังไม่ได้ตอบเรื่องรายได้ใน 12 เดือน'}`,
        value: `${savingVal} → ${sc.sub.saving}/${S.saving_ratio.max} · ${p.adequacy ? `"${ADEQUACY_LABEL[p.adequacy]}" → ${sc.sub.adequacy}/${S.adequacy.max}` : `ยังไม่ได้ตอบข้อความเพียงพอของรายได้ → 0/${S.adequacy.max}`}`,
      }),
      row('debt', {
        formula: 'ผ่อนหนี้ต่อรายได้ (DSR) = ผ่อนหนี้ต่อเดือน ÷ รายได้ต่อเดือน',
        rule: `${bandTxt(S.dsr.bands, pct)}${S.dsr.use_debt_status ? ` · จ่ายบัตร/สินเชื่อไม่เต็มจำนวน → คะแนนหมวดนี้ × ${S.dsr.unpaid_card_factor} · ค้างชำระเกิน 30 วัน → ${S.dsr.arrears_pts}` : ''}`,
        short: `${m.dsrUnknown ? 'มีผ่อนหนี้แต่ยังไม่มีรายได้' : `ผ่อนหนี้ ${pct(m.dsr)} ของรายได้`}${debtStatusOn() && p.arrears ? ' · มีหนี้ค้างชำระเกิน 30 วัน' : p.unpaidCard ? ' · จ่ายบัตร/สินเชื่อไม่เต็มจำนวน' : ''}`,
        value: `${m.dsrUnknown ? `ผ่อน ${baht(m.debt)} แต่รายได้ = 0 (ถือว่าเกิน 50%)` : `${baht(m.debt)} ÷ ${baht(m.income)} = ${pct(m.dsr)}`}${debtStatusOn() && p.arrears ? ' · มีค้างชำระเกิน 30 วัน' : p.unpaidCard ? ' · จ่ายบัตร/สินเชื่อไม่เต็ม (× 0.5)' : ''}`,
      }),
      row('emergency', {
        formula: 'เงินสำรองพอใช้กี่เดือน (สภาพคล่องพื้นฐาน) = เงินสำรองที่ถอนได้ทันที ÷ (รายจ่ายจำเป็น + ผ่อนหนี้ ต่อเดือน)',
        rule: `(เดือน) ${bandTxt(m.irregular ? S.liquidity.bands_irregular : S.liquidity.bands, (x) => x)}${m.irregular ? ' (รายได้ไม่แน่นอน: ช่วง 3–<6 เดือนได้ 12)' : ''}`,
        short: m.noBurn ? 'ยังไม่ได้กรอกรายจ่ายจำเป็น' : `เงินสำรองพอใช้ ${m.emergency_months.toFixed(1)} เดือน`,
        value: m.noBurn ? 'ยังไม่ได้กรอกรายจ่ายจำเป็น จึงคิดเป็นเดือนไม่ได้ (กด ✎ แก้ไขตัวเลข)' : `${baht(m.liquid)} ÷ (${baht(m.expenses)} + ${baht(m.debt)}) = ${m.emergency_months.toFixed(1)} เดือน`,
      }),
      row('knowledge', {
        formula: `ควิซบทเรียน ถูก x/${C.quiz_total} × ${S.knowledge.max}`, todo: p.quizCorrect == null,
        rule: `ยังไม่ทำ = 0 · ถูก ${C.quiz_pass}/${C.quiz_total} ขึ้นไปจึงไม่ติดเงื่อนไขความรู้`,
        value: p.quizCorrect == null ? 'ยังไม่ได้ทำแบบทดสอบพร้อมลงทุน (บทปิดท้ายห้องเรียน)' : `ถูก ${p.quizCorrect}/${C.quiz_total}`,
      }),
      row('horizon', {
        formula: 'ระยะเวลาที่เงินก้อนนี้ไม่ต้องนำมาใช้ (แบบประเมินข้อ 7)', todo: !p.horizon,
        rule: ptsOf(S.horizon.pts, HORIZON_LABEL), value: p.horizon ? HORIZON_LABEL[p.horizon] : 'ยังไม่ได้ระบุ',
      }),
      row('drawdown', {
        formula: 'คำตอบ "ถ้าเงินลงทุนลดลง 20% จะทำอย่างไร" (แบบประเมินข้อ 9) · วัดความเสี่ยงที่จะขายตอนตลาดตกเพราะตกใจ ไม่ได้บอกว่าทางไหนถูกเสมอ', todo: !p.drawdown,
        rule: ptsOf(S.drawdown.pts, DRAWDOWN_LABEL), value: p.drawdown ? DRAWDOWN_LABEL[p.drawdown] : 'ยังไม่ได้ตอบ',
      }),
    ];
  }

  const roundUp = (v, step) => Math.ceil(v / step) * step;

  /** Adaptive: สร้างแผน 3 ขั้นตามจุดที่ยังไม่ผ่าน (เรียงตามความสำคัญ) */
  function plan(p) {
    const m = metrics(p);
    const steps = [];
    const proposedSaving = Math.max(roundUp(m.income * C.min_saving_rate, 500), Math.max(m.leftover, 0) + 1000);

    if (hasDebtStatus(p)) {
      steps.push({
        key: 'debt-urgent', title: 'ปิดหนี้ที่กดดันก่อน',
        detail: 'จ่ายบัตรเครดิต/สินเชื่อดอกเบี้ยสูงให้เต็มจำนวน และหยุดค้างชำระ',
        why: 'ดอกเบี้ยบัตรเครดิตสูงถึงประมาณ 16% ต่อปี มากกว่าผลตอบแทนเฉลี่ยของการลงทุนส่วนใหญ่ การปิดหนี้จึงช่วยลดดอกเบี้ยที่ต้องจ่ายได้ทันที',
      });
    }
    if (m.leftover <= 0 || p.adequacy === 'borrow' || p.adequacy === 'mostly_short') {
      steps.push({
        key: 'budget', title: 'จัดงบให้มีเงินเหลือทุกเดือน',
        detail: m.leftover <= 0
          ? `${m.leftover < 0 ? `ตอนนี้ขาดดุล ${baht(-m.leftover)}/เดือน` : 'ตอนนี้รายรับพอดีกับรายจ่าย ไม่มีเงินเหลือเก็บ'} ลองลดรายจ่ายไม่จำเป็นอย่างน้อย ${baht(roundUp(Math.max(0, -m.leftover) + 500, 500))}`
          : `คุณตอบว่า "${ADEQUACY_LABEL[p.adequacy]}" ลองจดรายจ่ายจริง 1 เดือน แล้วตั้งงบให้พอใช้ทุกเดือนโดยไม่ต้องกู้หรือรูดบัตร`,
        why: 'ถ้ารายจ่ายมากกว่ารายรับ ทุกแผนการออมและลงทุนจะสะดุด ต้องแก้กระแสเงินสดเป็นอันดับแรก',
      });
    }
    if (m.dsr > C.max_dti && !hasDebtStatus(p)) {
      const target = m.income * C.max_dti;
      steps.push({
        key: 'debt', title: 'ลดภาระผ่อนหนี้ (DSR)',
        detail: `ผ่อนอยู่ ${baht(m.debt)} (DSR ${pct(m.dsr)}) ควรลดลงเหลือไม่เกิน ${baht(target)}/เดือน (${pct(C.max_dti)} ของรายได้) ด้วยการรีไฟแนนซ์ หรือโปะก้อนที่ดอกเบี้ยสูงสุดก่อน`,
        why: `DSR ${pct(m.dsr)} หมายถึงรายได้ประมาณ ${Math.round(m.dsr * 10)} ใน 10 ส่วนถูกกันไว้ผ่อนหนี้ เหลือรองรับเหตุฉุกเฉินน้อย`,
      });
    }
    if (m.noBurn) {
      steps.push({
        key: 'expenses', title: 'กรอกค่าใช้จ่ายจำเป็นต่อเดือน',
        detail: 'ยังไม่มีตัวเลขค่าใช้จ่าย จึงคิดไม่ได้ว่าเงินสำรองพอกี่เดือน (แก้ได้ที่หน้าสุขภาพการเงิน)',
        why: 'เงินสำรองฉุกเฉินวัดเป็น "จำนวนเดือนของรายจ่ายจำเป็น + ผ่อนหนี้" ต้องรู้ตัวเลขนี้ก่อน',
      });
    } else if (m.emergency_months < m.emergency_target_months && m.leftover > 0) {
      const months = Math.ceil(m.emergency_gap / proposedSaving);
      steps.push({
        key: 'emergency', title: 'สร้างเงินสำรองให้ครบ',
        detail: `ออม ${baht(Math.max(m.leftover, 0))} → ${baht(proposedSaving)}/เดือน ครบ ${baht(m.emergency_target)} (${m.emergency_target_months} เดือนของรายจ่าย + ผ่อนหนี้) ในประมาณ ${months} เดือน`,
        why: `เงินสำรอง ${m.emergency_target_months} เดือนทำให้ไม่ถูกบังคับให้ขายสินทรัพย์ลงทุนในจังหวะที่ไม่ได้เลือก เมื่อเกิดเหตุไม่คาดฝัน`,
      });
    }
    if (m.saving_rate < C.min_saving_rate && m.leftover > 0) {
      steps.push({
        key: 'saving', title: 'เพิ่มอัตราการออม',
        detail: `ออมอยู่ ${pct(m.saving_rate)} ตั้งเป้าอย่างน้อย ${pct(C.min_saving_rate)} (${baht(m.income * C.min_saving_rate)}/เดือน) · ลดค่าใช้จ่ายไม่จำเป็น 1,000 บาท/เดือน`,
        why: 'ใช้หลัก "Pay Yourself First" โอนเงินออมทันทีที่เงินเดือนเข้า จะออมได้สม่ำเสมอกว่าการออมจากเงินที่เหลือ',
      });
    }
    if (p.quizCorrect == null || p.quizCorrect < C.quiz_pass) {
      steps.push({
        key: 'learn', title: 'ศึกษาการลงทุนพื้นฐาน',
        detail: 'เปิดหน้าบทเรียน: NAV ระดับความเสี่ยง 1–8 กองทุนตราสารหนี้กับหุ้น แล้วทำควิซ 5 ข้อให้ผ่าน',
        why: 'คนที่เข้าใจความเสี่ยงก่อนลงทุน ตัดสินใจตามแผนได้ดีกว่าเมื่อตลาดผันผวน',
      });
    }
    if (p.horizon === 'lt1') {
      steps.push({
        key: 'short-goal', title: 'เก็บเงินเป้าหมายระยะสั้นในที่ความเสี่ยงต่ำ',
        detail: 'เงินที่ต้องใช้ใน 1 ปี ควรอยู่ในออมทรัพย์ดอกเบี้ยสูงหรือกองทุนตลาดเงิน',
        why: 'ถ้าราคาลดลงก่อนถึงวันใช้เงิน อาจต้องขายขาดทุน',
      });
    }
    if (steps.length < 3) {
      const st = status(p).key;
      if (st === 'ready') {
        steps.push({
          key: 'suitability', title: `ทำ${C.terms.suitability}`,
          detail: 'รู้ระดับความเสี่ยงที่รับได้ เพื่อเลือกกองทุนที่เหมาะสม',
          why: 'เป็นขั้นตอนที่ ก.ล.ต. กำหนดก่อนลงทุนจริง และใช้ล็อกผลิตภัณฑ์ที่เสี่ยงเกินไป',
        });
        steps.push({
          key: 'discover', title: 'เปรียบเทียบกองทุนในระดับที่รับได้',
          detail: `ดูค่าธรรมเนียม ความเสี่ยง และ Factsheet ของกองทุนระดับ 1–${p.riskLevel || C.default_risk_level}`,
          why: 'ค่าธรรมเนียมต่างกัน 1% ต่อปี ระยะยาว 10 ปีอาจทำให้เงินต่างกันหลักหมื่น',
        });
        steps.push({
          key: 'dca', title: 'เริ่มลงทุนสม่ำเสมอ (DCA)',
          detail: 'ลงทุนเท่ากันทุกเดือน ไม่ต้องจับจังหวะตลาด',
          why: 'ช่วยเฉลี่ยต้นทุนและลดผลของการตัดสินใจตามอารมณ์',
        });
      } else {
        steps.push({
          key: 'simulate', title: `ลองใช้${C.terms.simulator}`,
          detail: 'ดูว่าออมเพิ่มเดือนละ 500 บาท ใน 10 ปีจะต่างกันเท่าไร',
          why: 'ช่วยลด Present Bias ทำให้เห็นผลระยะยาวของการตัดสินใจวันนี้',
        });
      }
    }
    return { steps: steps.slice(0, 3), proposedSaving };
  }

  /** เงินสำรองขั้นต่ำเป็นบาท (ขั้นต่ำ × (รายจ่าย + ผ่อนหนี้)) + ส่วนที่ขาด (ใช้ร่วมกันใน statusPlan และบทเรียน L6) */
  function reserveMin(m) {
    const minAmt = m.emergency_min_months * m.burn;
    return { minAmt, gapMin: Math.max(0, minAmt - m.liquid) };
  }

  /**
   * แผน 3 ข้อตามสถานะ (หน้าผลประเมิน + หน้าหลัก) · เป็น "การกระทำ" ไม่ใช่ตัวผลิตภัณฑ์ · ตัวเลขจากข้อมูลผู้ใช้
   * Preparing: วางแผนรายรับรายจ่าย / ลดหนี้ดอกเบี้ยสูง / สร้างเงินสำรอง
   * Building: เรียนรู้การลงทุน / ทดลองจำลองพอร์ต / ศึกษาความเสี่ยง
   * Investing Ready: เตรียมข้อมูลเข้าสู่การประเมิน Suitability และเปิดบัญชีกับ Trinity
   */
  function statusPlan(p, opts) {
    const m = metrics(p), st = status(p);
    const { minAmt, gapMin } = reserveMin(m);
    const protectDsr = C.hard_rules.preparing.find((r) => r.id === 'dsr_high').value;
    if (st.key === 'preparing') {
      const saveGoal = roundUp(m.income * C.min_saving_rate, 100);
      const budget = m.income <= 0
        ? `ยังไม่มีรายได้ต่อเดือน · จดรายจ่ายจำเป็น ${baht(m.expenses)}/เดือน และวางแผนหารายได้ก่อนเริ่มออมหรือลงทุน`
        : m.leftover < 0
          ? `รายจ่ายรวมผ่อนหนี้เกินรายได้ ${baht(-m.leftover)}/เดือน · ลดรายจ่ายไม่จำเป็นลงอย่างน้อย ${baht(roundUp(-m.leftover + 500, 500))}/เดือน`
          : m.leftover === 0
            ? `รายได้ ${baht(m.income)} ใช้หมดพอดีทุกเดือน · ตั้งงบให้เหลือออมอย่างน้อย ${baht(saveGoal)}/เดือน (${pct(C.min_saving_rate)} ของรายได้)`
            : `ตอนนี้เหลือ ${baht(m.leftover)}/เดือน · ตั้งเป้าออมอย่างน้อย ${baht(saveGoal)}/เดือน (${pct(C.min_saving_rate)} ของรายได้)${p.adequacy === 'borrow' ? ' โดยไม่ต้องกู้หรือรูดบัตรมาใช้' : ''}`;
      const maxDebt = m.income * C.max_dti;
      const debt = hasDebtStatus(p)
        ? `ปิดยอดค้างชำระ/บัตรที่จ่ายไม่เต็มจำนวนก่อน แล้วโปะหนี้ก้อนที่ดอกเบี้ยสูงสุด (ผ่อนรวมอยู่ ${baht(m.debt)}/เดือน)`
        : m.dsrUnknown
          ? `ผ่อนอยู่ ${baht(m.debt)}/เดือน แต่ยังไม่มีรายได้ · คุยกับเจ้าหนี้เรื่องพักชำระหรือปรับโครงสร้างหนี้ และไม่ก่อหนี้ใหม่`
          : m.debt > 0 && m.dsr > C.max_dti
            ? `ลดยอดผ่อนลง ${baht(roundUp(m.debt - maxDebt, 100))}/เดือน (เหลือไม่เกิน ${baht(maxDebt)}) ให้ DSR ไม่เกิน ${pct(C.max_dti)}${m.dsr > protectDsr ? ` · ตอนนี้ ${pct(m.dsr)}` : ''}`
            : m.debt > 0
              ? `ผ่อนอยู่ ${baht(m.debt)}/เดือน (DSR ${pct(m.dsr)}) · โปะก้อนที่ดอกเบี้ยสูงสุดก่อน และไม่ก่อหนี้ใหม่`
              : 'ไม่มีหนี้ผ่อน · รักษาไว้ และหลีกเลี่ยงหนี้ดอกเบี้ยสูง เช่น บัตรเครดิตที่จ่ายไม่เต็มจำนวน';
      const emergency = m.noBurn
        ? `กรอกค่าใช้จ่ายจำเป็นต่อเดือนก่อน แล้วสร้างเงินสำรองอย่างน้อย ${m.emergency_min_months} เดือนของรายจ่าย + ผ่อนหนี้ (ตอนนี้มี ${baht(m.liquid)})`
        : gapMin > 0
          ? `เก็บเพิ่มอีก ${baht(gapMin)} ให้ถึงขั้นต่ำ ${m.emergency_min_months} เดือนของรายจ่าย + ผ่อนหนี้ (${baht(minAmt)})${m.irregular ? ' เพราะรายได้ไม่แน่นอน' : ''}`
          : m.emergency_gap > 0
            ? `ถึงขั้นต่ำ ${m.emergency_min_months} เดือนแล้ว · เพิ่มอีก ${baht(m.emergency_gap)} ให้ถึงเป้าหมาย ${m.emergency_target_months} เดือน`
            : `มีเงินสำรอง ${m.emergency_months.toFixed(1)} เดือนแล้ว · แยกบัญชีไว้ ไม่นำไปลงทุน`;
      return [
        { key: 'budget', title: 'ให้มีเงินเหลือทุกเดือน', detail: budget, go: 'health' },
        { key: 'debt', title: 'เคลียร์หนี้ที่กดดัน', detail: debt, go: 'health' },
        { key: 'emergency', title: 'เก็บเงินสำรองฉุกเฉิน', detail: emergency, go: 'health' },
      ];
    }
    if (st.key === 'building') {
      const monthly = Math.max(0, m.leftover);
      const sim = simulate({ monthly, annualReturn: C.sim.annual_return, years: C.sim.years });
      const s = stressTest(p, opts), j = s.jobLoss, c = s.crash;
      return [
        { key: 'learn', title: 'เรียนรู้การลงทุน', go: 'discover',
          detail: `เรียนในห้องเรียนของฉัน (แท็บห้องเรียน) และทำแบบทดสอบพร้อมลงทุนในบทปิดท้ายให้ได้ ${C.quiz_pass}/${C.quiz_total} ข้อ (${p.quizCorrect == null ? 'ยังไม่ได้ทำ' : `ล่าสุดถูก ${p.quizCorrect}/${C.quiz_total}`})` },
        { key: 'simulate', title: 'ลองจำลองการลงทุนก่อนใช้เงินจริง', go: 'sim',
          detail: `จำลองออมเดือนละ ${baht(monthly)} (เงินเหลือของคุณ) ${C.sim.years} ปี ที่ผลตอบแทนสมมติ ${pct(C.sim.annual_return)}/ปี ≈ ${baht(sim.end)} ใน${C.terms.simulator} (ตัวเลขสมมติ ผลจริงอาจต่างไป)` },
        { key: 'risk', title: 'ศึกษาความเสี่ยง', go: 'sim',
          detail: `ทดสอบแรงสั่นสะเทือน: ถ้าตกงาน ${j.months} เดือน เงินสำรองของคุณ${j.enough ? 'พอ' : `ขาดอีก ${baht(j.shortfall)}`} · ถ้าตลาดตก ${pct(c.dropPct)} เงินลงทุน ${baht(c.invested)} จะเหลือ ${baht(c.after)}` },
      ];
    }
    return [
      { key: 'suitability-prep', title: `เตรียมตัวทำ${C.terms.suitability}`, go: 'ready',
        detail: `เตรียมข้อมูลรายได้ ${baht(m.income)}/เดือน ภาระหนี้ ${baht(m.debt)}/เดือน และระยะเวลาที่ไม่ต้องใช้เงิน (${p.horizon ? HORIZON_LABEL[p.horizon] : 'ยังไม่ได้ระบุ'}) สำหรับแบบประเมินความเหมาะสมตามมาตรฐาน ก.ล.ต.` },
      { key: 'trinity-prep', title: 'เปิดบัญชีกับ Trinity (ตามความสมัครใจ)', go: 'ready',
        detail: 'เตรียมบัตรประชาชนและแอปธนาคารสำหรับ e-KYC/NDID · Trinity จะประเมินความเหมาะสม (Suitability) และทำ e-KYC ก่อนเปิดบัญชีจริง' },
      { key: 'keep', title: 'รักษาความพร้อมไว้', go: 'health',
        detail: `รักษาเงินสำรอง ${m.emergency_months.toFixed(1)} เดือน (ขั้นต่ำ ${m.emergency_min_months}) และ${C.terms.dsr} ${pct(m.dsr)} (ไม่เกิน ${pct(C.max_dti)}) · ประเมินใหม่ทุก ${C.reassess_months} เดือน` },
    ];
  }

  /**
   * ส่งต่อ Trinity ได้หรือไม่ (hard rule ในโค้ด):
   * ได้เฉพาะสถานะ Investing Ready (ควิซผ่านแล้วตามเงื่อนไขสูงสุดกลาง) + ผู้ใช้ติ๊กยินยอมในหน้าส่งต่อ · โหมดปกป้อง (Preparing) ส่งไม่ได้
   * การกด "รับทราบความเสี่ยง" เพื่อข้ามขั้นพีระมิด (skipAck) ไม่มีผลกับการตัดสินนี้
   */
  function trinityEligibility(p) {
    const st = status(p);
    return { ok: st.key === 'ready', protect: st.key === 'preparing', debtHelp: st.debtHelp, status: st, reasons: st.key === 'ready' ? [] : st.reasons };
  }

  /** จำนวนเต็มที่น้อยที่สุดใน [0, maxV] ที่ ok(v) เป็นจริง (ok ต้องเป็นฟังก์ชันไม่ลด) · ไม่มี → null */
  function searchMin(maxV, ok) {
    maxV = Math.max(0, Math.ceil(maxV));
    if (!ok(maxV)) return null;
    let lo = 0, hi = maxV;
    while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (ok(mid)) hi = mid; else lo = mid + 1; }
    return lo;
  }

  /**
   * "ทำไมได้ระดับนี้": เงื่อนไขที่ทำงาน (บอกก่อน) + คะแนนรายหมวด + ระยะทางถึงขั้นถัดไป (บาท หรือขั้นที่ต้องขยับ + คะแนนที่เพิ่ม)
   * ทุกตัวเลขคำนวณที่นี่ (deterministic) · จำนวนบาทเป็นจำนวนเต็มที่น้อยที่สุดที่ทำให้ผ่าน (ปัดขึ้น)
   */
  function explainStatus(p) {
    const m = metrics(p), st = status(p), sc = st.score, crit = criteria(p), B = C.status_bands;
    const rows = crit.map((c) => ({ id: c.id, name: c.name, en: c.en, got: c.got, max: c.max, value: c.value, rule: c.rule, state: c.state, pass: c.state === 'pass' }));
    const conditions = [...st.rules.preparing.map((r) => ({ ...r, level: 'preparing' })), ...st.rules.cap.map((r) => ({ ...r, level: 'cap' }))];
    const base = { status: st, conditions, rows, score: sc };
    if (st.key === 'ready') return { ...base, next: null, nextLabel: null, actions: [] };

    const gain = (q) => score(q).total - sc;
    const plus = (g, unlock) => { const parts = []; if (g > 0) parts.push(`+${g} คะแนน`); if (unlock) parts.push(`ผ่านเรื่อง${unlock}`); return parts.length ? ` (${parts.join(' และ')})` : ''; };
    const actions = [];
    const scoreLever = (target) => {
      if (sc >= target) return;
      const addLiquid = m.noBurn ? null : searchMin(m.emergency_target_months * m.burn, (v) => score({ ...p, liquid: m.liquid + v }).total >= target);
      const cutDebt = m.debt > 0 ? searchMin(m.debt, (v) => score({ ...p, debt: m.debt - v }).total >= target) : null;
      const opts = [];
      if (addLiquid) opts.push(`เพิ่มเงินสำรองอีก ${baht(addLiquid)}`);
      if (cutDebt) opts.push(`ลดยอดผ่อนต่อเดือนลง ${baht(cutDebt)}`);
      const weak = rows.filter((r) => r.got < r.max).sort((a, b) => (b.max - b.got) - (a.max - a.got)).slice(0, 2).map((r) => `${r.name} ${r.got}/${r.max}`);
      actions.push({ key: 'score', text: `คะแนน ${sc} ต้องถึง ${target} (ขาด ${target - sc} คะแนน)${opts.length ? ': ' + opts.join(' หรือ ') : `: เพิ่มคะแนนจากหมวดที่ยังได้น้อย (${weak.join(', ')})`}`, addLiquid, cutDebt });
    };
    const ids = new Set(conditions.map((c) => c.id));
    if (st.key === 'preparing') {
      if (ids.has('no_income')) actions.push({ key: 'income', text: 'มีรายได้ต่อเดือนก่อน (ตอนนี้รายได้ = 0) · ระหว่างนี้วางแผนรายจ่ายจำเป็น' });
      if (ids.has('arrears')) actions.push({ key: 'arrears', text: `ปิดหนี้ที่ค้างชำระเกิน 30 วันให้หมด${plus(gain({ ...p, arrears: false }), 'ค้างชำระ')}` });
      if (ids.has('dsr_high') && !m.dsrUnknown) {
        const lim = C.hard_rules.preparing.find((r) => r.id === 'dsr_high').value;
        const cut = searchMin(m.debt, (v) => R9((m.debt - v) / m.income) <= lim);
        actions.push({ key: 'dsr', text: `ลดยอดผ่อนต่อเดือนลง ${baht(cut)} (จาก ${baht(m.debt)} เหลือ ${baht(m.debt - cut)}) ให้ DSR ไม่เกิน ${pct(lim)}${plus(gain({ ...p, debt: m.debt - cut }), 'ภาระหนี้ระดับสร้างรากฐาน')}`, cut });
      }
      if (ids.has('deficit')) {
        const need = Math.floor(-m.leftover) + 1;
        const now = m.leftover < 0 ? `ตอนนี้ใช้เกินรายได้ ${baht(-m.leftover)}/เดือน · ลดรายจ่ายหรือยอดผ่อนลงอย่างน้อย ${baht(need)}/เดือน ให้มีเงินเหลือ`
          : 'ตอนนี้รายจ่ายรวมยอดผ่อนเท่ากับรายได้พอดี (เงินเหลือ 0 บาท) · ลดรายจ่ายหรือยอดผ่อนลงอย่างน้อย 1 บาท/เดือน ให้มีเงินเหลือ';
        actions.push({ key: 'leftover', text: `${now} (เป้าหมายออม ${baht(Math.ceil(m.income * C.min_saving_rate))}/เดือน = ${pct(C.min_saving_rate)} ของรายได้)`, need });
      }
      if (ids.has('borrow')) actions.push({ key: 'borrow', text: `จัดงบให้พอใช้โดยไม่ต้องกู้ยืมหรือรูดบัตร แล้วตอบแบบประเมินข้อ 5 ใหม่${plus(gain({ ...p, adequacy: 'some_short' }), 'ความเพียงพอของรายได้')}` });
      scoreLever(B.building_min);
      return { ...base, next: 'building', nextLabel: C.terms.level.building, actions };
    }
    // Building → Investing Ready: ปลดเงื่อนไขสูงสุดกลางทุกข้อ + คะแนนถึง ready_min
    if (ids.has('liquidity_low')) {
      if (m.noBurn) actions.push({ key: 'expenses', text: 'กรอกค่าใช้จ่ายจำเป็นต่อเดือน เพื่อคำนวณว่าเงินสำรองพอกี่เดือน' });
      else {
        const need = searchMin(m.emergency_min_months * m.burn, (v) => R9((m.liquid + v) / m.burn) >= m.emergency_min_months);
        actions.push({ key: 'emergency', text: `เพิ่มเงินสำรองอีก ${baht(need)} ให้ถึง ${m.emergency_min_months} เดือนของรายจ่าย + ผ่อนหนี้${m.irregular ? ' (รายได้ไม่แน่นอน)' : ''}${plus(gain({ ...p, liquid: m.liquid + need }), 'เงินสำรอง')}`, need });
      }
    }
    if (ids.has('saving_low') && !m.noIncome) {
      const need = searchMin(m.income, (v) => R9((m.leftover + v) / m.income) >= C.min_saving_rate);
      const cutE = Math.min(need, m.expenses), cutD = need - cutE;
      actions.push({ key: 'saving', text: `เพิ่มเงินเหลือออมอีก ${baht(need)}/เดือน (ลดรายจ่ายหรือยอดผ่อน) ให้ออมได้ ${pct(C.min_saving_rate)} ของรายได้${plus(gain({ ...p, expenses: m.expenses - cutE, debt: m.debt - cutD }), 'อัตราการออม')}`, need });
    }
    if (ids.has('dsr_over') && !m.dsrUnknown) {
      const cut = searchMin(m.debt, (v) => R9((m.debt - v) / m.income) <= C.max_dti);
      actions.push({ key: 'dsr', text: `ลดยอดผ่อนต่อเดือนลง ${baht(cut)} (จาก ${baht(m.debt)} เหลือ ${baht(m.debt - cut)}) ให้ DSR ไม่เกิน ${pct(C.max_dti)}${plus(gain({ ...p, debt: m.debt - cut }), 'ภาระหนี้')}`, cut });
    }
    if (ids.has('unpaid_card')) actions.push({ key: 'card', text: `จ่ายบัตรเครดิต/สินเชื่อให้เต็มจำนวนทุกเดือน${plus(gain({ ...p, unpaidCard: false }), 'หนี้บัตร')}` });
    if (ids.has('quiz')) actions.push({ key: 'knowledge', text: `ทำแบบทดสอบพร้อมลงทุน (บทปิดท้ายห้องเรียน แท็บห้องเรียน) ให้ถูกอย่างน้อย ${C.quiz_pass}/${C.quiz_total} ข้อ${plus(gain({ ...p, quizCorrect: Math.max(C.quiz_pass, +p.quizCorrect || 0) }), 'ความรู้')}` });
    if (ids.has('horizon_short')) actions.push({ key: 'goal', text: `เงินที่ต้องใช้ภายใน ${C.min_horizon_years} ปี ควรอยู่ในที่ความเสี่ยงต่ำ · การลงทุนเริ่มได้เมื่อมีเงินที่ไม่ต้องใช้อย่างน้อย ${C.min_horizon_years} ปี (ตอบแบบประเมินข้อ 7 ใหม่เมื่อเป้าหมายเปลี่ยน)` });
    if (ids.has('mostly_short')) actions.push({ key: 'adequacy', text: `จัดงบให้รายได้พอใช้เกือบทุกเดือน แล้วตอบแบบประเมินข้อ 5 ใหม่${plus(gain({ ...p, adequacy: 'some_short' }), 'ความเพียงพอของรายได้')}` });
    scoreLever(B.ready_min);
    return { ...base, next: 'ready', nextLabel: C.terms.level.ready, actions };
  }

  /** งานประจำสัปดาห์ (สร้างจากแผน) */
  function weeklyTasks(p) {
    const pl = plan(p).steps;
    // รายได้ไม่แน่นอน/หลายทาง: ไม่มี "วันเงินเดือนออก" ที่แน่นอน → ใช้ "ทุกครั้งที่มีเงินเข้า"
    const payday = C.irregular_income_types.includes(p.incomeType) ? 'ทุกครั้งที่มีเงินเข้า' : (C.irregular_tip_types || []).includes(p.incomeType) ? 'วันเงินเดือนออกและทุกครั้งที่มีรายได้เสริมเข้า' : 'วันเงินเดือนออก';
    const map = {
      'debt-urgent': 'จดหนี้ทุกก้อน พร้อมดอกเบี้ย แล้วเลือกก้อนที่ดอกสูงสุด',
      budget: 'บันทึกรายจ่าย 7 วัน หา 3 รายการที่ตัดได้',
      debt: 'โทรถามเงื่อนไขรีไฟแนนซ์หนี้ก้อนที่ดอกสูงสุด',
      emergency: `แยกบัญชีเงินสำรองฉุกเฉิน แล้วตั้งโอนเข้า${payday}`,
      saving: `ตั้งเป้าออมอย่างน้อย ${pct(C.min_saving_rate)} ของรายได้ แล้วจดว่าสัปดาห์นี้ออมได้เท่าไร`,
      learn: 'ทำแบบทดสอบพร้อมลงทุน 5 ข้อ (บทปิดท้ายห้องเรียน แท็บห้องเรียน)',
      'short-goal': 'แยกบัญชีเงินเป้าหมายระยะสั้นออกจากเงินใช้จ่าย',
      suitability: `ทำ${C.terms.suitability}`,
      discover: 'เปรียบเทียบกองทุน 2 กองในเมนูลงทุน → กองทุนรวม',
      dca: 'กำหนดวันและจำนวนเงินลงทุนประจำเดือน',
      simulate: `ลองปรับการออมใน${C.terms.simulator}`,
    };
    return pl.map((s) => ({ id: s.key, text: map[s.key] || s.title }));
  }

  /** Simulator: มูลค่าสะสมรายเดือน (ทบต้นรายเดือน) */
  function simulate({ monthly, annualReturn, years, crashPct = 0, crashMonth = C.sim.crash_month }) {
    const r = annualReturn / 12;
    let v = 0, contributed = 0;
    const pts = [0];
    for (let mth = 1; mth <= years * 12; mth++) {
      v = v * (1 + r) + monthly;
      contributed += monthly;
      if (crashPct && mth === crashMonth) v *= 1 - crashPct;
      pts.push(v);
    }
    return { pts, end: v, contributed, growth: v - contributed };
  }

  /** เรื่องเล่าตลาดตกใน Simulator (มือใหม่อ่านเข้าใจ): เงินก่อนตก → หลังตก → ถ้าถือต่อและออมต่อ → ถ้าตกใจขาย
   *  ทุกตัวเลขคำนวณด้วยสูตรเดียวกับ simulate() */
  function crashStory({ monthly, annualReturn, years, crashPct, crashMonth = C.sim.crash_month }) {
    const pct = Math.min(Math.max(crashPct || 0, 0), C.sim.crash_pct_range.max / 100);
    const r = annualReturn / 12;
    let v = 0;
    for (let mth = 1; mth <= crashMonth; mth++) v = v * (1 + r) + monthly;
    const before = v, after = before * (1 - pct), contributedAtCrash = monthly * crashMonth;
    const hold = simulate({ monthly, annualReturn, years, crashPct: pct, crashMonth });
    const band = (C.sim.crash_bands || []).find((x) => pct * 100 <= x.max) || {};
    return { pct, before, after, lost: before - after, contributedAtCrash, sellLoss: Math.max(0, contributedAtCrash - after),
      endHold: hold.end, contributedTotal: hold.contributed, year: Math.round(crashMonth / 12), band: band.label || '' };
  }

  /** จำลองรายได้ลดลง: เงินเหลือ/ขาดต่อเดือน และเงินสำรองใช้ได้กี่เดือนถ้าขาด
   * extra = เงินที่ตั้งใจออมเพิ่ม (Twin) ถ้ารายได้ไม่พอ ถือว่ามาจากการลดรายจ่าย จึงช่วยลดส่วนที่ขาดก่อน */
  function incomeDropStory(p, dropPct, extra = 0) {
    const m = metrics(p);
    const pct = Math.min(Math.max(dropPct || 0, 0), C.sim.drop_pct_range.max) / 100;
    const lostIncome = m.income * pct, newIncome = m.income - lostIncome;
    const net = m.leftover - lostIncome;                      // < 0 = รายได้ไม่พอจ่ายรายจ่าย + ผ่อนหนี้
    const shortfall = Math.max(0, -net), twinShortfall = Math.max(0, -(net + Math.max(0, extra)));
    const monthsLast = shortfall > 0 ? m.liquid / shortfall : null;
    const band = (C.sim.drop_bands || []).find((x) => pct * 100 <= x.max) || {};
    return { pct, lostIncome, newIncome, burn: m.burn, net, shortfall, twinShortfall, liquid: m.liquid,
      monthsLast, saveMonthly: Math.max(0, net), twinMonthly: Math.max(0, net + Math.max(0, extra)), band: band.label || '' };
  }

  /** Suitability & Risk Lock: hard rule (ฝั่ง backend ต้องบังคับซ้ำ) */
  function isProductAllowed(product, p) {
    const lvl = p.riskLevel || C.default_risk_level;
    return product.risk <= lvl;
  }

  /** ควิซความรู้ (ห้องเรียนของฉัน): นับข้อที่ตอบถูก (ตอบไม่ครบ → null) */
  function quizScore(answers, quiz) {
    if (!answers || quiz.some((q) => answers[q.key] == null)) return null;
    return quiz.filter((q) => answers[q.key] === q.answer).length;
  }

  /* ======================= ห้องเรียนของฉัน (ฉบับมือใหม่) =======================
   * roomNumbers: ตัวเลขแทนค่าในเนื้อหา {รายได้} {รายจ่าย} {ผ่อน} {เหลือ} {ออม10} {สำรอง3}
   *   ยังไม่มีรายได้ → ใช้ตัวอย่างใน config.classroom.example ทั้งชุด (example: true) · แอปแค่จัดรูปแบบ ไม่คำนวณเอง */
  function roomNumbers(p) {
    const ex = C.classroom.example, has = money(p && p.income) > 0;
    const src = has ? metrics(p) : { income: ex.income, expenses: ex.expenses, debt: ex.debt };
    const income = src.income, expenses = src.expenses, debt = src.debt;
    return { example: !has, income, expenses, debt, leftover: income - expenses - debt,
      save10: income * C.min_saving_rate, reserve3: C.emergency_months_min_gate * (expenses + debt) };
  }
  /** ควิซท้ายขั้น 3 ข้อ: นับข้อที่ถูก · ผ่านเมื่อถูก ≥ config.classroom.level_pass (ตอบไม่ครบ → done: false) */
  function roomQuizResult(answers, quiz) {
    const a = answers || {}, answered = quiz.filter((_, i) => a[i] != null).length;
    const correct = quiz.filter((q, i) => a[i] === q.answer).length;
    return { answered, correct, done: answered === quiz.length, pass: answered === quiz.length && correct >= C.classroom.level_pass };
  }
  /** CashFaroh Learning: ความคืบหน้าหลักสูตร (8 ขั้น 32 บท)
   *  done = { "ขั้น.บท": เวลาที่กดเรียนจบ } · opened = { "ขั้น.บท": true } บทที่เปิดอ่านแล้ว
   *  สถานะบท: done → 'done' · เปิดแล้ว/ตอบแบบทดสอบแล้ว → 'doing' · นอกนั้น 'todo' (ข้อความใน config.classroom.status_text)
   *  นับจาก key ของบทที่มีอยู่ในหลักสูตรเท่านั้น จึงไม่นับซ้ำและไม่นับ key เก่า */
  function lessonStatus(key, done, opened) {
    const k = done && done[key] ? 'done' : opened && opened[key] ? 'doing' : 'todo';
    return { key: k, label: C.classroom.status_text[k] };
  }
  /* ======================= Flashcard คำศัพท์ (vocab.js) =======================
   * สถานะความจำต่อคำ: 'r' จำได้ · 'l' กำลังจำ (เปิดการ์ดแล้วแต่ยังไม่ได้เลือกคำตอบ) · 'n' ยังจำไม่ได้ · ไม่มีค่า = ยังไม่เคยเรียน */
  /** สุ่มลำดับคำ (Fisher–Yates) แล้วสลับไม่ให้คำหมวดเดียวกันอยู่ติดกันเท่าที่ทำได้ · คำละ 1 ครั้งต่อรอบ
   *  ids = รายการ id · catOf(id) = หมวดของคำ · rnd = ฟังก์ชันสุ่ม 0–1 (ทดสอบส่งตัวสุ่มแบบกำหนดค่าได้) */
  /* ======================= เรียนรู้ผลิตภัณฑ์เบื้องต้น: คำนวณซ้ำตัวอย่างในบท (ไม่ใช้ AI) ======================= */
  /** มูลค่าในอนาคตของการออมเท่ากันทุกปี (ใส่ตอนสิ้นปี): A × ((1 + r)^n − 1) ÷ r · ปัดเป็นบาท */
  function plcFV(A, r, n) { return Math.round(A * plcFVFactor(r, n)); }
  function plcFVFactor(r, n) { return r ? ((1 + r) ** n - 1) / r : n; }
  /** ภาษีเงินได้บุคคลธรรมดาแบบขั้นบันได · brackets = config.product_learning.tax_brackets */
  function plcTax(net, brackets = C.product_learning.tax_brackets) {
    let tax = 0, lo = 0;
    for (const [hi, rate] of brackets) { const top = hi == null ? Infinity : hi; if (net > lo) tax += (Math.min(net, top) - lo) * rate; lo = top; }
    return Math.round(tax);
  }
  /** เงินได้สุทธิของเงินเดือน = รายได้ทั้งปี − ค่าใช้จ่าย (rate ไม่เกิน cap) − ค่าลดหย่อน */
  function plcNetIncome(income, deduct, ex = C.product_learning.salary_expense) { return income - Math.min(income * ex.rate, ex.cap) - deduct; }
  /** คำนวณตัวอย่าง 1 รายการจาก data (op: sub · add · sum · chg · lev · lfv · mul · div · fv · fvf · tax · netinc · diffmul · wsum · pct · mcall) → ข้อความตัวเลขแบบที่แสดงในบท */
  function plcCalc(c) {
    const fmt = (x, dp = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
    const sgn = (x, dp = 0) => { const r = +Number(x).toFixed(dp); return (r > 0 ? '+' : r < 0 ? '−' : '') + fmt(Math.abs(r), dp); };
    switch (c.op) {
      case 'sub': return fmt(c.a - c.b);
      case 'chg': return sgn(((c.b - c.a) / c.a) * 100, c.dp || 0) + '%'; // % เปลี่ยนจาก a ไป b · มีเครื่องหมาย + / − (U+2212)
      case 'lev': return sgn(c.k * c.r, c.dp || 0) + '%'; // ตัวคูณ × % (เช่น Benchmark 2 × (−1%))
      case 'lfv': return fmt(c.p * (1 + c.k * c.r), c.dp || 0); // มูลค่าหลัง 1 วันของ L&I ETF: p × (1 + ตัวคูณ × ผลตอบแทนดัชนี)
      case 'sum': return fmt(c.xs.reduce((a, x) => a + x, 0)); // รวมหลายจำนวน (เช่น ความยาวชื่อย่อ DW 5 ส่วน)
      case 'add': { const v = c.a + c.b; return (v < 0 ? '−' : '') + fmt(Math.abs(v)); }
      case 'mul': return fmt(Math.round(c.a * c.b * 100) / 100);
      case 'div': return fmt(c.a / c.b, c.dp || 0);
      case 'fv': return fmt(plcFV(c.A, c.r, c.n));
      case 'fvf': return fmt(plcFVFactor(c.r, c.n), c.dp || 2);
      case 'tax': return fmt(plcTax(c.net));
      case 'netinc': return fmt(plcNetIncome(c.income, c.deduct));
      case 'diffmul': { const v = Math.round((c.a - c.b) * c.n * 100) / 100; return (v < 0 ? '−' : '') + fmt(Math.abs(v)); } // (ขาย − ซื้อ) × หน่วย · ติดลบใช้เครื่องหมายลบ U+2212
      case 'wsum': return fmt(c.w.reduce((a, w, i) => a + w * c.r[i], 0) * 100, c.dp ?? 1) + '%'; // ค่าเฉลี่ยถ่วงน้ำหนัก (สัดส่วน × ผลตอบแทน) เป็น %
      case 'pct': return fmt((c.a / c.b) * 100, c.dp || 0) + '%';
      case 'mcall': return c.bal < c.mm ? 'ถูก Margin Call' : 'ยังไม่ถูก Margin Call'; // เงินในบัญชีต่ำกว่าหลักประกันรักษาสภาพ (MM) = ถูกเรียกเติมเงิน
      default: return null;
    }
  }
  /** หมวดเรียนรู้ผลิตภัณฑ์เปิดอ่านได้ไหม · ค่าเริ่มต้นเปิดทุกหมวดทุกระดับ ("แนะนำ ไม่ห้าม")
   *  config.product_learning.lock_high_risk_until = null → เปิดทุกระดับ · 'building' / 'ready' → หมวดเสี่ยงสูงเปิดเมื่อสถานะถึงระดับนั้น (ทีมยังไม่ตัดสินใจ) */
  function plcCatOpen(cat, statusKey, lock = C.product_learning.lock_high_risk_until) {
    if (!cat || !cat.highRisk || lock == null) return true;
    const ord = Object.keys(C.lesson_levels.by_status), need = ord.indexOf(lock);
    return need < 0 || ord.indexOf(statusKey) >= need;
  }
  /** บทเปิดอ่านได้ไหม: หมวดต้องเปิด และบทที่มีป้ายความเสี่ยงสูงเดี่ยว ๆ (เช่น et-7) ใช้ค่าล็อกเดียวกับหมวดเสี่ยงสูง */
  function plcLessonOpen(lesson, cat, statusKey, lock = C.product_learning.lock_high_risk_until) {
    return plcCatOpen(cat, statusKey, lock) && plcCatOpen(lesson && lesson.highRisk ? { highRisk: true } : null, statusKey, lock);
  }
  /** ความคืบหน้าการอ่าน: นับเฉพาะบทที่มีอยู่จริง */
  function plcProgress(lessonIds, read) { const done = lessonIds.filter((id) => read && read[id]).length; return { done, total: lessonIds.length, pct: lessonIds.length ? Math.round((done / lessonIds.length) * 100) : 0 }; }

  function vocabShuffle(ids, catOf, rnd = Math.random) {
    const a = [...new Set(ids)];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    const c = (k) => (k >= 0 && k < a.length ? catOf(a[k]) : undefined);
    // ย้ายคำ x ไปตำแหน่ง k ได้ไหม (ไม่ชนหมวดของเพื่อนบ้านใหม่) · ไม่นับตำแหน่ง skip ที่กำลังสลับ
    const fits = (x, k, skip) => [k - 1, k + 1].every((q) => q === skip || c(q) === undefined || c(q) !== catOf(x));
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < a.length; i++) {
        if (c(i) !== c(i - 1)) continue;
        for (let j = 0; j < a.length; j++) {
          if (Math.abs(j - i) < 2) continue;
          if (fits(a[j], i, j) && fits(a[i], j, i)) { [a[i], a[j]] = [a[j], a[i]]; break; }
        }
      }
    }
    return a;
  }
  /** นับสถานะความจำของชุดคำ → { total, r, l, n, seen, pct } · pct = จำได้ ÷ ทั้งหมด × 100 (ปัดเป็นจำนวนเต็ม) */
  function vocabCounts(ids, st) {
    const c = { total: ids.length, r: 0, l: 0, n: 0 };
    ids.forEach((id) => { const k = st[id]; if (k === 'r' || k === 'l' || k === 'n') c[k] += 1; });
    c.seen = c.r + c.l + c.n; c.pct = c.total ? Math.round((c.r / c.total) * 100) : 0;
    return c;
  }
  /** บันทึกคำตอบ 1 คำ: 'r' จำได้ / 'n' ยังจำไม่ได้ → สถานะใหม่ (ทับของเดิมได้ทุกครั้ง ใช้ร่วมกันทุกโหมด) */
  function vocabAnswer(st, id, ans) { if (ans !== 'r' && ans !== 'n') return st; return Object.assign({}, st, { [id]: ans }); }
  /** เปิดการ์ด: ถ้ายังไม่เคยมีสถานะ → 'l' กำลังจำ (คำที่ตอบแล้วไม่ถูกลดสถานะ) */
  function vocabOpen(st, id) { return st[id] ? st : Object.assign({}, st, { [id]: 'l' }); }

  function courseProgress(levels, done, opened) {
    const pc = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const steps = levels.map((L) => {
      const st = L.chapters.map((c) => lessonStatus(`${L.n}.${c.n}`, done, opened).key);
      const d = st.filter((x) => x === 'done').length, total = st.length;
      const key = d === total ? 'done' : st.some((x) => x !== 'todo') ? 'doing' : 'todo';
      return { n: L.n, total, done: d, pct: pc(d, total), key, label: C.classroom.status_text[key] };
    });
    const total = steps.reduce((a, x) => a + x.total, 0), d = steps.reduce((a, x) => a + x.done, 0);
    const key = d === total ? 'done' : steps.some((x) => x.key !== 'todo') ? 'doing' : 'todo';
    let next = null;
    for (const L of levels) { const c = L.chapters.find((x) => !(done && done[`${L.n}.${x.n}`])); if (c) { next = { n: L.n, c: c.n }; break; } }
    return { total, done: d, pct: pc(d, total), key, label: C.classroom.status_text[key], steps, next };
  }
  /** หน้าเทียบกอง: ค่าธรรมเนียมต่างกัน → เงินอาจต่างกันเท่าไร (ตัวอย่างใน config.compare) */
  function feeGap10y(feeA, feeB) {
    const K = C.compare, diff = Math.abs(feeA - feeB), r = K.fee_example_return, y = K.fee_example_years;
    return { diffPct: diff, amount: K.fee_example_amount, years: y, ret: r,
      gap: K.fee_example_amount * (Math.pow(1 + r, y) - Math.pow(1 + r - diff / 100, y)) };
  }
  /** "ลองเทียบกองในขั้นนี้": เลือก 2 กองที่ระดับความเสี่ยงใกล้ขั้น n ที่สุด เฉพาะกองที่ผ่าน Risk Lock
   *  และไม่ติดคำเตือนข้ามขั้น (หรือรับทราบแล้ว: acked) · ได้ไม่ถึง 2 กอง → locked พร้อมเหตุผล */
  function tryComparePair(funds, n, p, acked) {
    const want = (C.classroom.try_compare || {})[n];
    const pick = want ? want.map((r) => funds.find((f) => f.risk === r)) : [];
    if (!want || pick.some((f) => !f)) return { none: true, pair: [], locked: false }; // ขั้นนี้ไม่มีคู่ให้เทียบ
    const ok = (f) => isProductAllowed(f, p) && (!skipWarning(f, p) || !!(acked && acked[f.id]));
    const blocked = pick.filter((f) => !ok(f));
    if (!blocked.length) return { pair: pick.sort((a, b) => a.risk - b.risk), locked: false };
    const lvl = p.riskLevel || C.default_risk_level, byLock = blocked.some((f) => !isProductAllowed(f, p));
    return { pair: pick.filter(ok), locked: true, reason: byLock ? 'risk' : 'skip', riskLevel: lvl, blocked };
  }

  /* ======================= เริ่มเล็ก โตตามฐาน (พีระมิดการลงทุน) =======================
   * แนะนำลำดับ ฐาน → กลาง → ยอด แต่ "ไม่ห้าม" · ข้ามขั้นได้หลังกดรับทราบความเสี่ยง
   * Risk Lock (isProductAllowed) ยังเป็น hard rule แยกต่างหาก ข้ามไม่ได้ */
  const TIERS = C.pyramid.tiers;
  const tierIndex = (key) => TIERS.findIndex((t) => t.key === key);
  function tierOf(product) { return TIERS.find((t) => product.risk <= t.max_risk) || TIERS[TIERS.length - 1]; }
  function recommendedTier(p) {
    const st = status(p).key;
    let key = C.pyramid.recommended_by_status[st];
    const years = HORIZON_YEARS[p.horizon] || 0;
    if (st === 'ready' && years >= C.pyramid.top_min_horizon_years && C.pyramid.top_drawdown_ok.includes(p.drawdown)) key = 'top';
    return TIERS[tierIndex(key)];
  }
  /** ห้องเรียนของฉัน: ขั้นสูงสุดที่เปิดให้ตามระดับ (ไม่นับขั้นที่ผู้ใช้ปลดล็อกเอง) */
  function classroomOpenLevel(p) {
    if (recommendedTier(p).key === 'top') return C.classroom.open_top;
    return C.classroom.open_by_status[status(p).key] || 1;
  }
  /** ถ้าผลิตภัณฑ์อยู่สูงกว่าขั้นที่แนะนำ → คำเตือนตามตัวเลขของผู้ใช้ (null = ไม่ได้ข้ามขั้น) */
  function skipWarning(product, p) {
    const rec = recommendedTier(p), tier = tierOf(product);
    if (tierIndex(tier.key) <= tierIndex(rec.key)) return null;
    const m = metrics(p), st = status(p), years = HORIZON_YEARS[p.horizon] || 0;
    const reasons = [];
    if (st.key !== 'ready') reasons.push(`สถานะตอนนี้คือ ${st.label} (คะแนน ${st.score}/${C.status_bands.ready_min} ที่ต้องการ)`);
    if (m.emergency_months < m.emergency_target_months) reasons.push(`เงินสำรองมี ${m.emergency_months.toFixed(1)} เดือนของรายจ่าย + ผ่อนหนี้ ยังไม่ถึงเป้าหมาย ${m.emergency_target_months} เดือน (ขาดอีก ${baht(m.emergency_gap)})`);
    if (m.dsr > C.max_dti || m.dsrUnknown) reasons.push(m.dsrUnknown ? 'มีหนี้ผ่อนแต่ยังไม่มีรายได้' : `ผ่อนหนี้ ${pct(m.dsr)} ของรายได้ เกิน ${pct(C.max_dti)}`);
    if (hasDebtStatus(p)) reasons.push('ยังมีหนี้ค้างชำระหรือหนี้บัตรที่จ่ายไม่เต็มจำนวน');
    if (m.leftover <= 0) reasons.push(m.leftover < 0 ? `รายจ่ายรวมผ่อนหนี้เกินรายได้ ${baht(-m.leftover)}/เดือน` : "รายจ่ายรวมผ่อนหนี้เท่ากับรายได้ ไม่มีเงินเหลือออม");
    if (tier.key === 'top' && years < C.pyramid.top_min_horizon_years) reasons.push(`ระยะเวลาที่ไม่ต้องใช้เงิน ${p.horizon ? HORIZON_LABEL[p.horizon] : 'ยังไม่ได้ระบุ'} สั้นกว่า ${C.pyramid.top_min_horizon_years} ปีที่ขั้นยอดควรมี`);
    if (tier.key === 'top' && p.drawdown && !C.pyramid.top_drawdown_ok.includes(p.drawdown)) reasons.push('คุณตอบว่าถ้าพอร์ตลดลง 20% จะขายออก ซึ่งเสี่ยงขายขาดทุนในกองทุนที่ผันผวนสูง');
    if (!reasons.length) reasons.push(`ขั้นที่แนะนำสำหรับคุณตอนนี้คือ "${rec.th}" (ความเสี่ยงไม่เกินระดับ ${rec.max_risk})`);
    return { tier, recommended: rec, reasons };
  }

  /* ======================= ห้องเรียนกราฟ: ข้อมูลจำลองเพื่อการเรียนรู้ =======================
   * ไม่มีราคาหุ้นจริงในแอป (เอาแหล่งข้อมูลตลาดภายนอกออก 6 ธ.ค. 2569)
   * กราฟสร้างจากสูตรสุ่มแบบกำหนด seed (ได้ผลเดิมทุกครั้ง) · ค่าทั้งหมดอยู่ใน config.chart_class */
  const TH_TZ = 'Asia/Bangkok';
  function partsIn(tz, d = new Date()) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' })
      .formatToParts(d).map((x) => [x.type, x.value]));
    return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute, ss: +p.second, wd: p.weekday };
  }
  /** ตัวสุ่มแบบกำหนด seed (mulberry32) */
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  /** กราฟจำลอง: scenario = up | down | side → ohlc [[t, o, h, l, c], ...] รายวัน (วันที่สมมติ ไม่ใช่ข้อมูลจริง) */
  function simulatedChart(scenario) {
    const K = C.chart_class, sc = K.scenarios[scenario] || K.scenarios.up, r = rng(sc.seed);
    const t0 = Date.UTC(2020, 0, 1) / 1000;
    const out = []; let c = K.start;
    for (let i = 0; i < K.bars; i++) {
      const o = c;
      const shock = (r() + r() + r() - 1.5) * 2 * K.volatility; // ใกล้เคียงการแจกแจงปกติ
      const pull = sc.mean_revert ? (K.start - c) / K.start * sc.mean_revert : 0;
      c = Math.max(1, c * (1 + sc.drift + pull + shock));
      const hi = Math.max(o, c) * (1 + r() * K.volatility * 0.6), lo = Math.min(o, c) * (1 - r() * K.volatility * 0.6);
      const r2 = (v) => Math.round(v * 100) / 100;
      out.push([t0 + i * 86400, r2(o), r2(hi), r2(lo), r2(c)]);
    }
    return out;
  }
  /** เส้นค่าเฉลี่ยเคลื่อนที่ (null ช่วงที่ข้อมูลยังไม่พอ) */
  function movingAverage(closes, n) { return closes.map((_, i) => (i + 1 < n ? null : closes.slice(i + 1 - n, i + 1).reduce((a, b) => a + b, 0) / n)); }
  /** แนวโน้มจากเส้นตรงที่ลากผ่านราคาปิด (least squares) · slope เป็น % ต่อวันเทียบราคาเฉลี่ย */
  function trendLine(closes) {
    const n = closes.length, xs = closes.map((_, i) => i), mx = (n - 1) / 2, my = closes.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0; xs.forEach((x, i) => { num += (x - mx) * (closes[i] - my); den += (x - mx) ** 2; });
    const slope = den ? num / den : 0, intercept = my - slope * mx, pctPerDay = my ? slope / my : 0;
    const t = C.chart_class.trend_threshold_pct_per_day;
    return { slope, intercept, pctPerDay, direction: pctPerDay > t ? 'up' : pctPerDay < -t ? 'down' : 'side' };
  }

  /* ======================= แนวรับ-แนวต้าน (Technical levels) ======================= */
  /**
   * คำนวณจากราคารายวัน ohlc = [[t, open, high, low, close], ...] · ในแอปใช้กับกราฟจำลองของห้องเรียนกราฟเท่านั้น
   * ใช้ 4 วิธีมาตรฐาน: Pivot Point, จุดกลับตัวล่าสุด (Swing), เส้นค่าเฉลี่ย (MA50/MA200), สูงสุด-ต่ำสุด 52 สัปดาห์
   * เป็นข้อมูลทางเทคนิคเพื่อการเรียนรู้ ไม่ใช่สัญญาณซื้อขาย
   */
  function technicalLevels(ohlc, price) {
    const bars = (ohlc || []).filter((b) => b[2] != null && b[3] != null && b[4] != null);
    if (bars.length < 20 || !price) return null;
    const todayTH = partsIn(TH_TZ).d;
    const lastIsToday = partsIn(TH_TZ, new Date(bars[bars.length - 1][0] * 1000)).d === todayTH;
    const ref = bars[bars.length - (lastIsToday && bars.length > 1 ? 2 : 1)]; // แท่งที่จบวันแล้ว
    const [, , H, L, Cl] = ref;
    const P = (H + L + Cl) / 3;
    const pivot = { P, R1: 2 * P - L, S1: 2 * P - H, R2: P + (H - L), S2: P - (H - L) };
    const closes = bars.map((b) => b[4]);
    const ma = (n) => (closes.length >= n ? closes.slice(-n).reduce((a, b) => a + b, 0) / n : null);
    const ma50 = ma(50), ma200 = ma(200);
    const last252 = bars.slice(-252);
    const hi52 = Math.max(...last252.map((b) => b[2])), lo52 = Math.min(...last252.map((b) => b[3]));
    const k = 3, swings = { lo: [], hi: [] }, recent = bars.slice(-120);
    for (let i = k; i < recent.length - k; i++) {
      const w = recent.slice(i - k, i + k + 1);
      if (recent[i][3] === Math.min(...w.map((b) => b[3]))) swings.lo.push({ v: recent[i][3], t: recent[i][0] });
      if (recent[i][2] === Math.max(...w.map((b) => b[2]))) swings.hi.push({ v: recent[i][2], t: recent[i][0] });
    }
    const cands = [
      { v: pivot.S1, src: 'Pivot S1' }, { v: pivot.S2, src: 'Pivot S2' }, { v: pivot.R1, src: 'Pivot R1' }, { v: pivot.R2, src: 'Pivot R2' },
      ...swings.lo.map((s) => ({ v: s.v, src: 'จุดกลับตัวของราคา (Swing)' })),
      ...swings.hi.map((s) => ({ v: s.v, src: 'จุดกลับตัวของราคา (Swing)' })),
      ...(ma50 ? [{ v: ma50, src: 'เส้นค่าเฉลี่ย 50 วัน (MA50)' }] : []),
      ...(ma200 ? [{ v: ma200, src: 'เส้นค่าเฉลี่ย 200 วัน (MA200)' }] : []),
      { v: hi52, src: 'สูงสุดรอบ 52 สัปดาห์' }, { v: lo52, src: 'ต่ำสุดรอบ 52 สัปดาห์' },
    ].filter((c) => c.v > 0);
    const pick = (list) => {
      const out = [];
      for (const c of list) {
        const near = out.find((o) => Math.abs(o.v - c.v) / price < 0.012);
        if (near) { if (!near.src.includes(c.src)) near.src += ' · ' + c.src; near.strength++; }
        else out.push({ ...c, strength: 1 });
        if (out.length >= 3) break;
      }
      return out.map((o) => ({ price: Math.round(o.v * 100) / 100, src: o.src, strength: o.strength, distPct: ((o.v - price) / price) * 100 }));
    };
    return {
      price, asOf: ref[0], pivot, ma50, ma200, hi52, lo52,
      supports: pick(cands.filter((c) => c.v < price * 0.998).sort((a, b) => b.v - a.v)),
      resistances: pick(cands.filter((c) => c.v > price * 1.002).sort((a, b) => a.v - b.v)),
    };
  }

  /**
   * ทดสอบแรงสั่นสะเทือน (Stress Test) · ค่าพารามิเตอร์ทั้งหมดอยู่ใน C.stress
   * 1) ตกงาน N เดือน: รายได้เป็น 0 แต่ยังมีค่าใช้จ่าย (+ ผ่อนหนี้ถ้า debt_payments_continue)
   * 2) ตลาดตก X%: เงินลงทุนเหลือเท่าไร (บาท)
   * invested: เงินลงทุนที่ผู้ใช้กรอก ถ้าไม่กรอก ใช้เงินเหลือต่อเดือน × default_invest_months_of_saving
   */
  function stressTest(p, opts) {
    const S = C.stress;
    const m = metrics(p);
    const burn = m.expenses + (S.debt_payments_continue ? m.debt : 0);
    const months = S.job_loss_months;
    const need = burn * months;
    const monthsCovered = safeDiv(m.liquid, burn);
    const shortfall = Math.max(0, need - m.liquid);
    const enough = burn > 0 ? m.liquid >= need : true;
    const monthsToClose = shortfall > 0 && m.leftover > 0 ? Math.ceil(shortfall / m.leftover) : 0;

    const given = opts && opts.invested != null && opts.invested !== '' ? +opts.invested : NaN;
    const userGiven = isFinite(given) && given >= 0;
    const invested = userGiven ? given
      : (m.leftover > 0 ? m.leftover * S.default_invest_months_of_saving : S.default_invest_floor);
    const after = invested * (1 - S.market_drop_pct);
    return {
      jobLoss: { months, burn, need, liquid: m.liquid, monthsCovered, enough, shortfall, monthsToClose, leftover: m.leftover, debtIncluded: S.debt_payments_continue },
      crash: { dropPct: S.market_drop_pct, invested, after, loss: invested - after, userGiven, fromFloor: !userGiven && !(m.leftover > 0), defaultMonths: S.default_invest_months_of_saving },
    };
  }

  /**
   * Panic Guard: เทียบ 2 ทางแบบเป็นกลางเมื่อตลาดตก (ไม่ตัดสินแทนผู้ใช้ ไม่บอกว่าทางไหนดีกว่า)
   * ขายตอนนี้ = ขาดทุนที่เกิดขึ้นจริง · ถือต่อ = ยังไม่รู้ผล อาจฟื้นหรือลดลงต่อได้
   * แล้วชี้กลับไปที่แผนของผู้ใช้: ระยะเวลาที่ไม่ต้องใช้เงิน + เงินสำรอง
   */
  function panicCompare(p, opts) {
    const m = metrics(p), c = stressTest(p, opts).crash;
    return {
      invested: c.invested, dropPct: c.dropPct, valueNow: c.after,
      sellNow: { cashBack: c.after, realizedLoss: c.loss },
      hold: { paperLoss: c.loss, valueNow: c.after },
      horizon: p.horizon || null, horizonLabel: p.horizon ? HORIZON_LABEL[p.horizon] : 'ยังไม่ได้ระบุ',
      needMoneySoon: p.horizon === 'lt1',
      emergencyMonths: m.emergency_months, emergencyMin: m.emergency_min_months, emergencyOk: !m.noBurn && m.emergency_months >= m.emergency_min_months,
      exampleAmount: !c.userGiven,
    };
  }

  /**
   * โปรไฟล์ความพร้อม (ใบจบการศึกษา + ข้อมูลที่ส่งให้ Trinity เมื่อผู้ใช้ยินยอม)
   * ใช้ข้อมูลเท่าที่จำเป็น (PDPA): ส่งเป็น "อัตราส่วน/สถานะ" ไม่ส่งจำนวนเงินบาทของรายได้ ค่าใช้จ่าย หนี้ เงินออม
   * lessonsPassed: รายชื่อขั้นในห้องเรียนของฉันที่ผ่านควิซท้ายขั้น (คำนวณจากคำตอบใน app · ไม่มีชื่อเล่น)
   */
  function readinessProfile(p, lessonsPassed) {
    const m = metrics(p), st = status(p), tier = recommendedTier(p);
    const fields = [
      { key: 'status', label: 'สถานะความพร้อม', value: `${C.terms.level[st.key]} · คะแนน ${st.score}/100` },
      { key: 'categories', label: 'คะแนนรายหมวด', value: score(p).categories.map((c) => `${c.th} ${c.got}/${c.max}`).join(' · ') },
      { key: 'saving_rate', label: C.terms.saving, value: pct(m.saving_rate) },
      { key: 'dsr', label: 'ภาระผ่อนหนี้ต่อรายได้ (DSR)', value: pct(m.dsr) },
      { key: 'emergency', label: 'เงินสำรองฉุกเฉิน', value: `${m.emergency_months.toFixed(1)} เดือนของรายจ่าย + ผ่อนหนี้` },
      { key: 'quiz', label: 'แบบทดสอบพร้อมลงทุน', value: p.quizCorrect == null ? 'ยังไม่ได้ทำ' : `ถูก ${p.quizCorrect}/${C.quiz_total}` },
      { key: 'lessons', label: 'บทเรียนที่ผ่าน', value: lessonsPassed && lessonsPassed.length ? lessonsPassed.join(', ') : 'ยังไม่มี' },
      { key: 'tier', label: 'ขั้นพีระมิดที่แนะนำ', value: `ขั้น${tier.th} (ความเสี่ยงไม่เกินระดับ ${tier.max_risk})` },
      { key: 'suitability', label: 'ระดับความเสี่ยงที่รับได้ (Suitability)', value: p.suitabilityDone ? `ระดับ ${p.riskLevel}` : 'ยังไม่ได้ทำ' },
    ];
    const notSent = ['จำนวนเงินรายได้ ค่าใช้จ่าย หนี้ และเงินออม (เป็นบาท)', 'ประวัติแชตกับ AI และ Audit Log', 'ชื่อ เบอร์โทร เลขบัตรประชาชน (แอปไม่ได้เก็บ)'];
    return { ready: st.key === 'ready', status: st, fields, notSent };
  }

  /** ตัวเลขประกอบบทเรียน 1 นาที (คำนวณจากข้อมูลผู้ใช้ · อัตราสมมติอยู่ใน C.lessons) */
  function lessonNumbers(p, opts) {
    const L = C.lessons;
    const m = metrics(p);
    const st = stressTest(p, opts);
    const invested = st.crash.invested;
    const monthly = m.leftover > 0 ? m.leftover : 0;
    const part = invested / L.diversify_parts;
    const tier = recommendedTier(p), reserve = reserveMin(m);
    return {
      invested, monthly,
      crashAfter: st.crash.after, crashLoss: st.crash.loss, dropPct: st.crash.dropPct,
      navExample: L.nav_example, unitsPerMonth: safeDiv(monthly, L.nav_example),
      diversifyParts: L.diversify_parts, singleDrop: L.single_asset_drop,
      allInAfter: invested * (1 - L.single_asset_drop),
      spreadAfter: invested - part * L.single_asset_drop,
      tier, maxRisk: tier.max_risk,
      inflation: L.inflation_example, depositRate: L.deposit_rate_example,
      liquid: m.liquid,
      inflationLossYear: m.liquid * Math.max(0, L.inflation_example - L.deposit_rate_example),
      // บทระดับสร้างรากฐาน L6 (เงินสำรอง) และ L7 (หนี้) · ใช้ค่าจาก metrics + reserveMin เดิม
      income: m.income, expenses: m.expenses, debt: m.debt, noIncome: m.noIncome, noExpenses: m.noExpenses,
      emergencyMonths: m.emergency_months, emergencyMin: m.emergency_min_months, emergencyTarget: m.emergency_target_months,
      irregular: m.irregular, reserveMinAmt: reserve.minAmt, reserveGap: reserve.gapMin,
      dti: m.dsr, dsr: m.dsr, dsrUnknown: m.dsrUnknown, burn: m.burn, noBurn: m.noBurn, maxDti: C.max_dti, maxDebt: m.income * C.max_dti, debtOver: Math.max(0, m.debt - m.income * C.max_dti),
    };
  }

  /**
   * ทิปรายได้ไม่แน่นอน (ฟรีแลนซ์/ธุรกิจ): กันเงินเป็น % ของเงินที่ได้รับแต่ละครั้ง
   * คืนค่า null ถ้ารายได้ประจำ · % จาก config (irregular_set_aside_rate หรือ min_saving_rate) · ตัวอย่างใช้รายได้ต่อเดือนของผู้ใช้
   * เป็นคำแนะนำเรื่องการออม ไม่ใช่การชี้ชวนผลิตภัณฑ์ · ไม่มีผลกับสถานะหรือคะแนน
   */
  function irregularTip(p) {
    const m = metrics(p);
    if (!m.irregular && !(C.irregular_tip_types || []).includes(p.incomeType)) return null;
    const rate = C.irregular_set_aside_rate != null ? C.irregular_set_aside_rate : C.min_saving_rate;
    return { rate, income: m.income, amount: Math.round(m.income * rate), hasIncome: !m.noIncome,
      minMonths: m.emergency_min_months, regularMinMonths: C.emergency_months_min_gate, irregularMinMonths: C.emergency_months_min_irregular,
      mixed: p.incomeType === C.mixed_income_type, irregular: m.irregular };
  }

  /** กลุ่มบทเรียนที่แนะนำตามสถานะ (ป้าย "แนะนำสำหรับระดับคุณ") · ไม่ล็อกบทใด และไม่มีผลกับสถานะ/คะแนน */
  function lessonLevel(p) {
    const st = status(p);
    return { status: st.key, level: C.lesson_levels.by_status[st.key], order: C.lesson_levels.order };
  }

  /** ตัวทดลองในอนิเมชั่นอธิบาย (หน้าลงทุน) · ตัวเลขเพื่ออธิบายหลักการ ไม่ใช่ข้อมูลตลาดจริง · ค่าเกณฑ์อยู่ใน C.explain */
  const explainCalc = {
    // หุ้น n หุ้น → กี่หน่วยกระดานหลัก (Board Lot) + เศษหุ้น (Odd Lot) · ไฟล์ความรู้ 10
    lot(n) { const size = C.explain.board_lot, k = Math.max(0, Math.floor(+n || 0)); return { lots: Math.floor(k / size), odd: k % size, size }; },
    // P/E = ราคา ÷ EPS · ไฟล์ความรู้ 20
    pe(price, eps) { return eps > 0 ? Math.round((price / eps) * 10) / 10 : null; },
    // ผลตอบแทนเป็นบาท = (1 + ราคาสินทรัพย์เปลี่ยน) × (1 + ค่าเงินต่างประเทศเทียบบาทเปลี่ยน) − 1 · หน่วยเป็น % · ไฟล์ความรู้ 34
    fx(assetPct, fxPct) { return Math.round(((1 + assetPct / 100) * (1 + fxPct / 100) - 1) * 1000) / 10; },
    // ยอดซื้อสูงสุดที่ใช้ลดหย่อน Thai ESG = min(อัตรา × เงินได้ต่อปี, เพดาน) · ไฟล์ความรู้ 08
    esg(annualIncome) { const x = Math.max(0, +annualIncome || 0); return Math.round(Math.min(x * C.explain.thaiesg_rate, C.explain.thaiesg_cap)); },
    // Leverage: เงินของตัวเองเปลี่ยน = จำนวนเท่า × ราคาเปลี่ยน (คิดแบบง่าย ไม่รวมดอกเบี้ย/ค่าธรรมเนียม) · ติดลบเกิน 100% = เงินตัวเองหมด · ไฟล์ความรู้ 29
    lev(times, chgPct) { const r = times * chgPct; return { pct: Math.max(-100, r), wiped: r <= -100 }; },
  };


  /** ค่าอธิบายใต้การ์ดตัวเลขหน้าสุขภาพการเงิน (ภาษาง่าย + สิ่งที่ควรทำ) · ตัวเลขทั้งหมดคิดที่นี่ แอปแค่แสดง
   *  dsr.per100 = ผ่อนหนี้ต่อรายได้ 100 บาท · emergency.days = เงินสำรองใช้ได้กี่วัน · gapMin = ขาดอีกเท่าไรถึงขั้นต่ำ
   *  issues = เรื่องที่ยังไม่ผ่านเกณฑ์ เรียงตามความเร่งด่วน (หนี้หนัก → เงินสำรอง → เงินเหลือเก็บ) */
  function healthCards(p) {
    const m = metrics(p), dsrHigh = C.hard_rules.preparing.find((r) => r.id === 'dsr_high').value;
    const dsrLevel = m.dsrUnknown || m.dsr > dsrHigh ? 'high' : m.dsr > C.max_dti ? 'over' : 'ok';
    const r2 = (x) => Math.round(x * 10) / 10; // ตรงกับ % ที่แสดงบนการ์ด (ทศนิยม 1 ตำแหน่ง)
    const emLevel = m.noBurn ? 'unknown' : m.emergency_months >= m.emergency_target_months ? 'target' : m.emergency_months >= m.emergency_min_months ? 'min' : 'low';
    const svLevel = m.noIncome ? 'unknown' : m.leftover <= 0 ? 'none' : m.saving_rate < C.min_saving_rate ? 'low' : 'ok';
    const issues = [];
    if (dsrLevel !== 'ok' && !m.noIncome) issues.push('dsr');
    if (emLevel === 'low' || emLevel === 'unknown') issues.push('emergency');
    if (svLevel !== 'ok') issues.push('saving');
    return {
      dsr: { level: dsrLevel, per100: r2(m.dsr * 100), limit100: r2(C.max_dti * 100), high100: r2(dsrHigh * 100) },
      emergency: { level: emLevel, months: m.emergency_months, days: Math.floor(m.emergency_months * C.days_per_month), min: m.emergency_min_months, target: m.emergency_target_months,
        gapMin: Math.max(0, Math.ceil(m.emergency_min_months * m.burn - m.liquid)) },
      saving: { level: svLevel, per100: r2(Math.max(0, m.saving_rate) * 100), min100: r2(C.min_saving_rate * 100), short: Math.max(0, -m.leftover),
        needMin: Math.max(0, Math.ceil(C.min_saving_rate * m.income - m.leftover)) },
      issues,
    };
  }
  function pct(x) { return (Math.round(x * 1000) / 10).toString().replace(/\.0$/, '') + '%'; }
  function baht(x) { return (Math.round(x) || 0).toLocaleString('en-US') + ' บาท'; }

  window.CF_ENGINE = { metrics, healthCards, crashStory, incomeDropStory, levelRules, levelGap, ruleLabel, ADEQUACY_LABEL, DRAWDOWN_LABEL, panicCompare, explainStatus, statusPlan, trinityEligibility, stressTest, lessonNumbers, lessonLevel, reserveMin, irregularTip, readinessProfile, criteria, score, status, plan, weeklyTasks, simulate, isProductAllowed, emergencyRule, quizScore, tierOf, recommendedTier, classroomOpenLevel, skipWarning, HORIZON_YEARS, pct, baht, HORIZON_LABEL, technicalLevels, simulatedChart, movingAverage, trendLine, partsIn, explainCalc, roomNumbers, roomQuizResult, lessonStatus, courseProgress, feeGap10y, tryComparePair, vocabShuffle, vocabCounts, vocabAnswer, vocabOpen, plcFV, plcFVFactor, plcTax, plcNetIncome, plcCalc, plcCatOpen, plcLessonOpen, plcProgress };
})();
