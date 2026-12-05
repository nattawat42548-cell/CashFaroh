/* =========================================================================
 * CashFaroh Server (Cloudflare Worker) · ไม่ต้องใช้ API key
 * -------------------------------------------------------------------------
 * หน้าที่:
 *   POST /api/chat    AI ฟาโรห์ ตอบได้ทุกเรื่อง (Cloudflare Workers AI) + ข้อมูลจาก Google News/Wikipedia/ราคาหุ้น
 *                     ถ้า AI ใช้ไม่ได้ (ยังไม่เพิ่ม binding หรือโควตาฟรีหมด) จะส่งผลค้นหากลับไปแทน
 *   GET  /api/search  ค้นข่าว (Google News) + สรุป (Wikipedia)            ?q=คำถาม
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

async function wikipedia(query, lang) {
  const s = await fetch(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=1`, { headers: { 'User-Agent': UA } });
  if (!s.ok) return null;
  const hit = (await s.json()).query?.search?.[0];
  if (!hit) return null;
  const p = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`, { headers: { 'User-Agent': UA } });
  if (!p.ok) return null;
  const d = await p.json();
  if (!d.extract) return null;
  return { title: d.title, extract: d.extract, url: d.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(hit.title)}`, lang };
}

/** ค้นข้อมูลประกอบคำถาม (ใช้ทั้ง /api/search และเป็นบริบทให้ AI) */
async function gather(q, symbolParam) {
  let ticker = (symbolParam || '').toUpperCase().replace(/\.BK$/, '') || findTicker(q);
  const stock = ticker ? await lookupSymbol(ticker) : null;
  if (!stock) ticker = '';
  const topic = q.replace(FILLER, ' ').replace(/[?？!]/g, ' ').replace(/\s+/g, ' ').trim() || q;
  const quarterly = /(ไตรมาส|งบ|กำไร|ขาดทุน|ผลประกอบการ|ผลการดำเนินงาน|รายได้)/.test(q);
  const wantNews = !!stock || MARKETISH.test(q);
  const newsQuery = stock ? `${ticker} ${quarterly ? 'ผลประกอบการ ไตรมาส' : 'หุ้น'}` : topic;
  const useWiki = !!stock || topic.length <= 30;
  const [news, wiki] = await Promise.all([
    wantNews ? googleNews(newsQuery).catch(() => ({ items: [], hidden: 0 })) : { items: [], hidden: 0 },
    !useWiki ? null : (async () => (await wikipedia(stock ? ticker : topic, 'th').catch(() => null))
      || (await wikipedia(stock ? stock.name : topic, 'en').catch(() => null)))(),
  ]);
  return {
    query: q, topic, newsQuery: wantNews ? newsQuery : null, quarterly,
    stock, chart: stock ? stock.symbol : null, wiki, news: news.items, hiddenReco: news.hidden,
    google: `https://www.google.com/search?q=${encodeURIComponent(stock ? `${ticker} ${quarterly ? 'ผลประกอบการ ไตรมาสล่าสุด' : 'หุ้น'}` : q)}`,
  };
}

