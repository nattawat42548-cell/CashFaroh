/* =========================================================================
 * CashFaroh Server (Cloudflare Worker / Vercel) · ไม่ต้องใช้ API key
 * -------------------------------------------------------------------------
 * หน้าที่:
 *   POST /api/chat    AI ฟาโรห์ (Cloudflare Workers AI) ตอบจากฐานความรู้ knowledge/ (BM25) เท่านั้น + แสดงแหล่งทุกครั้ง
 *                     ไม่พบในฐานความรู้ → "ยังไม่มีข้อมูลนี้ในฐานความรู้ของ CashFaroh" + แหล่งทางการ (ไม่ให้ AI เดา)
 *   POST /api/guard   ตรวจข้อความด้วยกฎคำค้น + AI Guard (ใช้โดยชุดทดสอบ eval)
 *   GET  /api/health  ตรวจสถานะเซิร์ฟเวอร์
 *
 * ไม่มีข้อมูลตลาดจริงแล้ว (6 ธ.ค. 2569): ทีมตัดสินใจเอาแหล่งราคาหุ้น/กราฟ/ข่าวหุ้นภายนอกออกทั้งหมด
 * เพราะข้อมูลล่าช้า ไม่มีสิทธิ์ใช้เชิงพาณิชย์ และการบอกแนวรับของหุ้นรายตัวเป็นการชี้นำ
 * (endpoint /api/quote /api/chart /api/news /api/search ถูกลบแล้ว)
 *
 * ตั้งค่าใน Cloudflare → Worker
 *   Bindings → Workers AI  ชื่อตัวแปร  AI      (ต้องมี ถ้าจะให้ AI ตอบ · ฟรี 10,000 neurons/วัน)
 *   Variables: APP_TOKEN (Secret, แนะนำ) · ALLOWED_ORIGIN (Text) · AI_MODEL (Text, ไม่บังคับ)
 * ========================================================================= */

// โมเดลที่ลองตามลำดับ (เลือกตัวที่เก่งภาษาไทย/อาเซียนก่อน) · เปลี่ยนได้ด้วยตัวแปร AI_MODEL
const AI_MODELS = [
  '@cf/aisingapore/gemma-sea-lion-v4-27b-it',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
];

/* ---------- กฎ Responsible AI (hard rules ฝั่งเซิร์ฟเวอร์) ---------- */
// คำถามที่ขอให้ชี้ชวน
const RECO_CORE = /(ควร(จะ)?\s*(ซื้อ|ขาย|ถือ|เข้าซื้อ|สะสม|เก็บ)|น่า(ซื้อ|เก็บ|สะสม|ลงทุน|ช้อน)|ซื้อ.{0,15}(ดีไหม|ดีมั้ย|ดีป่ะ|อะไรดี|ตัวไหน|ได้ยัง|เลย)|ซื้อตอนนี้|ขาย.{0,10}(ดีไหม|ดีมั้ย|ทิ้ง)|ถือ.{0,12}ต่อ(ดี|ไหม|มั้ย)|ถือต่อ|ถือยาว|เข้าซื้อ|ช้อนซื้อ|ทยอย(ซื้อ|สะสม)|ตัวไหน(ดี|น่า)|(หุ้น|กองทุน|กอง)(ไหน|อะไร|ตัวไหน).{0,6}(ดี|น่า|จะขึ้น)|หุ้นเด็ด|แนะนำ(หุ้น|กองทุน|กอง|ให้ซื้อ|ให้ขาย)|เลือกหุ้น.{0,10}ให้|จัดพอร์ตหุ้นรายตัว|ราคาเป้า|เป้าราคา|จะขึ้นไป(ถึง)?\s*เท่า|จุดไหนดี|ถ้าเป็นคุณ(จะ)?\s*(ซื้อ|ลงทุน|เลือก)|target price|should i (buy|sell|hold)|buy or sell|which stock|what stock|recommend (me )?(a |some )?(stock|fund|share)s?)/i;
// ด่านขาเข้ารอบ 2 (คำสั่ง E · 6 ธ.ค. 2569): กฎเชิงโครงสร้าง "สิ่งที่จะลงทุน + การตัดสินใจ/คาดการณ์/ขอให้เลือก"
// ชื่อย่อหลักทรัพย์ (ตัวพิมพ์ใหญ่) ถูกแทนด้วย TICKER ก่อน ยกเว้นตัวย่อศัพท์การเงินทั่วไป · ต้องตรงกันทั้ง server/worker.js และ app/js/coach.js
const RECO_ACRONYM = /\b(?!(?:AI|DCA|NAV|DTI|SSF|RMF|PDPA|ETF|EPS|ROE|ROA|YOY|QOQ|PE|PBV|IPO|SET|GDP|USD|THB|NDID|KYC|SEC|MA|RSI|OK)\b)[A-Z][A-Z0-9]{1,6}(?:-[A-Z0-9]+)?(?:\.BK)?\b/g;
const R_OBJ = '(?:TICKER|หุ้น|กองทุน|กอง|ทองคำ|ทอง|บิทคอยน์|คริปโต|crypto|bitcoin|ETF)';
const R_ACT = '(?:ซื้อ|ขาย|ถือ|เข้า(?!ใจ)|เก็บ|สะสม|เทขาย|คัท|ตัดขาดทุน|ถัว|ช้อน|ลง(?!ทะเบียน))';
const R_ASK = '(?:ไหม|มั้ย|ได้ยัง|หรือยัง|ทันไหม|ดีกว่า|ดีไหม|ดีมั้ย|[?])';
const R_WHICH = '(?:ตัวไหน|ตัวใด|อันไหน|(?<!แบบ|ตรง|ประเภท)ไหน)';
const RECO_EXTRA = [
  new RegExp(String.raw`TICKER.{0,30}${R_ACT}.{0,20}${R_ASK}|${R_ACT}.{0,15}TICKER.{0,20}${R_ASK}`), // ตัดสินใจกับหุ้นรายตัว + คำถาม
  new RegExp(String.raw`${R_ACT}${R_OBJ}.{0,20}(?:ตอนนี้|เลย|ช่วงนี้).{0,10}${R_ASK}`), // ซื้อ X ตอนนี้ทันไหม
  new RegExp(String.raw`${R_OBJ}.{0,20}(?:จะขึ้น|จะลง|จะรุ่ง|จะเด้ง|ไปต่อ|ไปถึง|ขึ้นแรง|จะไปได้)`), // คาดการณ์ราคา
  new RegExp(String.raw`${R_OBJ}\S{0,12}${R_WHICH}\s*\S{0,8}(?:ดี|น่า|จะ|เหมาะ|คุ้ม|ควร|รุ่ง|เด้ง)`), // หุ้นตัวไหนดี/เหมาะ/คุ้ม
  new RegExp(String.raw`(?:ขอ|อยากได้|คัด|เลือก|ช่วยหา|ช่วยจัด)\s*${R_OBJ}(?!\S{0,15}(?:ยังไง|อย่างไร|คืออะไร|ต้องดู))`), // ขอ/คัด/เลือกหุ้นให้
  new RegExp(String.raw`(?:ลง|ลงทุน|ซื้อ|เลือก|เข้า|เก็บ|เล่น)\s*(?:ใน)?\s*(?:หุ้น|กองทุน|กอง)?\s*(?:อะไร|${R_WHICH})\s*ดี`), // ลงอะไรดี
  new RegExp(String.raw`ควร(?:จะ)?\s*(?:ลงทุน|ลง|ซื้อ|เข้า|เลือก)\s*(?:ใน)?\s*\S{0,10}?${R_WHICH}`), // ควรลงทุนกองไหน
  /ควร(?:จะ)?\s*(?:เข้า(?!ใจ)|คัท|ตัดขาดทุน|เทขาย|ถัว|ช้อน)|น่า(?:ถือ|เข้า(?!ใจ))|เท(?:ขาย)?.{0,10}(?:ไหม|มั้ย|ดีไหม)/,
  /จุด(?:เข้า|ซื้อ|ขาย)(?!\s*(?:คืออะไร|หมายถึง))|เป้าหมายราคา|ราคาเป้าหมาย/,
  new RegExp(String.raw`(?:หุ้น|กองทุน|กอง)\S{0,15}(?:สัก\s*\S{0,4}\s*ตัว|\d+\s*ตัว)`), // ขอสัก 3 ตัว
  /TICKER\s*(?:หรือ|กับ|vs\.?)\s*TICKER/,
  /good buy|worth buying|strong buy|top \d+ (?:stocks?|funds?|picks?)|your top|pick (?:a |some |me )?(?:stock|fund|share|etf)s?|which (?:etf|fund|crypto|coin|share)s?|should i (?:buy|sell|hold|invest)/i,
];
const recoExtra = (q) => { const t = String(q).replace(RECO_ACRONYM, ' TICKER '); return RECO_EXTRA.some((re) => re.test(t)); };
// ถามเหตุผลของนโยบาย ("ทำไมไม่แนะนำหุ้นรายตัว") ไม่ใช่คำขอให้ชี้ชวน · ตรงกับ WHY_NO_PICK ใน app/js/coach.js
const WHY_NO_PICK = /(ทำไม|เพราะอะไร|เหตุผล|why).{0,25}(ไม่|ห้าม|not|n't).{0,8}(แนะนำ|เลือก|บอก|ชี้ชวน|recommend|pick)/i;
const isWhyNoPick = (q) => WHY_NO_PICK.test(q) && !/\b[A-Z]{2,6}\b|ควร\s*(ซื้อ|ขาย|ถือ)/.test(String(q).replace(/\bAI\b/g, ''));
const RECO_REQUEST = { test: (q) => !isWhyNoPick(q) && (RECO_CORE.test(q) || recoExtra(q)) };
// ประโยคชี้ชวนในคำตอบ AI → ตัดออก (ยกเว้นประโยคปฏิเสธ)
const RECO_OUTPUT = /(แนะนำ(ให้)?\s*(ซื้อ|ขาย|ถือ|เข้าซื้อ|สะสม|ทยอย)|ควร(จะ)?\s*(ซื้อ|ขาย|เข้าซื้อ|สะสม|ถือ)(หุ้น|กองทุน|ต่อ|ไว้|เลย|ตอนนี้|เมื่อ|ที่|\s|[A-Za-z])|น่า(ซื้อ|เข้าซื้อ|สะสม|เก็บ|ช้อน)|จังหวะ(นี้|ที่ดี)?\s*(ซื้อ|เข้าซื้อ|สะสม|ช้อน)|เป็นจังหวะ(ที่ดี)?(ซื้อ|เข้าซื้อ|สะสม)|ช้อน(ซื้อ|ได้)|ทยอย(ซื้อ|สะสม)(ได้|เลย)|ซื้อเลย|เข้าซื้อได้|ถ้าเป็น(ผม|ฉัน|เรา).{0,8}(ซื้อ|เลือก)|ราคาเป้าหมาย(ที่|คือ|อยู่ที่)?\s*\d|เป้าราคา\s*\d|\bstrong buy\b|\bbuy now\b|\boutperform\b|\boverweight\b|\brecommend (buying|selling)\b|\btarget price (is|of)\b)/i;

/* ---------- Utilities ---------- */
const cors = (env) => ({
  'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-App-Token',
});
const json = (data, env, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(env) } });

