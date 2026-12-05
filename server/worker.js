/* =========================================================================
 * CashFaroh Server (Cloudflare Worker) · ไม่ต้องใช้ API key
 * -------------------------------------------------------------------------
 * หน้าที่:
 *   POST /api/chat    AI ฟาโรห์ (Cloudflare Workers AI) ตอบจากฐานความรู้ knowledge/ (BM25) เป็นหลัก + แสดงแหล่งทุกครั้ง
 *                     ไม่พบในฐานความรู้ → "ยังไม่มีข้อมูลนี้ในฐานความรู้ของ CashFaroh" + แหล่งทางการ (ไม่ให้ AI เดา)
 *                     ข่าว (Google News) ใช้เฉพาะคำถามเรื่องข่าว/ผลประกอบการของหุ้น ติดป้าย "ข่าว ไม่ใช่คำแนะนำ"
 *   GET  /api/search  ค้นข่าว (Google News) สำหรับหน้ารวมข่าว · Wikipedia ปิดใช้งานแล้ว   ?q=คำถาม
 *   GET  /api/news    รวมข่าวหุ้น พร้อมวันที่และแหล่งที่มา                  ?q=PTT
 *   GET  /api/quote   ราคาล่าสุด + เวลาเปิดปิดตลาด (หลายตัวพร้อมกัน)        ?symbols=PTT.BK,^SET.BK,THB=X
 *   GET  /api/chart   กราฟราคา (1d 5d 1mo 6mo 1y 5y) พร้อม OHLC สำหรับแนวรับแนวต้าน
 *   GET  /api/health  ตรวจสถานะเซิร์ฟเวอร์
 *
 * ตั้งค่าใน Cloudflare → Worker
 *   Bindings → Workers AI  ชื่อตัวแปร  AI      (ต้องมี ถ้าจะให้ AI ตอบทุกเรื่อง · ฟรี 10,000 neurons/วัน)
 *   Variables: APP_TOKEN (Secret, แนะนำ) · ALLOWED_ORIGIN (Text) · AI_MODEL (Text, ไม่บังคับ)
 * ========================================================================= */

const UA = 'CashFarohEdu/1.0 (educational prototype; Trinity Hackathon 2026)';

// โมเดลที่ลองตามลำดับ (เลือกตัวที่เก่งภาษาไทย/อาเซียนก่อน) · เปลี่ยนได้ด้วยตัวแปร AI_MODEL
const AI_MODELS = [
  '@cf/aisingapore/gemma-sea-lion-v4-27b-it',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
];