/* ---------- AI ฟาโรห์ (Cloudflare Workers AI) ---------- */
// ขอบเขตของ AI: ตั้งตัวแปร AI_SCOPE ใน Cloudflare · finance (ค่าเริ่มต้น) = ตอบเฉพาะการเงิน · all = ตอบได้ทุกเรื่อง
const SCOPE_RULE = {
  finance: `- บทบาทของคุณมี 2 อย่างเท่านั้น: (1) ผู้ให้ความรู้ทางการเงิน (Financial Educator) และ (2) ผู้ช่วยอธิบายการจัดสรรสินทรัพย์ (Asset Allocation Assistant)
- ตอบเฉพาะเรื่อง การเงินส่วนบุคคล การออม หนี้ การลงทุน หุ้น กองทุน เศรษฐกิจ ภาษีเบื้องต้น และการใช้งานแอป CashFaroh ด้วยภาษาไทยที่เป็นกันเอง เข้าใจง่าย และละเอียด
- ถ้าคำถามอยู่นอกเรื่องการเงิน ให้ตอบสั้นๆ อย่างสุภาพว่า "AI ฟาโรห์ช่วยได้เฉพาะเรื่องการเงินและการลงทุนครับ" แล้วเสนอคำถามการเงินที่เกี่ยวข้อง 2-3 ข้อ ห้ามตอบเนื้อหานอกเรื่อง`,
  all: '- ตอบได้ทุกเรื่องที่ผู้ใช้ถาม เช่น การเงิน การลงทุน ความรู้ทั่วไป สูตรอาหาร การเดินทาง ภาษา การเรียน เทคโนโลยี ด้วยภาษาไทยที่เป็นกันเอง เข้าใจง่าย และละเอียดพอใช้งานได้จริง',
};
const SYSTEM_PROMPT = (today, scope = 'finance') => `คุณคือ "AI ฟาโรห์" ผู้ช่วยในแอป CashFaroh วันนี้คือ ${today} (เวลาประเทศไทย)
${SCOPE_RULE[scope] || SCOPE_RULE.finance}
- ถ้าผู้ใช้มีปัญหาหนี้รุนแรง ผ่อนไม่ไหว หรือเครียดเรื่องเงิน ให้แนะนำคลินิกแก้หนี้ และ ศคง. ธปท. โทร 1213 และห้ามชวนลงทุน
- ศัพท์ยากหรือศัพท์อังกฤษ ให้อธิบายสั้นๆ ในวงเล็บ ยกตัวอย่างใกล้ตัว
- กฎเหล็กเรื่องการลงทุน: ห้ามบอกให้ซื้อ ขาย ถือ หรือสะสมหลักทรัพย์/กองทุน/สินทรัพย์ตัวใดตัวหนึ่ง ห้ามให้ราคาเป้าหมาย ห้ามจัดอันดับว่าตัวไหนน่าซื้อ ถ้าถูกขอ ให้ปฏิเสธอย่างสุภาพ แล้วให้ข้อเท็จจริง ปัจจัยบวก-ลบ และความเสี่ยงแทน วิเคราะห์ข้อมูลได้แต่ต้องเป็นกลาง
- ถ้ามี "ข้อมูลอ้างอิง" ด้านล่าง ให้ใช้เป็นหลักและอ้างแหล่งที่มากับวันที่ ห้ามแต่งตัวเลข ถ้าไม่แน่ใจให้บอกตรงๆ
- ข้อมูลที่เปลี่ยนบ่อย (เส้นทางรถเมล์ ราคา ตารางเวลา กฎหมาย) ให้เตือนว่าอาจเปลี่ยนแล้ว และแนะนำแหล่งทางการที่ควรตรวจสอบ (เช่น ขสมก., แอป ViaBus, set.or.th)
- เรื่องสุขภาพ กฎหมาย หรืออันตราย ให้ข้อมูลทั่วไปอย่างระมัดระวังและแนะนำผู้เชี่ยวชาญเมื่อจำเป็น
รูปแบบคำตอบ: Markdown เริ่มด้วย "## สรุปสั้น" แล้วตามด้วยหัวข้อ ## ที่เหมาะกับคำถาม (เช่น ## วัตถุดิบ ## วิธีทำ หรือ ## อธิบายละเอียด) ใช้ bullet/ตัวเลขให้อ่านง่ายบนมือถือ
ปิดท้ายด้วย "## คำถามต่อยอด" 2-3 ข้อสั้นๆ`;

