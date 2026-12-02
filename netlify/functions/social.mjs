// Social post forms: receives a submission from /share and forwards it to the
// Apps Script that saves it to Drive and logs it. No secrets live in this file.
// Set in Netlify > Project configuration > Environment variables:
//   SOCIAL_SCRIPT_URL  the Apps Script web app URL (ends in /exec)
//   SOCIAL_SCRIPT_KEY  optional shared key, same value as the script's KEY property
export const config = { path: "/api/social" };

const ACTIONS = new Set(["check", "start", "file", "finish"]);
const MAX_BODY = 5.8 * 1024 * 1024; // Netlify's own cap is 6 MB per request

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });

// On a deploy preview with nothing connected, the client "demo" with code "DEMO"
// walks through both forms and throws the submission away. Never on production.
const demo = (body) => {
  if (body.client !== "demo" || String(body.code).toUpperCase() !== "DEMO") return json({ ok: false, error: "code" }, 401);
  if (body.action === "check") return json({ ok: true, name: "Demo Builders", setup: false });
  if (body.action === "start") return json({ ok: true, sid: "demo" });
  return json({ ok: true });
};

export default async (req, context) => {
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);

  const url = process.env.SOCIAL_SCRIPT_URL;
  const key = process.env.SOCIAL_SCRIPT_KEY;
  if (!url) {
    const where = context?.deploy?.context || process.env.CONTEXT || "production";
    if (where === "production") return json({ ok: false, error: "not_configured" }, 503);
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ ok: false, error: "too_big" }, 413);
    try { return demo(JSON.parse(raw)); } catch { return json({ ok: false, error: "bad_request" }, 400); }
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: "too_big" }, 413);

  let body;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "bad_request" }, 400); }

  const client = String(body.client || "").toLowerCase();
  const code = String(body.code || "");
  if (!ACTIONS.has(body.action) || !/^[a-z0-9-]{2,60}$/.test(client) || !code || code.length > 64)
    return json({ ok: false, error: "code" }, 401);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, client, code, key: key || "" }),
      redirect: "follow",
    });
    const text = await res.text();
    let out;
    try { out = JSON.parse(text); } catch { return json({ ok: false, error: "server" }, 502); }
    const status = out.ok ? 200 : out.error === "code" ? 401 : out.error === "locked" ? 429 : 500;
    return json(out, status);
  } catch {
    return json({ ok: false, error: "server" }, 502);
  }
};