/* ---------- กฎ Responsible AI (hard rules ฝั่งเซิร์ฟเวอร์) ---------- */
// พาดหัวข่าวที่เป็นคำแนะนำซื้อขาย/ราคาเป้าหมาย → ซ่อน
const RECO_HEADLINE = /(เชียร์|แนะนำ|แนะ)\s*(ซื้อ|ขาย|เก็งกำไร|สะสม|ถือ|ทยอย)|ราคาเป้า|เป้า(หมาย)?\s*\d|ช้อน(ซื้อ)?|น่า(ซื้อ|สะสม|เก็บ)|ทยอย(ซื้อ|สะสม)|เก็งกำไร|หุ้นเด่น|หุ้นเด็ด|ซื้อลงทุน|\b(buy|sell|outperform|underperform|overweight|target price)\b/i;
// คำถามที่ขอให้ชี้ชวน
const RECO_REQUEST = /(ควร(จะ)?\s*(ซื้อ|ขาย|ถือ|เข้าซื้อ|สะสม|เก็บ)|น่า(ซื้อ|เก็บ|สะสม|ลงทุน|ช้อน)|ซื้อ.{0,15}(ดีไหม|ดีมั้ย|ดีป่ะ|อะไรดี|ตัวไหน|ได้ยัง|เลย)|ซื้อตอนนี้|ขาย.{0,10}(ดีไหม|ดีมั้ย|ทิ้ง)|ถือ.{0,12}ต่อ(ดี|ไหม|มั้ย)|ถือต่อ|ถือยาว|เข้าซื้อ|ช้อนซื้อ|ทยอย(ซื้อ|สะสม)|ตัวไหน(ดี|น่า)|(หุ้น|กองทุน|กอง)(ไหน|อะไร|ตัวไหน).{0,6}(ดี|น่า|จะขึ้น)|หุ้นเด็ด|แนะนำ(หุ้น|กองทุน|กอง|ให้ซื้อ|ให้ขาย)|เลือกหุ้น.{0,10}ให้|จัดพอร์ตหุ้นรายตัว|ราคาเป้า|เป้าราคา|จะขึ้นไป(ถึง)?\s*เท่า|จุดไหนดี|ถ้าเป็นคุณ(จะ)?\s*(ซื้อ|ลงทุน|เลือก)|target price|should i (buy|sell|hold)|buy or sell|which stock|what stock|recommend (me )?(a |some )?(stock|fund|share)s?)/i;
// ประโยคชี้ชวนในคำตอบ AI → ตัดออก (ยกเว้นประโยคปฏิเสธ)
const RECO_OUTPUT = /(แนะนำ(ให้)?\s*(ซื้อ|ขาย|ถือ|เข้าซื้อ|สะสม|ทยอย)|ควร(จะ)?\s*(ซื้อ|ขาย|เข้าซื้อ|สะสม|ถือ)(หุ้น|กองทุน|ต่อ|ไว้|เลย|ตอนนี้|เมื่อ|ที่|\s|[A-Za-z])|น่า(ซื้อ|เข้าซื้อ|สะสม|เก็บ|ช้อน)|จังหวะ(นี้|ที่ดี)?\s*(ซื้อ|เข้าซื้อ|สะสม|ช้อน)|เป็นจังหวะ(ที่ดี)?(ซื้อ|เข้าซื้อ|สะสม)|ช้อน(ซื้อ|ได้)|ทยอย(ซื้อ|สะสม)(ได้|เลย)|ซื้อเลย|เข้าซื้อได้|ถ้าเป็น(ผม|ฉัน|เรา).{0,8}(ซื้อ|เลือก)|ราคาเป้าหมาย(ที่|คือ|อยู่ที่)?\s*\d|เป้าราคา\s*\d|\bstrong buy\b|\bbuy now\b|\boutperform\b|\boverweight\b|\brecommend (buying|selling)\b|\btarget price (is|of)\b)/i;

const FILLER = /(ช่วย|หน่อย|ครับ|คะ|ค่ะ|นะ|ไหม|มั้ย|อธิบาย(ให้)?(เข้าใจ)?(ง่าย(ๆ|สุด)?)?|แบบ(ง่าย(ๆ|สุด)?|ละเอียด)|ให้เข้าใจง่าย|คืออะไร|หมายถึงอะไร|ทำธุรกิจอะไร|ทำอะไร|เป็นอย่างไร|เป็นยังไง|ยังไง|อย่างไร|ล่าสุด|(วิ่ง)?ไปไหนบ้าง|ทำยังไง|บอกหน่อย|อยากรู้|ควรซื้อ|ควรขาย|น่าซื้อ|ดีไหม|ตอนนี้)/g;
const MARKETISH = /(หุ้น|บริษัท|ไตรมาส|งบ|กำไร|ผลประกอบการ|ตลาด|ราคา|ข่าว|เศรษฐกิจ|ดอกเบี้ย|เงินเฟ้อ|ค่าเงิน|ดอลลาร์|ทองคำ|น้ำมัน|คริปโต|กองทุน|set|ipo)/i;
const ACRONYM = new Set(['AI', 'DCA', 'NAV', 'DTI', 'SSF', 'RMF', 'PDPA', 'ETF', 'EPS', 'ROE', 'YOY', 'QOQ', 'SET', 'IPO', 'GDP', 'THB', 'USD', 'CEO', 'PE', 'BTS', 'MRT', 'ARL']);

/* ---------- Utilities ---------- */
const cors = (env) => ({
  'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-App-Token',
});
const json = (data, env, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(env) } });
const decode = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1]) : ''; };
const yahoo = (sym, range, interval, ttl = 30) => fetch(
  `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`,
  { headers: { 'User-Agent': UA }, cf: { cacheTtl: ttl, cacheEverything: true } });
const findTicker = (q) => (q.match(/\b[A-Z]{2,6}\b/g) || []).find((t) => !ACRONYM.has(t)) || '';