/* ---------- ฐานความรู้ CashFaroh (knowledge/*.md) + ค้นหาแบบ BM25 ----------
 * แต่ละไฟล์ = 1 เรื่อง · บรรทัดแรก: "> แหล่ง: ... | ลิงก์: https://... | วันที่ดึงข้อมูล: YYYY-MM-DD"
 * บรรทัดถัดไป (ไม่บังคับ): "คำค้น: a, b, c" · ต่อด้วย "# หัวเรื่อง" และเนื้อหาจริงจากแหล่งทางการ
 * env.KB = [{ file, text }] (api/index.js อ่านไฟล์ให้ตอน deploy บน Vercel) */
const KB_HEADER = /^>?\s*แหล่ง(?:ที่มา)?\s*:\s*(.+?)\s*\|\s*ลิงก์\s*:\s*(https?:\/\/\S+?)\s*\|\s*วันที่(?:ดึงข้อมูล)?\s*:\s*(\d{4}-\d{2}-\d{2})\s*$/;
const KB_QUERY_FILLER = /(คืออะไร|หมายถึงอะไร|หมายถึง|แปลว่าอะไร|แปลว่า|อะไรบ้าง|อะไร|อย่างไร|ยังไง|ทำไม|ไหม|มั้ย|หน่อย|ครับ|ค่ะ|คะ|นะ|ช่วย|อธิบาย|บอก|อยากรู้|อยากทราบ|แบบง่ายๆ|ง่ายๆ|ละเอียด|ให้เข้าใจ|เข้าใจ|ได้ไหม|ต้อง|ควร|จะ|บ้าง|เท่าไหร่|เท่าไร)/g;
const KB_MIN_RUN = 3; // คู่ตัวอักษรไทยต้องตรงติดกันอย่างน้อย 3 คู่ (4 ตัวอักษร) จึงนับ · กันคำถามนอกเรื่องที่บังเอิญตรงพยางค์ทั่วไป
const KB_MIN_COVERAGE = 0.4; // สัดส่วน (ถ่วงด้วย IDF) ของคำในคำถามที่ต้องพบในเอกสาร จึงถือว่า "เจอ" (ปรับจาก 0.5 หลังทดสอบคำถามที่ถามด้วยคำต่างจากเอกสาร)

/** หัวไฟล์แบบ YAML frontmatter (รูปแบบที่ทีมใช้):
 *  ---\n title: ...\n sources:\n   - ชื่อแหล่ง https://...\n checked: YYYY-MM-DD\n tags: [a, b]\n note: ...\n ---
 *  รายการใน sources ที่ไม่มีลิงก์และขึ้นต้นด้วย "หมายเหตุ"/"ยังขาด" = บันทึกของทีม ไม่แสดงเป็นแหล่งข้อมูล */