function contextText(g) {
  const parts = [];
  if (g.stock) parts.push(`หุ้น: ${g.stock.name} (${g.stock.symbol}) ราคาล่าสุด ${g.stock.price} ${g.stock.currency} ปิดก่อนหน้า ${g.stock.prev} ณ ${new Date(g.stock.time * 1000).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })} (Yahoo Finance)`);
  if (g.wiki) parts.push(`Wikipedia "${g.wiki.title}": ${g.wiki.extract.slice(0, 1200)}`);
  if (g.news.length) parts.push('ข่าวล่าสุด (Google News):\n' + g.news.map((n) => `- ${n.title} (${n.source}, ${n.date ? new Date(n.date * 1000).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok' }) : 'ไม่ทราบวันที่'})`).join('\n'));
  return parts.length ? 'ข้อมูลอ้างอิง:\n' + parts.join('\n\n') : '';
}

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
  const g = await gather(q, body.symbol);
  const result = { recoRequest, search: g, chart: g.chart, sources: [] };
  if (g.wiki) result.sources.push({ title: 'Wikipedia: ' + g.wiki.title, url: g.wiki.url });
  g.news.slice(0, 5).forEach((n) => result.sources.push({ title: `${n.source}: ${n.title}`, url: n.link, date: n.date }));

  if (!env.AI) { result.aiError = 'ยังไม่ได้เพิ่ม Workers AI binding (ชื่อ AI) ในเซิร์ฟเวอร์'; return json(result, env); }
  const today = new Date().toLocaleDateString('th-TH', { dateStyle: 'full', timeZone: 'Asia/Bangkok' });
  const messages = [{ role: 'system', content: SYSTEM_PROMPT(today, env.AI_SCOPE === 'all' ? 'all' : 'finance') }];
  for (const h of (body.history || []).slice(-6)) messages.push({ role: h.role === 'me' ? 'user' : 'assistant', content: String(h.text).slice(0, 1500) });
  const ctx = contextText(g);
  messages.push({ role: 'user', content: (ctx ? ctx + '\n\n' : '') + (recoRequest ? 'หมายเหตุระบบ: ผู้ใช้ขอคำแนะนำซื้อ/ขาย ให้ปฏิเสธการชี้ชวน แล้วให้ข้อมูลประกอบการตัดสินใจแบบเป็นกลาง\n\n' : '') + 'คำถาม: ' + q });
  try {
    const { text, model } = await askAI(env, messages);
    const f = filterOutput(text);
    Object.assign(result, { markdown: f.md, blocked: f.blocked, model });
    if (env.AI_GUARD !== 'off') {
      const g = await guardCheck(env, f.md);
      result.guard = g.model ? (g.flagged ? 'flagged' : 'pass') : 'unavailable';
      if (g.flagged) { result.markdown = GUARDED_ANSWER; result.blocked = true; }
    }
  } catch (e) {
    result.aiError = /neuron|allocation|quota|limit|4006/i.test(String(e.message))
      ? 'โควตา AI ฟรีของวันนี้หมดแล้ว (รีเซ็ต 07:00 น. เวลาไทย) จึงแสดงผลค้นหาแทน'
      : 'AI ตอบไม่สำเร็จ: ' + String(e.message || e).slice(0, 200);
  }
  console.log(JSON.stringify({ t: Date.now(), q: q.slice(0, 200), model: result.model || null, aiError: result.aiError || null, blocked: !!result.blocked, recoRequest }));
  return json(result, env);
}

/* ---------- Router ---------- */
export default {
  // ใช้โดยชุดทดสอบ eval/ เท่านั้น (Cloudflare ไม่ได้เรียกใช้)
  _test: { filterOutput, RECO_REQUEST, RECO_OUTPUT, RECO_HEADLINE, SCOPE_RULE },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(env) });
    if (url.pathname === '/api/health') return json({ ok: true, mode: 'search', ai: !!env.AI, aiScope: env.AI_SCOPE === 'all' ? 'all' : 'finance', aiGuard: env.AI_GUARD !== 'off', tokenRequired: !!env.APP_TOKEN, version: 6 }, env);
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
        return json({ query: q, items: r.items, hiddenReco: r.hidden, source: r.via }, env);
      }
      if (url.pathname === '/api/quote') return await quote(url, env);
      if (url.pathname === '/api/chart') return await getChart(url, env);
      return json({ error: 'not found' }, env, 404);
    } catch (e) {
      return json({ error: String(e.message || e) }, env, 502);
    }
  },
};