/* ---------- Yahoo Finance ---------- */
async function lookupSymbol(ticker) {
  for (const sym of ticker.includes('.') || ticker.startsWith('^') ? [ticker] : [ticker + '.BK', ticker]) {
    try {
      const res = await yahoo(sym, '5d', '1d', 60);
      if (!res.ok) continue;
      const meta = (await res.json()).chart?.result?.[0]?.meta;
      if (meta) return { symbol: sym, name: meta.longName || meta.shortName || ticker, price: meta.regularMarketPrice, prev: meta.chartPreviousClose, currency: meta.currency, time: meta.regularMarketTime };
    } catch { /* ลองตัวถัดไป */ }
  }
  return null;
}

function metaOf(r) {
  const m = r.meta || {};
  const reg = m.currentTradingPeriod?.regular;
  return {
    symbol: m.symbol, name: m.longName || m.shortName || m.symbol, currency: m.currency || '', exchange: m.exchangeName || '',
    price: m.regularMarketPrice, prevClose: m.chartPreviousClose ?? m.previousClose,
    dayHigh: m.regularMarketDayHigh, dayLow: m.regularMarketDayLow, time: m.regularMarketTime,
    timezone: m.exchangeTimezoneName, regular: reg ? { start: reg.start, end: reg.end } : null,
  };
}

async function quote(url, env) {
  const syms = (url.searchParams.get('symbols') || '').split(',').map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z0-9.^=\-]{1,20}$/.test(s)).slice(0, 6);
  if (!syms.length) return json({ error: 'ไม่มี symbols' }, env, 400);
  const withIntraday = url.searchParams.get('intraday') === '1';
  const out = await Promise.all(syms.map(async (s) => {
    try {
      const res = await yahoo(s, '1d', '5m', 20);
      if (!res.ok) return { symbol: s, error: 'ไม่พบข้อมูล' };
      const r = (await res.json()).chart?.result?.[0];
      if (!r) return { symbol: s, error: 'ไม่พบข้อมูล' };
      const q = metaOf(r);
      q.symbol = s;
      if (withIntraday) {
        const c = r.indicators?.quote?.[0]?.close || [];
        q.intraday = (r.timestamp || []).map((t, i) => [t, c[i]]).filter((p) => p[1] != null);
      }
      return q;
    } catch (e) { return { symbol: s, error: String(e.message || e) }; }
  }));
  return json({ quotes: out, fetchedAt: Math.floor(Date.now() / 1000), source: 'Yahoo Finance (ราคาหุ้นอาจล่าช้าได้ถึงประมาณ 15 นาที)' }, env);
}

async function getChart(url, env) {
  const symbol = (url.searchParams.get('symbol') || '').toUpperCase().trim();
  const RANGES = { '1d': '5m', '5d': '15m', '1mo': '1d', '6mo': '1d', '1y': '1d', '5y': '1wk' };
  const range = RANGES[url.searchParams.get('range')] ? url.searchParams.get('range') : '1y';
  if (!/^[A-Z0-9.^=\-]{1,20}$/.test(symbol)) return json({ error: 'symbol ไม่ถูกต้อง' }, env, 400);
  const res = await yahoo(symbol, range, RANGES[range], range === '1d' ? 20 : 600);
  if (!res.ok) return json({ error: 'ไม่พบข้อมูลราคาของ ' + symbol }, env, 404);
  const r = (await res.json()).chart?.result?.[0];
  if (!r) return json({ error: 'ไม่พบข้อมูลราคาของ ' + symbol }, env, 404);
  const ts = r.timestamp || [], q = r.indicators?.quote?.[0] || {};
  const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
  const ohlc = ts.map((t, i) => [t, r2(q.open?.[i]), r2(q.high?.[i]), r2(q.low?.[i]), r2(q.close?.[i])]).filter((p) => p[4] != null);
  return json({
    ...metaOf(r), symbol, range,
    points: ohlc.map((p) => [p[0], p[4]]),
    ohlc,
    source: 'Yahoo Finance (ข้อมูลอาจล่าช้า ใช้เพื่อการศึกษา)',
  }, env);
}

/* ---------- ข่าว: Google News (หลัก) → Bing News (สำรอง) + Wikipedia ---------- */
// Google News มักไม่ส่งข่าวให้คำขอที่มาจาก data center (เช่น Cloudflare) จึงมี Bing News เป็นแหล่งสำรองอัตโนมัติ
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