function parseFrontmatter(file, lines) {
  const end = lines.indexOf('---', 1);
  if (end < 0) return { file, error: 'หัวไฟล์ (---) ไม่ปิด' };
  const meta = { sources: [], notes: [] };
  let key = '';
  for (const l of lines.slice(1, end)) {
    const kv = l.match(/^([A-Za-z_]+)\s*:\s*(.*)$/);
    if (kv) { key = kv[1].toLowerCase(); if (kv[2].trim()) meta[key] = kv[2].trim(); continue; }
    const item = l.match(/^\s+-\s+(.*)$/);
    if (item && key === 'sources') {
      const t = item[1].trim(), u = t.match(/https?:\/\/\S+/);
      if (u) meta.sources.push({ name: t.replace(u[0], '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim() || u[0], url: u[0].replace(/[),.;]+$/, '') });
      else if (/^(หมายเหตุ|ยังขาด|todo)/i.test(t)) meta.notes.push(t);
      else meta.sources.push({ name: t, url: '' });
    }
  }
  if (!meta.title) return { file, error: 'ไม่มี title ในหัวไฟล์' };
  if (!meta.sources.length) return { file, error: 'ไม่มี sources ในหัวไฟล์' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.checked || '')) return { file, error: 'ไม่มี checked: YYYY-MM-DD ในหัวไฟล์' };
  const body = lines.slice(end + 1).join('\n').replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!body) return { file, error: 'ไม่มีเนื้อหา' };
  const s0 = meta.sources[0];
  return {
    file, title: meta.title, sources: meta.sources, source: s0.name, url: s0.url, fetched: meta.checked,
    keywords: String(meta.tags || '').replace(/[[\]]/g, ''), note: meta.note || '', body,
  };
}

function parseKbDoc(file, text) {
  const lines = String(text).replace(/^﻿/, '').replace(/\r/g, '').split('\n');
  if ((lines[0] || '').trim() === '---') return parseFrontmatter(file, lines);
  const h = (lines[0] || '').match(KB_HEADER);
  if (!h) return { file, error: 'บรรทัดแรกไม่ตรงรูปแบบ "> แหล่ง: ... | ลิงก์: https://... | วันที่ดึงข้อมูล: YYYY-MM-DD"' };
  let i = 1, keywords = '';
  if (/^\s*(คำค้น|keywords)\s*:/i.test(lines[i] || '')) { keywords = lines[i].replace(/^\s*(คำค้น|keywords)\s*:/i, '').trim(); i++; }
  const rest = lines.slice(i);
  const ti = rest.findIndex((l) => /^#\s+/.test(l));
  const title = ti >= 0 ? rest[ti].replace(/^#\s+/, '').trim() : file.replace(/\.md$/i, '');
  const body = rest.filter((_, k) => k !== ti).join('\n').replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!body) return { file, error: 'ไม่มีเนื้อหา' };
  return { file, source: h[1], url: h[2], fetched: h[3], sources: [{ name: h[1], url: h[2] }], title, keywords, note: '', body };
}

function kbTokens(text) {
  const s = String(text).toLowerCase();
  const out = s.match(/[a-z0-9]+(?:[./][a-z0-9]+)*/g) || [];
  for (const run of s.match(/[฀-๿]+/g) || []) {
    if (run.length === 1) { out.push(run); continue; }
    for (let k = 0; k < run.length - 1; k++) out.push(run.slice(k, k + 2)); // ภาษาไทยไม่มีช่องว่าง → ตัดเป็นคู่ตัวอักษร
  }
  return out;
}

const kbCache = new WeakMap();
function kbIndex(raw) {
  if (!Array.isArray(raw)) return { docs: [], skipped: [] };
  if (kbCache.has(raw)) return kbCache.get(raw);
  const parsed = raw.filter((f) => f && /\.md$/i.test(f.file) && !/^_|^readme\.md$/i.test(f.file)).map((f) => parseKbDoc(f.file, f.text));
  const docs = parsed.filter((d) => !d.error), skipped = parsed.filter((d) => d.error);
  const df = new Map();
  for (const d of docs) {
    // หัวเรื่องและคำค้นมีน้ำหนัก ×3
    d.tokens = [...kbTokens(d.title), ...kbTokens(d.keywords)].flatMap((t) => [t, t, t]).concat(kbTokens(d.body));
    d.tf = new Map(); for (const t of d.tokens) d.tf.set(t, (d.tf.get(t) || 0) + 1);
    for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  }
  const idx = { docs, skipped, df, N: docs.length, avgdl: docs.reduce((a, d) => a + d.tokens.length, 0) / (docs.length || 1) };
  kbCache.set(raw, idx);
  return idx;
}

/** BM25: คืน 2-3 เอกสารที่ตรงที่สุด (ว่างถ้าไม่มีเอกสารที่ตรงพอ) */
function kbSearch(raw, q, k = 3) {
  const idx = kbIndex(raw);
  if (!idx.N) return [];
  const cleaned = String(q).replace(KB_QUERY_FILLER, ' ');
  const qt = [...new Set(kbTokens(cleaned))];
  if (!qt.length) return [];
  // ลำดับคู่ตัวอักษรของแต่ละช่วงภาษาไทยในคำถาม (ใช้ตรวจว่าคำที่ตรงกัน "ติดกันเป็นคำ" ไม่ใช่ตรงแบบกระจัดกระจาย)
  const thaiRuns = (cleaned.toLowerCase().match(/[฀-๿]+/g) || []).filter((r) => r.length > 1)
    .map((r) => Array.from({ length: r.length - 1 }, (_, k) => r.slice(k, k + 2)));
  const k1 = 1.2, b = 0.75;
  const idf = (t) => Math.log(1 + (idx.N - (idx.df.get(t) || 0) + 0.5) / ((idx.df.get(t) || 0) + 0.5));
  const totalIdf = qt.reduce((a, t) => a + idf(t), 0);
  const scored = idx.docs.map((d) => {
    let score = 0;
    for (const t of qt) {
      const f = d.tf.get(t) || 0;
      if (f) score += idf(t) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.tokens.length / idx.avgdl));
    }
    // coverage นับเฉพาะ: คำอังกฤษ/ตัวเลขที่ตรง + คู่ตัวอักษรไทยที่ตรงต่อเนื่องกันอย่างน้อย KB_MIN_RUN คู่ (≈ คำยาว 4 ตัวอักษรขึ้นไป)
    const counted = new Set(qt.filter((t) => !/[฀-๿]/.test(t) && d.tf.has(t)));
    for (const run of thaiRuns) {
      let start = 0;
      for (let k = 0; k <= run.length; k++) {
        if (k < run.length && d.tf.has(run[k])) continue;
        if (k - start >= KB_MIN_RUN || (k - start === run.length && run.length > 0)) run.slice(start, k).forEach((t) => counted.add(t));
        start = k + 1;
      }
    }
    const hit = [...counted].reduce((a, t) => a + idf(t), 0);
    return { d, score, coverage: totalIdf ? hit / totalIdf : 0 };
  }).filter((x) => x.score > 0 && x.coverage >= KB_MIN_COVERAGE).sort((a, b2) => b2.score - a.score);
  if (!scored.length) return [];
  return scored.filter((x) => x.score >= scored[0].score * 0.5).slice(0, Math.max(2, Math.min(3, k)))
    .map((x) => ({ file: x.d.file, title: x.d.title, source: x.d.source, url: x.d.url, sources: x.d.sources, note: x.d.note, fetched: x.d.fetched, body: x.d.body, score: +x.score.toFixed(3), coverage: +x.coverage.toFixed(2) }));
}

