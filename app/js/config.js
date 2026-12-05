/* =========================================================================
 * CashFaroh: ค่า config ของเกณฑ์ทั้งหมด
 * -------------------------------------------------------------------------
 * ตัวเลขทั้งหมดเป็น "ข้อเสนอ" ที่ทีมยังไม่ได้ยืนยัน (docs/ASSESSMENT.md)
 * จึงรวมไว้ที่เดียว แก้ตรงนี้แล้วทั้งแอปเปลี่ยนตาม ห้าม hardcode ที่อื่น
 * ========================================================================= */
window.CF_CONFIG = {
  // เกณฑ์ 1: กระแสเงินสด
  min_saving_rate: 0.10,
  // เกณฑ์ 2: ภาระหนี้ (ทีมยังเลือกระหว่าง 0.35 กับ 0.40)
  max_dti: 0.40,
  // เกณฑ์ 3: เงินสำรองฉุกเฉิน (เดือน)
  emergency_months_target: 6,       // เป้าหมาย (ใช้คิดคะแนนและแผนออม)
  emergency_months_min_gate: 3,     // ขั้นต่ำ: ต่ำกว่านี้ห้ามเป็น Investing Ready
  emergency_months_min_irregular: 6, // ขั้นต่ำเมื่อรายได้ไม่แน่นอน
  irregular_income_types: ['irregular', 'freelance', 'business'],
  emergency_near_ratio: 0.5,        // มีเงินสำรอง ≥ ครึ่งหนึ่งของขั้นต่ำ = "ใกล้แล้ว"
  // เกณฑ์ 4: ควิซความรู้ (อยู่ในหน้าบทเรียน)
  quiz_pass: 4,
  quiz_total: 5,
  // เกณฑ์ 5: ระยะเวลาเป้าหมาย (ปี)
  min_horizon_years: 1,

  // น้ำหนักคะแนน (รวม 100) · ยังไม่ได้กำหนดจริง ใช้เพื่อสาธิต
  weights: { cashflow: 20, debt: 20, emergency: 25, knowledge: 15, goal: 10, discipline: 10 },
  // วินัยการลงทุน: คำตอบ "ถ้าพอร์ตลดลง 20% จะทำอย่างไร" → สัดส่วนคะแนน discipline
  discipline_by_drawdown: { sell_all: 0, sell_some: 0.5, hold: 1, add: 1 },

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

  // ช่วงคะแนน → สถานะ
  status_bands: { building_min: 40, ready_min: 70 },

  // สมมติฐานของ Simulator
  sim: { annual_return: 0.05, years: 10, crash_month: 48 },

  // ความเสี่ยงที่รับได้ (ก่อนทำ Suitability จริง ใช้ค่าสาธิต)
  default_risk_level: 4,

  // ประเมินซ้ำทุกกี่เดือน
  reassess_months: 3,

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
