/* MapLibre GL v5 3D Spinning Globe + Geospatial Safety Layers Controller */

window.SentinelGlobeMap = (function () {
  const CATEGORY_COLORS = {
    violent_assault: "#f43f5e",
    robbery_theft: "#fb923c",
    fraud_cyber: "#a78bfa",
    bribery_extortion: "#facc15",
    unrest_security: "#38bdf8",
    rumor_disinfo: "#e879f9",
  };

  let map = null;
  let spinEnabled = true;
  let userInteracting = false;
  let projectionMode = "globe";
  let onPointSelectCb = null;
  let onViewportMoveCb = null;
  let fallbackCanvas = false;
  let fallbackCtx = null;
  let fallbackCanvasEl = null;
  let fallbackCenter = { lat: 20, lon: 65 };
  let latestSignals = [];
  let latestPois = [];
  let latestUkPolice = [];
  let heatmapVisible = false;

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
      {
        id: "esri-dark-base-layer",
        type: "raster",
        source: "esri-dark-base",
        minzoom: 0,
        maxzoom: 18,
      },
      {
        id: "esri-dark-labels-layer",
        type: "raster",
        source: "esri-dark-labels",
        minzoom: 0,
        maxzoom: 18,
      },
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
          geometry: {
            type: "Point",
            coordinates: [Number(e.lon), Number(e.lat)],
          },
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
      canvas.width = container.clientWidth || 800;
      canvas.height = container.clientHeight || 560;
    }
    resize();
    window.addEventListener("resize", resize);

    let dragging = false;
    let dragX = 0;
    let dragY = 0;
    canvas.addEventListener("mousedown", (e) => {
      dragging = true;
      userInteracting = true;
      dragX = e.clientX;
      dragY = e.clientY;
    });
    window.addEventListener("mouseup", () => {
      dragging = false;
    });
    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      fallbackCenter.lon = ((fallbackCenter.lon - (e.clientX - dragX) * 0.35 + 180) % 360) - 180;
      fallbackCenter.lat = Math.max(-70, Math.min(70, fallbackCenter.lat + (e.clientY - dragY) * 0.25));
      dragX = e.clientX;
      dragY = e.clientY;
    });
    canvas.addEventListener("click", (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const R = Math.min(canvas.width, canvas.height) * 0.36;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      let hit = null;
      let bestDist = 14;
      for (const item of latestSignals) {
        const proj = projectOrtho(Number(item.lat), Number(item.lon), cx, cy, R);
        if (!proj.visible) continue;
        const dist = Math.hypot(proj.x - px, proj.y - py);
        if (dist < bestDist) {
          bestDist = dist;
          hit = item;
        }
      }
      if (hit && onPointSelectCb) {
        onPointSelectCb(Number(hit.lat), Number(hit.lon), hit);
      }
    });
  }

  function projectOrtho(latDeg, lonDeg, cx, cy, R) {
    const phi = (latDeg * Math.PI) / 180;
    const lam = (lonDeg * Math.PI) / 180;
    const phi0 = (fallbackCenter.lat * Math.PI) / 180;
    const lam0 = (fallbackCenter.lon * Math.PI) / 180;
    const cosc = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(lam - lam0);
    const x = cx + R * Math.cos(phi) * Math.sin(lam - lam0);
    const y = cy - R * (Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(lam - lam0));
    return { x, y, visible: cosc >= 0 };
  }

  function renderFallbackGlobe() {
    if (!fallbackCtx || !fallbackCanvasEl) return;
    const w = fallbackCanvasEl.width;
    const h = fallbackCanvasEl.height;
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.36;
    const ctx = fallbackCtx;
    ctx.clearRect(0, 0, w, h);

    // Outer atmosphere halo
    const grad = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R * 1.15);
    grad.addColorStop(0, "rgba(15, 36, 72, 0.85)");
    grad.addColorStop(0.8, "rgba(14, 116, 144, 0.28)");
    grad.addColorStop(1, "rgba(3, 7, 18, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Globe sphere body
    ctx.fillStyle = "#081427";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Graticules every 30 deg
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    for (let lon = -180; lon < 180; lon += 30) {
      ctx.beginPath();
      let started = false;
      for (let lat = -85; lat <= 85; lat += 5) {
        const pt = projectOrtho(lat, lon, cx, cy, R);
        if (pt.visible) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let started = false;
      for (let lon = -180; lon <= 180; lon += 6) {
        const pt = projectOrtho(lat, lon, cx, cy, R);
        if (pt.visible) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }

    // Signal points projected onto sphere
    for (const item of latestSignals) {
      const pt = projectOrtho(Number(item.lat), Number(item.lon), cx, cy, R);
      if (!pt.visible) continue;
      const color = CATEGORY_COLORS[item.category] || "#38bdf8";
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(4, Math.min(8, Number(item.severity || 45) / 10)), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function init(containerId, callbacks = {}) {
    onPointSelectCb = callbacks.onPointSelect || null;
    onViewportMoveCb = callbacks.onViewportMove || null;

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
    } catch (err) {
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

      map.addSource("signals-raw", {
        type: "geojson",
        data: emptyGeoJson(),
      });

      map.addSource("emergency-pois", {
        type: "geojson",
        data: emptyGeoJson(),
      });

      map.addSource("uk-police", {
        type: "geojson",
        data: emptyGeoJson(),
      });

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
          "circle-color": [
            "step",
            ["get", "point_count"],
            "#38bdf8",
            8,
            "#f59e0b",
            22,
            "#f43f5e",
          ],
          "circle-radius": ["step", ["get", "point_count"], 14, 10, 19, 25, 25],
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "rgba(255,255,255,0.65)",
          "circle-opacity": 0.86,
        },
      });

      map.addLayer({
        id: "signals-cluster-count",
        type: "symbol",
        source: "signals",
        filter: ["has", "point_count"],
        layout: {
          "text-field": "{point_count_abbreviated}",
          "text-font": ["Open Sans Semibold"],
          "text-size": 11,
        },
        paint: {
          "text-color": "#040812",
        },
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
            "#38bdf8",
          ],
          "circle-stroke-width": 1.6,
          "circle-stroke-color": "#ffffff",
          "circle-opacity": 0.92,
        },
      });

      map.addLayer({
        id: "uk-police-points",
        type: "circle",
        source: "uk-police",
        layout: { visibility: "none" },
        paint: {
          "circle-radius": 4.5,
          "circle-color": "#2dd4bf",
          "circle-stroke-width": 1,
          "circle-stroke-color": "#042f2e",
          "circle-opacity": 0.85,
        },
      });

      map.addLayer({
        id: "emergency-pois-points",
        type: "circle",
        source: "emergency-pois",
        paint: {
          "circle-radius": 6.5,
          "circle-color": "#10b981",
          "circle-stroke-width": 2,
          "circle-stroke-color": "#ecfdf5",
        },
      });

      map.on("click", "signals-clusters", (ev) => {
        const features = map.queryRenderedFeatures(ev.point, { layers: ["signals-clusters"] });
        if (!features.length) return;
        const clusterId = features[0].properties.cluster_id;
        map.getSource("signals").getClusterExpansionZoom(clusterId, (err, zoom) => {
          if (err) return;
          map.easeTo({ center: features[0].geometry.coordinates, zoom: Math.min(zoom + 1, 10), duration: 700 });
        });
      });

      map.on("click", "signals-points", (ev) => {
        if (!ev.features?.length) return;
        const f = ev.features[0];
        const props = f.properties || {};
        const coords = f.geometry.coordinates.slice();
        showPopup(coords, props);
        if (onPointSelectCb) onPointSelectCb(coords[1], coords[0], props);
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
            place: `Selected Coordinates (${ev.lngLat.lat.toFixed(2)}, ${ev.lngLat.lng.toFixed(2)})`,
            title: "",
          });
        }
        if (map.getZoom() < 3.6) {
          map.easeTo({ center: [ev.lngLat.lng, ev.lngLat.lat], zoom: 4.2, duration: 900 });
        }
      });

      for (const layer of ["signals-clusters", "signals-points", "emergency-pois-points"]) {
        map.on("mouseenter", layer, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layer, () => {
          map.getCanvas().style.cursor = "";
        });
      }

      // Sync any signals or layers loaded prior to style.load completing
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

    map.on("moveend", () => {
      if (onViewportMoveCb) {
        const c = map.getCenter();
        onViewportMoveCb({ lat: c.lat, lon: c.lng, zoom: map.getZoom(), bounds: map.getBounds() });
      }
    });

    startSpinLoop();
    return map;
  }

  function showPopup(coords, props) {
    if (!map) return;
    const root = document.createElement("div");
    const cat = document.createElement("div");
    cat.style.cssText = "font-family:var(--font-mono);font-size:11px;color:#38bdf8;margin-bottom:4px;";
    cat.textContent = `${props.tier || "SINGLE_SOURCE"} · ${props.place || "Global"}`;

    const title = document.createElement("strong");
    title.style.display = "block";
    title.textContent = props.title || "Safety signal";

    const time = document.createElement("div");
    time.style.cssText = "font-family:var(--font-mono);font-size:10px;color:#94a3b8;margin-top:4px;";
    time.textContent = window.formatDualTime ? window.formatDualTime(props.published_utc) : props.published_utc || "";

    root.append(cat, title, time);
    if (props.notes) {
      const notes = document.createElement("p");
      notes.style.cssText = "margin:6px 0 0;font-size:12px;color:#cbd5e1;";
      notes.textContent = props.notes;
      root.appendChild(notes);
    }
    if (props.url && String(props.url).startsWith("http")) {
      const a = document.createElement("a");
      a.href = props.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.cssText = "display:inline-block;margin-top:6px;color:#7dd3fc;font-size:11px;";
      a.textContent = "Inspect Source Article ↗";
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
    info.textContent = [props.phone ? `Tel: ${props.phone}` : "No phone tagged on OSM", props.address || ""].filter(Boolean).join(" · ");
    root.append(tag, name, info);
    new maplibregl.Popup({ closeOnClick: true }).setLngLat(coords).setDOMContent(root).addTo(map);
  }

  function startSpinLoop() {
    let lastTs = 0;
    function step(ts) {
      const dt = lastTs ? Math.min(60, ts - lastTs) : 16;
      lastTs = ts;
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
    const fc = {
      type: "FeatureCollection",
      features: latestPois.map((p) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [Number(p.lon), Number(p.lat)] },
        properties: { name: p.name, kind: p.kind, phone: p.phone || "", address: p.address || "" },
      })),
    };
    map.getSource("emergency-pois").setData(fc);
  }

  function updateUkPolice(crimes) {
    latestUkPolice = Array.isArray(crimes) ? crimes : [];
    if (!map || !map.getSource("uk-police")) return;
    const fc = {
      type: "FeatureCollection",
      features: latestUkPolice.slice(0, 200).map((c) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [Number(c.location?.longitude), Number(c.location?.latitude)],
        },
        properties: { category: c.category || "uk-police" },
      })),
    };
    map.getSource("uk-police").setData(fc);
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
    isFallback: () => fallbackCanvas,
  };
})();