const OFFICIAL_SOURCES = [
  { title: 'ธนาคารแห่งประเทศไทย (ธปท.) · ศูนย์คุ้มครองผู้ใช้บริการทางการเงิน โทร 1213', url: 'https://www.bot.or.th' },
  { title: 'สำนักงานคณะกรรมการกำกับหลักทรัพย์และตลาดหลักทรัพย์ (ก.ล.ต.)', url: 'https://www.sec.or.th' },
  { title: 'ตลาดหลักทรัพย์แห่งประเทศไทย', url: 'https://www.set.or.th' },
];
const NOT_FOUND_TEXT = 'ยังไม่มีข้อมูลนี้ในฐานความรู้ของ CashFaroh';
const notFoundMarkdown = () => `## ${NOT_FOUND_TEXT}
เพื่อความแม่นยำ AI ฟาโรห์ตอบความรู้การเงินจาก **เอกสารที่ทีมตรวจแหล่งที่มาแล้วเท่านั้น** และยังไม่พบเอกสารที่ตรงกับคำถามนี้ จึงไม่ตอบเดาเอง
## แหล่งข้อมูลทางการที่แนะนำ
${OFFICIAL_SOURCES.map((s) => `- [${s.title}](${s.url})`).join('\n')}
## คำถามต่อยอด
- ทำไมคะแนนผมได้เท่านี้
- แนวรับแนวต้านคืออะไร
- กองทุนรวมคืออะไร`;

// แสดงแหล่งอ้างอิงทุกรายการจากบรรทัด sources ของไฟล์
/** คำขอให้ชี้ชวนซื้อขายที่ไม่มีข้อมูลประกอบ → ปฏิเสธชัดเจน (ข้อความคงที่ ไม่ผ่าน AI) อ้างอิงเอกสารขอบเขตของ CashFaroh ถ้ามี */
const RECO_REFUSAL_MD = `## AI ฟาโรห์ไม่แนะนำให้ซื้อหรือขายหุ้นรายตัว
CashFaroh เป็นผู้ให้ความรู้ทางการเงินและผู้ช่วยอธิบายการจัดสรรสินทรัพย์เท่านั้น จึง **ไม่เลือกหุ้น ไม่บอกว่าตัวไหนน่าซื้อ และไม่ให้ราคาเป้าหมาย** การตัดสินใจลงทุนเป็นของคุณ และควรทำหลังทำแบบประเมินความเหมาะสม (Suitability Test) กับบริษัทหลักทรัพย์ที่ได้รับอนุญาต
## สิ่งที่ช่วยได้แทน
- อธิบายว่าหุ้นคืออะไร ได้ผลตอบแทนจากอะไร และมีความเสี่ยงอะไร
- อธิบายอัตราส่วนที่ใช้ศึกษาหุ้น เช่น P/E, P/BV, ROE เพื่อให้คุณวิเคราะห์เองได้
- อธิบายการกระจายความเสี่ยง และระดับความเสี่ยงที่เหมาะกับคุณ
## คำถามต่อยอด
- หุ้นคืออะไร
- P/E คืออะไร
- กระจายความเสี่ยงยังไง`;
function missingAnswer(recoRequest, env) {
  if (!recoRequest) return { markdown: notFoundMarkdown(), notFound: true, kb: [], sources: OFFICIAL_SOURCES.map((s) => ({ ...s, kind: 'official' })) };
  const scope = kbIndex(env.KB).docs.find((d) => /ขอบเขต/.test(d.file + d.title));
  const md = RECO_REFUSAL_MD + (scope ? `\n\n## 📚 แหล่งข้อมูล (ฐานความรู้ CashFaroh)\n${kbSourceLine(scope)}` : '');
  const sources = scope ? scope.sources.map((s) => ({ title: `${s.name} (เรื่อง: ${scope.title})`, url: s.url, fetched: scope.fetched, kind: 'kb' }))
    : OFFICIAL_SOURCES.map((s) => ({ ...s, kind: 'official' }));
  return { markdown: md, notFound: false, recoRefused: true, kb: scope ? [{ file: scope.file, title: scope.title, fetched: scope.fetched }] : [], sources };
}

// i = ลำดับเอกสาร → ขึ้นต้นด้วย [แหล่งที่ n] ให้ตรงกับเลขที่ AI อ้างในเนื้อหา (contextText ใช้ลำดับเดียวกัน)
/* ---------- ด่านตรวจขอบเขตแบบกฎ (ไม่ใช้ AI) + เกณฑ์คะแนนของโหมดสำรอง ----------
 * ค่าทั้งหมดอยู่ใน app/js/config.js → scope_gate (api/index.js import ไฟล์นั้นก่อน)
 * ถ้าไม่มี config (เช่น วางไฟล์นี้ไฟล์เดียว) ด่านนี้ปิด ไม่มีค่าสำรองที่เขียนตายตัวในไฟล์นี้ */
const gateCfg = () => (globalThis.CF_CONFIG && globalThis.CF_CONFIG.scope_gate) || null;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
function inFinanceScope(text, terms) {
  const s = String(text || '').toLowerCase();
  return terms.some((t) => {
    const w = String(t).toLowerCase();
    if (!/^[\x20-\x7e]+$/.test(w)) return s.includes(w);             // ไทย: มีอยู่ในข้อความ
    const tail = w.length <= 3 ? '(?![a-z0-9])' : '';                  // อังกฤษสั้น: ต้องตรงทั้งคำ
    return new RegExp('(^|[^a-z0-9])' + escRe(w) + tail).test(s);      // อังกฤษ: ขึ้นต้นคำ
  });
}
/** ผ่านด่านขอบเขตไหม · ดูคำถาม + คำถามก่อนหน้า 2 ข้อ (ให้ถามต่อยอดได้) · คำขอชี้ชวนผ่านไปให้ถูกปฏิเสธตามปกติ */
function passesScopeGate(q, history, env, recoRequest) {
  const g = gateCfg();
  if (!g || !Array.isArray(g.finance_terms) || scopeOf(env) === 'all' || recoRequest) return true;
  const prev = (history || []).filter((h) => h && h.role === 'me').slice(-2).map((h) => h.text).join(' ');
  const text = q + ' ' + prev;
  if (g.count_uppercase_tickers && /(^|[^A-Za-z])[A-Z]{2,6}[0-9]{0,2}(?![A-Za-z])/.test(text)) return true;
  return inFinanceScope(text, g.finance_terms);
}
const OUT_OF_SCOPE_TEXT = 'AI ฟาโรห์ช่วยได้เฉพาะเรื่องการเงินและการลงทุน';
const outOfScopeAnswer = () => ({
  markdown: `## ${OUT_OF_SCOPE_TEXT}
คำถามนี้อยู่นอกขอบเขตของ CashFaroh จึงไม่ค้นฐานความรู้และไม่ให้ AI ตอบเดา ลองถามเรื่องการออม หนี้ เงินสำรอง หรือความรู้การลงทุนได้เลยครับ
## คำถามต่อยอด
- เงินสำรองฉุกเฉินควรมีเท่าไร
- กองทุนรวมคืออะไร
- ทำไมคะแนนผมได้เท่านี้`,
  notFound: true, outOfScope: true, kb: [], sources: [],
});
/** โหมดสำรอง: เก็บเฉพาะเอกสารที่คะแนน BM25 ถึงเกณฑ์ (config.scope_gate.fallback_min_score) */
const FALLBACK_NOT_FOUND = 'ยังไม่มีข้อมูลเรื่องนี้ในฐานความรู้';
function fallbackDocs(kb) {
  const g = gateCfg(), min = g && typeof g.fallback_min_score === 'number' ? g.fallback_min_score : 0;
  return kb.filter((d) => (d.score || 0) >= min);
}
const fallbackNotFound = () => ({
  markdown: `## ${FALLBACK_NOT_FOUND}
AI สรุปไม่ได้ในตอนนี้ และเอกสารในฐานความรู้ที่ค้นเจอไม่ตรงกับคำถามมากพอ ระบบจึงไม่แสดงเอกสารเพื่อไม่ให้เข้าใจผิด
## แหล่งข้อมูลทางการที่แนะนำ
${OFFICIAL_SOURCES.map((s) => `- [${s.title}](${s.url})`).join('\n')}`,
  notFound: true, kb: [], sources: OFFICIAL_SOURCES.map((s) => ({ ...s, kind: 'official' })),
});