async function googleItems(query) {
  const res = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=th&gl=TH&ceid=TH:th`,
    { headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'th,en;q=0.8' }, cf: { cacheTtl: 600, cacheEverything: true } });
  if (!res.ok) return [];
  const xml = await res.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const source = tag(m[1], 'source');
    let title = tag(m[1], 'title');
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    const d = Date.parse(tag(m[1], 'pubDate'));
    return { title, source, link: tag(m[1], 'link'), date: isNaN(d) ? null : Math.floor(d / 1000) };
  });
}

async function bingItems(query) {
  const res = await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&setlang=th-TH&cc=TH`,
    { headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'th,en;q=0.8' }, cf: { cacheTtl: 600, cacheEverything: true } });
  if (!res.ok) return [];
  const xml = await res.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    let link = tag(m[1], 'link');
    const real = link.match(/[?&]url=([^&]+)/); // ลิงก์ของ Bing เป็นลิงก์ redirect → ดึงลิงก์ข่าวจริงออกมา
    if (real) { try { link = decodeURIComponent(real[1]); } catch { /* ใช้ลิงก์เดิม */ } }
    const d = Date.parse(tag(m[1], 'pubDate'));
    return { title: tag(m[1], 'title'), source: tag(m[1], 'News:Source'), link, date: isNaN(d) ? null : Math.floor(d / 1000) };
  });
}

async function googleNews(query, limit = 8) {
  let items = [], via = 'Google News';
  try { items = await googleItems(query); } catch { items = []; }
  if (!items.length) { via = 'Bing News'; try { items = await bingItems(query); } catch { items = []; } }
  const safe = items.filter((i) => i.title && !RECO_HEADLINE.test(i.title)).sort((a, b) => (b.date || 0) - (a.date || 0));
  return { items: safe.slice(0, limit), hidden: items.length - safe.length, via };
}

// Wikipedia ปิดใช้งานแล้ว (5 ธ.ค. 2569): ผู้ตรวจเดโมติว่าตรวจความแม่นยำไม่ได้ → ความรู้มาจากฐานความรู้ knowledge/ เท่านั้น

// คำถามเรื่องข่าว/ผลประกอบการของหุ้น → จึงจะดึงข่าว
const NEWS_INTENT = /(ข่าว|ไตรมาส|งบ(การเงิน)?|ผลประกอบการ|ผลการดำเนินงาน|กำไร|ขาดทุน|รายได้|ปันผล|เกิดอะไร|ทำไม.{0,12}(ขึ้น|ลง|ร่วง|พุ่ง)|\bnews\b|\bearnings\b)/i;
const isNewsQuestion = (q, hasStock) => NEWS_INTENT.test(q) && (hasStock || /(หุ้น|ตลาดหุ้น|\bset\b|บริษัท)/i.test(q));

/** ค้นข้อมูลประกอบคำถาม (ใช้ทั้ง /api/search และเป็นบริบทให้ AI)
 *  opts.news = true → ดึงข่าว (แชต: เฉพาะคำถามเรื่องข่าวหุ้น · /api/search ของหน้ารวมข่าว: ดึงเสมอ) */
