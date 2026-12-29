// Muse 的禮物架
// GET  /api/gifts  讀取架上的禮物
// POST /api/gifts  {"gift":"cookie"}  送一份禮物（每人每天 3 份）
import { getStore } from "@netlify/blobs";
import { createHmac } from "node:crypto";

export const config = {
  path: "/api/gifts",
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
};

const KEY = "shelf";
const GIFTS = ["cookie", "flower", "record", "fish", "tea", "scarf"]; // 只收這幾種，沒有自由文字
const DAY = 24 * 60 * 60 * 1000;
const MAX_ON_SHELF = 12;
const PER_DAY = 3;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
const empty = () => ({ gifts: [], givers: {} });
const view = (s, now) => ({ gifts: s.gifts.filter((x) => now - x.t < DAY).map(({ g, t }) => ({ g, t })) });

export default async (req, context) => {
  // 預覽版用另一個禮物架，測試時送的禮物不會出現在正式網站
  const live = !context.deploy?.context || context.deploy.context === "production";
  const store = getStore({ name: live ? "muse-gifts" : "muse-gifts-preview", consistency: "strong" });
  if (req.method === "GET") return json(view((await store.get(KEY, { type: "json" })) || empty(), Date.now()));
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const raw = await req.text();
  if (raw.length > 200) return json({ error: "body too large" }, 413);
  let gift;
  try {
    gift = JSON.parse(raw)?.gift;
  } catch {}
  if (!GIFTS.includes(gift)) return json({ error: "unknown gift" }, 400);

  // 用密鑰把 IP 變成無法還原的代號，只用來計算次數，24 小時後刪除
  const who = createHmac("sha256", process.env.MUSE_TOKEN || "muse").update(context.ip || "unknown").digest("hex").slice(0, 16);

  for (let i = 0; i < 8; i++) {
    const found = await store.getWithMetadata(KEY, { type: "json" });
    const s = found?.data || empty();
    const now = Date.now();
    s.gifts = s.gifts.filter((x) => now - x.t < DAY);
    for (const k of Object.keys(s.givers)) {
      s.givers[k] = s.givers[k].filter((t) => now - t < DAY);
      if (!s.givers[k].length) delete s.givers[k];
    }
    if ((s.givers[who] || []).length >= PER_DAY) return json({ error: "daily limit" }, 429);
    const id = now.toString(36) + Math.random().toString(36).slice(2, 7);
    s.gifts = [{ g: gift, t: now, id }, ...s.gifts].slice(0, MAX_ON_SHELF);
    s.givers[who] = [...(s.givers[who] || []), now];

    const res = await store.setJSON(KEY, s, found ? { onlyIfMatch: found.etag } : { onlyIfNew: true });
    if (res.modified) {
      await new Promise((r) => setTimeout(r, 120));
      const check = (await store.get(KEY, { type: "json" })) || empty();
      if (check.gifts.some((x) => x.id === id)) return json(view(check, Date.now()));
    }
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120 * (i + 1)));
  }
  return json({ error: "busy, please retry" }, 409);
};
