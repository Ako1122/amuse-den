// Muse 狀態站
// GET  /api/status  房間網頁讀取目前狀態（公開，不含任務內容）
// POST /api/status  Muse 回報狀態（需要 Authorization: Bearer 密鑰）
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

export const config = { path: "/api/status" };

const KEY = "current";
const STATUSES = ["working", "waiting", "done", "idle"];
const TTL_DEFAULT = 900; // 秒，沒指定時 15 分鐘
const TTL_MIN = 60;
const TTL_MAX = 3600;
const MAX_TASKS = 20;

// 網頁是公開的，所以只有這份清單裡的文字會顯示，其他一律改成「正在幫你做事」
const LABELS = ["製作影片中", "寫文件中", "寫程式中", "查資料中", "整理資料中", "處理排程中"];

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const digest = (s) => createHash("sha256").update(s).digest();

function authorized(req) {
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  return timingSafeEqual(digest(given), digest(process.env.MUSE_TOKEN));
}

function summary(state, now) {
  const active = Object.values(state.tasks).filter((t) => t.expires > now);
  active.sort((a, b) => b.updated - a.updated);
  const waiting = active.find((t) => t.status === "waiting");
  const top = waiting || active[0];
  return {
    status: top ? top.status : "idle",
    label: top ? top.label : null,
    active: active.length,
    finished_at: state.finished_at || 0,
  };
}

const empty = () => ({ tasks: {}, finished_at: 0 });

export default async (req) => {
  const store = getStore({ name: "muse-status", consistency: "strong" });

  if (req.method === "GET") {
    const state = (await store.get(KEY, { type: "json" })) || empty();
    return json(summary(state, Date.now()));
  }
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!process.env.MUSE_TOKEN) return json({ error: "MUSE_TOKEN is not set" }, 503);
  if (!authorized(req)) return json({ error: "unauthorized" }, 401);

  const raw = await req.text();
  if (raw.length > 2000) return json({ error: "body too large" }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  if (!body || !STATUSES.includes(body.status)) {
    return json({ error: "status must be one of " + STATUSES.join(", ") }, 400);
  }
  const running = body.status === "working" || body.status === "waiting";
  const id = typeof body.task_id === "string" ? body.task_id.trim().slice(0, 100) : "";
  if (!id && body.status !== "idle") return json({ error: "task_id is required" }, 400);
  // 只存雜湊，任務代號不會以原文留在儲存空間
  const key = id && digest(id).toString("hex").slice(0, 16);
  const seconds = Number(body.ttl_seconds);
  const ttl = Math.min(TTL_MAX, Math.max(TTL_MIN, Number.isFinite(seconds) && seconds > 0 ? seconds : TTL_DEFAULT));

  // 多個任務可能同時回報，所以寫入前確認資料沒被別人改過，有衝突就重試
  for (let i = 0; i < 8; i++) {
    const found = await store.getWithMetadata(KEY, { type: "json" });
    const state = found?.data || empty();
    const now = Date.now();
    for (const k of Object.keys(state.tasks)) if (state.tasks[k].expires <= now) delete state.tasks[k];

    if (running) {
      if (!state.tasks[key] && Object.keys(state.tasks).length >= MAX_TASKS) return json({ error: "too many tasks" }, 429);
      state.tasks[key] = {
        status: body.status,
        label: LABELS.includes(body.label) ? body.label : null,
        updated: now,
        expires: now + ttl * 1000,
      };
    } else if (key) {
      delete state.tasks[key];
    } else {
      state.tasks = {}; // idle 且沒帶 task_id：全部清空
    }
    if (body.status === "done" && Object.keys(state.tasks).length === 0) state.finished_at = now;

    const res = await store.setJSON(KEY, state, found ? { onlyIfMatch: found.etag } : { onlyIfNew: true });
    if (res.modified) {
      if (!key) return json({ ok: true, ...summary(state, now) });
      // 覆核：確認剛寫的內容沒有被同時進來的回報蓋掉
      await new Promise((r) => setTimeout(r, 120));
      const check = (await store.get(KEY, { type: "json" })) || empty();
      const saved = check.tasks[key];
      if (running ? saved && saved.updated >= now : !saved || saved.updated > now) {
        return json({ ok: true, ...summary(check, Date.now()) });
      }
    }
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120 * (i + 1)));
  }
  return json({ error: "busy, please retry" }, 409);
};