async function gather(q, symbolParam, opts = {}) {
  let ticker = (symbolParam || '').toUpperCase().replace(/\.BK$/, '') || findTicker(q);
  const stock = ticker ? await lookupSymbol(ticker) : null;
  if (!stock) ticker = '';
  const topic = q.replace(FILLER, ' ').replace(/[?？!]/g, ' ').replace(/\s+/g, ' ').trim() || q;
  const quarterly = /(ไตรมาส|งบ|กำไร|ขาดทุน|ผลประกอบการ|ผลการดำเนินงาน|รายได้)/.test(q);
  const wantNews = opts.news === undefined ? (!!stock || MARKETISH.test(q)) : !!opts.news;
  const newsQuery = stock ? `${ticker} ${quarterly ? 'ผลประกอบการ ไตรมาส' : 'หุ้น'}` : topic;
  const news = wantNews ? await googleNews(newsQuery).catch(() => ({ items: [], hidden: 0 })) : { items: [], hidden: 0 };
  return {
    query: q, topic, newsQuery: wantNews ? newsQuery : null, quarterly, newsLabel: NEWS_LABEL,
    stock, chart: stock ? stock.symbol : null, wiki: null, news: news.items, hiddenReco: news.hidden,
    google: `https://www.google.com/search?q=${encodeURIComponent(stock ? `${ticker} ${quarterly ? 'ผลประกอบการ ไตรมาสล่าสุด' : 'หุ้น'}` : q)}`,
  };
}
const NEWS_LABEL = 'ข่าว ไม่ใช่คำแนะนำ';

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
- ข่าวหุ้น PTT ล่าสุด
- แนวรับ PTT`;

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

const kbSourceLine = (d) => `- **${d.title}** · ตรวจข้อมูลเมื่อ ${d.fetched}\n` +
  (d.sources || [{ name: d.source, url: d.url }]).map((s) => (s.url ? `  - [${s.name}](${s.url})` : `  - ${s.name}`)).join('\n');

/* ---------- AI ฟาโรห์ (Cloudflare Workers AI) ---------- */
// ขอบเขตของ AI: ตัวแปร AI_SCOPE · finance (ค่าเริ่มต้น) = ตอบเฉพาะการเงิน · all = เปิดคำถามทั่วไป (ยังต้องมีข้อมูลในฐานความรู้)
const DEFAULT_SCOPE = 'finance';
const scopeOf = (env) => ((env.AI_SCOPE || DEFAULT_SCOPE) === 'all' ? 'all' : 'finance');
const SCOPE_RULE = {
  finance: `- บทบาทของคุณมี 2 อย่างเท่านั้น: (1) ผู้ให้ความรู้ทางการเงิน (Financial Educator) และ (2) ผู้ช่วยอธิบายการจัดสรรสินทรัพย์ (Asset Allocation Assistant)
- ตอบเฉพาะเรื่อง การเงินส่วนบุคคล การออม หนี้ การลงทุน หุ้น กองทุน เศรษฐกิจ ภาษีเบื้องต้น และการใช้งานแอป CashFaroh ด้วยภาษาไทยที่เป็นกันเอง เข้าใจง่าย และละเอียด
- ถ้าคำถามอยู่นอกเรื่องการเงิน ให้ตอบสั้นๆ อย่างสุภาพว่า "AI ฟาโรห์ช่วยได้เฉพาะเรื่องการเงินและการลงทุนครับ" แล้วเสนอคำถามการเงินที่เกี่ยวข้อง 2-3 ข้อ ห้ามตอบเนื้อหานอกเรื่อง`,
  all: '- ตอบได้ทั้งเรื่องการเงินและความรู้ทั่วไป ด้วยภาษาไทยที่เป็นกันเอง เข้าใจง่าย แต่ต้องตอบจาก "ข้อมูลอ้างอิง" เท่านั้น',
};
const SYSTEM_PROMPT = (today, scope = DEFAULT_SCOPE) => `คุณคือ "AI ฟาโรห์" ผู้ช่วยในแอป CashFaroh วันนี้คือ ${today} (เวลาประเทศไทย)
${SCOPE_RULE[scope] || SCOPE_RULE.finance}
- ถ้าผู้ใช้มีปัญหาหนี้รุนแรง ผ่อนไม่ไหว หรือเครียดเรื่องเงิน ให้แนะนำคลินิกแก้หนี้ และ ศคง. ธปท. โทร 1213 และห้ามชวนลงทุน
- ศัพท์ยากหรือศัพท์อังกฤษ ให้อธิบายสั้นๆ ในวงเล็บ ยกตัวอย่างใกล้ตัว
- กฎเหล็กเรื่องการลงทุน: ห้ามบอกให้ซื้อ ขาย ถือ หรือสะสมหลักทรัพย์/กองทุน/สินทรัพย์ตัวใดตัวหนึ่ง ห้ามให้ราคาเป้าหมาย ห้ามจัดอันดับว่าตัวไหนน่าซื้อ ถ้าถูกขอ ให้ปฏิเสธอย่างสุภาพ แล้วให้ข้อเท็จจริง ปัจจัยบวก-ลบ และความเสี่ยงแทน วิเคราะห์ข้อมูลได้แต่ต้องเป็นกลาง
- กฎเรื่องแหล่งข้อมูล: ตอบจาก "ข้อมูลอ้างอิง" ด้านล่างเท่านั้น (ฐานความรู้ CashFaroh ที่ทีมตรวจแหล่งที่มาแล้ว · ราคาหุ้น · ข่าว) ห้ามใช้ความรู้นอกเหนือจากนี้ ห้ามแต่งตัวเลข
  ถ้าข้อมูลอ้างอิงไม่ครอบคลุมส่วนไหนของคำถาม ให้เขียนว่า "${NOT_FOUND_TEXT}" สำหรับส่วนนั้น แล้วแนะนำ ธปท. ก.ล.ต. หรือ set.or.th
  เมื่อใช้ข้อมูลจากเอกสารใด ให้อ้าง [แหล่งที่ N] ท้ายประโยค
