/* =========================================================================
 * CashFaroh: ค่า config ของเกณฑ์ทั้งหมด
 * -------------------------------------------------------------------------
 * ตัวเลขทั้งหมดเป็น "ข้อเสนอ" ที่ทีมยังไม่ได้ยืนยัน (docs/ASSESSMENT.md)
 * จึงรวมไว้ที่เดียว แก้ตรงนี้แล้วทั้งแอปเปลี่ยนตาม ห้าม hardcode ที่อื่น
 * ========================================================================= */
// globalThis = window ในเบราว์เซอร์ · เซิร์ฟเวอร์ (api/index.js) import ไฟล์นี้เพื่อใช้ค่าเดียวกัน
globalThis.CF_CONFIG = {
  // ===== เกณฑ์ความพร้อม: 100 คะแนน 6 หมวด + เงื่อนไขจำกัดระดับ (docs/ASSESSMENT.md) =====
  // นิยาม (คำนวณใน engine.js → metrics): รายได้ I · รายจ่ายจำเป็น E · ผ่อนหนี้ D · เงินสำรอง L
  //   อัตราส่วนการออม (Saving Ratio) = (I − E − D) ÷ I · I = 0 → ถือว่าติดลบ
  //   ภาระผ่อนหนี้ต่อรายได้ (DSR) = D ÷ I · มีหนี้แต่ I = 0 → ถือว่าเกิน 50%
  //   สภาพคล่องพื้นฐาน (Basic Liquidity Ratio, เดือน) = L ÷ (E + D) · E + D = 0 → 0 คะแนน + ให้กรอกรายจ่าย
  min_saving_rate: 0.10,            // เงื่อนไขสูงสุด Building: ออมได้ต่ำกว่านี้
  max_dti: 0.40,                    // เงื่อนไขสูงสุด Building: DSR เกินนี้ (ชื่อคีย์เดิม ค่าเป็น DSR)
  emergency_months_target: 6,       // เป้าหมายเงินสำรอง (เดือนของรายจ่าย + ผ่อนหนี้) · ใช้ในแผนออม
  emergency_months_min_gate: 3,     // เงื่อนไขสูงสุด Building: สภาพคล่องพื้นฐานต่ำกว่านี้
  emergency_months_min_irregular: 6, // ขั้นต่ำเมื่อรายได้ไม่แน่นอน
  irregular_income_types: ['irregular', 'freelance', 'business'],
  // รายได้หลายทาง (ติ๊กทั้ง "ประจำ" และ "ไม่แน่นอน" ในแบบประเมินข้อ 1) · ทีมเลือกแล้ว: มีเงินเดือนเป็นฐาน → ใช้เกณฑ์รายได้ประจำ (ขั้นต่ำ 3 เดือน)
  // ถ้าจะให้ใช้ 6 เดือน ให้เพิ่ม 'mixed' ใน irregular_income_types ด้านบน
  mixed_income_type: 'mixed',
  // ประเภทรายได้ที่เห็นทิป "กันเงินเป็น % ของเงินที่ได้รับแต่ละครั้ง" + ช่องพิมพ์อาชีพ (ไม่มีผลกับเกณฑ์)
  irregular_tip_types: ['irregular', 'freelance', 'business', 'mixed'],
  quiz_pass: 4,                     // เงื่อนไขสูงสุด Building: ควิซบทเรียนถูกน้อยกว่านี้ (หรือยังไม่ทำ)
  quiz_total: 5,
  min_horizon_years: 1,             // เงื่อนไขสูงสุด Building: ต้องใช้เงินภายในกี่ปี

  // ตารางคะแนน · band: { max: x } = ≤ x · { lt: x } = < x · ไม่มีทั้งสอง = ที่เหลือทั้งหมด (ตรวจตามลำดับ)
  scoring: {
    categories: [
      { key: 'cashflow', th: 'เงินพอใช้แต่ละเดือน', en: 'กระแสเงินสด · Cash Flow', max: 25 },
      { key: 'debt', th: 'ภาระหนี้', en: 'ผ่อนหนี้ต่อรายได้ · Debt Service', max: 20 },
      { key: 'emergency', th: 'เงินสำรองฉุกเฉิน', en: 'สภาพคล่อง · Liquidity', max: 25 },
      { key: 'knowledge', th: 'ความรู้การลงทุน', en: 'ควิซ · Knowledge', max: 10 },
      { key: 'horizon', th: 'เก็บเงินไว้ได้นานแค่ไหน', en: 'ระยะเวลาลงทุน · Time Horizon', max: 10 },
      { key: 'drawdown', th: 'ถ้าเงินลงทุนลดลง 20% จะทำอย่างไร', en: 'การรับมือตอนขาดทุน · Drawdown Behavior', max: 10 },
    ],
    // ① กระแสเงินสด 25 = อัตราส่วนการออม 15 + ความเพียงพอของรายได้ 10
    saving_ratio: { max: 15, bands: [{ max: 0, pts: 0 }, { max: 0.05, pts: 4 }, { max: 0.10, pts: 8 }, { max: 0.20, pts: 12 }, { pts: 15 }] },
    adequacy: { max: 10, pts: { surplus: 10, tight: 7, some_short: 4, mostly_short: 2, borrow: 0 } }, // ยังไม่ได้ตอบ = 0
    // ② ภาระหนี้ 20 (DSR) · จ่ายบัตร/สินเชื่อไม่เต็ม → × 0.5 · ค้างชำระเกิน 30 วัน → 0
    dsr: { max: 20, bands: [{ max: 0.20, pts: 20 }, { max: 0.30, pts: 16 }, { max: 0.40, pts: 12 }, { max: 0.50, pts: 6 }, { pts: 0 }], unpaid_card_factor: 0.5, arrears_pts: 0 },
    // ③ เงินสำรองฉุกเฉิน 25 (สภาพคล่องพื้นฐาน เป็นเดือน) · รายได้ไม่แน่นอน: ช่วง 3–<6 เดือนได้ 12
    liquidity: {
      max: 25,
      bands: [{ max: 0, pts: 0 }, { lt: 1, pts: 5 }, { lt: 3, pts: 12 }, { lt: 6, pts: 20 }, { pts: 25 }],
      bands_irregular: [{ max: 0, pts: 0 }, { lt: 1, pts: 5 }, { lt: 3, pts: 12 }, { lt: 6, pts: 12 }, { pts: 25 }],
    },
    // ④ ความรู้ 10 = ควิซบทเรียน ถูก x / quiz_total × 10 (ยังไม่ทำ = 0)
    knowledge: { max: 10 },
    // ⑤ ระยะเวลาที่ไม่ต้องใช้เงิน 10
    horizon: { max: 10, pts: { lt1: 0, y1_3: 3, y3_5: 7, gt5: 10 } },
    // ⑥ พฤติกรรมเมื่อพอร์ตลด 20% 10 · วัดความเสี่ยงที่จะขายตอนตลาดตกเพราะตกใจ ไม่ได้บอกว่าถือต่อดีกว่าเสมอ
    drawdown: { max: 10, pts: { sell_all: 0, sell_some: 5, hold: 10, add: 10 } },
  },

  // เงื่อนไขจำกัดระดับ (ตรวจก่อนคะแนน) · field มาจาก engine.js → facts() · ref = ชื่อคีย์ใน config หรือใน metrics
  // th = เหตุผลภาษาง่ายที่แสดงใน "ทำไมได้ระดับนี้" ({t} = ค่าเกณฑ์) · cause = สาเหตุของโหมดปกป้อง (debt → แสดงช่องทางแก้หนี้ · budget → แผนจัดงบ)
  hard_rules: {
    // ระดับฐาน (Preparing) + โหมดปกป้อง ถ้าเข้าข้อใดข้อหนึ่ง
    preparing: [
      { id: 'no_income', field: 'income', op: '<=', value: 0, cause: 'budget', th: 'ยังไม่มีรายได้ต่อเดือน' },
      { id: 'deficit', field: 'saving_ratio', op: '<=', value: 0, cause: 'budget', skip_if: 'no_income', th: 'รายจ่ายรวมผ่อนหนี้เท่ากับหรือเกินรายได้ (ไม่มีเงินเหลือแต่ละเดือน)' },
      { id: 'arrears', field: 'arrears', op: '==', value: true, cause: 'debt', th: 'มีหนี้ค้างชำระเกิน 30 วัน' },
      { id: 'dsr_high', field: 'dsr', op: '>', value: 0.50, fmt: 'pct', cause: 'debt', th: 'ผ่อนหนี้เกิน {t} ของรายได้' },
      { id: 'borrow', field: 'adequacy', op: '==', value: 'borrow', cause: 'debt', th: 'ต้องกู้ยืมหรือใช้บัตรเครดิตเพื่อให้พอใช้จ่าย' },
    ],
    // สูงสุดระดับกลาง (Building): คะแนนถึง ready_min ก็ยังไม่เป็น Investing Ready ถ้าเข้าข้อใดข้อหนึ่ง
    cap_building: [
      { id: 'liquidity_low', field: 'liquidity_months', op: '<', ref: 'emergency_min_months', fmt: 'months', th: 'เงินสำรองยังไม่ถึง {t} ของ (รายจ่าย + ผ่อนหนี้)' },
      { id: 'saving_low', field: 'saving_ratio', op: '<', ref: 'min_saving_rate', fmt: 'pct', th: 'ออมได้ต่ำกว่า {t} ของรายได้' },
      { id: 'dsr_over', field: 'dsr', op: '>', ref: 'max_dti', fmt: 'pct', th: 'ผ่อนหนี้เกิน {t} ของรายได้' },
      { id: 'unpaid_card', field: 'unpaidCard', op: '==', value: true, th: 'จ่ายบัตรเครดิตหรือสินเชื่อไม่เต็มจำนวน' },
      { id: 'quiz', field: 'quiz', op: '<', ref: 'quiz_pass', fmt: 'quiz', th: 'ควิซในหน้าบทเรียนยังไม่ผ่าน {t}' },
      { id: 'horizon_short', field: 'horizon_years', op: '<', ref: 'min_horizon_years', fmt: 'years', th: 'ต้องใช้เงินภายใน {t}' },
      { id: 'mostly_short', field: 'adequacy', op: '==', value: 'mostly_short', th: 'รายได้ส่วนใหญ่ไม่พอใช้จ่าย' },
    ],
  },

  // เริ่มเล็ก โตตามฐาน: พีระมิดการลงทุน (แบ่งตามระดับความเสี่ยงกองทุน 1–8)
  pyramid: {
    tiers: [
      { key: 'base', th: 'ฐาน', max_risk: 3, desc: 'ตลาดเงิน / ตราสารหนี้ภาครัฐ · ผันผวนต่ำ' },
      { key: 'mid', th: 'กลาง', max_risk: 5, desc: 'ตราสารหนี้ทั่วไป / กองทุนผสม' },
      { key: 'top', th: 'ยอด', max_risk: 8, desc: 'กองทุนหุ้น / รายหมวด / ทางเลือก · ผันผวนสูง' },
    ],
    recommended_by_status: { preparing: 'base', building: 'base', ready: 'mid' },
    // ขึ้นยอดได้เมื่อ Ready + ไม่ต้องใช้เงินอย่างน้อยกี่ปี + คำตอบเมื่อพอร์ตลด 20%
    top_min_horizon_years: 5,
    top_drawdown_ok: ['hold', 'add'],
  },

  // ห้องเรียนของฉัน (หน้าลงทุน): ขั้น 1–8 ตามระดับความเสี่ยงกองทุน ก.ล.ต. · เปิดให้อัตโนมัติถึงขั้นที่กำหนดตามระดับ
  // ขั้นที่สูงกว่าผู้ใช้ปลดล็อกเองได้หลังตอบรับคำเตือน (บันทึก Audit Log) · ปลดล็อกเพื่อเรียนรู้เท่านั้น ไม่เปลี่ยน Risk Lock / การส่งต่อ Trinity
  classroom: {
    open_by_status: { preparing: 2, building: 4, ready: 6 },
    open_top: 8, // ระดับยอด + เงื่อนไขขั้นยอดของพีระมิด (top_min_horizon_years + top_drawdown_ok)
  },

  // แหล่งอ้างอิงของเกณฑ์ (หน้าสุขภาพการเงิน · docs/ASSESSMENT.md) · แนวทางทั่วไป ไม่ใช่กฎหมาย
  // publisher = ชื่อผู้เผยแพร่ตามที่หน้าเว็บระบุ · null = ยังเปิดหน้าตรวจไม่ได้ → แสดง [ต้องยืนยัน] (ห้ามเดา)
  scoring_sources: {
    cashflow: [{ text: 'อัตราส่วนการออม เริ่มที่ 10% ของรายได้', url: 'https://www.wealthythai.com/th/updates/wealth-ez/9897', publisher: null }],
    debt: [{ text: 'ภาระผ่อนหนี้ต่อรายได้ โดยทั่วไป 25%–40% ตามเกณฑ์สถาบันการเงิน', url: 'https://www.set.or.th/th/education-research/education/happymoney/glossary/affordability-ratio', publisher: null }],
    emergency: [{ text: 'สภาพคล่องพื้นฐาน 3–6 เท่าของค่าใช้จ่ายทั้งหมดต่อเดือน', url: 'https://www.wealthythai.com/th/updates/wealth-ez/10823', publisher: null }],
    knowledge: [], horizon: [], drawdown: [],
  },
  sources_note: 'แนวทางทั่วไป ไม่ใช่กฎหมาย',
  sources_unverified_text: '[ต้องยืนยัน] ยังเปิดหน้าเพื่อตรวจชื่อผู้เผยแพร่ไม่ได้',

  // ช่วงคะแนน → สถานะ
  status_bands: { building_min: 40, ready_min: 70 },

  // สมมติฐานของ Simulator
  sim: { annual_return: 0.05, years: 10, crash_month: 48 },

  // ความเสี่ยงที่รับได้ (ก่อนทำ Suitability จริง ใช้ค่าสาธิต)
  default_risk_level: 4,

  // ประเมินซ้ำทุกกี่เดือน
  reassess_months: 3,

  // PDPA: เก็บ Audit Log ในเครื่องกี่วัน แล้วลบอัตโนมัติ (ตรงกับตาราง PDPA และ docs/ROUND2_PLAN.md)
  audit_retention_days: 90,

  // ข้อความในกล่องคำเตือนความเสี่ยง (แสดง 1 กล่องใต้ทุกคำตอบของ AI ฟาโรห์ที่พูดถึงการลงทุน)
  // (โค้ดต่อท้ายอัตโนมัติ ไม่ได้ให้ AI เขียนเอง) และบนการ์ดกองทุนทุกใบ
  risk_warning_text: 'การลงทุนมีความเสี่ยง ผู้ลงทุนควรทำความเข้าใจลักษณะสินค้า เงื่อนไขผลตอบแทน และความเสี่ยงก่อนตัดสินใจลงทุน',

  // จุดยืนหลัก (หน้าแรก · คำโปรยใต้คำทักทาย · 2 บรรทัด) · docs/SELLING_POINTS.md
  home_tagline: ['แอปอื่นถามว่าคุณอยากซื้ออะไร', 'CashFaroh ถามว่าคุณพร้อมหรือยัง'],

  // ความหมายของสถานะ Investing Ready (แสดงทุกหน้าที่แสดงสถานะ) · แยก "ความพร้อมทางการเงิน" ออกจาก "ความเหมาะสมในการลงทุน"
  // ศัพท์ภาษาง่ายสำหรับมือใหม่ (คำง่ายก่อน คำเฉพาะในวงเล็บ) · ใช้ในหน้าหลัก แบบประเมิน ผลประเมิน สุขภาพการเงิน หน้าความพร้อม
  terms: {
    level: { preparing: 'ระดับฐาน (Preparing)', building: 'ระดับกลาง (Building)', ready: 'ระดับยอด (Investing Ready)' },
    level_short: { preparing: 'ระดับฐาน', building: 'ระดับกลาง', ready: 'ระดับยอด' },
    score: 'คะแนนความพร้อมลงทุน (Readiness Score)',
    dsr: 'ผ่อนหนี้ต่อรายได้ (DSR)',
    saving: 'เงินเหลือเก็บต่อรายได้ (อัตราการออม)',
    liquidity: 'เงินสำรองพอใช้กี่เดือน (สภาพคล่อง)',
    suitability: 'แบบประเมินความเสี่ยงที่รับได้ (Suitability)',
    engine: 'สูตรคำนวณของแอป (Math Rule Engine)',
    simulator: 'เครื่องจำลองเงินออม (Wealth Simulator)',
    cap_prefix: 'ขึ้นได้สูงสุดระดับกลาง',
    prep_prefix: 'อยู่ระดับฐานและเปิดโหมดปกป้อง',
  },
  ready_meaning_text: 'Investing Ready คือ "พร้อมทางการเงินที่จะเริ่มเรียนรู้และลงทุน" ไม่ใช่ผลประเมินความเหมาะสมในการลงทุน (Suitability) ซึ่ง Trinity ต้องประเมินอีกครั้งตามกฎ ก.ล.ต.',
  certificate_not_suitability_text: 'ใบนี้ไม่ใช่ผลแบบประเมินความเหมาะสมในการลงทุน (Suitability Test)',
  // ห้ามระบุขั้นต่ำของผลิตภัณฑ์ Trinity จนกว่าทีมจะยืนยันกับ Trinity · ใช้ข้อความนี้แทน "เริ่มลงทุนได้ 100 บาท"
  min_invest_text: 'กองทุนรวมบางกองเริ่มได้หลักร้อยบาท ขึ้นกับเงื่อนไขของแต่ละกองทุน',
  trinity_handoff_text: 'Trinity จะประเมินความเหมาะสม (Suitability) และทำ e-KYC ก่อนเปิดบัญชีจริง',

  // อนิเมชั่นอธิบายในหน้าลงทุน (D.explainers) · ตัวเลขของตัวทดลองคำนวณใน engine.js → explainCalc
  // ค่าจากไฟล์ความรู้ของทีม: board_lot = ไฟล์ 10 · thaiesg = ไฟล์ 08 (ปีภาษี 2567–2569 ต้องตรวจใหม่ทุกปี)
  explain: {
    board_lot: 100,
    thaiesg_rate: 0.30,
    thaiesg_cap: 300000,
    thaiesg_years: 5,
    clip_dir: 'media/',
  },

  // ทดสอบแรงสั่นสะเทือน (Stress Test) · คำนวณใน engine.js → stressTest()
  stress: {
    job_loss_months: 3,                // สถานการณ์ "ตกงาน 3 เดือน"
    debt_payments_continue: true,      // ระหว่างตกงานยังต้องผ่อนหนี้ตามเดิม
    market_drop_pct: 0.30,             // สถานการณ์ "ตลาดตก 30%"
    default_invest_months_of_saving: 12, // ถ้าผู้ใช้ไม่ได้กรอกเงินลงทุน ใช้เงินเหลือต่อเดือน × 12 เป็นตัวอย่าง
    default_invest_floor: 10000,       // ถ้าเงินเหลือต่อเดือน ≤ 0 ใช้ตัวเลขตัวอย่างนี้แทน
  },

  // บทเรียนแบ่งตามระดับพีระมิด (แนะนำ ไม่ห้าม · ทุกคนเปิดได้ทุกบท) · เรียงจากฐานขึ้นยอด
  // by_status = กลุ่มที่ติดป้าย "แนะนำสำหรับระดับคุณ" และแสดงก่อน (ไม่เกี่ยวกับเกณฑ์สถานะหรือคะแนน)
  lesson_levels: { order: ['base', 'mid', 'top'], by_status: { preparing: 'base', building: 'mid', ready: 'top' } },

  // ทิปรายได้ไม่แน่นอน (irregular_income_types): กันเงินเป็น % ของเงินที่ได้รับแต่ละครั้ง
  // null = ใช้ min_saving_rate (10%) · คำนวณตัวอย่างใน engine.js → irregularTip()
  irregular_set_aside_rate: null,

  // บทเรียน 1 นาที · ตัวเลขสมมติที่ใช้ประกอบบทเรียน (ไม่ใช่ข้อมูลจริง)
  lessons: {
    inflation_example: 0.03,   // เงินเฟ้อสมมติ (ตรงกับควิซ q16 · ทีมยังไม่ได้เติมตัวเลขจริงใน knowledge/07)
    deposit_rate_example: 0.01, // ดอกเบี้ยเงินฝากสมมติ
    nav_example: 10,           // NAV สมมติ (บาท/หน่วย)
    diversify_parts: 5,        // แบ่งเงินเป็นกี่ส่วนในตัวอย่างกระจายความเสี่ยง
    single_asset_drop: 0.5,    // สินทรัพย์ตัวหนึ่งลดลง 50% ในตัวอย่าง
  },

  // ด่านตรวจขอบเขต (กฎ ไม่ใช้ AI) ก่อนค้นฐานความรู้ · ใช้ในเซิร์ฟเวอร์ (server/worker.js)
  // คำถามที่ไม่มีคำในรายการนี้เลย (และไม่ใช่คำขอชี้ชวน) → ตอบว่านอกขอบเขต ไม่แสดงเอกสาร
  // ภาษาไทย = ตรงแบบมีอยู่ในข้อความ · ภาษาอังกฤษ = ขึ้นต้นคำ (คำสั้น ≤ 3 ตัวต้องตรงทั้งคำ)
  scope_gate: {
    finance_terms: [
      'เงิน', 'ลงทุน', 'หุ้น', 'กองทุน', 'ออม', 'หนี้', 'ผ่อน', 'กู้', 'ดอกเบี้ย', 'ภาษี', 'ลดหย่อน', 'ปันผล', 'พันธบัตร', 'ตราสาร',
      'ประกัน', 'เกษียณ', 'บำนาญ', 'เฟ้อ', 'ราคา', 'ตลาด', 'พอร์ต', 'ความเสี่ยง', 'เสี่ยง', 'ผลตอบแทน', 'ค่าธรรมเนียม', 'ค่าคอม', 'บัญชี',
      'ธนาคาร', 'บัตรเครดิต', 'สินเชื่อ', 'คริปโต', 'บิทคอยน์', 'ทองคำ', 'ทอง', 'ดัชนี', 'งบการเงิน', 'กำไร', 'ขาดทุน', 'รายได้', 'รายจ่าย',
      'เงินเดือน', 'โบนัส', 'ค่าใช้จ่าย', 'สำรอง', 'เศรษฐกิจ', 'ค่าเงิน', 'อัตราแลกเปลี่ยน', 'แชร์ลูกโซ่', 'มิจฉาชีพ', 'ซื้อขาย', 'จองซื้อ',
      'เทรด', 'เก็งกำไร', 'ผันผวน', 'สภาพคล่อง', 'สินทรัพย์', 'ทรัพย์สิน', 'ไข่ใบเดียว', 'กระจาย', 'แนวรับ', 'แนวต้าน', 'คะแนน', 'สถานะ',
      'พร้อมลงทุน', 'แบบประเมิน', 'ถัวเฉลี่ย', 'มาร์จิ้น', 'อนุพันธ์', 'หุ้นกู้', 'ประกันสังคม', 'หนังสือชี้ชวน', 'ฟรีแลนซ์', 'ธุรกิจ',
      'fund', 'stock', 'share', 'invest', 'bond', 'etf', 'reit', 'rmf', 'ssf', 'esg', 'dca', 'p/e', 'eps', 'roe', 'nav', 'set', 'set50',
      'tfex', 'ipo', 'crypto', 'bitcoin', 'gold', 'dividend', 'tax', 'debt', 'loan', 'saving', 'interest', 'inflation', 'portfolio',
      'diversif', 'index', 'market', 'margin', 'feeder', 'fee', 'risk', 'money', 'financ', 'bank', 'credit', 'suitability', 'factsheet',
      'stop loss', 'support', 'resistance', 'pivot', 'odd lot', 'board lot', 'dr', 'pvd', 'gdp', 'cpi', 'p/bv', 'd/e', 'yield', 'trade',
    ],
    // โหมดสำรอง (AI ใช้ไม่ได้/โควตาหมด) เท่านั้น: แสดงเอกสารเมื่อคะแนน BM25 ของเอกสาร ≥ ค่านี้
    // ต่ำกว่านี้ → "ยังไม่มีข้อมูลเรื่องนี้ในฐานความรู้" (ตอน AI ใช้ได้ AI เป็นผู้ตัดสินว่าเอกสารตอบคำถามได้ไหม)
    // วัดจริง 6 ธ.ค. 2569: คำถามที่ถูกมีคะแนนอันดับ 1 ต่ำสุด 2.435 ("หุ้นคืออะไร") → ตั้ง 2.0 ตัดเฉพาะเอกสารที่ตรงน้อยมาก
    // (คะแนน BM25 แยกคำถามนอกเรื่องไม่ได้ เพราะคำถามสั้นได้คะแนนต่ำ งานนั้นเป็นของด่านคำศัพท์ด้านบน)
    fallback_min_score: 2.0,
    // นับชื่อย่อหลักทรัพย์ตัวพิมพ์ใหญ่ (เช่น PTT, KBANK) เป็นเรื่องการเงิน → ไปตามขั้นตอนปกติ (ไม่มีข่าว/ราคา + ไม่ชี้ชวน)
    count_uppercase_tickers: true,
  },

  // ห้องเรียนกราฟ: ข้อมูลจำลองเพื่อการเรียนรู้ (ไม่มีราคาหุ้นจริงในแอป)
  chart_class: {
    bars: 260,            // จำนวนวันทำการจำลอง (พอสำหรับ MA200)
    start: 50,            // ราคาเริ่มต้นสมมติ
    volatility: 0.013,    // ความผันผวนรายวันโดยประมาณ
    ma_short: 50, ma_long: 200,
    trend_threshold_pct_per_day: 0.0004, // ชันกว่านี้ = ขาขึ้น/ขาลง ไม่งั้น = ไซด์เวย์
    scenarios: {
      up: { th: 'ขาขึ้น', drift: 0.0016, seed: 7 },
      down: { th: 'ขาลง', drift: -0.0014, seed: 11 },
      side: { th: 'ไซด์เวย์', drift: 0, mean_revert: 0.04, seed: 5 },
    },
  },
};
