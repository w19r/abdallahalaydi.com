/* ==========================================
   Spotify Activity Worker
   يرجّع JSON فيه: الأغنية الحالية + آخر الأغاني + أكثر الأغاني هالشهر
   المتغيرات السرية (wrangler secret put):
     SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN
   SETUP_MODE = "1" يفعّل /login و /callback مؤقتاً لاستخراج الـ refresh token
   ========================================== */

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const API = "https://api.spotify.com/v1";
const SCOPES = "user-read-currently-playing user-read-recently-played user-top-read";

const LIVE_TTL_MS = 30 * 1000;       // الأغنية الحالية وآخر الأغاني
const TOP_TTL_MS = 60 * 60 * 1000;   // التوب والبروفايل بتتغير ببطء

// كاش بالذاكرة لكل isolate (الـ Cache API ما بيشتغل على workers.dev)
const memo = {
  token: { value: null, expiresAt: 0 },
  live: { value: null, expiresAt: 0 },
  slow: { value: null, expiresAt: 0 },
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders() });
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);

    if (env.SETUP_MODE === "1") {
      if (url.pathname === "/login") return login(url, env);
      if (url.pathname === "/callback") return callback(url, env);
    }

    if (url.pathname === "/cover.jpg") return cover(env);
    if (url.pathname !== "/") return json({ error: "not found" }, 404);

    try {
      const payload = await buildPayload(env);
      return json(payload, 200, { "Cache-Control": "public, max-age=30" });
    } catch (err) {
      console.error(err);
      return json({ error: "spotify upstream failed" }, 502);
    }
  },
};

/* ---------- البيانات ---------- */

async function buildPayload(env) {
  const now = Date.now();
  const token = await getAccessToken(env);

  if (memo.live.expiresAt <= now) {
    const [nowPlaying, recent] = await Promise.all([
      fetchNowPlaying(token),
      fetchRecent(token),
    ]);
    memo.live = { value: { nowPlaying, recent, fetchedAt: now }, expiresAt: now + LIVE_TTL_MS };
  }

  if (memo.slow.expiresAt <= now) {
    const [top, profile] = await Promise.all([fetchTop(token), fetchProfile(token)]);
    memo.slow = { value: { top, profile }, expiresAt: now + TOP_TTL_MS };
  }

  return { ...memo.slow.value, ...memo.live.value };
}

async function fetchNowPlaying(token) {
  const res = await spotify("/me/player/currently-playing", token);
  if (res.status === 204) return null;
  const data = await res.json();
  if (!data?.item || data.currently_playing_type !== "track") return null;
  return {
    ...mapTrack(data.item),
    isPlaying: Boolean(data.is_playing),
    progressMs: data.progress_ms ?? 0,
  };
}

async function fetchRecent(token) {
  const res = await spotify("/me/player/recently-played?limit=12", token);
  const data = await res.json();
  const seen = new Set();
  const out = [];
  for (const entry of data.items || []) {
    if (!entry.track || seen.has(entry.track.id)) continue;
    seen.add(entry.track.id);
    out.push({ ...mapTrack(entry.track), playedAt: entry.played_at });
    if (out.length === 4) break;
  }
  return out;
}

async function fetchTop(token) {
  const res = await spotify("/me/top/tracks?time_range=short_term&limit=5", token);
  const data = await res.json();
  return (data.items || []).map(mapTrack);
}

async function fetchProfile(token) {
  const res = await spotify("/me", token);
  const data = await res.json();
  return {
    name: data.display_name || data.id || "",
    url: data.external_urls?.spotify || "https://open.spotify.com/",
  };
}

function mapTrack(track) {
  const images = track.album?.images || [];
  // الصور مرتبة من الأكبر للأصغر: 640 / 300 / 64
  const image = (images[1] || images[0] || {}).url || "";
  const imageLarge = (images[0] || {}).url || image;
  return {
    id: track.id,
    title: track.name,
    artists: (track.artists || []).map(a => a.name).join(", "),
    album: track.album?.name || "",
    image,
    imageLarge,
    url: track.external_urls?.spotify || "",
    durationMs: track.duration_ms ?? 0,
  };
}

async function spotify(path, token) {
  const res = await fetch(API + path, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) memo.token.expiresAt = 0;
  if (!res.ok && res.status !== 204) throw new Error(`Spotify ${path} → ${res.status}`);
  return res;
}

/* ---------- صورة المعاينة (og:image) ---------- */
// غلاف الأغنية الحالية أو آخر أغنية، لمعاينة رابط /vibe/music
const FALLBACK_OG = "https://abdallahalaydi.com/assets/icons/og-cover.png";

async function cover(env) {
  try {
    const data = await buildPayload(env);
    const np = data.nowPlaying;
    const track = (np?.isPlaying && np) || data.recent?.[0] || np;
    const src = track?.imageLarge || track?.image;
    if (!src) throw new Error("no cover");

    const img = await fetch(src);
    if (!img.ok) throw new Error(`cover ${img.status}`);
    return new Response(img.body, {
      headers: {
        "Content-Type": img.headers.get("Content-Type") || "image/jpeg",
        "Cache-Control": "public, max-age=300",
        ...corsHeaders(),
      },
    });
  } catch (err) {
    console.error(err);
    return Response.redirect(FALLBACK_OG, 302);
  }
}

/* ---------- التوكن ---------- */

async function getAccessToken(env) {
  if (memo.token.value && memo.token.expiresAt > Date.now()) return memo.token.value;

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: basicAuth(env),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: env.SPOTIFY_REFRESH_TOKEN,
    }),
  });
  if (!res.ok) throw new Error(`Token refresh → ${res.status}`);
  const data = await res.json();
  memo.token = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
  return memo.token.value;
}

function basicAuth(env) {
  return "Basic " + btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`);
}

/* ---------- إعداد لمرة واحدة ---------- */

function login(url, env) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: env.SPOTIFY_CLIENT_ID,
    scope: SCOPES,
    redirect_uri: `${url.origin}/callback`,
  });
  return Response.redirect(`https://accounts.spotify.com/authorize?${params}`, 302);
}

async function callback(url, env) {
  const code = url.searchParams.get("code");
  if (!code) return new Response("Missing ?code", { status: 400 });

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: basicAuth(env),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: `${url.origin}/callback`,
    }),
  });
  const data = await res.json();
  if (!data.refresh_token) {
    return new Response(`Token exchange failed:\n${JSON.stringify(data, null, 2)}`, { status: 400 });
  }
  return new Response(
    `Your refresh token:\n\n${data.refresh_token}\n\n` +
    `1) wrangler secret put SPOTIFY_REFRESH_TOKEN  (paste it)\n` +
    `2) Remove SETUP_MODE from wrangler.toml and redeploy.`,
    { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

/* ---------- أدوات ---------- */

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
  };
}

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(), ...extra },
  });
}