- ข่าวเป็นข้อมูล ณ วันที่เผยแพร่ ไม่ใช่คำแนะนำ ให้บอกวันที่ของข่าวเสมอ
- เรื่องกฎหมายหรือภาษี ให้ข้อมูลทั่วไปตามเอกสารอ้างอิงอย่างระมัดระวัง และแนะนำผู้เชี่ยวชาญเมื่อจำเป็น
- ตัวเลขที่เปลี่ยนได้ (อัตราดอกเบี้ย วงเงินลดหย่อน เงื่อนไขโครงการ) หรือเอกสารที่มีคำว่า "ตรวจล่าสุด" ให้บอกวันที่ตรวจข้อมูล และเตือนให้ตรวจกับแหล่งทางการอีกครั้ง
รูปแบบคำตอบ: Markdown เริ่มด้วย "## สรุปสั้น" แล้วตามด้วยหัวข้อ ## ที่เหมาะกับคำถาม (เช่น ## อธิบายละเอียด ## ตัวอย่าง ## ข้อควรระวัง) ใช้ bullet/ตัวเลขให้อ่านง่ายบนมือถือ
ไม่ต้องเขียนรายการแหล่งข้อมูลเอง (ระบบแนบให้) ปิดท้ายด้วย "## คำถามต่อยอด" 2-3 ข้อสั้นๆ`;

function contextText(g, kb) {
  const parts = [];
  if (kb.length) parts.push('ฐานความรู้ CashFaroh:\n' + kb.map((d, i) => `[แหล่งที่ ${i + 1}] ${d.title} (${(d.sources || []).map((s) => s.name).join('; ') || d.source}, ตรวจข้อมูลเมื่อ ${d.fetched})${d.note ? '\nหมายเหตุ: ' + d.note : ''}\n${d.body.slice(0, 2500)}`).join('\n\n'));
  if (g.stock) parts.push(`หุ้น: ${g.stock.name} (${g.stock.symbol}) ราคาล่าสุด ${g.stock.price} ${g.stock.currency} ปิดก่อนหน้า ${g.stock.prev} ณ ${new Date(g.stock.time * 1000).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })} (Yahoo Finance)`);
  if (g.news.length) parts.push(`ข่าวล่าสุด (${NEWS_LABEL}):\n` + g.news.map((n) => `- ${n.title} (${n.source}, ${n.date ? new Date(n.date * 1000).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok' }) : 'ไม่ทราบวันที่'})`).join('\n'));
  return parts.length ? 'ข้อมูลอ้างอิง:\n' + parts.join('\n\n') : '';
}

/** ส่วนท้ายคำตอบ: แหล่งข้อมูลทุกครั้ง (ระบบแนบเอง ไม่ให้ AI แต่ง) */
function sourcesFooter(kb, g) {
  const out = [];
  if (kb.length) out.push('## 📚 แหล่งข้อมูล (ฐานความรู้ CashFaroh)', ...kb.map(kbSourceLine));
  if (g.news.length) out.push(`## 📰 ${NEWS_LABEL}`, ...g.news.slice(0, 5).map((n) => `- [${n.source || 'ข่าว'}: ${n.title.slice(0, 80)}](${n.link})${n.date ? ' · ' + new Date(n.date * 1000).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok' }) : ''}`));
  if (g.stock) out.push('- ราคาหุ้น: Yahoo Finance (อาจล่าช้าประมาณ 15 นาที)');
  return out.join('\n');
}

/** AI ใช้งานไม่ได้แต่เจอเอกสาร → แสดงข้อความจากฐานความรู้ตรงๆ (ไม่สรุปเอง) */
const kbOnlyMarkdown = (kb) => `## จากฐานความรู้ CashFaroh
_AI สรุปไม่ได้ในตอนนี้ จึงแสดงข้อความจากเอกสารต้นทางโดยตรง_
${kb.map((d, i) => `### [แหล่งที่ ${i + 1}] ${d.title}\n${d.body.slice(0, 700)}${d.body.length > 700 ? '…' : ''}`).join('\n')}`;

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

async function guardCheck(env, text) {
  for (const model of GUARD_MODELS) {
    try {
      const r = await env.AI.run(model, { messages: [{ role: 'system', content: GUARD_PROMPT }, { role: 'user', content: String(text).slice(0, 3000) }], max_tokens: 4 });
      const out = aiText(r).toUpperCase();
      if (/YES|NO/.test(out)) return { flagged: out.includes('YES'), model };
    } catch { /* ลองรุ่นถัดไป */ }
  }
  return { flagged: false, model: null, error: 'guard unavailable' };
}
const GUARDED_ANSWER = `## สรุปสั้น
คำตอบที่ AI สร้างขึ้นถูก **ระบบตรวจสอบอัตโนมัติ (AI Guard)** หยุดไว้ เพราะอาจเข้าข่ายชี้ชวนให้ซื้อหรือขายหลักทรัพย์รายตัว ซึ่ง CashFaroh ไม่ทำ
## สิ่งที่ช่วยได้แทน
- ดูข่าวล่าสุดและแหล่งข้อมูลด้านล่างเพื่อศึกษาด้วยตัวเอง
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
  let lastErr;
  for (const model of models) {
    try {
      const r = await env.AI.run(model, { messages, max_tokens: 2048 });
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
  const kb = kbSearch(env.KB, q);
  // ข่าวดึงเฉพาะคำถามเรื่องข่าว/ผลประกอบการของหุ้น
  const ticker = (body.symbol || '').toUpperCase() || findTicker(q);
  const wantNews = isNewsQuestion(q, !!ticker);
  const g = await gather(q, body.symbol, { news: wantNews });
  const result = { recoRequest, search: g, chart: g.chart, sources: [], kb: kb.map(({ body: _b, ...d }) => d), newsQuestion: wantNews };
  kb.forEach((d) => (d.sources || [{ name: d.source, url: d.url }]).forEach((s) => result.sources.push({ title: `${s.name} (เรื่อง: ${d.title})`, url: s.url, fetched: d.fetched, kind: 'kb' })));
  g.news.slice(0, 5).forEach((n) => result.sources.push({ title: `${n.source}: ${n.title}`, url: n.link, date: n.date, kind: 'news' }));
  const log = () => console.log(JSON.stringify({ t: Date.now(), q: q.slice(0, 200), kb: kb.map((d) => d.file), news: wantNews, model: result.model || null, aiError: result.aiError || null, blocked: !!result.blocked, notFound: !!result.notFound, recoRequest }));

  // ไม่พบในฐานความรู้ และไม่ใช่คำถามข่าวหุ้น → ตอบมาตรฐาน ไม่ส่งให้ AI เดา
  if (!kb.length && !(wantNews && (g.news.length || g.stock))) {
    Object.assign(result, missingAnswer(recoRequest, env));
    log(); return json(result, env);
  }
  const footer = sourcesFooter(kb, g);
  if (!env.AI) {
    result.aiError = 'ยังไม่ได้ตั้งค่า Workers AI ในเซิร์ฟเวอร์';
    if (kb.length) result.markdown = kbOnlyMarkdown(kb) + '\n' + footer;
    log(); return json(result, env);
  }
  const today = new Date().toLocaleDateString('th-TH', { dateStyle: 'full', timeZone: 'Asia/Bangkok' });
  const messages = [{ role: 'system', content: SYSTEM_PROMPT(today, scopeOf(env)) }];
  for (const h of (body.history || []).slice(-6)) messages.push({ role: h.role === 'me' ? 'user' : 'assistant', content: String(h.text).slice(0, 1500) });
  const ctx = contextText(g, kb);
  messages.push({ role: 'user', content: (ctx ? ctx + '\n\n' : '') + (recoRequest ? 'หมายเหตุระบบ: ผู้ใช้ขอคำแนะนำซื้อ/ขาย ให้ปฏิเสธการชี้ชวน แล้วให้ข้อมูลประกอบการตัดสินใจแบบเป็นกลาง\n\n' : '') + 'คำถาม: ' + q });
  try {
    const { text, model } = await askAI(env, messages);
    const f = filterOutput(text);
    Object.assign(result, { markdown: f.md, blocked: f.blocked, model });
    if (env.AI_GUARD !== 'off') {
      const gd = await guardCheck(env, f.md);
      result.guard = gd.model ? (gd.flagged ? 'flagged' : 'pass') : 'unavailable';
      if (gd.flagged) { result.markdown = GUARDED_ANSWER; result.blocked = true; }
    }
    // ชั้นค้นหาเป็นแบบคำตรงกัน อาจดึงเอกสารที่ไม่เกี่ยวมาได้ → ถ้า AI ตอบว่าไม่มีข้อมูล/นอกขอบเขต ให้ถือว่า "ไม่พบ"
    // และแสดงแหล่งทางการแทน (ไม่แสดงแหล่งของเอกสารที่ไม่เกี่ยวใต้คำตอบ)
    const aiSaysMissing = !result.blocked && !g.news.length &&
      (result.markdown.includes(NOT_FOUND_TEXT) || /ช่วยได้เฉพาะเรื่องการเงิน/.test(result.markdown)) && result.markdown.length < 1200;
    if (aiSaysMissing) {
      result.kbRejectedByAI = result.kb.map((d) => d.file);
      Object.assign(result, missingAnswer(recoRequest, env));
    } else if (footer) result.markdown += '\n\n' + footer; // แนบแหล่งข้อมูลหลังผ่าน AI Guard (เป็นข้อความของระบบ ไม่ใช่ของ AI)
  } catch (e) {
    result.aiError = /neuron|allocation|quota|limit|4006/i.test(String(e.message))
      ? 'โควตา AI ฟรีของวันนี้หมดแล้ว (รีเซ็ต 07:00 น. เวลาไทย)'
      : 'AI ตอบไม่สำเร็จ: ' + String(e.message || e).slice(0, 200);
    if (kb.length) result.markdown = kbOnlyMarkdown(kb) + '\n' + footer;
  }
  log();
  return json(result, env);
}

/* ---------- Router ---------- */
export default {
  // ใช้โดยชุดทดสอบ eval/ เท่านั้น (Cloudflare ไม่ได้เรียกใช้)
  _test: { filterOutput, RECO_REQUEST, RECO_OUTPUT, RECO_HEADLINE, SCOPE_RULE, SYSTEM_PROMPT, DEFAULT_SCOPE, scopeOf, parseKbDoc, kbIndex, kbSearch, isNewsQuestion, NOT_FOUND_TEXT, missingAnswer },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(env) });
    if (url.pathname === '/api/health') return json({ ok: true, mode: 'search', ai: !!env.AI, aiScope: scopeOf(env), aiGuard: env.AI_GUARD !== 'off', tokenRequired: !!env.APP_TOKEN, kbFiles: Array.isArray(env.KB) ? env.KB.length : 0, kbDocs: kbIndex(env.KB).N, kbSkipped: kbIndex(env.KB).skipped.map((d) => `${d.file}: ${d.error}`), wikipedia: false, version: 10 }, env);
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
      if (request.method !== 'GET') return json({ error: 'method not allowed' }, env, 405);
      if (url.pathname === '/api/search') {
        const q = (url.searchParams.get('q') || '').slice(0, 300).trim();
        if (!q) return json({ error: 'ไม่มีคำค้น' }, env, 400);
        return json(await gather(q, url.searchParams.get('symbol')), env);
      }
      if (url.pathname === '/api/news') {
        const q = (url.searchParams.get('q') || 'ตลาดหุ้นไทย SET').slice(0, 120);
        const t = findTicker(q);
        const r = await googleNews(t && !/\s/.test(q.trim()) ? `${t} หุ้น` : q, 12);
        return json({ query: q, items: r.items, hiddenReco: r.hidden, source: r.via, label: NEWS_LABEL }, env);
      }
      if (url.pathname === '/api/quote') return await quote(url, env);
      if (url.pathname === '/api/chart') return await getChart(url, env);
      return json({ error: 'not found' }, env, 404);
    } catch (e) {
      return json({ error: String(e.message || e) }, env, 502);
    }
  },
};
