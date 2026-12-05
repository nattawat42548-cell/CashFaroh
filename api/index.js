/* Vercel Function: รันโค้ดเซิร์ฟเวอร์เดียวกับ server/worker.js บน Vercel
 * ทุกคำขอ /api/* (chat, guard, health) วิ่งเข้าที่นี่ (ผ่าน rewrite ใน vercel.json)
 *
 * ความลับทั้งหมดอยู่ใน Vercel → Project → Settings → Environment Variables (ไม่มีในโค้ด):
 *   CLOUDFLARE_ACCOUNT_ID   Account ID ของ Cloudflare (ใช้ Workers AI ผ่าน REST API)
 *   CLOUDFLARE_API_TOKEN    API Token สิทธิ์ "Workers AI: Read" เท่านั้น
 * ตัวเลือกเสริม: AI_MODEL, AI_SCOPE (finance|all), AI_GUARD (off), APP_TOKEN, ALLOWED_ORIGIN
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../app/js/config.js'; // เกณฑ์ด่านขอบเขต (scope_gate) ใช้ค่าเดียวกับแอป
import worker from '../server/worker.js';

// ฐานความรู้ knowledge/*.md (vercel.json → functions.includeFiles รวมไฟล์เข้ามาตอน deploy) · อ่านครั้งเดียวต่อ instance
let KB;
function loadKB() {
  if (KB) return KB;
  const dir = join(process.cwd(), 'knowledge');
  try {
    KB = readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.md'))
      .map((f) => ({ file: f, text: readFileSync(join(dir, f), 'utf8') }));
  } catch { KB = []; }
  return KB;
}

const ENV_KEYS = ['AI_MODEL', 'AI_SCOPE', 'AI_GUARD', 'APP_TOKEN', 'ALLOWED_ORIGIN'];

// จำลอง binding "AI" ของ Cloudflare Workers ด้วย REST API (ผลลัพธ์รูปแบบเดียวกับ env.AI.run)
function workersAI(accountId, apiToken) {
  return {
    async run(model, input) {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || j.success === false) {
        const msg = (j.errors || []).map((e) => `${e.code || ''} ${e.message || ''}`.trim()).join('; ');
        throw new Error(msg || `Workers AI HTTP ${res.status}`);
      }
      return j.result;
    },
  };
}

function buildEnv() {
  const env = { KB: loadKB() };
  for (const k of ENV_KEYS) if (process.env[k]) env[k] = process.env[k];
  const id = process.env.CLOUDFLARE_ACCOUNT_ID, tok = process.env.CLOUDFLARE_API_TOKEN;
  if (id && tok) env.AI = workersAI(id, tok);
  return env;
}

// vercel.json rewrite: /api/<ชื่อ> → /api/index?__path=<ชื่อ> · แปลงกลับเป็น /api/<ชื่อ> ให้โค้ดเซิร์ฟเวอร์
function restorePath(request) {
  const url = new URL(request.url);
  const p = url.searchParams.get('__path');
  if (p === null) return request;
  url.searchParams.delete('__path');
  url.pathname = '/api/' + p.replace(/^\/+/, '');
  const init = { method: request.method, headers: request.headers };
  if (!['GET', 'HEAD'].includes(request.method)) { init.body = request.body; init.duplex = 'half'; }
  return new Request(url, init);
}

const handle = (request) => worker.fetch(restorePath(request), buildEnv());
export const GET = handle;
export const POST = handle;
export const OPTIONS = handle;
