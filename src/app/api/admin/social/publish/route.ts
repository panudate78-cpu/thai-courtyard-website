import { adminGuard } from "@/lib/auth";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const GRAPH = "https://graph.facebook.com/v21.0";
const APP_ID = SITE.facebookAppId || "1425131170092580";

// GET — config + live token health (never exposes the token itself).
// Used by Social Studio to show amber "not configured" or red "expired" banner without needing to press Publish.
export async function GET() {
  const denied = await adminGuard();
  if (denied) return denied;
  const pageId = (process.env.FACEBOOK_PAGE_ID || process.env.NEXT_PUBLIC_FACEBOOK_PAGE_ID || "").trim();
  const token = (process.env.FACEBOOK_PAGE_TOKEN || "").trim();

  let tokenHealthy: boolean | null = null;
  let tokenError: string | null = null;

  if (token) {
    try {
      // Lightweight validation — does the token work for /me? Works for both user and Page tokens.
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 6000);
      const r = await fetch(`${GRAPH}/me?fields=id,name&access_token=${encodeURIComponent(token)}`, {
        cache: "no-store",
        signal: ctrl.signal,
      });
      clearTimeout(t);
      const j = (await r.json().catch(() => null)) as { id?: string; name?: string; error?: { message?: string; code?: number; subcode?: number } } | null;
      if (r.ok && j?.id) {
        tokenHealthy = true;
        // Also verify the token has pages_manage_posts (publish_actions is deprecated for Pages)
        try {
          const ctrl2 = new AbortController();
          const t2 = setTimeout(() => ctrl2.abort(), 5000);
          const rp = await fetch(`${GRAPH}/me/permissions?access_token=${encodeURIComponent(token)}`, {
            cache: "no-store",
            signal: ctrl2.signal,
          });
          clearTimeout(t2);
          const jp = (await rp.json().catch(() => null)) as { data?: { permission: string; status: string }[] } | null;
          const perms = jp?.data || [];
          const hasManage = perms.some((p) => p.permission === "pages_manage_posts" && p.status === "granted");
          const hasPublishActions = perms.some((p) => p.permission === "publish_actions");
          if (perms.length > 0 && !hasManage) {
            tokenHealthy = false;
            tokenError = hasPublishActions
              ? "(#200) The permission(s) publish_actions are not available. It has been deprecated. — You ticked the old publish_actions instead of pages_manage_posts. Regenerate the Page token with pages_manage_posts, pages_read_engagement, pages_show_list."
              : "Page token is missing pages_manage_posts. In Graph API Explorer add permission pages_manage_posts (for Page ThaiCourtyardMolesey, not personal profile) and regenerate.";
          }
        } catch {
          // ignore permissions check failure — keep Healthy true if /me succeeded
        }
      } else {
        tokenHealthy = false;
        tokenError = j?.error?.message || `Facebook said HTTP ${r.status}`;
      }
    } catch (e) {
      tokenHealthy = false;
      tokenError = e instanceof Error ? e.message : "Could not reach Facebook";
    }
  }

  return Response.json({
    ok: true,
    configured: Boolean(pageId && token),
    pageIdSet: Boolean(pageId),
    tokenSet: Boolean(token),
    pageIdPreview: pageId ? (pageId.length > 40 ? pageId.slice(0, 40) + "…" : pageId) : null,
    tokenHealthy,
    tokenError,
  });
}