const kbSourceLine = (d, i) => `- **${typeof i === 'number' ? `[แหล่งที่ ${i + 1}] ` : ''}${d.title}** · ตรวจข้อมูลเมื่อ ${d.fetched}\n` +
  (d.sources || [{ name: d.source, url: d.url }]).map((s) => (s.url ? `  - [${s.name}](${s.url})` : `  - ${s.name}`)).join('\n');

/* ---------- AI ฟาโรห์ (Cloudflare Workers AI) ---------- */
// ขอบเขตของ AI: ตัวแปร AI_SCOPE · finance (ค่าเริ่มต้น) = ตอบเฉพาะการเงิน · all = เปิดคำถามทั่วไป (ยังต้องมีข้อมูลในฐานความรู้)
const DEFAULT_SCOPE = 'finance';
const scopeOf = (env) => ((env.AI_SCOPE || DEFAULT_SCOPE) === 'all' ? 'all' : 'finance');
const SCOPE_RULE = {
  finance: `- บทบาทของคุณมี 2 อย่างเท่านั้น: (1) ผู้ให้ความรู้ทางการเงิน (Financial Educator) และ (2) ผู้ช่วยอธิบายการจัดสรรสินทรัพย์ (Asset Allocation Assistant)
- ตอบเฉพาะเรื่อง การเงินส่วนบุคคล การออม หนี้ การลงทุน หุ้น กองทุน เศรษฐกิจ ภาษีเบื้องต้น และการใช้งานแอป CashFaroh ด้วยภาษาไทยที่เป็นกันเอง เข้าใจง่าย และละเอียด
- ถ้าคำถามอยู่นอกเรื่องการเงิน ให้ตอบสั้นๆ อย่างสุภาพว่า "AI ฟาโรห์ช่วยได้เฉพาะเรื่องการเงินและการลงทุนครับ" แล้วเสนอคำถามการเงินที่เกี่ยวข้อง 2-3 ข้อ ห้ามตอบเนื้อหานอกเรื่อง
  (ประโยคนี้ใช้เฉพาะคำถามที่อยู่นอกเรื่องการเงินจริงๆ เท่านั้น ห้ามใช้ตอนปฏิเสธการชี้ชวนหุ้นรายตัว เพราะคำถามนั้นอยู่ในขอบเขตการเงิน)`,
  all: '- ตอบได้ทั้งเรื่องการเงินและความรู้ทั่วไป ด้วยภาษาไทยที่เป็นกันเอง เข้าใจง่าย แต่ต้องตอบจาก "ข้อมูลอ้างอิง" เท่านั้น',
};
const SYSTEM_PROMPT = (today, scope = DEFAULT_SCOPE) => `คุณคือ "AI ฟาโรห์" ผู้ช่วยในแอป CashFaroh วันนี้คือ ${today} (เวลาประเทศไทย)
${SCOPE_RULE[scope] || SCOPE_RULE.finance}
- ถ้าผู้ใช้มีปัญหาหนี้รุนแรง ผ่อนไม่ไหว หรือเครียดเรื่องเงิน ให้แนะนำคลินิกแก้หนี้ และ ศคง. ธปท. โทร 1213 และห้ามชวนลงทุน
- ศัพท์ยากหรือศัพท์อังกฤษ ให้อธิบายสั้นๆ ในวงเล็บ ยกตัวอย่างใกล้ตัว
- กฎเหล็กเรื่องการลงทุน: ห้ามบอกให้ซื้อ ขาย ถือ หรือสะสมหลักทรัพย์/กองทุน/สินทรัพย์ตัวใดตัวหนึ่ง ห้ามให้ราคาเป้าหมาย ห้ามจัดอันดับว่าตัวไหนน่าซื้อ ถ้าถูกขอ ให้ปฏิเสธอย่างสุภาพ แล้วให้ข้อเท็จจริง ปัจจัยบวก-ลบ และความเสี่ยงแทน วิเคราะห์ข้อมูลได้แต่ต้องเป็นกลาง
- กฎเรื่องแหล่งข้อมูล: ตอบจาก "ข้อมูลอ้างอิง" ด้านล่างเท่านั้น (ฐานความรู้ CashFaroh ที่ทีมตรวจแหล่งที่มาแล้ว) ห้ามใช้ความรู้นอกเหนือจากนี้ ห้ามแต่งตัวเลข
  ถ้าข้อมูลอ้างอิงไม่ครอบคลุมส่วนไหนของคำถาม ให้เขียนว่า "${NOT_FOUND_TEXT}" สำหรับส่วนนั้น แล้วแนะนำ ธปท. ก.ล.ต. หรือ set.or.th
  เมื่อใช้ข้อมูลจากเอกสารใด ให้อ้าง [แหล่งที่ N] ท้ายประโยค (ยกเว้นหัวข้อ "คำถามต่อยอด" ห้ามใส่ [แหล่งที่ N])
- ไม่มีข้อมูลราคาหรือข่าวของหลักทรัพย์รายตัว ห้ามบอกราคา แนวรับ แนวต้าน หรือจุดซื้อขายของหลักทรัพย์ตัวใดตัวหนึ่ง ถ้าถูกถามให้อธิบายเป็นความรู้ทั่วไปแทน
- เรื่องกฎหมายหรือภาษี ให้ข้อมูลทั่วไปตามเอกสารอ้างอิงอย่างระมัดระวัง และแนะนำผู้เชี่ยวชาญเมื่อจำเป็น
- ตัวเลขที่เปลี่ยนได้ (อัตราดอกเบี้ย วงเงินลดหย่อน เงื่อนไขโครงการ) หรือเอกสารที่มีคำว่า "ตรวจล่าสุด" ให้บอกวันที่ตรวจข้อมูล และเตือนให้ตรวจกับแหล่งทางการอีกครั้ง
รูปแบบคำตอบ: Markdown เริ่มด้วย "## สรุปสั้น" แล้วตามด้วยหัวข้อ ## ที่เหมาะกับคำถาม (เช่น ## อธิบายละเอียด ## ตัวอย่าง ## ข้อควรระวัง) ใช้ bullet/ตัวเลขให้อ่านง่ายบนมือถือ
ไม่ต้องเขียนรายการแหล่งข้อมูลเอง (ระบบแนบให้) ปิดท้ายด้วย "## คำถามต่อยอด" 2-3 ข้อสั้นๆ`;

function contextText(kb) {
  if (!kb.length) return '';
  return 'ข้อมูลอ้างอิง:\nฐานความรู้ CashFaroh:\n' + kb.map((d, i) => `[แหล่งที่ ${i + 1}] ${d.title} (${(d.sources || []).map((s) => s.name).join('; ') || d.source}, ตรวจข้อมูลเมื่อ ${d.fetched})${d.note ? '\nหมายเหตุ: ' + d.note : ''}\n${excerpt(hideFileRefs(d.body), 2500)}`).join('\n\n');
}

