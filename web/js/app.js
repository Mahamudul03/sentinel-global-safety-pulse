/* Main interactive controller for The Sentinel Project (GDELT Editorial Design Language) */

(function () {
  const QUICK_FLIGHTS = {
    world: { lat: 20, lon: 25, zoom: 1.65, iso2: null },
    bd: { lat: 23.8103, lon: 90.4125, zoom: 6.2, iso2: "BD" },
    gb: { lat: 51.5074, lon: -0.1278, zoom: 6.0, iso2: "GB" },
    us: { lat: 38.9072, lon: -95.0, zoom: 3.6, iso2: "US" },
    jp: { lat: 35.6762, lon: 130.0, zoom: 3.8, iso2: "JP" },
    ae: { lat: 25.2048, lon: 51.0, zoom: 4.5, iso2: "AE" },
  };

  const ISO2_TO_ISO3 = {
    BD: "BGD", US: "USA", GB: "GBR", CA: "CAN", IN: "IND", CN: "CHN",
    HK: "HKG", JP: "JPN", KR: "KOR", SG: "SGP", MY: "MYS", AU: "AUS",
    DE: "DEU", FR: "FRA", AE: "ARE", SA: "SAU", BR: "BRA", ZA: "ZAF",
    NG: "NGA", TR: "TUR", SE: "SWE", NL: "NLD", ID: "IDN", PK: "PAK",
  };

  const LOCAL_REPORTS_KEY = "sentinel_local_community_reports_v1";
  const PREFS_KEY = "sentinel_user_prefs_v1";
  const SESSION_VIEWS_KEY = "sentinel_session_views_v1";

  const state = {
    lang: "en",
    events: [],
    news: [],
    worldbank: {},
    emergency: [],
    communityRepo: [],
    localReports: [],
    traffic: {},
    meta: {},
    activeCategory: "all",
    activeKeyword: "all",
    activeSource: "all",
    showCommunity: true,
    showHeatmap: false,
    showUkPolice: false,
    spinOn: true,
    refreshSeconds: 30,
    countdown: 30,
    lastGdeltBrowserSweepTs: 0,
    lastLiveStreamTs: 0,
    lastGdeltZipUrl: "",
    liveStreamUpdatedUtc: "",
    streamCursor: 0,
    browserDynamicArticles: [],
    browserDynamicEvents: [],
    activeIso2: "BD",
    consent: { locationAllowed: false, prefsCookieAllowed: false, decided: false },
    permittedGeo: null,
  };

  const JS_GAZETTEER = {
    "dhaka": ["Dhaka, Bangladesh", 23.8103, 90.4125],
    "bangladesh": ["Dhaka, Bangladesh", 23.8103, 90.4125],
    "chattogram": ["Chattogram, Bangladesh", 22.3569, 91.7832],
    "chittagong": ["Chattogram, Bangladesh", 22.3569, 91.7832],
    "gazipur": ["Gazipur, Bangladesh", 23.9999, 90.4203],
    "narayanganj": ["Narayanganj, Bangladesh", 23.6238, 90.5],
    "rangpur": ["Rangpur, Bangladesh", 25.7439, 89.2752],
    "sylhet": ["Sylhet, Bangladesh", 24.8949, 91.8687],
    "khulna": ["Khulna, Bangladesh", 22.8456, 89.5403],
    "rajshahi": ["Rajshahi, Bangladesh", 24.3745, 88.6042],
    "cumilla": ["Cumilla, Bangladesh", 23.4607, 91.1809],
    "london": ["London, UK", 51.5074, -0.1278],
    "manchester": ["Manchester, UK", 53.4808, -2.2426],
    "uk": ["London, UK", 51.5074, -0.1278],
    "britain": ["London, UK", 51.5074, -0.1278],
    "new york": ["New York, USA", 40.7128, -74.006],
    "chicago": ["Chicago, USA", 41.8781, -87.6298],
    "los angeles": ["Los Angeles, USA", 34.0522, -118.2437],
    "miami": ["Miami, USA", 25.7617, -80.1918],
    "houston": ["Houston, USA", 29.7604, -95.3698],
    "washington": ["Washington DC, USA", 38.9072, -77.0369],
    "california": ["Los Angeles, USA", 34.0522, -118.2437],
    "texas": ["Austin, USA", 30.2672, -97.7431],
    "florida": ["Miami, USA", 25.7617, -80.1918],
    "usa": ["Washington DC, USA", 38.9072, -77.0369],
    "u.s.": ["Washington DC, USA", 38.9072, -77.0369],
    "india": ["New Delhi, India", 28.6139, 77.209],
    "delhi": ["New Delhi, India", 28.6139, 77.209],
    "mumbai": ["Mumbai, India", 19.076, 72.8777],
    "kolkata": ["Kolkata, India", 22.5726, 88.3639],
    "pakistan": ["Islamabad, Pakistan", 33.6844, 73.0479],
    "karachi": ["Karachi, Pakistan", 24.8607, 67.0011],
    "china": ["Beijing, China", 39.9042, 116.4074],
    "beijing": ["Beijing, China", 39.9042, 116.4074],
    "hong kong": ["Hong Kong", 22.3193, 114.1694],
    "tokyo": ["Tokyo, Japan", 35.6762, 139.6503],
    "japan": ["Tokyo, Japan", 35.6762, 139.6503],
    "seoul": ["Seoul, South Korea", 37.5665, 126.978],
    "singapore": ["Singapore", 1.3521, 103.8198],
    "malaysia": ["Kuala Lumpur, Malaysia", 3.139, 101.6869],
    "thailand": ["Bangkok, Thailand", 13.7563, 100.5018],
    "manila": ["Manila, Philippines", 14.5995, 120.9842],
    "sydney": ["Sydney, Australia", -33.8688, 151.2093],
    "melbourne": ["Melbourne, Australia", -37.8136, 144.9631],
    "australia": ["Canberra, Australia", -35.2809, 149.13],
    "paris": ["Paris, France", 48.8566, 2.3522],
    "france": ["Paris, France", 48.8566, 2.3522],
    "berlin": ["Berlin, Germany", 52.52, 13.405],
    "germany": ["Berlin, Germany", 52.52, 13.405],
    "madrid": ["Madrid, Spain", 40.4168, -3.7038],
    "rome": ["Rome, Italy", 41.9028, 12.4964],
    "ukraine": ["Kyiv, Ukraine", 50.4501, 30.5234],
    "russia": ["Moscow, Russia", 55.7558, 37.6173],
    "canada": ["Ottawa, Canada", 45.4215, -75.6972],
    "toronto": ["Toronto, Canada", 43.6532, -79.3832],
    "brazil": ["Brasília, Brazil", -15.7975, -47.8919],
    "colombia": ["Bogotá, Colombia", 4.711, -74.0721],
    "haiti": ["Port-au-Prince, Haiti", 18.5944, -72.3074],
    "san jose": ["San Jose, USA", 37.3382, -121.8863],
    "mexico": ["Mexico City, Mexico", 19.4326, -99.1332],
    "nigeria": ["Abuja, Nigeria", 9.0765, 7.3986],
    "south africa": ["Johannesburg, South Africa", -26.2041, 28.0473],
    "dubai": ["Dubai, UAE", 25.2048, 55.2708],
    "saudi": ["Riyadh, Saudi Arabia", 24.7136, 46.6753],
    "egypt": ["Cairo, Egypt", 30.0444, 31.2357],
    "kenya": ["Nairobi, Kenya", -1.2921, 36.8219],
  };

  function classifyAndGeocodeItem(rawTitle, link, pubDate, defaultRegion, defaultSrc) {
    let title = (rawTitle || "").trim();
    let srcName = defaultSrc || "Live Wire";
    const dashIdx = title.lastIndexOf(" - ");
    if (dashIdx > 20 && title.length - dashIdx < 48) {
      srcName = title.slice(dashIdx + 3).trim();
      title = title.slice(0, dashIdx).trim();
    }
    const lower = title.toLowerCase();
    let category = "unrest_security";
    let sev = 54;
    if (/(murder|homicide|shooting|gunfire|gunman|stabbing|assault|kidnap|killed|killing|arson)/.test(lower)) {
      category = "violent_assault";
      sev = 74;
    } else if (/(robbery|robbed|heist|burglar|carjacking|theft|larceny|mugging|snatching|looting)/.test(lower)) {
      category = "robbery_theft";
      sev = 64;
    } else if (/(bribery|bribe|extortion|corruption|blackmail|embezzl|launder|racket)/.test(lower)) {
      category = "bribery_extortion";
      sev = 62;
    } else if (/(fraud|scam|phishing|cybercrime|ransomware|ponzi|cyberattack|data breach|counterfeit)/.test(lower)) {
      category = "fraud_cyber";
      sev = 60;
    } else if (/(hoax|rumor|rumour|fake news|misinformation|disinformation|fact[- ]check|deepfake)/.test(lower)) {
      category = "rumor_disinfo";
      sev = 52;
    }

    let place = defaultRegion || "Global";
    let lat = null;
    let lon = null;
    for (const [token, coords] of Object.entries(JS_GAZETTEER)) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) {
        place = coords[0];
        lat = coords[1];
        lon = coords[2];
        break;
      }
    }
    if (lat === null && defaultRegion === "Bangladesh") {
      place = "Dhaka, Bangladesh";
      lat = 23.8103;
      lon = 90.4125;
    }

    let pubIso = "";
    if (pubDate) {
      const parsed = new Date(pubDate.replace(" ", "T") + (pubDate.includes("T") || pubDate.includes("GMT") ? "" : "Z"));
      pubIso = Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
    } else {
      pubIso = new Date().toISOString();
    }

    const keywords = (lower.match(/[a-z]{4,}/g) || []).slice(0, 6);
    const id = `live-${Math.abs([...title].reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0))}`;
    return {
      article: {
        id,
        source_name: srcName,
        title,
        url: link,
        place,
        lat,
        lon,
        category,
        keywords,
        severity: sev,
        published_utc: pubIso,
        verification: { tier: "CORROBORATED", confidence_score: 68 },
      },
      event:
        lat !== null
          ? {
              id,
              source_type: "live_rss_wire",
              category,
              keywords,
              title,
              place,
              lat,
              lon,
              severity: sev,
              verification: { tier: "CORROBORATED", confidence_score: 68 },
              url: link,
              published_utc: pubIso,
            }
          : null,
    };
  }

  function el(id) {
    return document.getElementById(id);
  }

  function tr(key) {
    const dict = window.SENTINEL_I18N[state.lang] || window.SENTINEL_I18N.en;
    return dict[key] || window.SENTINEL_I18N.en[key] || key;
  }

  function trCategory(cat) {
    const dict = window.SENTINEL_I18N[state.lang]?.categories || window.SENTINEL_I18N.en.categories;
    return dict[cat] || cat;
  }

  window.formatDualTime = function (isoUtc) {
    if (!isoUtc) return "Timestamp unavailable";
    const d = new Date(isoUtc);
    if (Number.isNaN(d.getTime())) return isoUtc;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
    const localStr = d.toLocaleString(state.lang === "bn" ? "bn-BD" : "en-GB", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const utcStr = d.toISOString().slice(11, 16) + " UTC";
    return `${localStr} (${tz}) · ${utcStr}`;
  };

  function loadPreferences() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p.lang === "bn" || p.lang === "en") state.lang = p.lang;
        if (Number.isFinite(Number(p.refreshSeconds))) {
          state.refreshSeconds = Number(p.refreshSeconds);
          state.countdown = state.refreshSeconds;
        }
        if (p.consent) state.consent = p.consent;
      }
      const localRepRaw = localStorage.getItem(LOCAL_REPORTS_KEY);
      if (localRepRaw) state.localReports = JSON.parse(localRepRaw) || [];
    } catch (_) {}
  }

  function savePreferences() {
    if (!state.consent.prefsCookieAllowed) return;
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ lang: state.lang, refreshSeconds: state.refreshSeconds, consent: state.consent })
      );
      document.cookie = `sentinel_lang=${state.lang}; max-age=2592000; path=/; SameSite=Lax`;
    } catch (_) {}
  }

  function applyTranslations() {
    document.documentElement.lang = state.lang === "bn" ? "bn" : "en";
    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const k = node.getAttribute("data-i18n");
      if (k) node.textContent = tr(k);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
      const k = node.getAttribute("data-i18n-placeholder");
      if (k) node.setAttribute("placeholder", tr(k));
    });
    el("lang-toggle-btn").textContent = tr("langButton");
    el("spin-toggle-btn").textContent = state.spinOn ? tr("spinOn") : tr("spinOff");
    renderAll();
    renderEmergencyCountrySelector();
  }

  function updateClocks() {
    const now = new Date();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
    const readout = el("clock-readout");
    if (readout) {
      readout.textContent = `UTC: ${now.toISOString().slice(11, 19)}Z · ${tz}: ${now.toLocaleTimeString(undefined, { hour12: false })}`;
    }
    const preview = el("rep-timestamp-preview");
    if (preview) {
      preview.textContent = `Auto-Timestamp: ${window.formatDualTime(now.toISOString())}`;
    }
  }

  function getMergedEvents() {
    const raw = [...state.browserDynamicEvents, ...state.events];
    if (state.showCommunity) {
      raw.push(...state.communityRepo, ...state.localReports);
    }
    const seen = new Set();
    const list = [];
    for (const ev of raw) {
      const k = (ev.title || ev.id || "").toLowerCase().slice(0, 65);
      if (k && seen.has(k)) continue;
      if (k) seen.add(k);
      list.push(ev);
    }
    return list
      .filter((ev) => {
        if (state.activeCategory !== "all" && ev.category !== state.activeCategory) return false;
        if (state.activeKeyword !== "all") {
          const hay = `${ev.title || ""} ${(ev.keywords || []).join(" ")} ${ev.place || ""}`.toLowerCase();
          if (!hay.includes(state.activeKeyword.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => String(b.published_utc || "").localeCompare(String(a.published_utc || "")));
  }

  function renderKpis() {
    const row = el("kpi-row");
    row.replaceChildren();
    const merged = getMergedEvents();
    const highAlerts = merged.filter((e) => Number(e.severity) >= 65 || e.verification?.tier === "DISINFO_ALERT").length;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

    [
      { label: tr("kpiSignals"), val: String(merged.length), sub: tr("kpiSignalsSub") },
      { label: tr("kpiNews"), val: String(state.news.length + state.browserDynamicArticles.length), sub: tr("kpiNewsSub") },
      { label: tr("kpiAlerts"), val: String(highAlerts), sub: tr("kpiAlertsSub") },
      { label: tr("kpiActiveTz"), val: tz.split("/").pop().replace(/_/g, " "), sub: tr("kpiActiveTzSub") },
    ].forEach((c) => {
      const d = document.createElement("div");
      d.className = "kpi-card";
      d.innerHTML = `<div class="kpi-label"></div><div class="kpi-value"></div><div class="kpi-sub"></div>`;
      d.querySelector(".kpi-label").textContent = c.label;
      d.querySelector(".kpi-value").textContent = c.val;
      d.querySelector(".kpi-sub").textContent = c.sub;
      row.appendChild(d);
    });
  }

  function renderCategoryFilters() {
    const bar = el("category-filters");
    bar.replaceChildren();

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = `cat-pill ${state.activeCategory === "all" ? "active" : ""}`;
    allBtn.textContent = tr("allCategories");
    allBtn.onclick = () => {
      state.activeCategory = "all";
      renderAll();
    };
    bar.appendChild(allBtn);

    Object.entries(window.SentinelGlobeMap.CATEGORY_COLORS).forEach(([key, color]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cat-pill ${state.activeCategory === key ? "active" : ""}`;
      const dot = document.createElement("span");
      dot.className = "cat-dot";
      dot.style.background = color;
      const lbl = document.createElement("span");
      lbl.textContent = trCategory(key);
      btn.append(dot, lbl);
      btn.onclick = () => {
        state.activeCategory = state.activeCategory === key ? "all" : key;
        renderAll();
      };
      bar.appendChild(btn);
    });
  }

  function renderKeywordPills() {
    const wrap = el("keyword-pills");
    wrap.replaceChildren();
    const base = state.meta.base_keywords || [];
    const baseSet = new Set(base);
    const freq = new Map();
    (state.meta.trending_keywords || []).forEach((t) => freq.set(t.keyword, t.count));

    const stop = new Set(["about", "after", "their", "there", "these", "which", "where", "could", "would", "today", "report", "news"]);
    [...state.browserDynamicArticles, ...state.browserDynamicEvents].forEach((item) => {
      const toks = new Set((String(item.title || "").toLowerCase().match(/[a-z]{5,}/g) || []).filter((w) => !stop.has(w)));
      toks.forEach((tok) => freq.set(tok, (freq.get(tok) || 0) + 1));
    });
    const trending = Array.from(freq.entries())
      .map(([keyword, count]) => ({ keyword, count, kind: baseSet.has(keyword) ? "base" : "adaptive" }))
      .sort((a, b) => b.count - a.count);

    const makePill = (kw, label, extraClass = "") => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `kw-pill ${extraClass} ${state.activeKeyword === kw ? "active" : ""}`;
      b.textContent = label;
      b.onclick = () => {
        state.activeKeyword = state.activeKeyword === kw ? "all" : kw;
        renderAll();
      };
      return b;
    };

    wrap.appendChild(makePill("all", "ALL"));
    trending.slice(0, 10).forEach((t) => {
      wrap.appendChild(makePill(t.keyword, `#${t.keyword} (${t.count})`, t.kind === "adaptive" ? "adaptive" : ""));
    });
    base.slice(0, 6).forEach((b) => {
      if (!trending.some((t) => t.keyword === b)) wrap.appendChild(makePill(b, b));
    });
  }

  function renderNewsWire() {
    const filterWrap = el("news-source-filters");
    const listWrap = el("wire-feed-list");
    filterWrap.replaceChildren();
    listWrap.replaceChildren();

    const rawCombined = [...state.browserDynamicArticles, ...state.news];
    const seenArts = new Set();
    const combined = [];
    for (const item of rawCombined) {
      const key = (item.title || item.url || "").toLowerCase().slice(0, 70);
      if (key && seenArts.has(key)) continue;
      if (key) seenArts.add(key);
      combined.push(item);
    }
    combined.sort((a, b) => String(b.published_utc || "").localeCompare(String(a.published_utc || "")));

    const sources = ["all", ...new Set(combined.map((n) => n.source_name).filter(Boolean))].slice(0, 14);

    sources.forEach((src) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `chip-btn ${state.activeSource === src ? "active" : ""}`;
      b.textContent = src === "all" ? "All Outlets" : src;
      b.onclick = () => {
        state.activeSource = src;
        renderNewsWire();
      };
      filterWrap.appendChild(b);
    });

    const filtered = combined.filter((item) => {
      if (state.activeSource !== "all" && item.source_name !== state.activeSource) return false;
      if (state.activeCategory !== "all" && item.category !== state.activeCategory) return false;
      if (state.activeKeyword !== "all") {
        const hay = `${item.title} ${item.summary || ""}`.toLowerCase();
        if (!hay.includes(state.activeKeyword.toLowerCase())) return false;
      }
      return true;
    });

    if (state.liveStreamUpdatedUtc) {
      el("sync-status-chip").textContent = `LIVE GDELT: ${state.liveStreamUpdatedUtc.slice(11, 19)} UTC (+${state.browserDynamicEvents.length} map / +${state.browserDynamicArticles.length} wire)`;
    } else if (state.meta.generated_utc) {
      el("sync-status-chip").textContent = `Synced: ${state.meta.generated_utc.slice(11, 16)} UTC`;
    } else {
      el("sync-status-chip").textContent = "Live Feed";
    }

    if (!filtered.length) {
      const empty = document.createElement("p");
      empty.className = "muted-note";
      empty.textContent = "No headlines match current filter. Click ALL keywords to reset.";
      listWrap.appendChild(empty);
      return;
    }

    filtered.slice(0, 24).forEach((art) => {
      const card = document.createElement("article");
      card.className = "feed-card";
      const tier = art.verification?.tier || "SINGLE_SOURCE";

      const top = document.createElement("div");
      top.className = "feed-meta-top";
      const srcTag = document.createElement("span");
      srcTag.className = "source-tag";
      srcTag.textContent = `${art.source_name} · ${art.place || "Global"}`;
      const badge = document.createElement("span");
      badge.className = `ver-badge ver-${tier}`;
      badge.textContent = `${tier} (${art.verification?.confidence_score ?? 50})`;
      top.append(srcTag, badge);

      const h = document.createElement("h4");
      h.className = "feed-title";
      const a = document.createElement("a");
      a.href = art.url || "#";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = art.title;
      h.appendChild(a);

      const sub = document.createElement("div");
      sub.className = "feed-sub";
      sub.textContent = `${trCategory(art.category)} · ${window.formatDualTime(art.published_utc)}`;

      card.append(top, h, sub);
      listWrap.appendChild(card);
    });
  }

  function renderRegionBreakdown() {
    const wrap = el("region-rank-list");
    if (!wrap) return;
    wrap.replaceChildren();
    const counts = {};
    getMergedEvents().forEach((ev) => {
      const key = String(ev.place || "Global").split(",").pop().trim();
      counts[key] = (counts[key] || 0) + 1;
    });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (!top.length) {
      wrap.innerHTML = `<span class="muted-note">No active geographic counts for current filter.</span>`;
      return;
    }
    top.forEach(([place, count]) => {
      const row = document.createElement("div");
      row.className = "region-rank-row";
      row.style.cssText = "display:flex;justify-content:space-between;align-items:center;";
      const nameSpan = document.createElement("span");
      nameSpan.textContent = place;
      const valSpan = document.createElement("strong");
      valSpan.style.fontFamily = "var(--font-mono)";
      valSpan.textContent = `${count} signals`;
      row.append(nameSpan, valSpan);
      wrap.appendChild(row);
    });
  }

  function renderEmergencyCountrySelector() {
    const sel = el("emergency-country-select");
    if (!sel.options.length && state.emergency.length) {
      state.emergency.forEach((c) => {
        const opt = document.createElement("option");
        opt.value = c.iso2;
        opt.textContent = `${c.country} (${c.iso2})`;
        sel.appendChild(opt);
      });
    }
    sel.value = state.activeIso2;
    renderHotlines(state.activeIso2);
    renderWorldBankChart(state.activeIso2);
  }

  function renderHotlines(iso2) {
    const grid = el("hotlines-grid");
    grid.replaceChildren();
    const rec = state.emergency.find((c) => c.iso2 === iso2) || state.emergency[0];
    if (!rec) return;

    [
      [tr("hotlinePolice"), rec.police],
      [tr("hotlineFire"), rec.fire],
      [tr("hotlineMedical"), rec.medical],
      [tr("hotlineRegion"), `${rec.country} (${rec.iso2})`],
    ].forEach(([label, val]) => {
      const d = document.createElement("div");
      d.className = "hotline-card";
      d.innerHTML = `<div class="hotline-label"></div><div class="hotline-num"></div>`;
      d.querySelector(".hotline-label").textContent = label;
      d.querySelector(".hotline-num").textContent = val;
      grid.appendChild(d);
    });

    const wide = document.createElement("div");
    wide.className = "hotline-card hotline-wide";
    wide.innerHTML = `<div class="hotline-label"></div><div class="muted-note" style="margin:4px 0 0;color:#1e293b"></div>`;
    wide.querySelector(".hotline-label").textContent = tr("hotlineDefense");
    wide.querySelector(".muted-note").textContent = `${rec.defense_security} — ${rec.notes}`;
    grid.appendChild(wide);
  }

  function renderWorldBankChart(iso2) {
    const box = el("wb-chart-box");
    const iso3 = ISO2_TO_ISO3[iso2] || "BGD";
    const entry = state.worldbank[iso3];

    box.replaceChildren();
    if (!entry || !entry.series?.length) {
      box.innerHTML = `<span class="muted-note">No recent World Bank VC.IHR.PSRC.P5 figures cached for ${iso3}.</span>`;
      return;
    }

    const head = document.createElement("div");
    head.className = "muted-note";
    head.style.margin = "0 0 8px";
    const last = entry.series[entry.series.length - 1];
    head.textContent = `${entry.country}: Intentional Homicides per 100k (${entry.series[0].year}–${last.year}, latest ${last.rate_per_100k})`;

    const maxRate = Math.max(...entry.series.map((s) => s.rate_per_100k), 1);
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 320 92");
    svg.style.width = "100%";
    svg.style.height = "92px";

    const barW = Math.floor(290 / entry.series.length) - 4;
    entry.series.forEach((pt, idx) => {
      const h = Math.max(4, Math.round((pt.rate_per_100k / maxRate) * 58));
      const x = 14 + idx * (barW + 4);
      const y = 70 - h;

      const rect = document.createElementNS(svgNS, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(Math.max(8, barW)));
      rect.setAttribute("height", String(h));
      rect.setAttribute("fill", "#fb7b10");

      const lbl = document.createElementNS(svgNS, "text");
      lbl.setAttribute("x", String(x + Math.max(8, barW) / 2));
      lbl.setAttribute("y", "85");
      lbl.setAttribute("text-anchor", "middle");
      lbl.setAttribute("font-size", "8");
      lbl.setAttribute("fill", "#475569");
      lbl.textContent = String(pt.year).slice(2);

      svg.append(rect, lbl);
    });

    box.append(head, svg);
  }

  async function scanNearbyStations() {
    const status = el("overpass-status");
    const list = el("overpass-station-list");
    const c = window.SentinelGlobeMap.getCenter();
    const d = 0.09;
    const bbox = `${(c.lat - d).toFixed(4)},${(c.lon - d).toFixed(4)},${(c.lat + d).toFixed(4)},${(c.lon + d).toFixed(4)}`;

    status.textContent = `Querying OpenStreetMap Overpass around (${c.lat.toFixed(3)}, ${c.lon.toFixed(3)})...`;
    list.replaceChildren();

    const ql = `[out:json][timeout:18];(node["amenity"~"police|fire_station|hospital"](${bbox});way["amenity"~"police|fire_station|hospital"](${bbox}););out center 20;`;
    const mirrors = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

    for (const endpoint of mirrors) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: "data=" + encodeURIComponent(ql),
        });
        if (!res.ok) continue;
        const json = await res.json();
        const pois = (json.elements || [])
          .map((item) => {
            const tags = item.tags || {};
            return {
              name: tags.name || tags["name:en"] || `${tags.amenity || "Facility"} Station`,
              kind: tags.amenity || "service",
              phone: tags.phone || tags["contact:phone"] || tags["emergency:phone"] || "",
              address: [tags["addr:street"], tags["addr:city"]].filter(Boolean).join(", "),
              lat: item.lat ?? item.center?.lat,
              lon: item.lon ?? item.center?.lon,
            };
          })
          .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
          .slice(0, 15);

        window.SentinelGlobeMap.updateEmergencyPois(pois);
        el("poi-layer-btn").classList.add("active");
        status.textContent = `Found ${pois.length} OSM stations near (${c.lat.toFixed(2)}, ${c.lon.toFixed(2)}).`;

        pois.forEach((p) => {
          const card = document.createElement("div");
          card.className = "station-card";
          const title = document.createElement("strong");
          title.textContent = `[${p.kind.toUpperCase()}] ${p.name}`;
          const meta = document.createElement("div");
          meta.className = "feed-sub";
          meta.textContent = `${p.phone ? "Tel: " + p.phone : "Phone not listed"} ${p.address ? "· " + p.address : ""}`;
          card.append(title, meta);
          card.onclick = () => {
            el("watching")?.scrollIntoView({ behavior: "smooth" });
            window.SentinelGlobeMap.flyTo(p.lat, p.lon, 13);
          };
          list.appendChild(card);
        });
        return;
      } catch (_) {}
    }

    status.textContent = "Overpass mirrors are busy (429/502). Showing verified national emergency numbers above.";
  }

  async function maybeFetchUkPolice(lat, lon) {
    if (!state.showUkPolice || lat < 49.8 || lat > 60.9 || lon < -8.6 || lon > 1.8) return;
    try {
      const res = await fetch(`https://data.police.uk/api/crimes-street/all-crime?lat=${lat.toFixed(4)}&lng=${lon.toFixed(4)}`);
      if (!res.ok) return;
      const crimes = await res.json();
      window.SentinelGlobeMap.updateUkPolice(crimes);
    } catch (_) {}
  }

  async function locateArea(queryText) {
    const q = queryText.trim();
    if (!q) return;

    const handleFound = (lat, lon, label, cc, zoom) => {
      if (ISO2_TO_ISO3[cc]) {
        state.activeIso2 = cc;
        renderEmergencyCountrySelector();
      }
      el("watching")?.scrollIntoView({ behavior: "smooth" });
      window.SentinelGlobeMap.flyTo(lat, lon, zoom);
      showRegionBrief(lat, lon, label);
      maybeFetchUkPolice(lat, lon);
    };

    try {
      const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1`);
      const data = await r.json();
      const f = data?.features?.[0];
      if (f) {
        const [lon, lat] = f.geometry.coordinates;
        const p = f.properties || {};
        handleFound(lat, lon, [p.name, p.city, p.state, p.country].filter(Boolean).join(", ") || q, String(p.countrycode || "").toUpperCase(), p.type === "country" ? 4.8 : 9.5);
        return;
      }
    } catch (_) {}

    try {
      const r2 = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1`);
      const d2 = await r2.json();
      const loc = d2?.results?.[0];
      if (loc) {
        handleFound(loc.latitude, loc.longitude, `${loc.name}, ${loc.country}`, String(loc.country_code || "").toUpperCase(), 9);
      }
    } catch (_) {}
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function showRegionBrief(lat, lon, label) {
    const card = el("region-brief-card");
    card.classList.remove("hidden");
    el("brief-eyebrow").textContent = `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`;
    el("brief-title").textContent = label;

    const nearby = getMergedEvents().filter((e) => haversineKm(lat, lon, Number(e.lat), Number(e.lon)) <= 350);
    const highest = nearby.reduce((m, e) => Math.max(m, Number(e.severity || 0)), 0);
    const tierLabel = highest >= 70 ? "Elevated Media Activity" : nearby.length > 0 ? "Moderate Signals" : "Quiet Open Wire";

    const stats = el("brief-stats");
    stats.replaceChildren();
    [
      ["Signals (~350 km)", String(nearby.length)],
      ["Signal Status", tierLabel],
    ].forEach(([k, v]) => {
      const pill = document.createElement("div");
      pill.className = "brief-stat-pill";
      pill.innerHTML = `<div class="hotline-label"></div><strong></strong>`;
      pill.querySelector(".hotline-label").textContent = k;
      pill.querySelector("strong").textContent = v;
      stats.appendChild(pill);
    });

    el("brief-note").textContent = nearby.length
      ? `Latest signal: ${nearby[0].title} (${nearby[0].verification?.tier || "SINGLE_SOURCE"}).`
      : "No recent open news-wire events matched within 350 km. Click Scan Police & Fire for local stations.";
  }

  const LIVE_RSS_STREAMS = [
    {
      rss: "https://news.google.com/rss/search?q=(crime+OR+robbery+OR+shooting+OR+assault+OR+murder+OR+arrested)+when:1d&hl=en-US&gl=US&ceid=US:en",
      region: "Global",
      label: "Global Crime Wire",
    },
    {
      rss: "https://news.google.com/rss/search?q=(fraud+OR+scam+OR+cybercrime+OR+phishing+OR+ransomware+OR+extortion)+when:1d&hl=en-US&gl=US&ceid=US:en",
      region: "Global",
      label: "Cyber & Fraud Wire",
    },
    {
      rss: "https://news.google.com/rss/search?q=(Bangladesh+crime+OR+Dhaka+police+OR+arrest+OR+robbery+OR+fraud)+when:3d&hl=en&gl=BD&ceid=BD:en",
      region: "Bangladesh",
      label: "Bangladesh Crime Wire",
    },
    {
      rss: "https://news.google.com/rss/search?q=(bribery+OR+extortion+OR+corruption+arrest+OR+hoax+scam)+when:2d&hl=en-US&gl=US&ceid=US:en",
      region: "Global",
      label: "Bribery & Hoax Watch",
    },
  ];

  async function unzipGdeltSingleCsv(zipBuf) {
    const dv = new DataView(zipBuf.buffer);
    let cdOff = -1;
    for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65557); i--) {
      if (zipBuf[i] === 0x50 && zipBuf[i + 1] === 0x4b && zipBuf[i + 2] === 0x05 && zipBuf[i + 3] === 0x06) {
        cdOff = zipBuf[i + 16] | (zipBuf[i + 17] << 8) | (zipBuf[i + 18] << 16) | (zipBuf[i + 19] << 24);
        break;
      }
    }
    if (cdOff < 0) return "";
    const compSize = dv.getUint32(cdOff + 20, true);
    const locOff = dv.getUint32(cdOff + 42, true);
    const fnLen = dv.getUint16(locOff + 26, true);
    const exLen = dv.getUint16(locOff + 28, true);
    const compStart = locOff + 30 + fnLen + exLen;
    const rawSlice = zipBuf.slice(compStart, compStart + compSize);
    if (typeof DecompressionStream === "undefined") return "";
    const stream = new Blob([rawSlice]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return await new Response(stream).text();
  }

  function slugToHeadlineClient(url) {
    try {
      const path = new URL(url).pathname.replace(/^\/+|\/+$/g, "");
      if (!path) return "";
      const seg = path.split("/").sort((a, b) => b.length - a.length)[0] || "";
      const clean = seg.replace(/\.(html?|php|aspx?|cms)$/i, "").replace(/[-_]+/g, " ").replace(/\b\d{5,}\b/g, "").trim();
      return clean.length >= 10 ? clean.charAt(0).toUpperCase() + clean.slice(1, 130) : "";
    } catch (_) {
      return "";
    }
  }

  async function fetchLiveGdeltBrowserStream(force = false) {
    try {
      const manifestResp = await fetch(`https://data.gdeltproject.org/gdeltv2/lastupdate.txt?t=${Date.now()}`);
      if (!manifestResp.ok) return false;
      const manifest = await manifestResp.text();
      const line = manifest.split(/\r?\n/).find((l) => l.includes(".export.CSV.zip"));
      if (!line) return false;
      const zipUrl = line.trim().split(/\s+/)[2].replace("http://", "https://");
      if (!force && zipUrl === state.lastGdeltZipUrl) return false;
      if (state.meta.gdelt_source === zipUrl && state.browserDynamicEvents.length > 0 && !force) return false;

      const zResp = await fetch(zipUrl);
      if (!zResp.ok) return false;
      const csvText = await unzipGdeltSingleCsv(new Uint8Array(await zResp.arrayBuffer()));
      if (!csvText) return false;

      state.lastGdeltZipUrl = zipUrl;
      const rows = csvText.split(/\r?\n/);
      const liveEvs = [];
      const liveArts = [];
      const seen = new Set();

      for (const lineRow of rows) {
        const cols = lineRow.split("\t");
        if (cols.length <= 60) continue;
        const cameo = (cols[26] || "").trim();
        const place = (cols[52] || "").trim();
        const lat = parseFloat(cols[56]);
        const lon = parseFloat(cols[57]);
        const url = (cols[60] || "").trim();
        if (!place || !url || Number.isNaN(lat) || Number.isNaN(lon) || (lat === 0 && lon === 0)) continue;

        const headline = slugToHeadlineClient(url);
        if (!headline) continue;
        const lower = `${headline} ${url}`.toLowerCase();
        const isCrime =
          /(crime|robbery|shooting|gunfire|murder|homicide|assault|fraud|scam|cybercrime|ransomware|bribery|extortion|arrested|police|smuggl|kidnap|theft|burglary|hoax|disinfo)/.test(
            lower
          ) || cameo.startsWith("18") || cameo.startsWith("19") || cameo.startsWith("20");
        if (!isCrime) continue;

        let host = "Global Wire";
        try {
          host = new URL(url).hostname.replace(/^www\./, "");
        } catch (_) {}
        const dedupeKey = `${host}:${Math.round(lat * 10)}:${Math.round(lon * 10)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const classified = classifyAndGeocodeItem(headline, url, cols[59] || "", place, `GDELT 15m · ${host}`);
        const d14 = (cols[59] || "").trim();
        const isoTs =
          d14.length === 14 && /^\d+$/.test(d14)
            ? `${d14.slice(0, 4)}-${d14.slice(4, 6)}-${d14.slice(6, 8)}T${d14.slice(8, 10)}:${d14.slice(10, 12)}:${d14.slice(12, 14)}Z`
            : new Date().toISOString();

        const sev = Number(classified.article.severity || 65);
        liveEvs.push({
          id: `gdelt-browser-${cols[0]}`,
          source_type: "gdelt_live_browser",
          category: classified.article.category,
          keywords: classified.article.keywords,
          title: headline,
          place,
          lat,
          lon,
          severity: sev,
          verification: { tier: "SINGLE_SOURCE", confidence_score: 58 },
          url,
          published_utc: isoTs,
        });
        liveArts.push({
          ...classified.article,
          id: `gdelt-art-${cols[0]}`,
          source_name: `GDELT 15m · ${host}`,
          place,
          lat,
          lon,
          published_utc: isoTs,
        });
        if (liveEvs.length >= 90) break;
      }

      if (liveEvs.length) {
        const evMap = new Map();
        [...liveEvs, ...state.browserDynamicEvents].forEach((e) => evMap.set(e.id, e));
        state.browserDynamicEvents = Array.from(evMap.values()).slice(0, 120);

        const artMap = new Map();
        [...liveArts, ...state.browserDynamicArticles].forEach((a) => artMap.set(a.id, a));
        state.browserDynamicArticles = Array.from(artMap.values()).slice(0, 90);

        state.liveStreamUpdatedUtc = liveEvs[0].published_utc || new Date().toISOString();
        renderAll();
        return true;
      }
    } catch (_) {}
    return false;
  }

  async function fetchLiveBrowserStreams(forceInitial = false) {
    // 1. Primary zero-limit GDELT 15-min global live stream directly unzipped in browser
    await fetchLiveGdeltBrowserStream(forceInitial);

    // 2. Gentle single RSS2JSON overlay (10-min cooldown so free quota never gets 429)
    try {
      const lastRssTs = Number(sessionStorage.getItem("sentinel_last_rss_ts") || "0");
      if (Date.now() - lastRssTs < 600000 && !forceInitial) return;
      sessionStorage.setItem("sentinel_last_rss_ts", String(Date.now()));
      const st = LIVE_RSS_STREAMS[state.streamCursor % LIVE_RSS_STREAMS.length];
      state.streamCursor = (state.streamCursor + 1) % LIVE_RSS_STREAMS.length;
      const resp = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(st.rss)}`);
      if (!resp.ok) return;
      const data = await resp.json();
      if (data.status !== "ok" || !Array.isArray(data.items) || !data.items.length) return;
      const parsed = data.items.slice(0, 12).map((it) =>
        classifyAndGeocodeItem(it.title, it.link, it.pubDate, st.region, st.label)
      );
      const artMap = new Map();
      [...parsed.map((p) => p.article), ...state.browserDynamicArticles].forEach((a) => artMap.set(a.id, a));
      state.browserDynamicArticles = Array.from(artMap.values()).slice(0, 90);

      const evMap = new Map();
      [...parsed.map((p) => p.event).filter(Boolean), ...state.browserDynamicEvents].forEach((e) => evMap.set(e.id, e));
      state.browserDynamicEvents = Array.from(evMap.values()).slice(0, 120);

      state.liveStreamUpdatedUtc = new Date().toISOString();
      renderAll();
    } catch (_) {}
  }

  async function runKeywordSweep(keyword) {
    const kw = keyword.trim();
    if (!kw) return;
    state.activeKeyword = kw;
    renderAll();

    const now = Date.now();
    if (now - state.lastGdeltBrowserSweepTs < 12000) return;
    state.lastGdeltBrowserSweepTs = now;

    // 1. Live Google News Crime Search via CORS rss2json (reliable 200 OK, never 429-blocked!)
    try {
      const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(kw)}+when:7d&hl=en-US&gl=US&ceid=US:en`;
      const res = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`);
      if (res.ok) {
        const data = await res.json();
        const items = (data.items || []).slice(0, 15).map((it) =>
          classifyAndGeocodeItem(it.title, it.link, it.pubDate, "Global", "Live Keyword Wire")
        );
        if (items.length) {
          const artMap = new Map();
          [...items.map((x) => x.article), ...state.browserDynamicArticles].forEach((a) => artMap.set(a.id, a));
          state.browserDynamicArticles = Array.from(artMap.values()).slice(0, 60);
          const evMap = new Map();
          [...items.map((x) => x.event).filter(Boolean), ...state.browserDynamicEvents].forEach((e) => evMap.set(e.id, e));
          state.browserDynamicEvents = Array.from(evMap.values()).slice(0, 80);
          state.liveStreamUpdatedUtc = new Date().toISOString();
          renderAll();
          return;
        }
      }
    } catch (_) {}

    // 2. Fallback to GDELT v2 Doc API when available
    try {
      const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(kw)}%20sourcelang:eng&mode=ArtList&maxrecords=8&format=json`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      const extra = (data.articles || []).map((a) =>
        classifyAndGeocodeItem(a.title || kw, a.url, a.seendate, a.sourcecountry || "Global", `GDELT Live · ${a.domain || "Web"}`)
      );
      state.browserDynamicArticles = [...extra.map((x) => x.article), ...state.browserDynamicArticles].slice(0, 60);
      state.liveStreamUpdatedUtc = new Date().toISOString();
      renderAll();
    } catch (_) {}
  }

  function runRumorCheck(text, url) {
    const out = el("rumor-result-box");
    out.classList.remove("hidden");
    const lower = text.toLowerCase();
    const words = new Set(lower.match(/[a-z0-9]{4,}/g) || []);

    let overlapCount = 0;
    const matchedSources = [];
    [...state.news, ...state.events].forEach((item) => {
      const itemWords = new Set((item.title || "").toLowerCase().match(/[a-z0-9]{4,}/g) || []);
      let common = 0;
      words.forEach((w) => {
        if (itemWords.has(w)) common++;
      });
      if (common >= 3) {
        overlapCount++;
        if (item.source_name || item.source_type) matchedSources.push(item.source_name || item.source_type);
      }
    });

    const baitWords = ["shocking", "share before", "100% true", "miracle", "guaranteed money", "rumor", "fake", "hoax"];
    const redFlags = baitWords.filter((b) => lower.includes(b));
    if (text.includes("!!")) redFlags.push("Excessive punctuation");

    let host = "";
    try {
      if (url) host = new URL(url).hostname.replace(/^www\./, "");
    } catch (_) {}

    const trustedHosts = ["bbc.co.uk", "bbc.com", "aljazeera.com", "cnn.com", "thedailystar.net", "reuters.com", "police.uk"];
    const isTrustedHost = host && trustedHosts.some((d) => host === d || host.endsWith("." + d));

    let verdict = "UNCORROBORATED / VERIFY CAREFULLY";
    let badgeClass = "ver-SINGLE_SOURCE";
    if (redFlags.length) {
      verdict = "HIGH RUMOR / MANIPULATION RISK";
      badgeClass = "ver-DISINFO_ALERT";
    } else if (overlapCount >= 2 || isTrustedHost) {
      verdict = "CORROBORATED BY ESTABLISHED SOURCES";
      badgeClass = "ver-CORROBORATED";
    }

    out.replaceChildren();
    const badge = document.createElement("span");
    badge.className = `ver-badge ${badgeClass}`;
    badge.textContent = verdict;
    const detail = document.createElement("p");
    detail.className = "muted-note";
    detail.style.marginTop = "8px";
    detail.textContent = `Wire overlap matches: ${overlapCount}${matchedSources.length ? " (" + [...new Set(matchedSources)].slice(0, 3).join(", ") + ")" : ""}. Domain: ${host || "None provided"}. Red flags: ${redFlags.length ? redFlags.join(", ") : "None"}.`;
    out.append(badge, detail);
  }

  function renderConsentAndTraffic() {
    const statusCard = el("consent-status-card");
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    statusCard.replaceChildren();
    statusCard.textContent =
      `Browser Location: ${state.consent.locationAllowed && state.permittedGeo ? `Granted (${state.permittedGeo.lat.toFixed(2)}, ${state.permittedGeo.lon.toFixed(2)})` : "Off (Private)"} · ` +
      `Preferences Cookie: ${state.consent.prefsCookieAllowed ? "Enabled" : "Off"} · ` +
      `Detected Timezone: ${tz}`;

    const grid = el("traffic-grid");
    grid.replaceChildren();
    let localViews = 1;
    try {
      localViews = Number(localStorage.getItem(SESSION_VIEWS_KEY) || "1");
    } catch (_) {}

    [
      ["GitHub Views (14d)", state.traffic.repo_views_14d ?? "Pending Actions Sync"],
      ["Unique Visitors (14d)", state.traffic.repo_unique_visitors_14d ?? "Pending Actions Sync"],
      ["Your Browser Sessions", String(localViews)],
      ["Local Draft Reports", String(state.localReports.length)],
    ].forEach(([lbl, val]) => {
      const c = document.createElement("div");
      c.className = "traffic-card";
      c.innerHTML = `<div class="hotline-label"></div><div class="hotline-num" style="font-size:14px"></div>`;
      c.querySelector(".hotline-label").textContent = lbl;
      c.querySelector(".hotline-num").textContent = String(val);
      grid.appendChild(c);
    });
  }

  function renderAll() {
    renderKpis();
    renderCategoryFilters();
    renderKeywordPills();
    renderNewsWire();
    renderRegionBreakdown();
    window.SentinelGlobeMap.updateSignals(getMergedEvents());
    renderConsentAndTraffic();
  }

  async function refreshLiveFiles() {
    try {
      const ts = `?t=${Date.now()}`;
      const [ev, nw, em, cr, tf, mt, wb] = await Promise.all([
        fetch("data/events.json" + ts).then((r) => (r.ok ? r.json() : [])),
        fetch("data/news.json" + ts).then((r) => (r.ok ? r.json() : [])),
        fetch("data/emergency_directory.json" + ts).then((r) => (r.ok ? r.json() : [])),
        fetch("data/community_reports.json" + ts).then((r) => (r.ok ? r.json() : [])),
        fetch("data/traffic_summary.json" + ts).then((r) => (r.ok ? r.json() : {})),
        fetch("data/meta.json" + ts).then((r) => (r.ok ? r.json() : {})),
        fetch("data/worldbank_homicide.json" + ts).then((r) => (r.ok ? r.json() : {})),
      ]);
      state.events = Array.isArray(ev) ? ev : [];
      state.news = Array.isArray(nw) ? nw : [];
      state.emergency = Array.isArray(em) ? em : [];
      state.communityRepo = Array.isArray(cr) ? cr : [];
      state.traffic = tf || {};
      state.meta = mt || {};
      state.worldbank = wb || {};
      renderEmergencyCountrySelector();
      renderAll();
    } catch (_) {}
  }

  function requestBrowserLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.consent.locationAllowed = true;
        state.consent.decided = true;
        state.permittedGeo = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        savePreferences();
        el("consent-toast").classList.add("hidden");
        window.SentinelGlobeMap.flyTo(pos.coords.latitude, pos.coords.longitude, 11);
        showRegionBrief(pos.coords.latitude, pos.coords.longitude, "Your Permitted Browser Location");
        renderConsentAndTraffic();
      },
      () => {
        state.consent.locationAllowed = false;
        renderConsentAndTraffic();
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  function openReportModal(lat, lon, placeHint = "") {
    const c = window.SentinelGlobeMap.getCenter();
    el("rep-lat").value = (lat ?? c.lat).toFixed(4);
    el("rep-lon").value = (lon ?? c.lon).toFixed(4);
    if (placeHint) el("rep-place").value = placeHint;
    el("report-feedback-msg").textContent = "";
    updateClocks();
    el("report-modal").classList.remove("hidden");
  }

  function wireScrollSpy() {
    const subnav = el("sub-navbar");
    const leader = el("intro-leader");
    if (!subnav || !leader) return;
    window.addEventListener(
      "scroll",
      () => {
        const threshold = leader.offsetTop + leader.offsetHeight - 125;
        subnav.classList.toggle("stuck", window.scrollY > threshold);
        const sections = ["#intro", "#watching", "#computing", "#downloading", "#blogging", "#actionbox"];
        let activeHash = "#intro";
        sections.forEach((id) => {
          const node = document.querySelector(id);
          if (node && window.scrollY >= node.offsetTop - 160) activeHash = id;
        });
        document.querySelectorAll(".sub-nav-list li").forEach((li) => {
          const href = li.querySelector("a")?.getAttribute("href");
          li.classList.toggle("active", href === activeHash);
        });
      },
      { passive: true }
    );
  }

  function wireEvents() {
    wireScrollSpy();

    el("area-search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      locateArea(el("area-search-input").value);
    });

    document.querySelectorAll("[data-fly]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = QUICK_FLIGHTS[btn.getAttribute("data-fly")];
        if (!target) return;
        el("watching")?.scrollIntoView({ behavior: "smooth" });
        window.SentinelGlobeMap.flyTo(target.lat, target.lon, target.zoom);
        if (target.iso2) {
          state.activeIso2 = target.iso2;
          renderEmergencyCountrySelector();
          showRegionBrief(target.lat, target.lon, btn.textContent);
          maybeFetchUkPolice(target.lat, target.lon);
        }
      });
    });

    document.querySelectorAll("[data-filter-cat]").forEach((link) => {
      link.addEventListener("click", () => {
        state.activeCategory = link.getAttribute("data-filter-cat");
        renderAll();
      });
    });

    el("refresh-interval").value = String(state.refreshSeconds);
    el("refresh-interval").addEventListener("change", (e) => {
      state.refreshSeconds = Number(e.target.value);
      state.countdown = state.refreshSeconds;
      el("refresh-countdown").textContent = state.refreshSeconds > 0 ? `${state.countdown}s` : "Off";
      savePreferences();
    });

    el("scan-now-btn").addEventListener("click", () => {
      state.countdown = state.refreshSeconds || 30;
      refreshLiveFiles();
      fetchLiveBrowserStreams(true);
    });

    el("proj-toggle-btn").addEventListener("click", (e) => {
      const mode = window.SentinelGlobeMap.toggleProjection();
      e.currentTarget.textContent = mode === "globe" ? tr("projGlobe") : tr("projFlat");
    });

    el("spin-toggle-btn").addEventListener("click", (e) => {
      state.spinOn = !state.spinOn;
      window.SentinelGlobeMap.setSpin(state.spinOn);
      e.currentTarget.classList.toggle("active", state.spinOn);
      e.currentTarget.textContent = state.spinOn ? tr("spinOn") : tr("spinOff");
    });

    el("lang-toggle-btn").addEventListener("click", () => {
      state.lang = state.lang === "en" ? "bn" : "en";
      savePreferences();
      applyTranslations();
    });

    el("heatmap-toggle-btn").addEventListener("click", (e) => {
      state.showHeatmap = !state.showHeatmap;
      e.currentTarget.classList.toggle("active", state.showHeatmap);
      window.SentinelGlobeMap.setHeatmapVisible(state.showHeatmap);
    });

    el("poi-layer-btn").addEventListener("click", scanNearbyStations);

    el("uk-police-btn").addEventListener("click", (e) => {
      state.showUkPolice = !state.showUkPolice;
      e.currentTarget.classList.toggle("active", state.showUkPolice);
      if (state.showUkPolice) {
        window.SentinelGlobeMap.flyTo(51.5074, -0.1278, 12);
        maybeFetchUkPolice(51.5074, -0.1278);
      } else {
        window.SentinelGlobeMap.updateUkPolice([]);
      }
    });

    el("community-layer-btn").addEventListener("click", (e) => {
      state.showCommunity = !state.showCommunity;
      e.currentTarget.classList.toggle("active", state.showCommunity);
      renderAll();
    });

    el("close-brief-btn").addEventListener("click", () => el("region-brief-card").classList.add("hidden"));
    el("brief-scan-stations-btn").addEventListener("click", () => {
      el("downloading")?.scrollIntoView({ behavior: "smooth" });
      scanNearbyStations();
    });
    el("brief-report-here-btn").addEventListener("click", () => {
      const c = window.SentinelGlobeMap.getCenter();
      openReportModal(c.lat, c.lon, el("brief-title").textContent);
    });

    el("custom-keyword-form").addEventListener("submit", (e) => {
      e.preventDefault();
      runKeywordSweep(el("custom-keyword-input").value);
    });

    el("emergency-country-select").addEventListener("change", (e) => {
      state.activeIso2 = e.target.value;
      const rec = state.emergency.find((x) => x.iso2 === state.activeIso2);
      renderHotlines(state.activeIso2);
      renderWorldBankChart(state.activeIso2);
      if (rec) window.SentinelGlobeMap.flyTo(rec.lat, rec.lon, 5.2);
    });

    el("scan-overpass-btn").addEventListener("click", scanNearbyStations);

    el("rumor-check-form").addEventListener("submit", (e) => {
      e.preventDefault();
      runRumorCheck(el("rumor-text-input").value, el("rumor-url-input").value);
    });

    el("corner-report-fab").addEventListener("click", () => openReportModal());
    el("open-report-inline-btn").addEventListener("click", () => openReportModal());
    el("actionbox-report-btn").addEventListener("click", () => openReportModal());
    el("close-report-modal-btn").addEventListener("click", () => el("report-modal").classList.add("hidden"));

    el("rep-use-center-btn").addEventListener("click", () => {
      const c = window.SentinelGlobeMap.getCenter();
      el("rep-lat").value = c.lat.toFixed(4);
      el("rep-lon").value = c.lon.toFixed(4);
    });
    el("rep-use-gps-btn").addEventListener("click", () => {
      if (state.permittedGeo) {
        el("rep-lat").value = state.permittedGeo.lat.toFixed(4);
        el("rep-lon").value = state.permittedGeo.lon.toFixed(4);
      } else {
        requestBrowserLocation();
      }
    });

    function collectReportPayload() {
      return {
        category: el("rep-category").value,
        place: el("rep-place").value.trim() || "Reported area",
        lat: Number(el("rep-lat").value),
        lon: Number(el("rep-lon").value),
        title: el("rep-title").value.trim(),
        notes: el("rep-notes").value.trim(),
        recorded_utc: new Date().toISOString(),
      };
    }

    el("anonymous-report-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const p = collectReportPayload();
      const record = {
        id: `local-${Date.now()}`,
        source_type: "community_local_preview",
        category: p.category,
        title: p.title,
        notes: p.notes,
        place: p.place,
        lat: p.lat,
        lon: p.lon,
        published_utc: p.recorded_utc,
        severity: 55,
        verification: { tier: "SINGLE_SOURCE", confidence_score: 25 },
      };
      state.localReports.unshift(record);
      try {
        localStorage.setItem(LOCAL_REPORTS_KEY, JSON.stringify(state.localReports.slice(0, 40)));
      } catch (_) {}
      renderAll();
      window.SentinelGlobeMap.flyTo(p.lat, p.lon, 11);
      el("report-feedback-msg").textContent = tr("reportSavedLocal");
    });

    el("publish-github-issue-btn").addEventListener("click", () => {
      const p = collectReportPayload();
      if (!p.title || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) {
        el("report-feedback-msg").textContent = "Fill headline and coordinates first.";
        return;
      }
      const body = `Anonymous Safety Signal Submission (auto-scrubbed on moderation):\n\n\`\`\`json\n${JSON.stringify(p, null, 2)}\n\`\`\``;
      const issueUrl = `https://github.com/Mahamudul03/sentinel-global-safety-pulse/issues/new?title=${encodeURIComponent("[Community Signal Report] " + p.title)}&body=${encodeURIComponent(body)}`;
      window.open(issueUrl, "_blank", "noopener,noreferrer");
    });

    el("request-geo-btn").addEventListener("click", requestBrowserLocation);
    el("toggle-cookies-btn").addEventListener("click", () => {
      state.consent.prefsCookieAllowed = !state.consent.prefsCookieAllowed;
      state.consent.decided = true;
      savePreferences();
      renderConsentAndTraffic();
    });

    el("consent-accept-btn").addEventListener("click", () => {
      state.consent.prefsCookieAllowed = true;
      state.consent.decided = true;
      savePreferences();
      requestBrowserLocation();
      el("consent-toast").classList.add("hidden");
    });
    el("consent-decline-btn").addEventListener("click", () => {
      state.consent.decided = true;
      state.consent.locationAllowed = false;
      state.consent.prefsCookieAllowed = false;
      el("consent-toast").classList.add("hidden");
      renderConsentAndTraffic();
    });
  }

  function startTimers() {
    updateClocks();
    setInterval(updateClocks, 1000);
    setInterval(() => {
      if (state.refreshSeconds <= 0) return;
      state.countdown -= 1;
      if (state.countdown <= 0) {
        state.countdown = state.refreshSeconds;
        refreshLiveFiles();
        fetchLiveBrowserStreams(false);
      }
      el("refresh-countdown").textContent = `${state.countdown}s`;
    }, 1000);
  }

  function initSessionCounter() {
    try {
      const v = Number(localStorage.getItem(SESSION_VIEWS_KEY) || "0") + 1;
      localStorage.setItem(SESSION_VIEWS_KEY, String(v));
    } catch (_) {}
  }

  function bootstrap() {
    initSessionCounter();
    loadPreferences();
    window.SentinelGlobeMap.init("map", {
      onPointSelect: (lat, lon, props) => showRegionBrief(lat, lon, props.place || "Selected Area"),
    });
    wireEvents();
    applyTranslations();
    refreshLiveFiles();
    fetchLiveBrowserStreams(true);
    startTimers();
    if (!state.consent.decided) {
      el("consent-toast").classList.remove("hidden");
    }
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
