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

  /**
   * ตัวชี้วัดพื้นฐาน (สูตรตาม ASSESSMENT.md) · กรณีพิเศษ:
   * - รายได้ 0 → DTI และอัตราออมเป็น 0 (หารไม่ได้) แต่ noIncome = true → status เป็น Preparing พร้อมเหตุผล
   * - ค่าใช้จ่าย 0 → คิดจำนวนเดือนเงินสำรองไม่ได้ (emergency_months = 0, noExpenses = true) → เกณฑ์เงินสำรองไม่ผ่านจนกว่าจะกรอก
   */
  function metrics(p) {
    const income = money(p.income);
    const expenses = money(p.expenses);
    const debt = money(p.debt);
    const liquid = money(p.liquid);
    const leftover = income - expenses - debt;
    const saving_rate = safeDiv(leftover, income);
    const dti = safeDiv(debt, income);
    const emergency_months = safeDiv(liquid, expenses);
    const rule = emergencyRule(p);
    const emergency_target = rule.target * expenses;
    return {
      income, expenses, debt, liquid, leftover,
      saving_rate, dti, emergency_months, emergency_target,
      emergency_gap: Math.max(0, emergency_target - liquid),
      emergency_min_months: rule.min, emergency_target_months: rule.target, irregular: rule.irregular,
      noIncome: income <= 0, noExpenses: expenses <= 0,
    };
  }

  /** เกณฑ์เงินสำรองตามประเภทรายได้ (รายได้ไม่แน่นอน → ขั้นต่ำสูงขึ้น) */
  function emergencyRule(p) {
    const irregular = C.irregular_income_types.includes(p.incomeType);
    const min = irregular ? C.emergency_months_min_irregular : C.emergency_months_min_gate;
    return { irregular, min, target: Math.max(C.emergency_months_target, min) };
  }

  const HORIZON_YEARS = { lt1: 0.5, y1_3: 2, y3_5: 4, gt5: 7 };

  /** เกณฑ์ 6 ข้อ · state: pass | near | fail | todo */
  function criteria(p) {
    const m = metrics(p);
    const list = [];

    // 1) กระแสเงินสด
    let s1 = 'fail';
    if (m.leftover > 0 && m.saving_rate >= C.min_saving_rate && p.overspend !== 'often') s1 = 'pass';
    else if (m.leftover > 0 && m.saving_rate >= C.min_saving_rate * 0.6) s1 = 'near';
    list.push({
      id: 'cashflow', name: 'กระแสเงินสด',
      rule: `ออมได้อย่างน้อย ${pct(C.min_saving_rate)} ของรายได้`,
      value: `ออมได้ ${pct(m.saving_rate)}`, state: s1,
    });

    // 2) ภาระหนี้
    // ผ่าน = DTI ไม่เกินเกณฑ์ (เท่ากับเกณฑ์พอดีถือว่าผ่าน ตามที่ทีมตัดสิน "ไม่เกิน 40%") · ใกล้เพดาน 5 จุด = ผ่านแต่เตือน
    // รายได้ 0 แต่มีหนี้ผ่อน → คำนวณ DTI ไม่ได้ ถือว่าไม่ผ่าน
    let s2 = 'pass';
    if (p.arrears || p.unpaidCard) s2 = 'fail';
    else if (m.noIncome && m.debt > 0) s2 = 'fail';
    else if (m.dti > C.max_dti) s2 = 'fail';
    const nearCap = s2 === 'pass' && m.debt > 0 && m.dti > C.max_dti - 0.05;
    list.push({
      id: 'debt', name: 'ภาระหนี้ (DTI)',
      rule: `ไม่เกิน ${pct(C.max_dti)} และไม่มีหนี้ค้างชำระ`,
      value: m.noIncome && m.debt > 0 ? `ผ่อน ${baht(m.debt)}/เดือน แต่ยังไม่มีรายได้ (คำนวณ DTI ไม่ได้)`
        : `DTI ${pct(m.dti)}${nearCap ? ' · ใกล้เพดาน' : ''}${p.arrears ? ' · มีค้างชำระ' : ''}${p.unpaidCard ? ' · บัตรจ่ายไม่เต็ม' : ''}`,
      state: s2,
    });

    // 3) เงินสำรอง
    // ผ่าน = ถึงขั้นต่ำ (3 เดือน หรือ 6 เดือนถ้ารายได้ไม่แน่นอน) · เป้าหมายระยะยาว = emergency_target_months
    // ค่าใช้จ่าย 0 → คิดเป็นเดือนไม่ได้ → ไม่ผ่าน (ให้กรอกค่าใช้จ่ายจำเป็นก่อน)
    let s3 = 'fail';
    if (m.noExpenses) s3 = 'fail';
    else if (m.emergency_months >= m.emergency_min_months) s3 = 'pass';
    else if (m.emergency_months >= m.emergency_min_months * C.emergency_near_ratio) s3 = 'near';
    list.push({
      id: 'emergency', name: 'เงินสำรองฉุกเฉิน',
      rule: `ขั้นต่ำ ${m.emergency_min_months} เดือน${m.irregular ? ' (รายได้ไม่แน่นอน)' : ''} · เป้าหมาย ${m.emergency_target_months} เดือนของค่าใช้จ่าย`,
      value: m.noExpenses ? 'ยังไม่ได้กรอกค่าใช้จ่ายจำเป็น (คิดเป็นเดือนไม่ได้)' : `มี ${m.emergency_months.toFixed(2).replace(/0$/, '')} เดือน`, state: s3,
    });

    // 4) ความรู้
    let s4 = 'todo';
    if (p.quizCorrect != null) {
      s4 = p.quizCorrect >= C.quiz_pass ? 'pass' : p.quizCorrect >= C.quiz_pass - 1 ? 'near' : 'fail';
    }
    list.push({
      id: 'knowledge', name: 'ความรู้การลงทุน',
      rule: `ควิซในหน้าบทเรียน ถูก ${C.quiz_pass}/${C.quiz_total} ข้อขึ้นไป`,
      value: p.quizCorrect == null ? 'ยังไม่ได้ทำควิซในบทเรียน' : `ถูก ${p.quizCorrect}/${C.quiz_total}`, state: s4,
    });

    // 5) เป้าหมาย
    let s5 = 'todo';
    if (p.horizon) s5 = (HORIZON_YEARS[p.horizon] || 0) >= C.min_horizon_years ? 'pass' : 'fail';
    list.push({
      id: 'goal', name: 'เป้าหมายระยะกลาง-ยาว',
      rule: `ไม่ต้องใช้เงินภายใน ${C.min_horizon_years} ปี`,
      value: p.horizon ? HORIZON_LABEL[p.horizon] : 'ยังไม่ได้ตั้งเป้าหมาย', state: s5,
    });

    // 6) Suitability
    list.push({
      id: 'suitability', name: 'ความเหมาะสม (Suitability)',
      rule: 'ทำแบบประเมินมาตรฐาน ก.ล.ต.',
      value: p.suitabilityDone ? `รับความเสี่ยงได้ระดับ ${p.riskLevel}` : 'ทำเมื่อถึง Investing Ready',
      state: p.suitabilityDone ? 'pass' : 'todo',
    });
    return list;
  }

  const HORIZON_LABEL = { lt1: 'ภายใน 1 ปี', y1_3: '1–3 ปี', y3_5: '3–5 ปี', gt5: 'มากกว่า 5 ปี' };

  /** คะแนน 0–100 แยกองค์ประกอบ (ให้ AI นำไปอธิบายได้) */
  function score(p) {
    const m = metrics(p);
    const W = C.weights;
    const parts = {};
    parts.cashflow = m.leftover <= 0 ? 0 : clamp(m.saving_rate / C.min_saving_rate, 0, 1) * W.cashflow;
    parts.debt = (p.arrears || p.unpaidCard) ? 0
      : m.dti <= C.max_dti ? W.debt
      : clamp(1 - (m.dti - C.max_dti) / 0.3, 0, 1) * W.debt;
    parts.emergency = clamp(m.emergency_months / C.emergency_months_target, 0, 1) * W.emergency;
    parts.knowledge = p.quizCorrect == null ? 0 : (p.quizCorrect / C.quiz_total) * W.knowledge;
    const hz = { lt1: 0, y1_3: 0.5, y3_5: 0.8, gt5: 1 };
    parts.goal = (hz[p.horizon] || 0) * W.goal;
    // วินัย: จากคำตอบ "ถ้าพอร์ตลด 20%" (แบบประเมินใหม่) · ข้อมูลเก่าใช้คำตอบเรื่องใช้เงินเกินรายได้
    const disc = { never: 1, some: 0.5, often: 0 };
    const dd = C.discipline_by_drawdown[p.drawdown];
    parts.discipline = (dd ?? disc[p.overspend] ?? 0.5) * W.discipline;
    const total = Math.floor(Object.values(parts).reduce((a, b) => a + b, 0));
    return { total: clamp(total, 0, 100), parts };
  }

  /** สถานะ: Preparing | Building | Ready (มี gate บังคับ) */
  function status(p) {
    const m = metrics(p);
    const sc = score(p).total;
    const crit = criteria(p);
    const byId = Object.fromEntries(crit.map((c) => [c.id, c.state]));
    const reasons = [];

    if (m.noIncome) reasons.push('ยังไม่มีรายได้ต่อเดือน (รายได้ = 0) จึงยังไม่ควรเริ่มลงทุน · เริ่มจากวางแผนรายรับรายจ่ายก่อน');
    if (m.noIncome && m.debt > 0) reasons.push(`มีหนี้ผ่อน ${baht(m.debt)}/เดือน แต่ยังไม่มีรายได้`);
    if (p.arrears) reasons.push('มีหนี้ค้างชำระเกิน 30 วัน');
    if (p.unpaidCard) reasons.push('มีหนี้บัตรเครดิต/สินเชื่อที่จ่ายไม่เต็มจำนวน');
    if (m.dti > C.max_dti) reasons.push(`DTI ${pct(m.dti)} เกินเกณฑ์ ${pct(C.max_dti)}`);
    if (m.leftover <= 0 && !m.noIncome) reasons.push('รายจ่ายรวมผ่อนหนี้ มากกว่าหรือเท่ากับรายรับ');
    if (reasons.length || sc < C.status_bands.building_min) {
      if (!reasons.length) reasons.push(`คะแนนรวม ${sc} ต่ำกว่า ${C.status_bands.building_min}`);
      return { key: 'preparing', label: 'Preparing', th: 'เตรียมพื้นฐาน', reasons, score: sc };
    }
    const core = ['cashflow', 'debt', 'emergency', 'knowledge', 'goal'];
    const missing = core.filter((id) => byId[id] !== 'pass');
    const gateOk = m.emergency_months >= m.emergency_min_months;
    if (!missing.length && gateOk && sc >= C.status_bands.ready_min) {
      return { key: 'ready', label: 'Investing Ready', th: 'พร้อมลงทุน', reasons: ['ผ่านเกณฑ์ข้อ 1–5 ครบ'], score: sc };
    }
    return {
      key: 'building', label: 'Building', th: 'กำลังสร้างความพร้อม', score: sc,
      reasons: missing.map((id) => crit.find((c) => c.id === id).name + ' ยังไม่ผ่าน'),
    };
  }

  const roundUp = (v, step) => Math.ceil(v / step) * step;

  /** Adaptive: สร้างแผน 3 ขั้นตามจุดที่ยังไม่ผ่าน (เรียงตามความสำคัญ) */
  function plan(p) {
    const m = metrics(p);
    const steps = [];
    const proposedSaving = Math.max(roundUp(m.income * C.min_saving_rate, 500), Math.max(m.leftover, 0) + 1000);

    if (p.arrears || p.unpaidCard) {
      steps.push({
        key: 'debt-urgent', title: 'ปิดหนี้ที่กดดันก่อน',
        detail: 'จ่ายบัตรเครดิต/สินเชื่อดอกเบี้ยสูงให้เต็มจำนวน และหยุดค้างชำระ',
        why: 'ดอกเบี้ยบัตรเครดิตสูงถึงประมาณ 16% ต่อปี มากกว่าผลตอบแทนเฉลี่ยของการลงทุนส่วนใหญ่ การปิดหนี้จึงช่วยลดดอกเบี้ยที่ต้องจ่ายได้ทันที',
      });
    }
    if (m.leftover <= 0) {
      steps.push({
        key: 'budget', title: 'จัดงบให้มีเงินเหลือทุกเดือน',
        detail: `${m.leftover < 0 ? `ตอนนี้ขาดดุล ${baht(-m.leftover)}/เดือน` : 'ตอนนี้รายรับพอดีกับรายจ่าย ไม่มีเงินเหลือเก็บ'} ลองลดรายจ่ายไม่จำเป็นอย่างน้อย ${baht(roundUp(Math.max(0, -m.leftover) + 500, 500))}`,
        why: 'ถ้ารายจ่ายมากกว่ารายรับ ทุกแผนการออมและลงทุนจะสะดุด ต้องแก้กระแสเงินสดเป็นอันดับแรก',
      });
    }
    if (m.dti > C.max_dti && !(p.arrears || p.unpaidCard)) {
      const target = m.income * C.max_dti;
      steps.push({
        key: 'debt', title: 'ลดภาระหนี้ให้ต่ำกว่าเกณฑ์',
        detail: `ผ่อนอยู่ ${baht(m.debt)} ควรลดลงเหลือไม่เกิน ${baht(target)}/เดือน (รีไฟแนนซ์ หรือโปะก้อนที่ดอกเบี้ยสูงสุดก่อน)`,
        why: `DTI ${pct(m.dti)} หมายถึงรายได้เกือบ ${Math.round(m.dti * 10)} ใน 10 ส่วนถูกกันไว้ผ่อนหนี้ เหลือรองรับเหตุฉุกเฉินน้อย`,
      });
    }
    if (m.noExpenses) {
      steps.push({
        key: 'expenses', title: 'กรอกค่าใช้จ่ายจำเป็นต่อเดือน',
        detail: 'ยังไม่มีตัวเลขค่าใช้จ่าย จึงคิดไม่ได้ว่าเงินสำรองพอกี่เดือน (แก้ได้ที่หน้าสุขภาพการเงิน)',
        why: 'เงินสำรองฉุกเฉินวัดเป็น "จำนวนเดือนของค่าใช้จ่าย" ต้องรู้ค่าใช้จ่ายก่อน',
      });
    } else if (m.emergency_months < C.emergency_months_target && m.leftover > 0) {
      const months = Math.ceil(m.emergency_gap / proposedSaving);
      steps.push({
        key: 'emergency', title: 'สร้างเงินสำรองให้ครบ',
        detail: `ออม ${baht(Math.max(m.leftover, 0))} → ${baht(proposedSaving)}/เดือน ครบ ${baht(m.emergency_target)} ในประมาณ ${months} เดือน`,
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
          key: 'suitability', title: 'ทำแบบประเมิน Suitability',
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
          key: 'simulate', title: 'ลองใช้ Wealth Simulator',
          detail: 'ดูว่าออมเพิ่มเดือนละ 500 บาท ใน 10 ปีจะต่างกันเท่าไร',
          why: 'ช่วยลด Present Bias ทำให้เห็นผลระยะยาวของการตัดสินใจวันนี้',
        });
      }
    }
    return { steps: steps.slice(0, 3), proposedSaving };
  }

  /**
   * แผน 3 ข้อตามสถานะ (หน้าผลประเมิน + หน้าหลัก) · เป็น "การกระทำ" ไม่ใช่ตัวผลิตภัณฑ์ · ตัวเลขจากข้อมูลผู้ใช้
   * Preparing: วางแผนรายรับรายจ่าย / ลดหนี้ดอกเบี้ยสูง / สร้างเงินสำรอง
   * Building: เรียนรู้การลงทุน / ทดลองจำลองพอร์ต / ศึกษาความเสี่ยง
   * Investing Ready: เตรียมข้อมูลเข้าสู่การประเมิน Suitability และเปิดบัญชีกับ Trinity
   */
  /** เงินสำรองขั้นต่ำเป็นบาท + ส่วนที่ขาด (ใช้ร่วมกันใน statusPlan และบทเรียน L6) */
  function reserveMin(m) {
    const minAmt = m.emergency_min_months * m.expenses;
    return { minAmt, gapMin: Math.max(0, minAmt - m.liquid) };
  }

  function statusPlan(p, opts) {
    const m = metrics(p), st = status(p);
    const { minAmt, gapMin } = reserveMin(m);
    if (st.key === 'preparing') {
      const saveGoal = roundUp(m.income * C.min_saving_rate, 100);
      const budget = m.income <= 0
        ? `ยังไม่มีรายได้ต่อเดือน · จดรายจ่ายจำเป็น ${baht(m.expenses)}/เดือน และวางแผนหารายได้ก่อนเริ่มออมหรือลงทุน`
        : m.leftover < 0
          ? `รายจ่ายรวมผ่อนหนี้เกินรายได้ ${baht(-m.leftover)}/เดือน · ลดรายจ่ายไม่จำเป็นลงอย่างน้อย ${baht(roundUp(-m.leftover + 500, 500))}/เดือน`
          : m.leftover === 0
            ? `รายได้ ${baht(m.income)} ใช้หมดพอดีทุกเดือน · ตั้งงบให้เหลือออมอย่างน้อย ${baht(saveGoal)}/เดือน (${pct(C.min_saving_rate)} ของรายได้)`
            : `รายได้ ${baht(m.income)} ใช้จ่าย ${baht(m.expenses)} ผ่อนหนี้ ${baht(m.debt)} เหลือ ${baht(m.leftover)}/เดือน · ตั้งเป้าออมอย่างน้อย ${baht(saveGoal)}/เดือน (${pct(C.min_saving_rate)})`;
      const maxDebt = m.income * C.max_dti;
      const debt = (p.arrears || p.unpaidCard)
        ? `ปิดยอดค้างชำระ/บัตรที่จ่ายไม่เต็มจำนวนก่อน แล้วโปะหนี้ก้อนที่ดอกเบี้ยสูงสุด (ผ่อนรวมอยู่ ${baht(m.debt)}/เดือน)`
        : m.debt > 0 && m.dti > C.max_dti
          ? `ลดยอดผ่อนต่อเดือนลงอีก ${baht(roundUp(m.debt - maxDebt, 100))} (จาก ${baht(m.debt)} เหลือไม่เกิน ${baht(maxDebt)}) ให้ DTI ไม่เกิน ${pct(C.max_dti)}`
          : m.debt > 0
            ? `ผ่อนอยู่ ${baht(m.debt)}/เดือน (DTI ${pct(m.dti)}) · โปะก้อนที่ดอกเบี้ยสูงสุดก่อน และไม่ก่อหนี้ใหม่`
            : 'ไม่มีหนี้ผ่อน · รักษาไว้ และหลีกเลี่ยงหนี้ดอกเบี้ยสูง เช่น บัตรเครดิตที่จ่ายไม่เต็มจำนวน';
      const emergency = m.noExpenses
        ? `กรอกค่าใช้จ่ายจำเป็นต่อเดือนก่อน แล้วสร้างเงินสำรองอย่างน้อย ${m.emergency_min_months} เดือนของค่าใช้จ่าย (ตอนนี้มี ${baht(m.liquid)})`
        : gapMin > 0
        ? `เพิ่มเงินสำรองอีก ${baht(gapMin)} ให้ถึงขั้นต่ำ ${m.emergency_min_months} เดือน (${baht(minAmt)})${m.irregular ? ' เพราะรายได้ไม่แน่นอน' : ''}`
        : m.emergency_gap > 0
          ? `ถึงขั้นต่ำ ${m.emergency_min_months} เดือนแล้ว · เพิ่มอีก ${baht(m.emergency_gap)} ให้ถึงเป้าหมาย ${m.emergency_target_months} เดือน`
          : `มีเงินสำรอง ${m.emergency_months.toFixed(1)} เดือนแล้ว · แยกบัญชีไว้ ไม่นำไปลงทุน`;
      return [
        { key: 'budget', title: 'วางแผนรายรับรายจ่าย', detail: budget, go: 'health' },
        { key: 'debt', title: 'ลดหนี้ดอกเบี้ยสูง', detail: debt, go: 'health' },
        { key: 'emergency', title: 'สร้างเงินสำรอง', detail: emergency, go: 'health' },
      ];
    }
    if (st.key === 'building') {
      const monthly = Math.max(0, m.leftover);
      const sim = simulate({ monthly, annualReturn: C.sim.annual_return, years: C.sim.years });
      const s = stressTest(p, opts), j = s.jobLoss, c = s.crash;
      return [
        { key: 'learn', title: 'เรียนรู้การลงทุน', go: 'learn',
          detail: `อ่านบทเรียน 1 นาทีและทำควิซให้ได้ ${C.quiz_pass}/${C.quiz_total} ข้อ (${p.quizCorrect == null ? 'ยังไม่ได้ทำ' : `ล่าสุดถูก ${p.quizCorrect}/${C.quiz_total}`})` },
        { key: 'simulate', title: 'ทดลองจำลองพอร์ต', go: 'sim',
          detail: `จำลองออมเดือนละ ${baht(monthly)} (เงินเหลือของคุณ) ${C.sim.years} ปี ที่ผลตอบแทนสมมติ ${pct(C.sim.annual_return)}/ปี ≈ ${baht(sim.end)} ใน Wealth Simulator (ตัวเลขสมมติ ผลจริงอาจต่างไป)` },
        { key: 'risk', title: 'ศึกษาความเสี่ยง', go: 'sim',
          detail: `ทดสอบแรงสั่นสะเทือน: ถ้าตกงาน ${j.months} เดือน เงินสำรองของคุณ${j.enough ? 'พอ' : `ขาดอีก ${baht(j.shortfall)}`} · ถ้าตลาดตก ${pct(c.dropPct)} เงินลงทุน ${baht(c.invested)} จะเหลือ ${baht(c.after)}` },
      ];
    }
    return [
      { key: 'suitability-prep', title: 'เตรียมข้อมูลเข้าสู่การประเมิน Suitability', go: 'ready',
        detail: `เตรียมข้อมูลรายได้ ${baht(m.income)}/เดือน ภาระหนี้ ${baht(m.debt)}/เดือน และระยะเวลาที่ไม่ต้องใช้เงิน (${p.horizon ? HORIZON_LABEL[p.horizon] : 'ยังไม่ได้ระบุ'}) สำหรับแบบประเมินความเหมาะสมตามมาตรฐาน ก.ล.ต.` },
      { key: 'trinity-prep', title: 'เปิดบัญชีกับ Trinity (ตามความสมัครใจ)', go: 'ready',
        detail: 'เตรียมบัตรประชาชนและแอปธนาคารสำหรับ e-KYC/NDID · Trinity จะประเมินความเหมาะสม (Suitability) และทำ e-KYC ก่อนเปิดบัญชีจริง' },
      { key: 'keep', title: 'รักษาความพร้อมไว้', go: 'health',
        detail: `รักษาเงินสำรอง ${m.emergency_months.toFixed(1)} เดือน (ขั้นต่ำ ${m.emergency_min_months}) และ DTI ${pct(m.dti)} (ไม่เกิน ${pct(C.max_dti)}) · ประเมินใหม่ทุก ${C.reassess_months} เดือน` },
    ];
  }

  /**
   * ส่งต่อ Trinity ได้หรือไม่ (hard rule ในโค้ด):
   * ได้เฉพาะสถานะ Investing Ready · โหมดปกป้อง (Preparing: หนี้สูง/ค้างชำระ/ขาดดุล) ส่งไม่ได้
   * การกด "รับทราบความเสี่ยง" เพื่อข้ามขั้นพีระมิด (skipAck) ไม่มีผลกับการตัดสินนี้
   */
  function trinityEligibility(p) {
    const st = status(p);
    return { ok: st.key === 'ready', protect: st.key === 'preparing', status: st, reasons: st.key === 'ready' ? [] : st.reasons };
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
   * "ทำไมได้สถานะนี้": ผ่าน/ไม่ผ่านแต่ละเกณฑ์ (ตัวเลขผู้ใช้ vs เกณฑ์) + ระยะทางถึงขั้นถัดไปเป็นบาท
   * ทุกตัวเลขคำนวณที่นี่ (deterministic) · จำนวนบาทเป็นจำนวนเต็มที่น้อยที่สุดที่ทำให้ผ่าน (ปัดขึ้น)
   */
  function explainStatus(p) {
    const m = metrics(p), st = status(p), crit = criteria(p), sc = st.score;
    const rows = crit.filter((c) => c.id !== 'suitability').map((c) => ({ id: c.id, name: c.name, rule: c.rule, value: c.value, state: c.state, pass: c.state === 'pass' }));
    rows.push({ id: 'score', name: 'คะแนนรวม', rule: st.key === 'preparing' ? `อย่างน้อย ${C.status_bands.building_min} (Building)` : `อย่างน้อย ${C.status_bands.ready_min} (Investing Ready)`,
      value: `${sc}/100`, state: sc >= (st.key === 'preparing' ? C.status_bands.building_min : C.status_bands.ready_min) ? 'pass' : 'fail' });
    rows[rows.length - 1].pass = rows[rows.length - 1].state === 'pass';
    if (st.key === 'ready') return { status: st, next: null, nextLabel: null, rows, actions: [] };

    const actions = [];
    const scoreLever = (target) => {
      if (sc >= target) return;
      const addLiquid = m.noExpenses ? null : searchMin(m.emergency_target_months * m.expenses, (v) => score({ ...p, liquid: m.liquid + v }).total >= target);
      const cutDebt = m.debt > 0 ? searchMin(m.debt, (v) => score({ ...p, debt: m.debt - v }).total >= target) : null;
      const opts = [];
      if (addLiquid) opts.push(`เพิ่มเงินสำรองอีก ${baht(addLiquid)}`);
      if (cutDebt) opts.push(`ลดยอดผ่อนต่อเดือนลง ${baht(cutDebt)}`);
      actions.push({ key: 'score', text: `คะแนน ${sc} ต้องถึง ${target} (ขาด ${target - sc} คะแนน)${opts.length ? ': ' + opts.join(' หรือ ') : ': เพิ่มคะแนนจากเกณฑ์ข้ออื่น เช่น ควิซ เป้าหมาย และวินัยการลงทุน'}`, addLiquid, cutDebt });
    };
    if (st.key === 'preparing') {
      if (m.noIncome) actions.push({ key: 'income', text: 'มีรายได้ต่อเดือนก่อน (ตอนนี้รายได้ = 0)' });
      if (p.arrears) actions.push({ key: 'arrears', text: 'ปิดหนี้ที่ค้างชำระเกิน 30 วันให้หมด' });
      if (p.unpaidCard) actions.push({ key: 'card', text: 'จ่ายบัตรเครดิต/สินเชื่อให้เต็มจำนวนทุกเดือน' });
      if (!m.noIncome && m.dti > C.max_dti) {
        const cut = Math.ceil(m.debt - m.income * C.max_dti);
        actions.push({ key: 'dti', text: `ลดยอดผ่อนต่อเดือนลง ${baht(cut)} (จาก ${baht(m.debt)} เหลือ ${baht(m.debt - cut)}) ให้ DTI ไม่เกิน ${pct(C.max_dti)}`, cut });
      }
      if (!m.noIncome && m.leftover <= 0) {
        const need = Math.floor(-m.leftover) + 1;
        const goal = Math.ceil(m.income * C.min_saving_rate);
        const now = m.leftover < 0 ? `ตอนนี้ใช้เกินรายได้ ${baht(-m.leftover)}/เดือน · ลดรายจ่ายหรือยอดผ่อนลงอย่างน้อย ${baht(need)}/เดือน ให้มีเงินเหลือ`
          : 'ตอนนี้รายจ่ายรวมยอดผ่อนเท่ากับรายได้พอดี (เงินเหลือ 0 บาท) · ลดรายจ่ายหรือยอดผ่อนลงให้มีเงินเหลือทุกเดือน';
        actions.push({ key: 'leftover', text: `${now} (เป้าหมายออม ${baht(goal)}/เดือน = ${pct(C.min_saving_rate)} ของรายได้)`, need });
      }
      scoreLever(C.status_bands.building_min);
      return { status: st, next: 'building', nextLabel: 'Building', rows, actions };
    }
    // Building → Investing Ready: เกณฑ์ 1–5 ต้องผ่าน + เงินสำรองถึงขั้นต่ำ + คะแนนถึงเกณฑ์
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    if (!byId.cashflow.pass) {
      if (p.overspend === 'often') actions.push({ key: 'overspend', text: 'เลิกใช้เงินเกินรายได้ (ตอนนี้ตอบว่า "บ่อย")' });
      const need = Math.ceil(m.income * C.min_saving_rate - m.leftover);
      if (need > 0) actions.push({ key: 'saving', text: `เพิ่มเงินเหลือออมอีก ${baht(need)}/เดือน (ลดรายจ่ายหรือยอดผ่อน) ให้ออมได้ ${pct(C.min_saving_rate)} ของรายได้`, need });
    }
    if (!byId.emergency.pass) {
      if (m.noExpenses) actions.push({ key: 'expenses', text: 'กรอกค่าใช้จ่ายจำเป็นต่อเดือน เพื่อคำนวณว่าเงินสำรองพอกี่เดือน' });
      else {
        const need = Math.ceil(m.emergency_min_months * m.expenses - m.liquid);
        actions.push({ key: 'emergency', text: `เพิ่มเงินสำรองอีก ${baht(need)} ให้ถึงขั้นต่ำ ${m.emergency_min_months} เดือน${m.irregular ? ' (รายได้ไม่แน่นอน)' : ''}`, need });
      }
    }
    if (!byId.knowledge.pass) actions.push({ key: 'knowledge', text: `ทำควิซในหน้าบทเรียนให้ถูกอย่างน้อย ${C.quiz_pass}/${C.quiz_total} ข้อ` });
    if (!byId.goal.pass) actions.push({ key: 'goal', text: `ตั้งเป้าหมายที่ไม่ต้องใช้เงินภายใน ${C.min_horizon_years} ปี` });
    scoreLever(C.status_bands.ready_min);
    return { status: st, next: 'ready', nextLabel: 'Investing Ready', rows, actions };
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
      learn: 'ทำควิซ 5 ข้อในหน้าบทเรียน',
      'short-goal': 'แยกบัญชีเงินเป้าหมายระยะสั้นออกจากเงินใช้จ่าย',
      suitability: 'ทำแบบประเมิน Suitability',
      discover: 'เปรียบเทียบกองทุน 2 กองในเมนูลงทุน → กองทุนรวม',
      dca: 'กำหนดวันและจำนวนเงินลงทุนประจำเดือน',
      simulate: 'ลองปรับการออมใน Wealth Simulator',
    };
    return pl.map((s) => ({ id: s.key, text: map[s.key] || s.title }));
  }

  /** ตัวแปลงชั่วคราว: คำตอบแบบประเมินชุดใหม่ 12 ข้อ (data.js → assessV2) → ข้อมูลรูปแบบเดิมที่ระบบวัดระดับใช้
   * ค่าตัวแทนทั้งหมดอยู่ใน config.assess_v2 · ไม่เปลี่ยนสูตร/เกณฑ์/คะแนน (status, criteria, Risk Lock, โหมดปกป้อง ใช้ค่าที่คืนไปตามเดิม)
   * ข้อ 6, 7, 8, 12 ไม่ได้ใช้คำนวณ (เก็บเป็นคำตอบดิบใน p.assessV2 รอเกณฑ์ใหม่จากทีม)
   * a = { income, expenses, debt, debtStatus, emergency, horizon, plans: [...], risk } (ค่าตัวเลือก) · ข้อที่ไม่ได้ตอบ → ไม่คืนค่านั้น */
  function mapAssessmentV2ToProfile(a) {
    const V = C.assess_v2, out = {}, has = (k) => a && a[k] != null && a[k] !== '';
    if (!a) return out;
    if (has('income') && V.income[a.income] != null) out.income = V.income[a.income];
    if (has('expenses') && V.expenses[a.expenses] != null) out.expenses = V.expenses[a.expenses];
    if (has('debt') && V.debt[a.debt] != null) out.debt = V.debt[a.debt];
    if (has('debtStatus') && V.debt_status[a.debtStatus]) Object.assign(out, V.debt_status[a.debtStatus]);
    // ข้อ 5: เงินสำรอง (บาท) = จำนวนเดือนตัวแทน × รายจ่ายจากข้อ 2 (ถ้าไม่ได้ตอบข้อ 2 → ไม่คำนวณ)
    if (has('emergency') && V.emergency_months[a.emergency] != null && out.expenses != null) out.liquid = Math.round(V.emergency_months[a.emergency] * out.expenses);
    if (has('horizon') && V.horizon[a.horizon]) out.horizon = V.horizon[a.horizon];
    // ข้อ 9 → เป้าหมาย: ตัวเลือกแรกที่เลือกตามลำดับในรายการ
    if (Array.isArray(a.plans) && a.plans.length) {
      const order = ((window.CF_DATA || {}).assessV2 || []).find((q) => q.key === 'plans');
      const first = order ? order.options.map((o) => o[0]).find((v) => a.plans.includes(v)) : a.plans[0];
      out.goal = V.goal[first] || V.goal_default;
    }
    if (has('risk') && V.drawdown[a.risk]) out.drawdown = V.drawdown[a.risk];
    // ไม่มีในชุดใหม่ → ค่าเริ่มต้นแบบเดิมชั่วคราว
    out.incomeType = V.default_income_type;
    out.experience = V.default_experience;
    return out;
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

  /** Suitability & Risk Lock: hard rule (ฝั่ง backend ต้องบังคับซ้ำ) */
  function isProductAllowed(product, p) {
    const lvl = p.riskLevel || C.default_risk_level;
    return product.risk <= lvl;
  }

  /** ควิซในหน้าบทเรียน: นับข้อที่ตอบถูก (ตอบไม่ครบ → null) */
  function quizScore(answers, quiz) {
    if (!answers || quiz.some((q) => answers[q.key] == null)) return null;
    return quiz.filter((q) => answers[q.key] === q.answer).length;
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
  /** ถ้าผลิตภัณฑ์อยู่สูงกว่าขั้นที่แนะนำ → คำเตือนตามตัวเลขของผู้ใช้ (null = ไม่ได้ข้ามขั้น) */
  function skipWarning(product, p) {
    const rec = recommendedTier(p), tier = tierOf(product);
    if (tierIndex(tier.key) <= tierIndex(rec.key)) return null;
    const m = metrics(p), st = status(p), years = HORIZON_YEARS[p.horizon] || 0;
    const reasons = [];
    if (st.key !== 'ready') reasons.push(`สถานะตอนนี้คือ ${st.label} (คะแนน ${st.score}/${C.status_bands.ready_min} ที่ต้องการ)`);
    if (m.emergency_months < m.emergency_target_months) reasons.push(`เงินสำรองมี ${m.emergency_months.toFixed(1)} เดือน ยังไม่ถึงเป้าหมาย ${m.emergency_target_months} เดือน (ขาดอีก ${baht(m.emergency_gap)})`);
    if (m.dti > C.max_dti) reasons.push(`DTI ${pct(m.dti)} เกินเกณฑ์ ${pct(C.max_dti)}`);
    if (p.arrears || p.unpaidCard) reasons.push('ยังมีหนี้ค้างชำระหรือหนี้บัตรที่จ่ายไม่เต็มจำนวน');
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
      emergencyMonths: m.emergency_months, emergencyMin: m.emergency_min_months, emergencyOk: !m.noExpenses && m.emergency_months >= m.emergency_min_months,
      exampleAmount: !c.userGiven,
    };
  }

  /**
   * โปรไฟล์ความพร้อม (ใบจบการศึกษา + ข้อมูลที่ส่งให้ Trinity เมื่อผู้ใช้ยินยอม)
   * ใช้ข้อมูลเท่าที่จำเป็น (PDPA): ส่งเป็น "อัตราส่วน/สถานะ" ไม่ส่งจำนวนเงินบาทของรายได้ ค่าใช้จ่าย หนี้ เงินออม
   * lessonsPassed: รายชื่อบทเรียนที่ตอบควิซท้ายบทถูก (คำนวณจากคำตอบใน app)
   */
  function readinessProfile(p, lessonsPassed) {
    const m = metrics(p), st = status(p), tier = recommendedTier(p);
    const fields = [
      { key: 'status', label: 'สถานะความพร้อม', value: `${st.label} · คะแนน ${st.score}/100` },
      { key: 'saving_rate', label: 'อัตราการออม', value: pct(m.saving_rate) },
      { key: 'dti', label: 'ภาระหนี้ต่อรายได้ (DTI)', value: pct(m.dti) },
      { key: 'emergency', label: 'เงินสำรองฉุกเฉิน', value: `${m.emergency_months.toFixed(1)} เดือนของค่าใช้จ่าย` },
      { key: 'quiz', label: 'ควิซความรู้', value: p.quizCorrect == null ? 'ยังไม่ได้ทำ' : `ถูก ${p.quizCorrect}/${C.quiz_total}` },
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
      // บทระดับฐาน L6 (เงินสำรอง) และ L7 (หนี้) · ใช้ค่าจาก metrics + reserveMin เดิม
      income: m.income, expenses: m.expenses, debt: m.debt, noIncome: m.noIncome, noExpenses: m.noExpenses,
      emergencyMonths: m.emergency_months, emergencyMin: m.emergency_min_months, emergencyTarget: m.emergency_target_months,
      irregular: m.irregular, reserveMinAmt: reserve.minAmt, reserveGap: reserve.gapMin,
      dti: m.dti, maxDti: C.max_dti, maxDebt: m.income * C.max_dti, debtOver: Math.max(0, m.debt - m.income * C.max_dti),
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

  function pct(x) { return (Math.round(x * 1000) / 10).toString().replace(/\.0$/, '') + '%'; }
  function baht(x) { return (Math.round(x) || 0).toLocaleString('en-US') + ' บาท'; }

  window.CF_ENGINE = { mapAssessmentV2ToProfile, metrics, panicCompare, explainStatus, statusPlan, trinityEligibility, stressTest, lessonNumbers, lessonLevel, reserveMin, irregularTip, readinessProfile, criteria, score, status, plan, weeklyTasks, simulate, isProductAllowed, emergencyRule, quizScore, tierOf, recommendedTier, skipWarning, HORIZON_YEARS, pct, baht, HORIZON_LABEL, technicalLevels, simulatedChart, movingAverage, trendLine, partsIn, explainCalc };
})();
