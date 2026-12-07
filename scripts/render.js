let siteData = null;

async function loadContent() {
  try {
    const res = await fetch('data/content.json', { cache: 'no-cache' });
    siteData = await res.json();
    window.siteData = siteData;

    // 1. الهيرو والحالة (حسب الوضع النشط حالياً)
    const isVibeActive = document.getElementById('btn-vibe')?.classList.contains('active');
    const currentHero = siteData.hero?.[isVibeActive ? 'vibe' : 'craft'];

    if (currentHero) {
      const statusEl = document.getElementById('status-text');
      const titleEl = document.getElementById('hero-title');
      const bioEl = document.getElementById('hero-bio');
      if (statusEl && currentHero.status) statusEl.textContent = currentHero.status;
      if (titleEl && currentHero.title) titleEl.textContent = currentHero.title;
      if (bioEl && currentHero.bio) bioEl.textContent = currentHero.bio;
    }

    // 2. رسم المشاريع (Craft)
    const projectsContainer = document.getElementById('projects-list');
    if (projectsContainer && siteData.projects) {
      projectsContainer.innerHTML = siteData.projects.map(proj => `
        <article class="project-item" data-id="${proj.id}">
          <div class="project-header">
            <span class="project-title">${proj.title}</span>
            <span class="mono-meta">${proj.date}</span>
          </div>
          <p class="project-summary">${proj.summary}</p>
        </article>
      `).join('');

      // النافذة المنزلقة للمشاريع
      document.querySelectorAll('.project-item').forEach(el => {
        el.addEventListener('click', () => openProjectDrawer(el.dataset.id));
      });
    }

    // 3. تحديث قسم Now
    if (siteData.now) {
      const nowLabel = document.getElementById('now-label');
      const nowText = document.getElementById('now-text');
      if (nowLabel) nowLabel.textContent = siteData.now.date;
      if (nowText) nowText.textContent = siteData.now.text;
    }

  } catch (err) {
    console.error('Error loading site data:', err);
  }
}

function buildDeviceMockupHTML() {
  return `
    <div class="mockup-stage" aria-hidden="true">
      <div class="mockup-desktop">
        <div class="mk-topbar">
          <span class="mk-dot"></span>
          <span class="mk-dot"></span>
          <span class="mk-dot"></span>
          <span class="mk-url">archive.abdallahalaydi.com</span>
        </div>
        <div class="mk-desktop-body">
          <div class="mk-hero-bar">
            <span class="mk-pill-line"></span>
            <span class="mk-pill-tag"></span>
          </div>
          <div class="mk-grid">
            <div class="mk-card"><div class="mk-card-thumb"></div><div class="mk-card-line"></div></div>
            <div class="mk-card"><div class="mk-card-thumb"></div><div class="mk-card-line"></div></div>
            <div class="mk-card"><div class="mk-card-thumb"></div><div class="mk-card-line"></div></div>
          </div>
        </div>
      </div>
      <div class="mockup-phone">
        <div class="mk-notch"></div>
        <div class="mk-phone-photo"></div>
        <div class="mk-phone-drawer">
          <div class="mk-cm-row short"></div>
          <div class="mk-cm-row"></div>
          <div class="mk-cm-row"></div>
        </div>
      </div>
    </div>
  `;
}