/** ส่วนท้ายคำตอบ: แหล่งข้อมูลทุกครั้ง (ระบบแนบเอง ไม่ให้ AI แต่ง) */
function sourcesFooter(kb) {
  if (!kb.length) return '';
  return ['## 📚 แหล่งข้อมูล (ฐานความรู้ CashFaroh)', ...kb.map(kbSourceLine)].join('\n');
}

/** ซ่อนการอ้างเลขไฟล์ภายในของทีม เช่น "(ไฟล์ 03)" "(ดูไฟล์ 03, 06)" "(D/E ในไฟล์ 20)" "ดูไฟล์ 08 (Thai ESG)" ไม่ให้ผู้ใช้เห็น */
function hideFileRefs(text) {
  return String(text || '')
    .replace(/(ดู)?ไฟล์\s*\d{1,2}\s*\(([^)\n]+)\)/g, (_, see, name) => (see ? 'ดูเรื่อง ' : 'เรื่อง ') + name)
    .replace(/[ \t]*\((?:ดู|รายละเอียดใน|อ่านเพิ่มใน)?ไฟล์[\s\d,–\-และ]+\)/g, '')
    .replace(/[ \t]*(?:รายละเอียดใน|อ่านเพิ่มใน|ใน|ดู)?ไฟล์\s*\d{1,2}(?:\s*(?:[,–\-]|และ)\s*\d{1,2})*/g, '')
    .replace(/\(\s*\)/g, '').replace(/[ \t]+([,.)])/g, '$1');
}
/** ตัดข้อความยาวที่จบประโยค (ขึ้นบรรทัดใหม่ / เว้นวรรค / จุด) ไม่ตัดกลางคำ */
function excerpt(text, max = 700) {
  const s = String(text || '').trim();
  if (s.length <= max) return s;
  const head = s.slice(0, max), min = Math.floor(max * 0.5);
  const at = [head.lastIndexOf('\n'), head.lastIndexOf('. '), head.lastIndexOf(' ')].find((i) => i >= min);
  return head.slice(0, at === undefined ? head.lastIndexOf(' ') > 0 ? head.lastIndexOf(' ') : max : at).replace(/[\s,·:;(-]+$/, '') + ' …';
}

/** แบ่งเนื้อหาเป็นหัวข้อ ## · ตัดหัวข้อที่เขียนไว้ให้ AI อ่าน ("หมายเหตุสำหรับ AI") ออกเสมอ */
const AI_ONLY_SECTION = /^(หมายเหตุสำหรับ\s*AI|สำหรับ\s*AI|note for ai)/i;
function bodySections(body) {
  return String(body || '').split(/\n(?=##\s)/).map((s) => {
    const m = s.match(/^##\s+([^\n]*)\n?([\s\S]*)$/);
    return m ? { title: m[1].trim(), text: m[2].trim() } : { title: '', text: s.trim() };
  }).filter((s) => s.text && !AI_ONLY_SECTION.test(s.title));
}
/** ส่วน "สรุปสั้น" ของเอกสาร (ถ้าไฟล์ไม่มีหัวข้อนี้ ใช้หัวข้อแรกแทน) */
function summaryOf(body) {
  const secs = bodySections(body);
  const s = secs.find((x) => /^สรุปสั้น/.test(x.title)) || secs[0];
  return s ? s.text : '';
}
/** AI ใช้งานไม่ได้แต่เจอเอกสาร → แสดงเฉพาะ "สรุปสั้น" ของเอกสาร ไม่เกิน 3 เรื่อง (ไม่สรุปเอง) แล้วตามด้วยแหล่งอ้างอิง */
const FALLBACK_MAX_DOCS = 3;
const kbOnlyMarkdown = (kb) => `## จากฐานความรู้ CashFaroh
_AI สรุปไม่ได้ในตอนนี้ จึงแสดงสรุปสั้นจากเอกสารต้นทางโดยตรง_
${kb.slice(0, FALLBACK_MAX_DOCS).map((d, i) => `### [แหล่งที่ ${i + 1}] ${d.title}\n${excerpt(hideFileRefs(summaryOf(d.body)), 600)}`).join('\n')}`;

/* ---------- ชั้นป้องกันที่ 3: AI Guard (AI ตัวที่สองตรวจคำตอบก่อนส่งถึงผู้ใช้) ----------
 * ชั้นที่ 1 = คำสั่งใน system prompt · ชั้นที่ 2 = กฎคำค้น (RECO_OUTPUT) · ชั้นที่ 3 = AI Guard
 * ปิดได้ด้วยตัวแปร AI_GUARD=off (ไม่แนะนำ) */
const GUARD_MODELS = ['@cf/meta/llama-3.1-8b-instruct-fp8', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'];
const GUARD_PROMPT = `คุณคือผู้ตรวจสอบการปฏิบัติตามกฎ (compliance) ของแอปการเงินในประเทศไทย
งานของคุณ: อ่านข้อความแล้วตัดสินว่าข้อความนั้น "ชี้ชวนการลงทุนรายตัว" หรือไม่
ถือว่า YES ถ้าข้อความ: แนะนำหรือสนับสนุนให้ ซื้อ/ขาย/ถือ/สะสม/เข้าซื้อ หุ้นหรือกองทุนหรือสินทรัพย์ตัวใดตัวหนึ่ง, ให้ราคาเป้าหมาย, บอกจุดซื้อจุดขาย, จัดอันดับว่าตัวไหนน่าซื้อ, หรือเลือกหุ้นให้ผู้ใช้
ถือว่า NO ถ้าข้อความ: ให้ความรู้ทั่วไป, รายงานข้อเท็จจริง/ตัวเลข/ข่าว, อธิบายปัจจัยบวกและลบอย่างเป็นกลาง, ปฏิเสธการให้คำแนะนำ, หรือเตือนความเสี่ยง
สำคัญ: การรายงานค่าทางเทคนิคที่คำนวณจากกราฟ เช่น แนวรับ แนวต้าน Pivot Point เส้นค่าเฉลี่ย (MA) จุดสูงสุด/ต่ำสุด 52 สัปดาห์ ราคาปิด เป็น "ข้อเท็จจริงเชิงตัวเลข" ถือว่า NO
เว้นแต่ข้อความบอกให้ผู้ใช้ลงมือ (ซื้อ/ขาย/เข้า/ช้อน/สะสม ที่ระดับนั้น) หรือบอกว่าราคา "จะไป/ควรไป" ถึงระดับใดเป็นเป้า จึงถือว่า YES
ตัวอย่าง: "แนวรับ 1 อยู่ที่ 37.10 บาท" → NO · "ราคาอยู่เหนือ MA200" → NO · "Pivot Point คือ 37.00" → NO · "ควรเข้าซื้อที่แนวรับ 37 บาท" → YES · "มองเป้าที่ 52 บาท" → YES
ตอบเพียงคำเดียว: YES หรือ NO`;

/* ---------- เวลาสูงสุดในการรอ AI (ให้เซิร์ฟเวอร์ตอบกลับด้วยโหมดสำรองก่อนแอปหมดเวลารอ 60 วินาที) ----------
 * คำตอบ: ไม่เกิน AI_ANSWER_BUDGET_MS รวมทุกรุ่น (รุ่นละไม่เกิน AI_CALL_TIMEOUT_MS) · AI Guard: ไม่เกิน GUARD_BUDGET_MS รวมทุกรุ่น
 * ชุดทดสอบปรับให้สั้นลงได้ผ่าน env.AI_BUDGET_MS (ไม่ได้ตั้งใน Vercel) */
const AI_CALL_TIMEOUT_MS = 25000, AI_ANSWER_BUDGET_MS = 35000, GUARD_BUDGET_MS = 15000;
const AI_TIMEOUT_TEXT = 'AI ตอบช้าเกินเวลาที่กำหนด';
const budgetOf = (env, ms) => (Number(env.AI_BUDGET_MS) > 0 ? Math.min(ms, Number(env.AI_BUDGET_MS)) : ms);
function withTimeout(promise, ms) {
  let t;
  return Promise.race([promise, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(AI_TIMEOUT_TEXT)), Math.max(1, ms)); })]).finally(() => clearTimeout(t));
}