// POST — Accepts caption (+ optional image as data URL) and publishes to Facebook Page.
// If your Page has "Auto-share to Instagram" toggled on in Meta Business Suite,
// image posts will also appear on Instagram automatically.
// - With a user-uploaded image -> posts as /photos (photo post, best for reach + IG)
// - Without an image -> uses a house default Thai spread photo so the post never appears as the blank white link card in your screenshot. Falls back to /feed with explicit link if the default image cannot be loaded.
export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;

  const body = await req.json().catch(() => null) as { caption?: string; imageData?: string | null } | null;
  const caption = typeof body?.caption === "string" ? body.caption.trim() : "";
  const imageData = typeof body?.imageData === "string" && body.imageData.startsWith("data:image/") ? body.imageData : null;

  if (!caption) return Response.json({ error: "Caption is required." }, { status: 400 });
  if (caption.length > 5000) return Response.json({ error: "Caption is too long (5000 char limit)." }, { status: 400 });
  if (imageData && imageData.length > 5_500_000) return Response.json({ error: "Image is too large. Use an image under ~4 MB (try a smaller photo — we compress to JPEG automatically)." }, { status: 400 });

  const pageId = (process.env.FACEBOOK_PAGE_ID || process.env.NEXT_PUBLIC_FACEBOOK_PAGE_ID || "ThaiCourtyardMolesey").trim();
  const token = (process.env.FACEBOOK_PAGE_TOKEN || "").trim();
  if (!token) {
    return Response.json(
      { error: "Facebook Page token is not configured. Add FACEBOOK_PAGE_TOKEN (and FACEBOOK_PAGE_ID) in Vercel → Settings → Environment Variables, then redeploy. Paste your Page Access Token from Graph API Explorer → User or Page = your Page." },
      { status: 500 }
    );
  }
  // Strip surrounding quotes if pasted with them
  const cleanToken = token.replace(/^['"]|['"]$/g, "");

  const siteUrl = (SITE.url || "https://www.thaicourtyardmolesey.co.uk").replace(/\/$/, "");

  // Helper: try to load a small default photo so a post never renders as the blank white link card.
  // Prefers the 109KB og-facebook.jpg (1200×630, ideal for Facebook) then hero-spread.
  async function getDefaultImage(): Promise<{ buffer: Buffer; mime: string } | null> {
    try {
      const fs = await import("fs/promises");
      const path = await import("path");
      const candidates = [
        "public/images/og-facebook.jpg",
        "public/images/hero-spread.jpg",
        "public/images/thai-spread.jpg",
        "public/images/pad-thai.jpg",
      ];
      let fileBuf: Buffer | null = null;
      for (const c of candidates) {
        try {
          const p = path.join(process.cwd(), c);
          const b = await fs.readFile(p);
          if (b.length > 0) { fileBuf = b; break; }
        } catch {}
      }
      if (!fileBuf) return null;
      // Try to resize to Facebook-friendly 1200x630 JPEG via sharp for fast upload & reliable preview.
      // Falls back to raw buffer if sharp is unavailable.
      try {
        const sharpMod: any = await import("sharp");
        const sharp = sharpMod.default || sharpMod;
        const out = await sharp(fileBuf)
          .resize(1200, 630, { fit: "cover", position: "centre" })
          .jpeg({ quality: 82, mozjpeg: true })
          .toBuffer();
        if (out && out.length < 4 * 1024 * 1024) return { buffer: out, mime: "image/jpeg" };
      } catch {}
      // Raw fallback – ensure under 4 MB
      if (fileBuf.length <= 4 * 1024 * 1024) return { buffer: fileBuf, mime: "image/jpeg" };
      return null;
    } catch {
      return null;
    }
  }

  function renewalHint(raw: string): string {
    // publish_actions was removed for Pages — most common gotcha after "expired"
    if (/publish_actions are not available|has been deprecated/i.test(raw)) {
      return (
        raw +
        "\n\n— You ticked the old permission publish_actions (personal profile sharing, now deprecated). For a Facebook Page you need pages_manage_posts instead.\n\n" +
        "Fix — regenerate with the RIGHT permissions:\n" +
        `1) Graph API Explorer: https://developers.facebook.com/tools/explorer/?method=GET&path=me%3Ffields%3Did%2Cname&version=v21.0\n` +
        `   • App = ${APP_ID} → User or Page = ThaiCourtyardMolesey (your PAGE — NOT personal profile)\n` +
        `   • Click “Add a Permission” → REMOVE publish_actions → ADD: pages_manage_posts, pages_read_engagement, pages_show_list, public_profile → Generate Access Token\n` +
        `2) Copy EAA… → Extend to long-lived (60 days) at https://developers.facebook.com/tools/debug/accesstoken/ → Extend, or GET oauth/access_token?grant_type=fb_exchange_token&client_id=${APP_ID}&client_secret=APP_SECRET&fb_exchange_token=SHORT_TOKEN\n` +
        `3) Vercel → thai-courtyard-website → Settings → Environment Variables → FACEBOOK_PAGE_TOKEN (Production+Preview+Development) → paste → Save → Deployments → Redeploy → Publish again\n` +
        `Tip: System User tokens (Business Settings → System Users) never show publish_actions — use those for permanent.`
      );
    }
    // Expired session is the #1 failure mode — give a full renewal guide, not just a tip.
    if (/Session has expired|Error validating access token|expired/i.test(raw)) {
      return (
        raw +
        "\n\n— Your Page token expired (this one was from Fri 27-Nov-26 15:00 PST — short-lived tokens last ~1-2h, extended ones 60 days).\n\n" +
        "Fix in 2 minutes — get a fresh LONG-LIVED Page token:\n" +
        `1) Open Graph API Explorer: https://developers.facebook.com/tools/explorer/?method=GET&path=me%3Ffields%3Did%2Cname&version=v21.0\n` +
        `   • Top-right “Meta App” → select your app (${APP_ID}).\n` +
        `   • “User or Page” dropdown → choose *ThaiCourtyardMolesey* (your PAGE — not your personal profile).\n` +
        `   • Permissions → add: pages_manage_posts, pages_read_engagement, pages_show_list, public_profile → “Generate Access Token”.\n` +
        `2) Copy the token (starts EAA…). Extend it to long-lived (60 days):\n` +
        `   • Paste it at https://developers.facebook.com/tools/debug/accesstoken/ → “Extend Access Token”, or\n` +
        `   • GET https://graph.facebook.com/oauth/access_token?grant_type=fb_exchange_token&client_id=${APP_ID}&client_secret=APP_SECRET&fb_exchange_token=SHORT_TOKEN\n` +
        `   (get APP_SECRET from developers.facebook.com → your app → Settings → Basic).\n` +
        `3) Vercel → Project thai-courtyard-website → Settings → Environment Variables → edit FACEBOOK_PAGE_TOKEN (Production + Preview + Development) → paste LONG-LIVED token → Save.\n` +
        `4) Vercel → Deployments → … on latest deployment → Redeploy (or git push). Then Publish again.\n\n` +
        `Permanent fix (never expires): Business Suite → Business Settings → System Users → Add System User (Admin) → Assets → Assign Page “ThaiCourtyardMolesey” → Generate Token (pages_manage_posts) → use that token in Vercel.`
      );
    }
    if (/access token|permission|manage_pages|publish|invalid.*token/i.test(raw)) {
      return raw + ` — Tip: In Graph API Explorer you must select User or Page = your *Page* (ThaiCourtyardMolesey) not your personal profile, to get a Page token (starts EAA... but longer). Ensure it has pages_manage_posts + pages_read_engagement and hasn't expired.`;
    }
    return raw;
  }

  try {
    // If we have an image, publish as a photo post (required for Instagram cross-post)
    // Also: if no user image, use the house default so every Facebook post has a picture (fixes blank white card).
    let buffer: Buffer | null = null;
    let mime: string | null = null;
    const useCaption = caption;

    if (imageData) {
      const match = imageData.match(/^data:(image\/(png|jpeg|jpg|webp));base64,(.+)$/);
      if (!match) return Response.json({ error: "Invalid image data URL. Use PNG, JPEG or WebP." }, { status: 400 });
      mime = match[1].replace("jpg", "jpeg");
      const b64 = match[3];
      buffer = Buffer.from(b64, "base64");
      // Double-check decoded size (Vercel limit ~4.5MB body, Facebook ~10MB)
      if (buffer.length > 8 * 1024 * 1024) {
        return Response.json({ error: "Decoded image is too large (>8 MB). Use a smaller photo." }, { status: 400 });
      }
    } else {
      const def = await getDefaultImage();
      if (def) {
        buffer = def.buffer;
        mime = def.mime;
      }
    }

    if (buffer && mime) {
      const form = new FormData();
      form.append("caption", useCaption);
      form.append("access_token", cleanToken);
      const blob = new Blob([new Uint8Array(buffer)], { type: mime });
      const ext = mime.split("/")[1] || "jpg";
      form.append("source", blob, `upload.${ext}`);

      const res = await fetch(`${GRAPH}/${encodeURIComponent(pageId)}/photos`, {
        method: "POST",
        body: form,
      });
      const text = await res.text();
      let data: { id?: string; post_id?: string; error?: { message?: string; error_user_title?: string; error_user_msg?: string; code?: number; type?: string } } = {};
      try { data = JSON.parse(text); } catch { data = {} as any; }
      if (!res.ok || (!data.id && !data.post_id)) {
        const raw = data.error?.error_user_msg || data.error?.message || text.slice(0, 600) || `Facebook error ${res.status}`;
        const msg = renewalHint(raw);
        console.error("[social/publish] /photos failed", { status: res.status, body: text.slice(0, 800) });
        return Response.json({ error: msg, code: /Session has expired|expired/i.test(raw) ? "TOKEN_EXPIRED" : undefined }, { status: 400 });
      }
      const wasDefault = !imageData;
      return Response.json({ ok: true, id: data.post_id || data.id, via: "photo", usedDefaultImage: wasDefault });
    }

    // Fallback: text-only /feed with explicit link so Facebook can generate a preview.
    // Extract first URL from caption for the link attachment; default to site URL.
    const urlMatch = caption.match(/https?:\/\/[^\s]+/);
    let link = urlMatch ? urlMatch[0].replace(/[.,)\]"]+$/, "") : siteUrl;
    // Ensure link is absolute http(s)
    if (!/^https?:\/\//.test(link)) link = siteUrl;

    const params = new URLSearchParams();
    params.set("message", caption);
    params.set("link", link);
    params.set("access_token", cleanToken);
    const res = await fetch(`${GRAPH}/${encodeURIComponent(pageId)}/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const text = await res.text();
    let data: { id?: string; error?: { message?: string; error_user_msg?: string } } = {};
    try { data = JSON.parse(text); } catch { data = {} as any; }
    if (!res.ok || !data.id) {
      const raw = data.error?.error_user_msg || data.error?.message || text.slice(0, 600) || `Facebook error ${res.status}`;
      const msg = renewalHint(raw);
      console.error("[social/publish] /feed failed", { status: res.status, body: text.slice(0, 800) });
      return Response.json({ error: msg, code: /Session has expired|expired/i.test(raw) ? "TOKEN_EXPIRED" : undefined }, { status: 400 });
    }
    // Best-effort: ask Facebook to rescrape the link so the correct OG image shows (fixes stale blank cache).
    try {
      await fetch(`${GRAPH}/?id=${encodeURIComponent(link)}&scrape=true&access_token=${encodeURIComponent(cleanToken)}`, { method: "POST" });
    } catch {}
    return Response.json({ ok: true, id: data.id, via: "feed", note: "Posted as link preview. If a blank white card still shows, use Upload a photo — photo posts always show your image and auto-share to Instagram." });
  } catch (e) {
    console.error("[social/publish] failed", e);
    return Response.json({ error: e instanceof Error ? e.message : "Could not publish to Facebook. Please try again." }, { status: 500 });
  }
}