function openProjectDrawer(projectId) {
  if (!siteData || !siteData.projects) return;
  const proj = siteData.projects.find(p => p.id === projectId);
  if (!proj) return;

  document.getElementById('drawer-date').textContent = proj.date;
  document.getElementById('drawer-title').textContent = proj.title;
  document.getElementById('drawer-description').textContent = proj.fullDescription;
  document.getElementById('drawer-tags').innerHTML = (proj.stack || []).map(t => `<span class="tag">${t}</span>`).join('');
  document.getElementById('drawer-live').href = proj.liveUrl;
  document.getElementById('drawer-repo').href = proj.repoUrl;

  const statusEl = document.getElementById('drawer-status');
  if (statusEl) {
    statusEl.textContent = proj.status || '';
    statusEl.style.display = proj.status ? 'inline-flex' : 'none';
  }

  const highlightsEl = document.getElementById('drawer-highlights');
  if (highlightsEl) {
    if (proj.highlights && proj.highlights.length) {
      highlightsEl.innerHTML = proj.highlights.map(h => `<li>${h}</li>`).join('');
      highlightsEl.style.display = 'flex';
    } else {
      highlightsEl.innerHTML = '';
      highlightsEl.style.display = 'none';
    }
  }

  const caseStudyBtn = document.getElementById('drawer-case-study');
  if (caseStudyBtn) {
    if (proj.caseStudyUrl) {
      caseStudyBtn.href = proj.caseStudyUrl;
      caseStudyBtn.style.display = 'inline-flex';
    } else {
      caseStudyBtn.style.display = 'none';
    }
  }

  const mockupEl = document.getElementById('drawer-mockup');
  const drawerImgWrapper = document.getElementById('drawer-image-wrapper');
  const drawerImg = document.getElementById('drawer-image');

  if (proj.mockup && mockupEl) {
    mockupEl.innerHTML = buildDeviceMockupHTML();
    mockupEl.style.display = 'block';
    drawerImgWrapper.style.display = 'none';
  } else if (proj.image) {
    if (mockupEl) mockupEl.style.display = 'none';
    drawerImg.src = proj.image;
    drawerImgWrapper.style.display = 'block';
  } else {
    if (mockupEl) mockupEl.style.display = 'none';
    drawerImg.src = '';
    drawerImgWrapper.style.display = 'none';
  }

  const drawer = document.getElementById('project-drawer');
  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
}

document.addEventListener('DOMContentLoaded', loadContent);

