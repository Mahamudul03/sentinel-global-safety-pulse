/* GDELT Hero Network + White-Band Spinning Preview Globe + MapLibre v5 3D/2D Geospatial Controller */

window.SentinelGlobeMap = (function () {
  const CATEGORY_COLORS = {
    violent_assault: "#f43f5e",
    robbery_theft: "#fb7b10",
    fraud_cyber: "#8b5cf6",
    bribery_extortion: "#eab308",
    unrest_security: "#0284c7",
    rumor_disinfo: "#d946ef",
  };

  let map = null;
  let spinEnabled = true;
  let userInteracting = false;
  let projectionMode = "globe";
  let onPointSelectCb = null;
  let fallbackCanvas = false;
  let fallbackCtx = null;
  let fallbackCanvasEl = null;
  let fallbackCenter = { lat: 20, lon: 65 };
  let latestSignals = [];
  let latestPois = [];
  let latestUkPolice = [];
  let heatmapVisible = false;

  // White-band intro rotating globe (mirrors GDELT's signature spinningglobe on white)
  let introGlobeEl = null;
  let introGlobeCtx = null;
  let introRotLon = 55;

  const BASE_STYLE = {
    version: 8,
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources: {
      "esri-dark-base": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 16,
        attribution: "© Esri, HERE, Garmin, © OpenStreetMap contributors",
      },
      "esri-dark-labels": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 16,
      },
    },
    layers: [
      { id: "esri-dark-base-layer", type: "raster", source: "esri-dark-base", minzoom: 0, maxzoom: 18 },
      { id: "esri-dark-labels-layer", type: "raster", source: "esri-dark-labels", minzoom: 0, maxzoom: 18 },
    ],
  };

  function emptyGeoJson() {
    return { type: "FeatureCollection", features: [] };
  }

  function toFeatures(items) {
    return {
      type: "FeatureCollection",
      features: (items || [])
        .filter((e) => Number.isFinite(Number(e.lat)) && Number.isFinite(Number(e.lon)))
        .map((e) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [Number(e.lon), Number(e.lat)] },
          properties: {
            id: String(e.id || ""),
            title: String(e.title || "Safety signal"),
            place: String(e.place || "Global"),
            category: String(e.category || "unrest_security"),
            severity: Number(e.severity || 45),
            url: String(e.url || ""),
            published_utc: String(e.published_utc || ""),
            source_type: String(e.source_type || "gdelt_v2"),
            tier: String(e.verification?.tier || "SINGLE_SOURCE"),
            notes: String(e.notes || ""),
          },
        })),
    };
  }

  function projectOrtho(latDeg, lonDeg, cx, cy, R, centerLat, centerLon) {
    const phi = (latDeg * Math.PI) / 180;
    const lam = (lonDeg * Math.PI) / 180;
    const phi0 = (centerLat * Math.PI) / 180;
    const lam0 = (centerLon * Math.PI) / 180;
    const cosc = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(lam - lam0);
    const x = cx + R * Math.cos(phi) * Math.sin(lam - lam0);
    const y = cy - R * (Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(lam - lam0));
    return { x, y, visible: cosc >= 0 };
  }

  function initHeroNetworkCanvas(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const nodes = Array.from({ length: 46 }, (_, i) => ({
      x: ((i * 97) % 100) / 100,
      y: ((i * 53 + 17) % 100) / 100,
      vx: (((i % 5) - 2) * 0.00018),
      vy: ((((i + 2) % 5) - 2) * 0.00014),
      hot: i % 6 === 0,
    }));

    function draw() {
      const w = (canvas.width = canvas.parentElement?.clientWidth || 1200);
      const h = (canvas.height = canvas.parentElement?.clientHeight || 455);
      ctx.clearRect(0, 0, w, h);

      nodes.forEach((n) => {
        n.x = (n.x + n.vx + 1) % 1;
        n.y = (n.y + n.vy + 1) % 1;
      });

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = (nodes[i].x - nodes[j].x) * w;
          const dy = (nodes[i].y - nodes[j].y) * h;
          const d = Math.hypot(dx, dy);
          if (d < 175) {
            ctx.strokeStyle = nodes[i].hot || nodes[j].hot
              ? `rgba(251, 123, 16, ${(1 - d / 175) * 0.36})`
              : `rgba(148, 163, 184, ${(1 - d / 175) * 0.24})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(nodes[i].x * w, nodes[i].y * h);
            ctx.lineTo(nodes[j].x * w, nodes[j].y * h);
            ctx.stroke();
          }
        }
      }

      nodes.forEach((n) => {
        ctx.fillStyle = n.hot ? "#fb7b10" : "rgba(186, 230, 253, 0.72)";
        ctx.beginPath();
        ctx.arc(n.x * w, n.y * h, n.hot ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      });
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  function renderWhiteIntroGlobe() {
    if (!introGlobeCtx || !introGlobeEl) return;
    const w = introGlobeEl.width;
    const h = introGlobeEl.height;
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.41;
    const ctx = introGlobeCtx;
    ctx.clearRect(0, 0, w, h);

    // Subtle crisp slate-blue sphere fill on white editorial canvas (GDELT intro aesthetic)
    const grad = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.25, R * 0.15, cx, cy, R);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.65, "#ebf0f4");
    grad.addColorStop(1, "#cbd5e1");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.strokeStyle = "rgba(100, 116, 139, 0.28)";
    ctx.lineWidth = 1;
    for (let lon = -180; lon < 180; lon += 25) {
      ctx.beginPath();
      let started = false;
      for (let lat = -85; lat <= 85; lat += 6) {
        const pt = projectOrtho(lat, lon, cx, cy, R, 16, introRotLon);
        if (pt.visible) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
        } else started = false;
      }
      ctx.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 25) {
      ctx.beginPath();
      let started = false;
      for (let lon = -180; lon <= 180; lon += 6) {
        const pt = projectOrtho(lat, lon, cx, cy, R, 16, introRotLon);
        if (pt.visible) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
        } else started = false;
      }
      ctx.stroke();
    }

    // Plot signal network pulses onto white intro spinning globe
    for (const item of latestSignals.slice(0, 80)) {
      const pt = projectOrtho(Number(item.lat), Number(item.lon), cx, cy, R, 16, introRotLon);
      if (!pt.visible) continue;
      ctx.fillStyle = CATEGORY_COLORS[item.category] || "#fb7b10";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(3.5, Math.min(7, Number(item.severity || 45) / 13)), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function initIntroSpinningGlobe(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    introGlobeEl = canvas;
    introGlobeCtx = canvas.getContext("2d");

    canvas.addEventListener("click", (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) * canvas.width) / rect.width;
      const py = ((e.clientY - rect.top) * canvas.height) / rect.height;
      const R = Math.min(canvas.width, canvas.height) * 0.41;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;

      let hit = null;
      let best = 20;
      for (const item of latestSignals) {
        const pt = projectOrtho(Number(item.lat), Number(item.lon), cx, cy, R, 16, introRotLon);
        if (!pt.visible) continue;
        const dist = Math.hypot(pt.x - px, pt.y - py);
        if (dist < best) {
          best = dist;
          hit = item;
        }
      }

      document.getElementById("watching")?.scrollIntoView({ behavior: "smooth" });
      if (hit) {
        flyTo(Number(hit.lat), Number(hit.lon), 5.5);
        if (onPointSelectCb) onPointSelectCb(Number(hit.lat), Number(hit.lon), hit);
      } else {
        flyTo(23.8, introRotLon, 3.0);
      }
    });
  }

  function initFallbackCanvasGlobe(containerId) {
    fallbackCanvas = true;
    const container = document.getElementById(containerId);
    if (!container) return;
    container.replaceChildren();
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:100%;height:100%;display:block;cursor:grab;";
    container.appendChild(canvas);
    fallbackCanvasEl = canvas;
    fallbackCtx = canvas.getContext("2d");

    function resize() {
      canvas.width = container.clientWidth || 900;
      canvas.height = container.clientHeight || 550;
    }
    resize();
    window.addEventListener("resize", resize);
  }

  function renderFallbackGlobe() {
    if (!fallbackCtx || !fallbackCanvasEl) return;
    const w = fallbackCanvasEl.width;
    const h = fallbackCanvasEl.height;
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.39;
    const ctx = fallbackCtx;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = "#081427";
    ctx.strokeStyle = "rgba(251, 123, 16, 0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1;
    for (let lon = -180; lon < 180; lon += 30) {
      ctx.beginPath();
      let started = false;
      for (let lat = -85; lat <= 85; lat += 6) {
        const pt = projectOrtho(lat, lon, cx, cy, R, fallbackCenter.lat, fallbackCenter.lon);
        if (pt.visible) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
        } else started = false;
      }
      ctx.stroke();
    }

    for (const item of latestSignals) {
      const pt = projectOrtho(Number(item.lat), Number(item.lon), cx, cy, R, fallbackCenter.lat, fallbackCenter.lon);
      if (!pt.visible) continue;
      ctx.fillStyle = CATEGORY_COLORS[item.category] || "#fb7b10";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function init(containerId, callbacks = {}) {
    onPointSelectCb = callbacks.onPointSelect || null;
    initHeroNetworkCanvas("hero-network-canvas");
    initIntroSpinningGlobe("intro-spinning-globe");

    if (typeof maplibregl === "undefined") {
      initFallbackCanvasGlobe(containerId);
      startSpinLoop();
      return null;
    }

    try {
      map = new maplibregl.Map({
        container: containerId,
        style: BASE_STYLE,
        center: [45, 22],
        zoom: 1.65,
        pitch: 12,
        attributionControl: true,
      });
    } catch (_) {
      initFallbackCanvasGlobe(containerId);
      startSpinLoop();
      return null;
    }

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");

    map.on("style.load", () => {
      try {
        map.setProjection({ type: projectionMode });
      } catch (_) {}

      map.addSource("signals", {
        type: "geojson",
        data: emptyGeoJson(),
        cluster: true,
        clusterMaxZoom: 6,
        clusterRadius: 42,
      });
      map.addSource("signals-raw", { type: "geojson", data: emptyGeoJson() });
      map.addSource("emergency-pois", { type: "geojson", data: emptyGeoJson() });
      map.addSource("uk-police", { type: "geojson", data: emptyGeoJson() });

      map.addLayer({
        id: "signals-heat",
        type: "heatmap",
        source: "signals-raw",
        layout: { visibility: "none" },
        paint: {
          "heatmap-weight": ["interpolate", ["linear"], ["get", "severity"], 20, 0.3, 95, 1],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 0, 0.7, 9, 2.2],
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 0, 18, 9, 34],
          "heatmap-opacity": 0.72,
        },
      });

      map.addLayer({
        id: "signals-clusters",
        type: "circle",
        source: "signals",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": ["step", ["get", "point_count"], "#38bdf8", 8, "#fb7b10", 20, "#f43f5e"],
          "circle-radius": ["step", ["get", "point_count"], 14, 10, 19, 25, 25],
          "circle-stroke-width": 1.6,
          "circle-stroke-color": "#ffffff",
          "circle-opacity": 0.88,
        },
      });

      map.addLayer({
        id: "signals-cluster-count",
        type: "symbol",
        source: "signals",
        filter: ["has", "point_count"],
        layout: { "text-field": "{point_count_abbreviated}", "text-font": ["Open Sans Semibold"], "text-size": 11 },
        paint: { "text-color": "#040812" },
      });

      map.addLayer({
        id: "signals-points",
        type: "circle",
        source: "signals",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["get", "severity"], 20, 5.5, 95, 10.5],
          "circle-color": [
            "match",
            ["get", "category"],
            "violent_assault", CATEGORY_COLORS.violent_assault,
            "robbery_theft", CATEGORY_COLORS.robbery_theft,
            "fraud_cyber", CATEGORY_COLORS.fraud_cyber,
            "bribery_extortion", CATEGORY_COLORS.bribery_extortion,
            "unrest_security", CATEGORY_COLORS.unrest_security,
            "rumor_disinfo", CATEGORY_COLORS.rumor_disinfo,
            "#fb7b10",
          ],
          "circle-stroke-width": 1.6,
          "circle-stroke-color": "#ffffff",
          "circle-opacity": 0.94,
        },
      });

      map.addLayer({
        id: "uk-police-points",
        type: "circle",
        source: "uk-police",
        layout: { visibility: "none" },
        paint: { "circle-radius": 4.5, "circle-color": "#2dd4bf", "circle-stroke-width": 1, "circle-stroke-color": "#042f2e" },
      });

      map.addLayer({
        id: "emergency-pois-points",
        type: "circle",
        source: "emergency-pois",
        paint: { "circle-radius": 6.5, "circle-color": "#10b981", "circle-stroke-width": 2, "circle-stroke-color": "#ecfdf5" },
      });

      map.on("click", "signals-clusters", (ev) => {
        const features = map.queryRenderedFeatures(ev.point, { layers: ["signals-clusters"] });
        if (!features.length) return;
        map.getSource("signals").getClusterExpansionZoom(features[0].properties.cluster_id, (err, zoom) => {
          if (!err) map.easeTo({ center: features[0].geometry.coordinates, zoom: Math.min(zoom + 1, 10), duration: 700 });
        });
      });

      map.on("click", "signals-points", (ev) => {
        if (!ev.features?.length) return;
        const f = ev.features[0];
        const coords = f.geometry.coordinates.slice();
        showPopup(coords, f.properties || {});
        if (onPointSelectCb) onPointSelectCb(coords[1], coords[0], f.properties || {});
      });

      map.on("click", "emergency-pois-points", (ev) => {
        if (!ev.features?.length) return;
        const f = ev.features[0];
        showPoiPopup(f.geometry.coordinates.slice(), f.properties || {});
      });

      map.on("click", (ev) => {
        const hit = map.queryRenderedFeatures(ev.point, {
          layers: ["signals-clusters", "signals-points", "emergency-pois-points"],
        });
        if (hit.length > 0) return;
        if (onPointSelectCb) {
          onPointSelectCb(ev.lngLat.lat, ev.lngLat.lng, {
            place: `Selected (${ev.lngLat.lat.toFixed(2)}, ${ev.lngLat.lng.toFixed(2)})`,
            title: "",
          });
        }
        if (map.getZoom() < 3.6) {
          map.easeTo({ center: [ev.lngLat.lng, ev.lngLat.lat], zoom: 4.2, duration: 900 });
        }
      });

      updateSignals(latestSignals);
      updateEmergencyPois(latestPois);
      updateUkPolice(latestUkPolice);
      setHeatmapVisible(heatmapVisible);
    });

    ["mousedown", "touchstart", "wheel", "dragstart"].forEach((evt) => {
      map.on(evt, () => {
        userInteracting = true;
      });
    });

    startSpinLoop();
    return map;
  }

  function showPopup(coords, props) {
    if (!map) return;
    const root = document.createElement("div");
    const tag = document.createElement("div");
    tag.style.cssText = "font-family:var(--font-mono);font-size:11px;color:#fb7b10;margin-bottom:4px;";
    tag.textContent = `${props.tier || "SINGLE_SOURCE"} · ${props.place || "Global"}`;

    const title = document.createElement("strong");
    title.style.display = "block";
    title.textContent = props.title || "Safety signal";

    const time = document.createElement("div");
    time.style.cssText = "font-family:var(--font-mono);font-size:10px;color:#94a3b8;margin-top:4px;";
    time.textContent = window.formatDualTime ? window.formatDualTime(props.published_utc) : props.published_utc || "";

    root.append(tag, title, time);
    if (props.url && String(props.url).startsWith("http")) {
      const a = document.createElement("a");
      a.href = props.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.cssText = "display:inline-block;margin-top:6px;color:#fb7b10;font-size:11px;";
      a.textContent = "Read Source ↗";
      root.appendChild(a);
    }

    new maplibregl.Popup({ closeOnClick: true }).setLngLat(coords).setDOMContent(root).addTo(map);
  }

  function showPoiPopup(coords, props) {
    if (!map) return;
    const root = document.createElement("div");
    const tag = document.createElement("div");
    tag.style.cssText = "font-family:var(--font-mono);font-size:11px;color:#34d399;";
    tag.textContent = (props.kind || "Emergency").toUpperCase();
    const name = document.createElement("strong");
    name.style.display = "block";
    name.textContent = props.name || "Unnamed Station";
    const info = document.createElement("div");
    info.style.cssText = "font-size:11px;color:#cbd5e1;margin-top:4px;";
    info.textContent = [props.phone ? `Tel: ${props.phone}` : "No OSM phone", props.address || ""].filter(Boolean).join(" · ");
    root.append(tag, name, info);
    new maplibregl.Popup({ closeOnClick: true }).setLngLat(coords).setDOMContent(root).addTo(map);
  }

  function startSpinLoop() {
    let lastTs = 0;
    function step(ts) {
      const dt = lastTs ? Math.min(60, ts - lastTs) : 16;
      lastTs = ts;
      introRotLon = ((introRotLon + dt * 0.015 + 180) % 360) - 180;
      renderWhiteIntroGlobe();

      if (fallbackCanvas) {
        if (spinEnabled && !userInteracting) {
          fallbackCenter.lon = ((fallbackCenter.lon + dt * 0.012 + 180) % 360) - 180;
        }
        renderFallbackGlobe();
      } else if (map && spinEnabled && !userInteracting && map.getZoom() < 3.0) {
        const c = map.getCenter();
        c.lng = ((c.lng + dt * 0.008 + 180) % 360) - 180;
        map.jumpTo({ center: c });
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function updateSignals(items) {
    latestSignals = Array.isArray(items) ? items : [];
    renderWhiteIntroGlobe();
    if (fallbackCanvas) {
      renderFallbackGlobe();
      return;
    }
    if (!map || !map.getSource("signals")) return;
    const fc = toFeatures(latestSignals);
    map.getSource("signals").setData(fc);
    map.getSource("signals-raw").setData(fc);
  }

  function updateEmergencyPois(pois) {
    latestPois = Array.isArray(pois) ? pois : [];
    if (!map || !map.getSource("emergency-pois")) return;
    map.getSource("emergency-pois").setData({
      type: "FeatureCollection",
      features: latestPois.map((p) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [Number(p.lon), Number(p.lat)] },
        properties: { name: p.name, kind: p.kind, phone: p.phone || "", address: p.address || "" },
      })),
    });
  }

  function updateUkPolice(crimes) {
    latestUkPolice = Array.isArray(crimes) ? crimes : [];
    if (!map || !map.getSource("uk-police")) return;
    map.getSource("uk-police").setData({
      type: "FeatureCollection",
      features: latestUkPolice.slice(0, 200).map((c) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [Number(c.location?.longitude), Number(c.location?.latitude)] },
        properties: { category: c.category || "uk-police" },
      })),
    });
    if (map.getLayer("uk-police-points")) {
      map.setLayoutProperty("uk-police-points", "visibility", latestUkPolice.length ? "visible" : "none");
    }
  }

  function setHeatmapVisible(visible) {
    heatmapVisible = Boolean(visible);
    if (!map || !map.getLayer("signals-heat")) return;
    map.setLayoutProperty("signals-heat", "visibility", heatmapVisible ? "visible" : "none");
  }

  function flyTo(lat, lon, zoom = 6) {
    fallbackCenter = { lat: Number(lat), lon: Number(lon) };
    if (fallbackCanvas) {
      userInteracting = true;
      renderFallbackGlobe();
      return;
    }
    if (!map) return;
    userInteracting = true;
    map.flyTo({ center: [Number(lon), Number(lat)], zoom, duration: 1100, essential: true });
  }

  function setSpin(enabled) {
    spinEnabled = enabled;
    if (enabled) userInteracting = false;
  }

  function toggleProjection() {
    projectionMode = projectionMode === "globe" ? "mercator" : "globe";
    if (map) {
      try {
        map.setProjection({ type: projectionMode });
      } catch (_) {}
    }
    return projectionMode;
  }

  function getCenter() {
    if (fallbackCanvas || !map) return { lat: fallbackCenter.lat, lon: fallbackCenter.lon, zoom: 3 };
    const c = map.getCenter();
    return { lat: c.lat, lon: c.lng, zoom: map.getZoom(), bounds: map.getBounds() };
  }

  return {
    CATEGORY_COLORS,
    init,
    updateSignals,
    updateEmergencyPois,
    updateUkPolice,
    setHeatmapVisible,
    flyTo,
    setSpin,
    toggleProjection,
    getCenter,
  };
})();