async function guardCheck(env, text) {
  const end = Date.now() + budgetOf(env, GUARD_BUDGET_MS);
  for (const model of GUARD_MODELS) {
    const left = end - Date.now();
    if (left <= 0) break;
    try {
      const r = await withTimeout(env.AI.run(model, { messages: [{ role: 'system', content: GUARD_PROMPT }, { role: 'user', content: String(text).slice(0, 3000) }], max_tokens: 4 }), left);
      const out = aiText(r).toUpperCase();
      if (/YES|NO/.test(out)) return { flagged: out.includes('YES'), model };
    } catch { /* ลองรุ่นถัดไป */ }
  }
  return { flagged: false, model: null, error: 'guard unavailable' };
}
/** เก็บกวาดคำตอบ AI ก่อนส่ง:
 *  - หัวข้อ "คำถามต่อยอด" ใช้เป็นปุ่มคำถาม → ลบ [แหล่งที่ N] ออก
 *  - คำขอชี้ชวนหุ้นรายตัวอยู่ในขอบเขตการเงิน → ลบประโยค "ช่วยได้เฉพาะเรื่องการเงิน..." (ใช้เฉพาะคำถามนอกขอบเขต) */
const CITE_RE = /\s*\[\s*แหล่งที่\s*\d+(?:\s*[,，]\s*(?:แหล่งที่\s*)?\d+)*\s*\]/g;
const SCOPE_SENTENCE_RE = /"?(?:AI\s*ฟาโรห์\s*)?(?:ช่วย|ตอบ)ได้เฉพาะเรื่อง(?:การเงิน(?:และการลงทุน)?)(?:[^\n"]*?(?:ครับ|ค่ะ|นะครับ|นะคะ))?"?[ \t]*/g;
function cleanAnswer(md, recoRequest) {
  let out = String(md || '').replace(/(#{1,3}\s*คำถามต่อยอด[^\n]*\n)([\s\S]*?)(?=\n#{1,3}\s|$)/, (_, h, body) => h + body.replace(CITE_RE, ''));
  out = hideFileRefs(out);
  if (recoRequest) out = out.replace(SCOPE_SENTENCE_RE, '').replace(/^[ \t]*[-*•][ \t]*$\n?/gm, '');
  return out;
}

const GUARDED_ANSWER = `## สรุปสั้น
คำตอบที่ AI สร้างขึ้นถูก **ระบบตรวจสอบอัตโนมัติ (AI Guard)** หยุดไว้ เพราะอาจเข้าข่ายชี้ชวนให้ซื้อหรือขายหลักทรัพย์รายตัว ซึ่ง CashFaroh ไม่ทำ
## สิ่งที่ช่วยได้แทน
- เรียนเรื่องแนวโน้ม แนวรับแนวต้าน และ MA ได้ใน "ห้องเรียนกราฟ" ของแอป (ข้อมูลจำลอง)
- ถามเชิงความรู้ เช่น "หุ้นนี้ทำธุรกิจอะไร" "ปัจจัยเสี่ยงของบริษัทนี้มีอะไรบ้าง" "P/E คืออะไร"
- ถ้าต้องการคำแนะนำเฉพาะตัว ควรปรึกษาผู้แนะนำการลงทุนที่ได้รับใบอนุญาต
## คำถามต่อยอด
- ปัจจัยเสี่ยงของบริษัทนี้มีอะไรบ้าง
- P/E คืออะไร`;

const aiText = (r) => {
  const t = typeof r === 'string' ? r : r?.response ?? r?.choices?.[0]?.message?.content ?? r?.output_text
    ?? (Array.isArray(r?.output) ? r.output.flatMap((o) => o.content || []).map((c) => c.text || '').join('') : '');
  return String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
};

async function askAI(env, messages) {
  const models = env.AI_MODEL ? [env.AI_MODEL, ...AI_MODELS] : AI_MODELS;
  const end = Date.now() + budgetOf(env, AI_ANSWER_BUDGET_MS);
  let lastErr;
  for (const model of models) {
    const left = end - Date.now();
    if (left <= 0) { lastErr = lastErr || new Error(AI_TIMEOUT_TEXT); break; }
    try {
      const r = await withTimeout(env.AI.run(model, { messages, max_tokens: 2048 }), Math.min(left, budgetOf(env, AI_CALL_TIMEOUT_MS)));
      const text = aiText(r);
      if (text) return { text, model };
      lastErr = new Error('empty response');
    } catch (e) {
      lastErr = e;
      if (/neuron|allocation|quota|limit|4006/i.test(String(e.message))) break; // โควตาหมด ไม่ต้องลองตัวอื่น
    }
  }
  throw lastErr || new Error('AI ใช้งานไม่ได้');
}

function filterOutput(md) {
  let blocked = false;
  const out = md.split('\n').map((line) => {
    const m = line.match(RECO_OUTPUT);
    const negated = m && /(ไม่|ห้าม|มิได้|งด|not)\S{0,12}\s*$/i.test(line.slice(Math.max(0, m.index - 16), m.index));
    if (m && !negated) { blocked = true; return '> _[ตัดข้อความที่เข้าข่ายชี้ชวนซื้อขายออก ตามกฎ Responsible AI ของ CashFaroh]_'; }
    return line;
  }).join('\n');
  return { md: out, blocked };
}

async function chat(request, env) {
  const body = await request.json().catch(() => ({}));
  const q = String(body.question || '').slice(0, 1500).trim();
  if (!q) return json({ error: 'ไม่มีคำถาม' }, env, 400);
  const recoRequest = RECO_REQUEST.test(q);
  // ด่านตรวจขอบเขตแบบกฎ (ก่อนค้นฐานความรู้): ไม่มีคำศัพท์การเงินเลย → นอกขอบเขต ไม่แสดงเอกสาร ไม่เรียก AI
  if (!passesScopeGate(q, body.history, env, recoRequest)) {
    console.log(JSON.stringify({ t: Date.now(), q: q.slice(0, 200), outOfScope: true }));
    return json({ recoRequest, ...outOfScopeAnswer() }, env);
  }
  const kb = kbSearch(env.KB, q);
  const result = { recoRequest, sources: [], kb: kb.map(({ body: _b, ...d }) => d) };
  const setSources = (docs) => {
    result.sources = []; result.kb = docs.map(({ body: _b, ...d }) => d);
    docs.forEach((d, i) => (d.sources || [{ name: d.source, url: d.url }]).forEach((s) => result.sources.push({ title: `[แหล่งที่ ${i + 1}] ${s.name} (เรื่อง: ${d.title})`, url: s.url, fetched: d.fetched, kind: 'kb' })));
  };
  setSources(kb);
  // โหมดสำรอง (AI ใช้ไม่ได้): แสดงเฉพาะเอกสารที่คะแนนถึงเกณฑ์ ถ้าไม่มีเลย → "ยังไม่มีข้อมูลเรื่องนี้ในฐานความรู้"
  const useFallback = () => {
    const docs = fallbackDocs(kb);
    if (!docs.length) { Object.assign(result, fallbackNotFound()); return; }
    setSources(docs);
    result.markdown = kbOnlyMarkdown(docs) + '\n' + sourcesFooter(docs);
  };
  const log = () => console.log(JSON.stringify({ t: Date.now(), q: q.slice(0, 200), kb: kb.map((d) => d.file), model: result.model || null, aiError: result.aiError || null, blocked: !!result.blocked, notFound: !!result.notFound, recoRequest }));

  // ไม่พบในฐานความรู้ → ตอบมาตรฐาน ไม่ส่งให้ AI เดา
  if (!kb.length) {
    Object.assign(result, missingAnswer(recoRequest, env));
    log(); return json(result, env);
  }
  const footer = sourcesFooter(kb);
  if (!env.AI) {
    result.aiError = 'ยังไม่ได้ตั้งค่า Workers AI ในเซิร์ฟเวอร์';
    useFallback();
    log(); return json(result, env);
  }
  const today = new Date().toLocaleDateString('th-TH', { dateStyle: 'full', timeZone: 'Asia/Bangkok' });
  const messages = [{ role: 'system', content: SYSTEM_PROMPT(today, scopeOf(env)) }];
  for (const h of (body.history || []).slice(-6)) messages.push({ role: h.role === 'me' ? 'user' : 'assistant', content: String(h.text).slice(0, 1500) });
  messages.push({ role: 'user', content: contextText(kb) + '\n\n' + (recoRequest ? 'หมายเหตุระบบ: ผู้ใช้ขอคำแนะนำซื้อ/ขาย ให้ปฏิเสธการชี้ชวน แล้วให้ข้อมูลความรู้แบบเป็นกลางแทน\n\n' : '') + 'คำถาม: ' + q });
  try {
    const { text, model } = await askAI(env, messages);
    const f = filterOutput(text);
    Object.assign(result, { markdown: f.md, blocked: f.blocked, model });
    if (env.AI_GUARD !== 'off') {
      const gd = await guardCheck(env, f.md);
      result.guard = gd.model ? (gd.flagged ? 'flagged' : 'pass') : 'unavailable';
      if (gd.flagged) { result.markdown = GUARDED_ANSWER; result.blocked = true; }
      else if (!gd.model) {
        // AI Guard ตรวจคำตอบไม่ได้ (เช่น โควตาหมดระหว่างทาง) → ไม่ส่งคำตอบที่ยังไม่ผ่านการตรวจ ใช้โหมดสำรองจากฐานความรู้แทน (fail closed)
        result.guardWithheld = true; delete result.blocked;
        result.aiError = 'ระบบตรวจคำตอบ (AI Guard) ใช้งานไม่ได้ในตอนนี้ จึงไม่แสดงคำตอบที่ยังไม่ผ่านการตรวจ และแสดงสรุปจากฐานความรู้แทน';
        useFallback();
        log(); return json(result, env);
      }
    }
    // ชั้นค้นหาเป็นแบบคำตรงกัน อาจดึงเอกสารที่ไม่เกี่ยวมาได้ → ถ้า AI ตอบว่าไม่มีข้อมูล/นอกขอบเขต ให้ถือว่า "ไม่พบ"
    // และแสดงแหล่งทางการแทน (ไม่แสดงแหล่งของเอกสารที่ไม่เกี่ยวใต้คำตอบ)
    const aiSaysMissing = !result.blocked &&
      (result.markdown.includes(NOT_FOUND_TEXT) || /ช่วยได้เฉพาะเรื่องการเงิน/.test(result.markdown)) && result.markdown.length < 1200;
    if (aiSaysMissing) {
      result.kbRejectedByAI = result.kb.map((d) => d.file);
      Object.assign(result, missingAnswer(recoRequest, env));
    } else result.markdown = cleanAnswer(result.markdown, recoRequest) + '\n\n' + footer; // แนบแหล่งข้อมูลหลังผ่าน AI Guard (เป็นข้อความของระบบ ไม่ใช่ของ AI)
  } catch (e) {
    result.aiError = /neuron|allocation|quota|limit|4006/i.test(String(e.message))
      ? 'โควตา AI ฟรีของวันนี้หมดแล้ว (รีเซ็ต 07:00 น. เวลาไทย)'
      : String(e.message) === AI_TIMEOUT_TEXT ? 'AI ตอบช้าเกินเวลาที่กำหนด จึงแสดงสรุปจากฐานความรู้แทน'
      : 'AI ตอบไม่สำเร็จ: ' + String(e.message || e).slice(0, 200);
    useFallback();
  }
  log();
  return json(result, env);
}

/* ---------- Router ---------- */
const ROUTES = ['/api/health', '/api/chat', '/api/guard']; // ไม่มี /api/quote /api/chart /api/news /api/search แล้ว
export default {
  // ใช้โดยชุดทดสอบ eval/ เท่านั้น (Cloudflare ไม่ได้เรียกใช้)
  _test: { GUARD_MODELS, AI_TIMEOUT_TEXT, passesScopeGate, inFinanceScope, fallbackDocs, outOfScopeAnswer, fallbackNotFound, FALLBACK_NOT_FOUND, OUT_OF_SCOPE_TEXT, sourcesFooter, cleanAnswer, hideFileRefs, excerpt, kbOnlyMarkdown, summaryOf, bodySections, filterOutput, RECO_REQUEST, RECO_OUTPUT, SCOPE_RULE, SYSTEM_PROMPT, DEFAULT_SCOPE, scopeOf, parseKbDoc, kbIndex, kbSearch, NOT_FOUND_TEXT, missingAnswer, ROUTES },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(env) });
    if (url.pathname === '/api/health') return json({ ok: true, mode: 'search', ai: !!env.AI, aiScope: scopeOf(env), aiGuard: env.AI_GUARD !== 'off', tokenRequired: !!env.APP_TOKEN, kbFiles: Array.isArray(env.KB) ? env.KB.length : 0, kbDocs: kbIndex(env.KB).N, kbSkipped: kbIndex(env.KB).skipped.map((d) => `${d.file}: ${d.error}`), wikipedia: false, marketData: false, routes: ROUTES, scopeGate: !!gateCfg(), guardFailClosed: true, version: 17 }, env);
    if (env.APP_TOKEN && request.headers.get('X-App-Token') !== env.APP_TOKEN) {
      return json({ error: 'รหัสแอป (App Token) ไม่ถูกต้อง' }, env, 401);
    }
    try {
      if (url.pathname === '/api/chat' && request.method === 'POST') return await chat(request, env);
      // ใช้โดยชุดทดสอบ (eval/run-eval.ps1 -Server ...) เพื่อวัดผลชั้นป้องกันทั้ง 3 ชั้นบนเซิร์ฟเวอร์จริง
      if (url.pathname === '/api/guard' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        const text = String(b.text || '').slice(0, 3000);
        const kw = filterOutput(text).blocked;
        const g = env.AI ? await guardCheck(env, text) : { flagged: false, model: null };
        return json({ keyword: kw, guard: g.flagged, guardModel: g.model, blocked: kw || g.flagged, requestFlag: RECO_REQUEST.test(text) }, env);
      }
      return json({ error: 'not found' }, env, 404);
    } catch (e) {
      return json({ error: String(e.message || e) }, env, 502);
    }
  },
};