/* ==========================================
   Shared helpers
   ========================================== */
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getRelativeTime(dateString) {
  const ts = new Date(dateString).getTime();
  if (Number.isNaN(ts)) return "";
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / (1000 * 60));
  if (mins < 60) return mins <= 1 ? "now" : `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

/* ميلان البوستر مع حركة الماوس */
function attachTilt(root, selector) {
  if (!root || window.matchMedia("(hover: none), (prefers-reduced-motion: reduce)").matches) return;
  root.querySelectorAll(selector).forEach(el => {
    el.addEventListener("pointermove", e => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--rx", `${(0.5 - y) * 14}deg`);
      el.style.setProperty("--ry", `${(x - 0.5) * 14}deg`);
      el.style.setProperty("--mx", `${x * 100}%`);
      el.style.setProperty("--my", `${y * 100}%`);
    });
    el.addEventListener("pointerleave", () => {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    });
  });
}

/* ==========================================
   Letterboxd Fetcher (Fast Worker + SWR Cache)
   ========================================== */
const LB_WORKER_URL = "https://letterboxd-rss.balaydy069.workers.dev/";
const LB_CACHE_KEY = "lb_activity_cache_v2";
let lbLatest = null;     // آخر فيلم (للسطر الحي)

function lbField(node, tag) {
  return node.getElementsByTagName(tag)[0]?.textContent?.trim() || "";
}

function lbStars(rating) {
  const n = parseFloat(rating);
  if (!n) return "";
  return "★".repeat(Math.floor(n)) + (n % 1 ? "½" : "");
}

function parseLetterboxdXml(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const nodes = Array.from(doc.querySelectorAll("item"))
    .filter(node => {
      const guid = lbField(node, "guid");
      return guid.includes("letterboxd-watch") || guid.includes("letterboxd-review");
    })
    .slice(0, 8);

  return nodes.map(node => {
    const guid = lbField(node, "guid");
    const descDoc = new DOMParser().parseFromString(lbField(node, "description"), "text/html");
    const poster = descDoc.querySelector("img")?.getAttribute("src") || "";
    descDoc.querySelectorAll("p").forEach(p => { if (p.querySelector("img")) p.remove(); });

    return {
      filmTitle: lbField(node, "letterboxd:filmTitle") || lbField(node, "title"),
      year: lbField(node, "letterboxd:filmYear"),
      stars: lbStars(lbField(node, "letterboxd:memberRating")),
      liked: lbField(node, "letterboxd:memberLike") === "Yes",
      rewatch: lbField(node, "letterboxd:rewatch") === "Yes",
      link: lbField(node, "link") || "#",
      poster,
      hasReview: guid.includes("letterboxd-review"),
      pubDate: lbField(node, "pubDate"),
      reviewText: descDoc.body.textContent.trim(),
    };
  });
}

function renderLetterboxdUI(items) {
  const grid = document.getElementById("lb-grid");
  const reviewBlock = document.getElementById("lb-review-block");
  const reviewBox = document.getElementById("lb-review");
  const backdrop = document.getElementById("lb-backdrop");
  if (!grid || !items?.length) return;

  lbLatest = items[0];
  updateVibeLive();

  if (backdrop && items[0].poster) backdrop.style.backgroundImage = `url("${encodeURI(items[0].poster)}")`;

  grid.innerHTML = items.slice(0, 4).map((item, i) => `
    <a class="lbx-film" style="--i: ${i};" href="${escapeHtml(item.link)}" target="_blank" rel="noopener noreferrer">
      <div class="lbx-poster">
        <img src="${escapeHtml(item.poster)}" alt="${escapeHtml(item.filmTitle)}" loading="lazy">
        <span class="lbx-shine" aria-hidden="true"></span>
        <span class="lbx-ago">${escapeHtml(getRelativeTime(item.pubDate))}</span>
        ${item.rewatch ? '<span class="lbx-flag" title="Rewatch">↻</span>' : ""}
      </div>
      <div class="lbx-meta">
        <span class="lbx-stars">${escapeHtml(item.stars)}</span>
        ${item.liked ? '<span class="lbx-like" title="Liked">♥</span>' : ""}
        ${item.hasReview ? '<span class="lbx-has-review" title="Reviewed">≡</span>' : ""}
      </div>
    </a>
  `).join("");
  attachTilt(grid, ".lbx-poster");

  const latest = items.find(i => i.hasReview && i.reviewText);
  if (!reviewBlock || !reviewBox) return;
  if (!latest) {
    reviewBlock.style.display = "none";
    return;
  }

  reviewBlock.style.display = "";
  reviewBox.href = latest.link;
  reviewBox.innerHTML = `
    <img class="lbx-review-poster" src="${escapeHtml(latest.poster)}" alt="${escapeHtml(latest.filmTitle)}" loading="lazy">
    <div class="lbx-review-body">
      <div class="lbx-review-head">
        <h4 class="lbx-review-title">${escapeHtml(latest.filmTitle)} <span>${escapeHtml(latest.year)}</span></h4>
        <span class="lbx-stars">${escapeHtml(latest.stars)}${latest.liked ? ' <span class="lbx-like">♥</span>' : ""}</span>
      </div>
      <p class="lbx-review-text" dir="auto">${escapeHtml(latest.reviewText)}</p>
      <span class="lbx-review-more">${escapeHtml(getRelativeTime(latest.pubDate))} ago · read on letterboxd →</span>
    </div>
  `;
}

async function fetchLetterboxdActivity() {
  const grid = document.getElementById("lb-grid");
  if (!grid) return;

  try {
    const cached = JSON.parse(localStorage.getItem(LB_CACHE_KEY) || "null");
    if (cached?.length) renderLetterboxdUI(cached);
  } catch {}

  try {
    const response = await fetch(LB_WORKER_URL, { cache: "no-cache" });
    if (!response.ok) throw new Error(`Worker HTTP ${response.status}`);
    const items = parseLetterboxdXml(await response.text());

    if (items.length) {
      localStorage.setItem(LB_CACHE_KEY, JSON.stringify(items));
      renderLetterboxdUI(items);
    }
  } catch (error) {
    console.error("Letterboxd Error:", error);
  }
}

document.addEventListener("DOMContentLoaded", fetchLetterboxdActivity);

/* ==========================================
   Spotify Fetcher (Worker + SWR Cache)
   ========================================== */
const SP_WORKER_URL = "https://spotify-now.balaydy069.workers.dev/";
const SP_CACHE_KEY = "sp_activity_cache_v1";
const SP_POLL_MS = 30 * 1000;

let spState = null;      // آخر بيانات وصلت
let spTicker = null;     // مؤقت شريط التقدم
let spAccentFor = "";    // الغلاف اللي أخذنا منه اللون

function spFormatMs(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function spLiveTrack(data) {
  const np = data?.nowPlaying;
  if (!np?.isPlaying || !np.durationMs) return null;
  const elapsed = Date.now() - (data.fetchedAt || 0);
  return np.progressMs + elapsed < np.durationMs ? np : null;
}

/* لون البطاقة من غلاف الأغنية: متوسط البكسلات مع وزن أكبر للألوان المشبعة */
function spApplyAccent(imageUrl) {
  const card = document.getElementById("sp-card");
  if (!card || !imageUrl || spAccentFor === imageUrl) return;
  spAccentFor = imageUrl;

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    try {
      const size = 24;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, size, size);
      const px = ctx.getImageData(0, 0, size, size).data;

      let r = 0, g = 0, b = 0, w = 0;
      for (let i = 0; i < px.length; i += 4) {
        const max = Math.max(px[i], px[i + 1], px[i + 2]);
        const min = Math.min(px[i], px[i + 1], px[i + 2]);
        const weight = (max - min) / 255 + 0.05; // المشبع أهم من الرمادي
        r += px[i] * weight; g += px[i + 1] * weight; b += px[i + 2] * weight; w += weight;
      }
      r /= w; g /= w; b /= w;

      // RGB → Hue/Saturation (الإضاءة بتتحدد بالـ CSS حسب الثيم)
      const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255;
      const d = max - min;
      let h = 0;
      if (d) {
        if (max === r / 255) h = ((g - b) / 255 / d) % 6;
        else if (max === g / 255) h = (b - r) / 255 / d + 2;
        else h = (r - g) / 255 / d + 4;
      }
      h = Math.round((h * 60 + 360) % 360);
      const l = (max + min) / 2;
      const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;

      card.style.setProperty("--sp-h", h);
      card.style.setProperty("--sp-s", `${Math.round(Math.max(0.45, Math.min(0.85, s)) * 100)}%`);
    } catch {}
  };
  img.src = imageUrl;
}

function renderSpotifyNow(data) {
  const box = document.getElementById("sp-now");
  const card = document.getElementById("sp-card");
  const backdrop = document.getElementById("sp-backdrop");
  if (!box) return;

  const live = spLiveTrack(data);
  const track = live || data.nowPlaying || data.recent?.[0];
  card?.classList.toggle("is-live", Boolean(live));

  if (!track) {
    box.style.display = "none";
    return;
  }

  let status = "LAST PLAYED";
  if (live) status = "NOW PLAYING";
  else if (track.playedAt) status += ` · ${getRelativeTime(track.playedAt)} ago`;

  if (backdrop) backdrop.style.backgroundImage = `url("${encodeURI(track.image)}")`;
  spApplyAccent(track.image);

  box.style.display = "";
  box.innerHTML = `
    <a class="sp-hero-link" href="${escapeHtml(track.url)}" target="_blank" rel="noopener noreferrer">
      <div class="sp-deck">
        <div class="sp-vinyl" aria-hidden="true">
          <img src="${escapeHtml(track.image)}" alt="" class="sp-vinyl-label">
        </div>
        <img class="sp-hero-art" src="${escapeHtml(track.image)}" alt="${escapeHtml(track.album)}">
      </div>
      <div class="sp-hero-body">
        <span class="sp-status${live ? " live" : ""}"><span class="sp-status-dot"></span>${escapeHtml(status)}</span>
        <h3 class="sp-hero-title">${escapeHtml(track.title)}</h3>
        <p class="sp-hero-artist">${escapeHtml(track.artists)}</p>
        ${live ? `
          <div class="sp-progress">
            <div class="sp-progress-track"><span id="sp-progress-fill"></span></div>
            <div class="sp-times"><span id="sp-time-cur">0:00</span><span>${spFormatMs(live.durationMs)}</span></div>
          </div>` : `<p class="sp-hero-album">${escapeHtml(track.album)}</p>`}
      </div>
    </a>
  `;
}

function tickSpotifyProgress() {
  const fill = document.getElementById("sp-progress-fill");
  const cur = document.getElementById("sp-time-cur");
  const live = spLiveTrack(spState);
  if (!fill || !live) {
    clearInterval(spTicker);
    spTicker = null;
    if (spState?.nowPlaying?.isPlaying) fetchSpotifyActivity(); // انتهت الأغنية
    return;
  }
  const pos = Math.min(live.durationMs, live.progressMs + (Date.now() - spState.fetchedAt));
  fill.style.width = `${(pos / live.durationMs) * 100}%`;
  if (cur) cur.textContent = spFormatMs(pos);
}

function renderSpotifyUI(data) {
  if (!data) return;
  spState = data;
  updateVibeLive();

  renderSpotifyNow(data);

  const profileLink = document.getElementById("sp-profile-link");
  if (profileLink && data.profile?.url) profileLink.href = data.profile.url;

  const recentGrid = document.getElementById("sp-recent");
  if (recentGrid && data.recent?.length) {
    recentGrid.innerHTML = data.recent.slice(0, 4).map((t, i) => `
      <a class="sp-cover-item" style="--i: ${i};" href="${escapeHtml(t.url)}" target="_blank" rel="noopener noreferrer">
        <div class="sp-cover">
          <img src="${escapeHtml(t.image)}" alt="${escapeHtml(t.album)}" loading="lazy">
          <span class="sp-play" aria-hidden="true"></span>
          <span class="sp-ago">${escapeHtml(getRelativeTime(t.playedAt))}</span>
        </div>
        <span class="sp-cover-title">${escapeHtml(t.title)}</span>
        <span class="sp-cover-artist">${escapeHtml(t.artists)}</span>
      </a>
    `).join("");
  }

  const topList = document.getElementById("sp-top");
  if (topList && data.top?.length) {
    topList.innerHTML = data.top.slice(0, 5).map((t, i) => `
      <li style="--i: ${i};">
        <a class="sp-top-item${i === 0 ? " is-first" : ""}" href="${escapeHtml(t.url)}" target="_blank" rel="noopener noreferrer">
          <span class="sp-top-rank">${i + 1}</span>
          <img class="sp-top-art" src="${escapeHtml(t.image)}" alt="" loading="lazy">
          <span class="sp-top-text">
            <span class="sp-top-title">${escapeHtml(t.title)}</span>
            <span class="sp-top-artist">${escapeHtml(t.artists)}</span>
          </span>
          <span class="sp-top-time">${spFormatMs(t.durationMs)}</span>
        </a>
      </li>
    `).join("");
  }

  if (spLiveTrack(data) && !spTicker) {
    tickSpotifyProgress();
    spTicker = setInterval(tickSpotifyProgress, 1000);
  }
}

async function fetchSpotifyActivity() {
  const section = document.getElementById("sp-section");
  if (!section) return;

  try {
    const response = await fetch(SP_WORKER_URL, { cache: "no-cache" });
    if (!response.ok) throw new Error(`Worker HTTP ${response.status}`);
    const data = await response.json();
    localStorage.setItem(SP_CACHE_KEY, JSON.stringify(data));
    renderSpotifyUI(data);
  } catch (error) {
    console.error("Spotify Error:", error);
    if (!spState) section.style.display = "none"; // لا بيانات أبداً → اخفِ القسم
  }
}

document.addEventListener("DOMContentLoaded", () => {
  if (!document.getElementById("sp-section")) return;

  try {
    const cached = JSON.parse(localStorage.getItem(SP_CACHE_KEY) || "null");
    if (cached) renderSpotifyUI(cached);
  } catch {}

  fetchSpotifyActivity();
  setInterval(() => {
    if (document.visibilityState === "visible") fetchSpotifyActivity();
  }, SP_POLL_MS);
});

/* ==========================================
   Vibe Live Line: شو بسمع هلأ + آخر فيلم
   ========================================== */
function updateVibeLive() {
  const box = document.getElementById("vibe-live");
  if (!box) return;

  const rows = [];

  if (typeof spState !== "undefined" && spState) {
    const live = spLiveTrack(spState);
    const track = live || spState.recent?.[0];
    if (track) {
      rows.push(`
        <a class="vibe-live-row" href="/vibe/music" data-tab="music">
          <span class="vl-dot${live ? " live" : ""}"></span>
          <span class="vl-text">${live ? "listening to" : "last played"}
            <span class="vl-title">${escapeHtml(track.title)}</span> — ${escapeHtml(track.artists)}</span>
        </a>`);
    }
  }

  if (lbLatest) {
    rows.push(`
      <a class="vibe-live-row" href="/vibe/films" data-tab="films">
        <span class="vl-dot"></span>
        <span class="vl-text">last watched
          <span class="vl-title">${escapeHtml(lbLatest.filmTitle)}</span>
          ${lbLatest.stars ? `<span class="vl-stars">${escapeHtml(lbLatest.stars)}</span>` : ""}</span>
      </a>`);
  }

  box.innerHTML = rows.join("");
}
