/* ==========================================================================
   GRIDWATCH AI — Dashboard front-end
   Vanilla JS · no external dependencies · SVG charts · live 5s polling
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* 1. Small helpers                                                    */
  /* ------------------------------------------------------------------ */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const byId = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  const fmt = (v, d) => (v == null || isNaN(v)) ? "—" : Number(v).toFixed(d == null ? 1 : d);
  const pad = (n) => String(n).padStart(2, "0");
  const titleCase = (s) => s.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round = (v, d) => { const p = Math.pow(10, d); return Math.round(v * p) / p; };

  function fmtClock(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "—";
    return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }
  function fmtClockShort(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "—";
    return pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function fmtDate(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "—";
    return pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + fmtClockShort(iso);
  }
  function fmtDuration(sec) {
    if (!isFinite(sec)) return "—";
    const s = Math.floor(sec);
    return pad(Math.floor(s / 60)) + ":" + pad(s % 60);
  }

  /* deterministic PRNG (mulberry32) */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* feature → friendly label */
  const FEAT_LABELS = {
    current_balance: "Current Balance",
    transformer_current: "Transformer Current",
    consumer_current_total: "Consumer Current",
    voltage: "Voltage",
    frequency: "Frequency",
    power_factor: "Power Factor",
    ambient_temperature: "Ambient Temperature",
    winding_temperature: "Winding Temperature",
    oil_level_percent: "Oil Level",
    oil_sensor_distance_cm: "Oil Level Sensor",
    active_power: "Active Power",
    apparent_power: "Apparent Power",
    reactive_power: "Reactive Power",
    load_percent: "Load (of Rated)",
    temperature_rise: "Temperature Rise",
    transformer_current_ema: "Current (EMA)",
    winding_temperature_ema: "Temperature (EMA)",
    transformer_current_day_average: "Current (Daily Mean)",
  };
  function featName(f) {
    if (FEAT_LABELS[f]) return FEAT_LABELS[f];
    let s = f.replace(/_rolling_mean_(\d+)/, " · $1-pt mean")
      .replace(/_rolling_std_(\d+)/, " · $1-pt stdev")
      .replace(/_lag_(\d+)/, " · lag $1")
      .replace(/_delta_/, " Δ");
    return titleCase(s);
  }

  /* ------------------------------------------------------------------ */
  /* 2. Icons (inline SVG, lucide-style)                                 */
  /* ------------------------------------------------------------------ */
  const IC = {
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/></svg>',
    cpu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
    alarm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m10.3 3.6 1.7-1.6a.5.5 0 0 1 .7 0l1.7 1.6"/><path d="M20 18H4a1 1 0 0 1-.9-1.4l1.1-3a2 2 0 0 0 .1-.6V10a7.7 7.7 0 0 1 6-7.6V2h4v.4a7.7 7.7 0 0 1 6 7.6v3.4c0 .2 0 .4.1.6l1.1 3A1 1 0 0 1 20 18z"/><path d="M12 6v6"/><path d="M12 18a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>',
    chip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v3M16 2v3M8 19v3M16 19v3M2 8h3M2 16h3M19 8h3M19 16h3"/><rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9z"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M8 17v-5M13 17V7M18 17v-9"/></svg>',
    cube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    thermo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0z"/></svg>',
    droplet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7 6.3 8.4a7 7 0 1 0 11.4 0z"/></svg>',
    zap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    gauge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>',
    arrowDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>',
    arrowUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    arrowDownSmall: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v14M6 12l6 6 6-6"/></svg>',
    arrowUpSmall: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V6M6 12l6-6 6 6"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    chevronL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>',
    flask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v6.3L3.4 18.9A2 2 0 0 0 5.2 22h13.6a2 2 0 0 0 1.8-3.1L14 8.3V2"/><path d="M8 2h8"/><path d="M7.5 14h9"/></svg>',
    database: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>',
    server: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01M6 18h.01"/></svg>',
    brain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2a2.5 2.5 0 0 0-2.5 2.5v.6A3 3 0 0 0 4 8a2.5 2.5 0 0 0-.7 4.9A2.5 2.5 0 0 0 5 18a3 3 0 0 0 3 3h.2a2.5 2.5 0 0 0 4.6 0H15a2 2 0 0 0 2-2v-.1a2.5 2.5 0 0 0 2.5-2.5c0-.9-.5-1.7-1.2-2.2a2.5 2.5 0 0 0-.3-4.7A2.5 2.5 0 0 0 15.5 7h-.9a3 3 0 0 0-2.1-2.1V4.5A2.5 2.5 0 0 0 10 2z"/></svg>',
  };

  /* ------------------------------------------------------------------ */
  /* 3. App store + API                                                  */
  /* ------------------------------------------------------------------ */
  const S = {
    state: null,
    history: null,
    histRange: "15m",
    modelInfo: null,
    page: "overview",
    lastUpdated: null,
    conn: "connecting",
    alertsSeen: 0,
    error: false,
    charts: {},
    acked: new Set(),
  };

  const API = {
    async get(path) {
      const r = await fetch(path, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const data = await r.json();
      if (path.indexOf("/api/state") === 0) {
        console.log("API RESPONSE:", data);
        console.log("TELEMETRY:", data.reading);
        console.log("AI:", data.ai);
      }
      return data;
    },
    async post(path, body) {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body || {}),
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    },
    state: () => API.get("/api/state"),
    history: (rng) => API.get("/api/history?range=" + encodeURIComponent(rng)),
    scenario: (name) => API.post("/api/scenario", { scenario: name }),
    reset: () => API.post("/api/reset"),
    ack: (id) => API.post("/api/alerts", { id }),
    ackAll: () => API.post("/api/alerts", {}),
    modelInfo: () => API.get("/api/model-info"),
  };

  /* ------------------------------------------------------------------ */
  /* 4. Status helpers                                                   */
  /* ------------------------------------------------------------------ */
  const HEALTH_COLOR = {
    NORMAL: { color: "#22c55e", cls: "normal", label: "NORMAL" },
    WARNING: { color: "#f59e0b", cls: "suspicious", label: "WARNING" },
    ALARM: { color: "#ef4444", cls: "alarm", label: "ALARM" },
  };
  const AI_STATUS = {
    NORMAL: { cls: "normal", label: "NORMAL" },
    SUSPICIOUS: { cls: "suspicious", label: "SUSPICIOUS" },
    ALARM: { cls: "alarm", label: "ALARM" },
  };
  function healthMeta() {
    const st = (S.state && S.state.health && S.state.health.state) || "NORMAL";
    return HEALTH_COLOR[st] || HEALTH_COLOR.NORMAL;
  }
  function aiMeta() {
    const st = (S.state && S.state.ai && S.state.ai.status) || "NORMAL";
    return AI_STATUS[st] || AI_STATUS.NORMAL;
  }
  function badge(meta, txt) {
    return '<span class="badge ' + meta.cls + '"><span class="bd"></span>' + esc(txt || meta.label) + "</span>";
  }
  function seal(meta) {
    return '<span class="badge ' + meta.cls + '"><span class="bd" style="background:' + meta.color + '"></span>' + esc(meta.label) + "</span>";
  }

  /* KPI status derivation (rule-based, mirrors sensor ranges) */
  function kpiBadges(k) {
    const v = (x) => x;
    const b = (meta, txt) => badge(meta, txt);
    const normal = HEALTH_COLOR.NORMAL, warn = HEALTH_COLOR.WARNING, alarm = HEALTH_COLOR.ALARM;
    const res = {};
    res.voltage = (k.voltage >= 218 && k.voltage <= 242) ? b(normal, "Normal")
      : (k.voltage >= 200 && k.voltage <= 250) ? b(warn, "Outside band") : b(alarm, "Out of range");
    res.current = k.load_pct >= 100 ? b(alarm, "Over rated") : k.load_pct >= 80 ? b(warn, "High load") : b(normal, fmt(k.load_pct, 0) + "% of rated");
    res.consumer = b(normal, "Metered load");
    res.temp = k.winding_temp >= 100 ? b(alarm, "Critical") : k.winding_temp >= 80 ? b(warn, "High") : b(normal, "Normal");
    res.oil = k.oil <= 60 ? b(alarm, "Critical") : k.oil <= 72 ? b(warn, "Low") : b(normal, "Normal");
    res.pf = k.pf >= 0.9 ? b(normal, "Good") : k.pf >= 0.7 ? b(warn, "Low") : b(alarm, "Poor");
    res.freq = (k.freq >= 49.5 && k.freq <= 50.5) ? b(normal, "Stable") : b(warn, "Unstable");
    res.balance = Math.abs(k.balance) > 4 ? b(alarm, "High imbalance") : Math.abs(k.balance) > 1.5 ? b(warn, "Deviation") : b(normal, "Balanced");
    return res;
  }

  /* ------------------------------------------------------------------ */
  /* 5. SVG primitives — sparkline                                       */
  /* ------------------------------------------------------------------ */
  function sparkPath(values, w, h, padT, padB) {
    if (!values || values.length < 2) return "";
    let min = Math.min.apply(null, values), max = Math.max.apply(null, values);
    if (max - min < 1e-9) { max = min + 1; min = min - 1; }
    const iw = w - 2, ih = h - padT - padB;
    const pts = values.map((v, i) => {
      const x = iw * (i / (values.length - 1));
      const y = padT + ih * (1 - (v - min) / (max - min));
      return [x, y];
    });
    return pts.map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  }
  function renderSpark(containerId, values, color, opts) {
    const el = byId(containerId);
    if (!el) return;
    opts = opts || {};
    const w = opts.w || 200, h = opts.h || 30;
    const d = sparkPath(values, w, h, 3, 3);
    el.innerHTML = '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none" aria-hidden="true">'
      + (d ? '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="3.4" opacity="0.18" stroke-linejoin="round"/>' : "")
      + "</svg>";
  }

  /* ------------------------------------------------------------------ */
  /* 6. Line chart (main trend)                                          */
  /* ------------------------------------------------------------------ */
  const PAD = { l: 52, r: 46, t: 14, b: 28 };
  const VW = 940, VH = 340;

  function smoothPath(pts) {
    if (pts.length < 3) return pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    let d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += " C" + c1x.toFixed(1) + " " + c1y.toFixed(1) + ", " + c2x.toFixed(1) + " " + c2y.toFixed(1) + ", " + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    return d;
  }

  class TrendChart {
    constructor(container, seriesDef, opts) {
      this.el = container;
      this.defs = seriesDef;
      this.opts = opts || {};
      this.points = [];
      this.xType = this.opts.xType || "time"; // 'time' | 'num'
      this.xNum = [];
      this.minX = 0; this.maxX = 1;
      this.build();
    }
    build() {
      this.el.innerHTML =
        '<div class="chart-tip" role="tooltip"></div><svg viewBox="0 0 ' + VW + " " + VH +
        '" preserveAspectRatio="none" role="img" aria-label="Live trend chart">' +
        '<g class="c-grid"></g><g class="c-series"></g><g class="c-cross" style="display:none">' +
        '<line y1="' + PAD.t + '" y2="' + (VH - PAD.b) + '" stroke="#4b5a78" stroke-width="1" stroke-dasharray="3 3"/></g></svg>';
      this.svg = $("svg", this.el);
      this.gridG = $(".c-grid", this.el);
      this.seriesG = $(".c-series", this.el);
      this.cross = $(".c-cross", this.el);
      this.tip = $(".chart-tip", this.el);
      this.el.addEventListener("mousemove", (e) => this.onMove(e));
      this.el.addEventListener("mouseleave", () => this.hideTip());
    }
    setData(points, xNum) {
      this.points = points || [];
      this.xNum = xNum || null;
      if (this.xNum) {
        this.minX = Math.min.apply(null, this.xNum);
        this.maxX = Math.max.apply(null, this.xNum);
        if (this.maxX - this.minX < 1e-9) this.maxX = this.minX + 1;
      }
      this.draw();
    }
    scaleX(i) {
      if (this.xNum) return PAD.l + (VW - PAD.l - PAD.r) * ((this.xNum[i] - this.minX) / (this.maxX - this.minX));
      return PAD.l + (VW - PAD.l - PAD.r) * (i / Math.max(1, this.points.length - 1));
    }
    scaleY(v, def) {
      const d = this._extent(def);
      return PAD.t + (VH - PAD.t - PAD.b) * (1 - (v - d.min) / (d.max - d.min));
    }
    _extent(def) {
      if (def.extent) return def.extent;
      let vals = this.points.map((p) => p[def.key]);
      (this.opts.hlines || []).forEach((h) => vals.push(h.value));
      let min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
      if (max - min < 1e-9) { max += 1; min -= 1; }
      const pad2 = (max - min) * 0.08;
      return { min: min - pad2, max: max + pad2 };
    }
    nice(ext) {
      const span = ext.max - ext.min;
      const step = Math.pow(10, Math.floor(Math.log10(span))) * (span / Math.pow(10, Math.floor(Math.log10(span))) > 3 ? 0.5 : 0.25);
      const s = Math.max(step, span / 10);
      const a = Math.floor(ext.min / s) * s, b = Math.ceil(ext.max / s) * s;
      const out = [];
      for (let v = a; v <= b + s / 2; v += s) out.push(round(v, 6));
      return out;
    }
    draw() {
      if (!this.points.length) return;
      /* grid + y labels */
      const extL = this._extent(this.defs[0]);
      let labels = "";
      let grid = "";
      const ticksL = this.nice(extL);
      const ticksR = this.defs.length > 1 ? this.nice(this._extent(this.defs[1])) : [];
      ticksL.forEach((v) => {
        const y = this.scaleY(v, this.defs[0]);
        grid += '<line x1="' + PAD.l + '" x2="' + (VW - PAD.r) + '" y1="' + y + '" y2="' + y + '" stroke="#263449" stroke-width="1"/>';
        labels += '<text x="' + (PAD.l - 8) + '" y="' + (y + 3.5) + '" text-anchor="end" fill="#8aa2c0" font-size="10.5" font-family="var(--mono)">' + fmt(v, v > 100 ? 0 : v % 1 ? 1 : 0) + "</text>";
      });
      ticksR.forEach((v) => {
        const y = this.scaleY(v, this.defs[1]);
        labels += '<text x="' + (VW - PAD.r + 8) + '" y="' + (y + 3.5) + '" text-anchor="start" fill="#8aa2c0" font-size="10.5" font-family="var(--mono)">' + fmt(v, v % 1 ? 1 : 0) + "</text>";
      });
      /* x labels */
      const n = this.points.length;
      const k = 6;
      for (let i = 0; i < k; i++) {
        const idx = Math.round(i * (n - 1) / (k - 1));
        const p = this.points[idx];
        const x = this.scaleX(idx);
        const lbl = this.xType === "time" ? fmtClockShort(p.ts) : p.ts;
        labels += '<text x="' + x + '" y="' + (VH - 8) + '" text-anchor="middle" fill="#8aa2c0" font-size="10.5" font-family="var(--mono)">' + esc(lbl) + "</text>";
      }
      this.gridG.innerHTML = grid;
      const series = this.defs.map((def) => {
        const pts = this.points.map((p, i) => [this.scaleX(i), this.scaleY(p[def.key], def)]);
        const d = smoothPath(pts);
        return '<path d="' + d + '" fill="none" stroke="' + def.color + '" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>' +
          '<path d="' + d + '" fill="none" stroke="' + def.color + '" stroke-width="7" opacity="0.12"/>';
      }).join("");
      /* horizontal reference lines (e.g. decision threshold) */
      let extra = "";
      (this.opts.hlines || []).forEach((h) => {
        const y = this.scaleY(h.value, this.defs[0]);
        extra += '<line x1="' + PAD.l + '" x2="' + (VW - PAD.r) + '" y1="' + y + '" y2="' + y + '" stroke="' + h.color + '" stroke-width="1.5" stroke-dasharray="5 4"/>' +
          '<text x="' + (PAD.l + 5) + '" y="' + (y - 5) + '" fill="' + h.color + '" font-size="10" font-family="var(--mono)" font-weight="700">' + esc(h.label) + "</text>";
      });
      /* status markers on non-normal points */
      if (this.opts.markers) {
        const mcol = { ALARM: "#ef4444", SUSPICIOUS: "#f59e0b", WARNING: "#f59e0b" };
        this.points.forEach((p, i) => {
          const st = p.status || "NORMAL";
          if (st === "NORMAL") return;
          const c = mcol[st] || "#f59e0b";
          const y = this.scaleY(p[this.defs[0].key], this.defs[0]);
          extra += '<circle cx="' + this.scaleX(i).toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" fill="' + c + '" stroke="#0a101f" stroke-width="1.6"/>';
        });
      }
      this.seriesG.innerHTML = labels + series + extra;
    }
    onMove(e) {
      if (!this.points.length) return;
      const rect = this.el.getBoundingClientRect();
      const sx = VW * (e.clientX - rect.left) / rect.width;
      const i = clamp(Math.round((sx - PAD.l) / ((VW - PAD.l - PAD.r) / Math.max(1, this.points.length - 1))), 0, this.points.length - 1);
      const x = this.scaleX(i);
      this.cross.style.display = "";
      $("line", this.cross).setAttribute("x1", x);
      $("line", this.cross).setAttribute("x2", x);
      const p = this.points[i];
      const status = (p.status || "NORMAL");
      const stCls = status === "ALARM" ? "#ef4444" : status === "SUSPICIOUS" ? "#f59e0b" : "#22c55e";
      const rows = this.defs.map((d) =>
        '<div class="tt-r"><span class="k">' + esc(d.name) + '</span><span class="v">' + fmt(p[d.key], 2) + " " + esc(d.unit || "") + "</span></div>").join("");
      this.tip.innerHTML =
        '<div class="tt-t">' + esc(this.xType === "time" ? fmtDate(p.ts) : String(p.ts)) + "</div>" + rows +
        '<div class="tt-flag" style="color:' + stCls + '">' + status + "</div>";
      const tw = this.tip.offsetWidth || 190;
      const mw = this.el.offsetWidth;
      const nx = clamp(e.clientX - rect.left + 14, 4, mw - tw - 4);
      const ny = clamp(e.clientY - rect.top - 8, 4, rect.height - 90);
      this.tip.style.left = nx + "px";
      this.tip.style.top = ny + "px";
      this.tip.classList.add("show");
    }
    hideTip() {
      this.tip.classList.remove("show");
      this.cross.style.display = "none";
    }
  }

  /* generic small chart (fully re-rendered) */
  function drawMiniChart(containerId, defs, points, opts) {
    const el = byId(containerId);
    if (!el) return;
    opts = opts || {};
    const w = opts.w || 460, h = opts.h || 170;
    const pl = opts.padL != null ? opts.padL : 44, pr = opts.padR != null ? opts.padR : 12, pt = 12, pb = 24;
    const xNum = opts.xNum || null;
    let minX = 0, maxX = 1;
    if (xNum) { minX = Math.min.apply(null, xNum); maxX = Math.max.apply(null, xNum); if (maxX - minX < 1e-9) maxX = minX + 1; }
    const sx = (i) => {
      if (xNum) return pl + (w - pl - pr) * ((xNum[i] - minX) / (maxX - minX));
      return pl + (w - pl - pr) * (i / Math.max(1, points.length - 1));
    };
    const ext = (def) => {
      let vals = points.map((p) => p[def.key]);
      let mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
      if (mx - mn < 1e-9) { mx += 1; mn -= 1; }
      const pad2 = (mx - mn) * 0.1;
      return { min: mn - pad2, max: mx + pad2 };
    };
    const sy = (v, def) => { const e = ext(def); return pt + (h - pt - pb) * (1 - (v - e.min) / (e.max - e.min)); };
    const nice = (e) => {
      const span = e.max - e.min;
      const step = Math.pow(10, Math.floor(Math.log10(span))) * (span / Math.pow(10, Math.floor(Math.log10(span))) > 3 ? 0.5 : 0.25);
      const s = Math.max(step, span / 10);
      const a = Math.floor(e.min / s) * s, b = Math.ceil(e.max / s) * s;
      const out = [];
      for (let v = a; v <= b + s / 2; v += s) out.push(round(v, 6));
      return out;
    };
    const e0 = ext(defs[0]);
    let grid = "", labels = "";
    nice(e0).forEach((v) => {
      const y = sy(v, defs[0]);
      grid += '<line x1="' + pl + '" x2="' + (w - pr) + '" y1="' + y + '" y2="' + y + '" stroke="#263449"/>';
      labels += '<text x="' + (pl - 7) + '" y="' + (y + 3.5) + '" text-anchor="end" fill="#8aa2c0" font-size="9.5" font-family="var(--mono)">' + fmt(v, v > 100 ? 0 : v % 1 ? 1 : 0) + "</text>";
    });
    const n = points.length, k = 5;
    for (let i = 0; i < k; i++) {
      const idx = Math.round(i * (n - 1) / (k - 1));
      const p = points[idx];
      labels += '<text x="' + sx(idx) + '" y="' + (h - 7) + '" text-anchor="middle" fill="#8aa2c0" font-size="9.5" font-family="var(--mono)">' + esc(opts.xFmt ? opts.xFmt(p.ts) : fmtClockShort(p.ts)) + "</text>";
    }
    const series = defs.map((def) => {
      const pts = points.map((p, i) => [sx(i), sy(p[def.key], def)]);
      const dd = smoothPath(pts);
      return '<path d="' + dd + '" fill="none" stroke="' + def.color + '" stroke-width="1.8" stroke-linejoin="round"/>' +
        (opts.fill && defs.length === 1 ? '<path d="' + dd + ' L ' + (sx(n - 1)).toFixed(1) + " " + (h - pb) + " L " + pl + " " + (h - pb) + ' Z" fill="' + def.color + '" opacity="0.08"/>' : "");
    }).join("");
    el.innerHTML = '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none" role="img">' + grid + labels + series + "</svg>";
  }

  /* ------------------------------------------------------------------ */
  /* 7. Loading gauge (semicircular)                                     */
  /* ------------------------------------------------------------------ */
  function gaugeSVG(pct, color, opts) {
    opts = opts || {};
    const cx = 120, cy = 112, r = 86, a0 = 180, a1 = 0;
    const rad = (a) => (a * Math.PI) / 180;
    const pt = (cx, cy, r, a) => [cx + r * Math.cos(rad(a)), cy - r * Math.sin(rad(a))];
    const arc = (r0, a, b) => {
      const [x1, y1] = pt(cx, cy, r0, a), [x2, y2] = pt(cx, cy, r0, b);
      const large = (b - a) > 180 ? 1 : 0;
      return "M" + x1.toFixed(2) + " " + y1.toFixed(2) + " A" + r0 + " " + r0 + " 0 " + large + " 1 " + x2.toFixed(2) + " " + y2.toFixed(2);
    };
    const val = clamp(pct, 0, 100);
    const col = color || (pct > 100 ? "#ef4444" : pct > 80 ? "#f59e0b" : "#22c55e");
    const arcP = arc(r, a0, a0 + (a1 - a0) * val / 100);
    const needleA = a0 + (a1 - a0) * val / 100;
    const [nx, ny] = pt(cx, cy, r - 20, needleA);
    const [nx2, ny2] = pt(cx, cy, r + 16, needleA);
    let ticks = "";
    [0, 25, 50, 75, 100].forEach((t) => {
      const a = a0 + (a1 - a0) * t / 100;
      const [tx, ty] = pt(cx, cy, r - 4, a);
      const [lx, ly] = pt(cx, cy, r + 8, a);
      ticks += '<line x1="' + lx.toFixed(1) + '" y1="' + ly.toFixed(1) + '" x2="' + tx.toFixed(1) + '" y2="' + ty.toFixed(1) + '" stroke="#5b6b8f" stroke-width="1.6"/>';
      const [lx2, ly2] = pt(cx, cy, r + 18, a);
      ticks += '<text x="' + lx2.toFixed(1) + '" y="' + (ly2 + 3).toFixed(1) + '" text-anchor="middle" fill="#8aa2c0" font-size="10" font-family="var(--mono)">' + t + "</text>";
    });
    return '<svg viewBox="0 0 240 128" role="img" aria-label="Transformer loading">' +
      '<path d="' + arc(r, a0, a1) + '" fill="none" stroke="#2a3552" stroke-width="15" stroke-linecap="round"/>' +
      '<path d="' + arcP + '" fill="none" stroke="' + col + '" stroke-width="15" stroke-linecap="round" style="transition: stroke .4s"/>' + ticks +
      '<line x1="' + cx + '" y1="' + cy + '" x2="' + nx2.toFixed(1) + '" y2="' + ny2.toFixed(1) + '" stroke="#cbd5e1" stroke-width="2.6" stroke-linecap="round" style="transition: all .4s"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="#cbd5e1"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="3" fill="#0a101f"/>' +
      '<text x="' + cx + '" y="' + (cy - 8) + '" text-anchor="middle" font-family="var(--mono)" font-size="15" font-weight="700" fill="#e8eef7">' + fmt(pct, 0) + "%</text>" +
      "</svg>";
  }

  /* histogram for sensor study */
  function histogramSVG(samples, bins, w, h, color) {
    w = w || 520; h = h || 190;
    const pl = 44, pr = 10, pt = 10, pb = 26;
    let mn = Math.min.apply(null, samples), mx = Math.max.apply(null, samples);
    if (mx - mn < 1e-9) { mx += 1; mn -= 1; }
    const counts = new Array(bins).fill(0);
    samples.forEach((v) => {
      const b = clamp(Math.floor((v - mn) / (mx - mn) * bins), 0, bins - 1);
      counts[b]++;
    });
    const cMax = Math.max.apply(null, counts);
    const bw = (w - pl - pr) / bins;
    let bars = "";
    counts.forEach((c, i) => {
      const bh = (h - pt - pb) * (c / cMax);
      bars += '<rect x="' + (pl + i * bw + 1).toFixed(1) + '" y="' + (h - pb - bh).toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="1.5" fill="' + color + '" opacity="0.85"/>';
    });
    const tStep = Math.ceil((mx - mn) / 5 * 1000) / 1000;
    let ticks = "";
    for (let v = mn; v <= mx + 1e-9; v += tStep) {
      const x = pl + (v - mn) / (mx - mn) * (w - pl - pr);
      ticks += '<text x="' + x.toFixed(1) + '" y="' + (h - 7) + '" text-anchor="middle" fill="#8aa2c0" font-size="9.5" font-family="var(--mono)">' + round(v, 3) + "</text>";
    }
    let yTicks = "";
    [0.25, 0.5, 0.75, 1].forEach((f) => {
      const y = h - pb - (h - pt - pb) * f;
      yTicks += '<line x1="' + pl + '" x2="' + (w - pr) + '" y1="' + y + '" y2="' + y + '" stroke="#263449"/>';
    });
    return '<svg viewBox="0 0 ' + w + " " + h + '" role="img">' + yTicks + bars + ticks +
      '<text x="' + pl + '" y="' + (pt + 9) + '" fill="#8aa2c0" font-size="9.5" font-family="var(--mono)">n = ' + samples.length.toLocaleString() + "</text></svg>";
  }

  /* ------------------------------------------------------------------ */
  /* 8. Transformer SVG illustration                                     */
  /* ------------------------------------------------------------------ */
  /* mix a hex color towards white by fraction f */
  function lighten(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) + (255 - ((n >> 16) & 255)) * f);
    const g = Math.round(((n >> 8) & 255) + (255 - ((n >> 8) & 255)) * f);
    const b = Math.round((n & 255) + (255 - (n & 255)) * f);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function transformerSVG(color, alarm, opts) {
    opts = opts || {};
    const big = opts.big;
    const noInstr = opts.noInstr;
    const G = big ? {
      vb: [340, 356], cx: 170, tx: 96, ty: 84, tw: 148, th: 148,
      bushingW: 22, bushingH: 13, bushingDX: 42,
      coilW: 26, coilGap: 66, coilY: 100, coilH: 92,
      nameX: 118, nameY: 128, nameW: 104, nameH: 42,
      lampX: 222, lampY: 100, lampR: 6,
      boxW: 46, boxH: 44, boxY: 248, boxF: 11, boxV: 12,
      lvX: 212, edgeX: 332, flowY: 78, label: 10,
    } : {
      vb: [250, 262], cx: 125, tx: 52, ty: 56, tw: 146, th: 128,
      bushingW: 20, bushingH: 12, bushingDX: 36,
      coilW: 24, coilGap: 58, coilY: 72, coilH: 84,
      nameX: 87, nameY: 94, nameW: 76, nameH: 36,
      lampX: 164, lampY: 74, lampR: 5,
      boxW: 44, boxH: 40, boxY: 200, boxF: 9, boxV: 11,
      lvX: 161, edgeX: 244, flowY: 50, label: 9,
    };
    const cx = G.cx, tx = G.tx, ty = G.ty, tw = G.tw, th = G.th;
    const k = S.state && S.state.kpi;
    const winding = k ? k.winding_temp : null;
    const oil = k ? k.oil : null;
    const load = k ? k.load_pct : null;
    const tempC = winding == null ? "#22c55e" : winding >= 100 ? "#ef4444" : winding >= 80 ? "#f59e0b" : "#22c55e";
    const oilC = oil == null ? "#22c55e" : oil <= 60 ? "#ef4444" : oil <= 72 ? "#f59e0b" : "#22c55e";
    const loadC = load == null ? "#22c55e" : load > 100 ? "#ef4444" : load > 80 ? "#f59e0b" : "#22c55e";
    const stroke = color || "#3b82f6";
    const light = lighten(stroke, 0.55);
    const hvB = cx - G.bushingDX, lvB = cx + G.bushingDX;
    const busCapY = ty - 26;       /* top of bushing cap */
    const flowY = busCapY - 7;     /* feed line height */
    /* instrument boxes below the tank */
    const boxRs = [tx + 2, cx - G.boxW / 2, tx + tw - G.boxW - 2];
    const boxM = [
      ["TEMP", winding == null ? "—" : fmt(winding, 0) + "°", tempC],
      ["OIL", oil == null ? "—" : fmt(oil, 0) + "%", oilC],
      ["LOAD", load == null ? "—" : fmt(load, 0) + "%", loadC],
    ];
    const boxes = noInstr ? "" : boxM.map((b, i) => {
      const x = boxRs[i];
      return '<g class="tf-instr">' +
        '<rect x="' + x + '" y="' + G.boxY + '" width="' + G.boxW + '" height="' + G.boxH + '" rx="8" fill="#0f172a" stroke="' + b[2] + '" stroke-width="1.4"/>' +
        '<circle cx="' + (x + 10) + '" cy="' + (G.boxY + 11) + '" r="3" fill="' + b[2] + '"/>' +
        '<text x="' + (x + 17) + '" y="' + (G.boxY + 15) + '" fill="#8aa2c0" font-size="' + G.boxF + '" font-weight="700" letter-spacing="1">' + b[0] + "</text>" +
        '<text x="' + (x + G.boxW / 2) + '" y="' + (G.boxY + G.boxH - 9) + '" text-anchor="middle" fill="#e8eef7" font-family="var(--mono)" font-size="' + G.boxV + '" font-weight="700">' + b[1] + "</text></g>";
    }).join("");
    /* cooling fins on both tank sides */
    const fn = big ? 4 : 3, fw = big ? 8 : 6, fg = big ? 5 : 4;
    const fY0 = ty + (big ? 22 : 16), fH = th - (big ? 44 : 30);
    let fins = "";
    for (let i = 0; i < fn; i++) {
      fins += '<rect x="' + (tx - fw - (fn - 1 - i) * (fw + fg)) + '" y="' + fY0 + '" width="' + fw + '" height="' + fH + '" rx="' + (fw / 2) + '" fill="#1c2747" stroke="#2a3552" stroke-width="1"/>';
      fins += '<rect x="' + (tx + tw + 2 + i * (fw + fg)) + '" y="' + fY0 + '" width="' + fw + '" height="' + fH + '" rx="' + (fw / 2) + '" fill="#1c2747" stroke="#2a3552" stroke-width="1"/>';
    }
    /* oil level wave inside tank */
    const oilY = ty + th * (big ? 0.5 : 0.42);
    let oilPath = "M" + (tx + 5) + " " + oilY;
    for (let i = 0; i < 4; i++) {
      const x1 = tx + 5 + (i + 0.5) * (tw - 10) / 4;
      const x2 = tx + 5 + (i + 1) * (tw - 10) / 4;
      oilPath += " Q" + x1.toFixed(1) + " " + (oilY + (i % 2 ? -6 : 6)) + " " + x2.toFixed(1) + " " + oilY;
    }
    const oilFill = "M" + (tx + 5) + " " + (ty + th - 8) + " L" + (tx + 5) + " " + oilY + oilPath.slice(1) + " L" + (tx + tw - 5) + " " + (ty + th - 8) + " Z";
    /* stand legs under the base plate */
    const legY = ty + th - 3 + 8;          /* plate bottom edge */
    const legH = big ? 18 : 7, legW = big ? 7 : 5;
    const footW = big ? 16 : 12, footH = big ? 3.5 : 2;
    const legs =
      '<rect x="' + (tx + (big ? 14 : 10)) + '" y="' + legY + '" width="' + legW + '" height="' + legH + '" rx="2" fill="#18223a"/>' +
      '<rect x="' + (tx + tw - (big ? 14 : 10) - legW) + '" y="' + legY + '" width="' + legW + '" height="' + legH + '" rx="2" fill="#18223a"/>' +
      '<rect x="' + (tx + (big ? 10 : 6)) + '" y="' + (legY + legH) + '" width="' + footW + '" height="' + footH + '" rx="' + (footH / 2) + '" fill="#121a2e"/>' +
      '<rect x="' + (tx + tw - (big ? 10 : 6) - footW) + '" y="' + (legY + legH) + '" width="' + footW + '" height="' + footH + '" rx="' + (footH / 2) + '" fill="#121a2e"/>';
    /* bushing tower: feed → cap → insulator → plinth */
    const bushing = (bx) =>
      '<line x1="' + bx + '" y1="' + flowY + '" x2="' + bx + '" y2="' + busCapY + '" stroke="' + stroke + '" stroke-width="2"/>' +
      '<circle cx="' + bx + '" cy="' + (busCapY - 2) + '" r="2.4" fill="' + light + '"/>' +
      '<rect x="' + (bx - 4.5) + '" y="' + busCapY + '" width="9" height="5" rx="2" fill="#93a1bd"/>' +
      '<rect x="' + (bx - 7) + '" y="' + (busCapY + 5) + '" width="14" height="' + (ty - busCapY - 12) + '" rx="3" fill="#2a3a5c" stroke="#42506e" stroke-width="1"/>' +
      '<rect x="' + (bx - 9.5) + '" y="' + (ty - 7) + '" width="19" height="7" rx="2" fill="url(#bushGrad)"/>';
    const coilL = cx - G.coilGap / 2 - G.coilW, coilR = cx + G.coilGap / 2;
    const defs =
      '<defs>' +
      '<linearGradient id="tkGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24345c"/><stop offset="1" stop-color="#131c36"/></linearGradient>' +
      '<linearGradient id="coilGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3a6b"/><stop offset="1" stop-color="#101f3e"/></linearGradient>' +
      '<linearGradient id="bushGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#94a2be"/><stop offset="1" stop-color="#46577b"/></linearGradient>' +
      '<radialGradient id="glowGrad" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="' + stroke + '" stop-opacity="0.32"/><stop offset="1" stop-color="' + stroke + '" stop-opacity="0"/></radialGradient>' +
      '<clipPath id="tankClip"><rect x="' + tx + '" y="' + ty + '" width="' + tw + '" height="' + th + '" rx="12"/></clipPath>' +
      "</defs>";
    const hvArrow = (hvB - 9) + "," + (flowY - 5) + " " + (hvB - 9) + "," + (flowY + 5) + " " + hvB + "," + flowY;
    const lvArrow = (G.edgeX - 8) + "," + (flowY - 5) + " " + (G.edgeX - 8) + "," + (flowY + 5) + " " + G.edgeX + "," + flowY;
    /* nameplate kicker font — shrink until it fits the plate width */
    const kickFS = (() => {
      let f = big ? 10 : 8;
      while (f > 5 && 11 * 0.62 * f + 10 > G.nameW - 10) f--;
      return f;
    })();
    const vbH = (noInstr && !big) ? 198 : G.vb[1];
    return '<svg viewBox="0 0 ' + G.vb[0] + " " + vbH + '" role="img" aria-label="Transformer T-001 single-line schematic">' +
      defs +
      (alarm ? '<circle cx="' + cx + '" cy="' + (ty + th / 2) + '" r="' + (tw / 2 + 14) + '" fill="none" stroke="' + color + '" stroke-width="1.4" opacity="0.5" class="twin-ring"/>' : "") +
      /* ambient glow behind the tank */
      '<circle cx="' + cx + '" cy="' + (ty + th / 2) + '" r="' + (tw / 2 + 20) + '" fill="url(#glowGrad)"/>' +
      /* base plate */
      '<rect x="' + (tx - 7) + '" y="' + (ty + th - 3) + '" width="' + (tw + 14) + '" height="8" rx="3" fill="#0c1322" stroke="#263449" stroke-width="1.2"/>' +
      /* stand legs */
      legs +
      /* cooling fins */
      fins +
      /* HV feed: grid → HV bushing */
      '<line x1="6" y1="' + flowY + '" x2="' + hvB + '" y2="' + flowY + '" stroke="#9db2d0" stroke-width="2.6" class="hv-flow"/>' +
      '<polygon points="' + hvArrow + '" fill="#9db2d0"/>' +
      bushing(hvB) +
      /* LV feed: LV bushing → grid */
      '<line x1="' + lvB + '" y1="' + flowY + '" x2="' + G.edgeX + '" y2="' + flowY + '" stroke="#9db2d0" stroke-width="2.6" class="lv-flow"/>' +
      '<polygon points="' + lvArrow + '" fill="#9db2d0"/>' +
      bushing(lvB) +
      /* tank body */
      '<rect x="' + tx + '" y="' + ty + '" width="' + tw + '" height="' + th + '" rx="12" fill="url(#tkGrad)" stroke="' + stroke + '" stroke-width="2.4"/>' +
      /* oil level inside tank */
      '<g clip-path="url(#tankClip)">' +
      '<path d="' + oilFill + '" fill="' + stroke + '" opacity="0.12"/>' +
      '<path d="' + oilPath + '" fill="none" stroke="' + stroke + '" stroke-width="1.6" opacity="0.8"/>' +
      "</g>" +
      /* core + windings (two limbs) */
      '<rect x="' + coilL + '" y="' + G.coilY + '" width="' + G.coilW + '" height="' + G.coilH + '" rx="5" fill="url(#coilGrad)" stroke="' + stroke + '" stroke-width="1.6" opacity="0.95"/>' +
      '<rect x="' + coilR + '" y="' + G.coilY + '" width="' + G.coilW + '" height="' + G.coilH + '" rx="5" fill="url(#coilGrad)" stroke="' + stroke + '" stroke-width="1.6" opacity="0.95"/>' +
      '<line x1="' + coilL + '" y1="' + (G.coilY + G.coilH / 2) + '" x2="' + (coilR + G.coilW) + '" y2="' + (G.coilY + G.coilH / 2) + '" stroke="' + stroke + '" stroke-width="3" opacity="0.3"/>' +
      /* winding hatch detail */
      '<line x1="' + (coilL + 3) + '" y1="' + (G.coilY + 14) + '" x2="' + (coilL + G.coilW - 3) + '" y2="' + (G.coilY + 14) + '" stroke="#3b6db0" stroke-width="1" opacity="0.5"/>' +
      '<line x1="' + (coilR + 3) + '" y1="' + (G.coilY + G.coilH - 14) + '" x2="' + (coilR + G.coilW - 3) + '" y2="' + (G.coilY + G.coilH - 14) + '" stroke="#3b6db0" stroke-width="1" opacity="0.5"/>' +
      /* nameplate: accent bar + kicker + model number */
      '<rect x="' + G.nameX + '" y="' + G.nameY + '" width="' + G.nameW + '" height="' + G.nameH + '" rx="6" fill="' + stroke + '" opacity="0.96"/>' +
      '<rect x="' + (G.nameX + 4) + '" y="' + (G.nameY + 4) + '" width="' + (G.nameW - 8) + '" height="' + (G.nameH - 8) + '" rx="4" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="1"/>' +
      '<rect x="' + (G.nameX + 5) + '" y="' + (G.nameY + 5) + '" width="' + (G.nameW - 10) + '" height="2.5" rx="1.25" fill="#ffffff" opacity="0.22"/>' +
      '<text x="' + cx + '" y="' + (G.nameY + (big ? 19 : 17)) + '" text-anchor="middle" fill="#ffffff" fill-opacity="0.85" font-size="' + kickFS + '" font-weight="700" letter-spacing="1">TRANSFORMER</text>' +
      '<text x="' + cx + '" y="' + (G.nameY + (big ? 34 : 30)) + '" text-anchor="middle" fill="#fff" font-family="var(--mono)" font-size="' + (G.label + (big ? 4 : 3)) + '" font-weight="700">T-001</text>' +
      /* instrument boxes */
      boxes +
      /* labels */
      '<text x="8" y="' + (flowY - 8) + '" fill="#8aa2c0" font-size="' + G.label + '" font-weight="700" letter-spacing="1">HV</text>' +
      '<text x="' + (G.edgeX - 24) + '" y="' + (flowY - 8) + '" fill="#8aa2c0" font-size="' + G.label + '" font-weight="700" letter-spacing="1">LV</text>' +
      "</svg>";
  }

  /* ------------------------------------------------------------------ */
  /* 9. Power flow diagram                                               */
  /* ------------------------------------------------------------------ */
  function powerFlowSVG(state, flowColor) {
    const it = state.kpi.current, ic = state.kpi.consumer;
    const bal = state.kpi.balance;
    const hot = state.ai.status === "ALARM" || Math.abs(bal) > 4;
    const theft = hot && Math.abs(bal) > 4;
    const lossTxt = theft ? "POWER LOSS / THEFT" : hot ? "EXCESS LOAD" : "DELIVERY";
    return '<div class="flow">' +
      '<div class="node"><div class="n-k">Distribution Grid</div><div class="n-v">' + fmt(state.kpi.voltage) + " <small>V · " + fmt(state.kpi.freq, 2) + " Hz</small></div></div>" +
      '<div class="flowline"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M19 12l-7 7-7-7"/></svg><span class="f-lbl">Feed</span></div>' +
      '<div class="node' + (hot ? " hot" : "") + '"><div class="n-k">Transformer T-001</div><div class="n-v">' + fmt(it) + " <small>A output</small></div></div>" +
      '<div class="flowline' + (theft ? " loss" : hot ? " warn" : "") + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M19 12l-7 7-7-7"/></svg><span class="f-lbl">' + lossTxt + "</span></div>" +
      '<div class="node' + (theft ? " warn" : "") + '"><div class="n-k">Consumer Load</div><div class="n-v">' + fmt(ic) + " <small>A metered</small></div></div>" +
      "</div>";
  }

  /* ------------------------------------------------------------------ */
  /* 10. Range mapping                                                   */
  /* ------------------------------------------------------------------ */
  const RANGES = {
    "5m": { api: "6h", take: 60, label: "5m" },
    "15m": { api: "6h", take: 180, label: "15m" },
    "1h": { api: "6h", take: 720, label: "1h" },
    "6h": { api: "6h", take: null, label: "6h" },
    "24h": { api: "24h", take: null, label: "24h" },
    "7d": { api: "7d", take: null, label: "7d" },
    "30d": { api: "30d", take: null, label: "30d" },
  };

  async function loadHistory(range) {
    const cfg = RANGES[range] || RANGES["6h"];
    try {
      const data = await API.history(cfg.api);
      let pts = data.points || [];
      if (cfg.take) pts = pts.slice(-cfg.take);
      S.history = { range: range, points: pts, cfg: cfg };
      return pts;
    } catch (e) {
      S.history = null;
      return [];
    }
  }

  /* ------------------------------------------------------------------ */
  /* 11. Sparkline data keys                                             */
  /* ------------------------------------------------------------------ */
  function spark(key) {
    const s = S.state && S.state.spark;
    return (s && s[key]) || [];
  }

  /* ------------------------------------------------------------------ */
  /* 12. Page renderers                                                  */
  /* ------------------------------------------------------------------ */
  function kpiTrend(key) {
    const s = spark(key);
    if (!s || s.length < 2) return "";
    const a = s[0], b = s[s.length - 1];
    if (Math.abs(b - a) < 1e-9) return '<span class="k-trend flat">' + IC.activity + "</span>";
    return (b > a)
      ? '<span class="k-trend up">' + IC.arrowUpSmall + "</span>"
      : '<span class="k-trend down">' + IC.arrowDownSmall + "</span>";
  }

  function kpiCard(cfg) {
    const k = S.state.kpi;
    const badges = kpiBadges(k);
    const b = badges[cfg.key];
    const value = cfg.value(k);
    const sub = cfg.sub ? cfg.sub(k) : b;
    const theft = cfg.key === "balance" && Math.abs(k.balance) > 4;
    const keyNote = (cfg.key === "balance" && Math.abs(k.balance) > 1.5)
      ? '<div class="kpi-key">' + (Math.abs(k.balance) > 4 ? "Meter-bypass signature — verify at meters" : "Deviation from metered load") + "</div>"
      : "";
    return '<div class="kpi' + (theft ? " kpi-theft" : "") + '">' +
      '<div class="k-label">' + IC[cfg.icon || "gauge"] + esc(cfg.label) + "</div>" +
      '<div class="k-value">' + value + (cfg.unit ? '<span class="unit">' + cfg.unit + "</span>" : "") + kpiTrend(cfg.spark) + "</div>" +
      keyNote +
      '<div class="k-sub"><span class="k-badge">' + sub + "</span></div>" +
      '<div class="k-spark" id="spark-' + cfg.key + '"></div></div>';
  }

  function kpiCardsHTML() {
    const k = S.state.kpi;
    const defs = [
      { key: "voltage", label: "Voltage", icon: "zap", unit: "V", value: () => fmt(k.voltage), spark: "voltage", color: "#3b82f6" },
      { key: "current", label: "Transformer Current", icon: "activity", unit: "A", value: () => fmt(k.current), spark: "current", color: "#22d3ee" },
      { key: "consumer", label: "Consumer Load", icon: "home", unit: "A", value: () => fmt(k.consumer), spark: "consumer", color: "#38bdf8" },
      { key: "balance", label: "Current Balance", icon: "shield", unit: "A", value: () => (k.balance >= 0 ? "+" : "") + fmt(k.balance), spark: "balance", color: "#f59e0b" },
      { key: "temp", label: "Winding Temperature", icon: "thermo", unit: "°C", value: () => fmt(k.winding_temp), sub: () => '<span style="color:var(--text-2)">' + (k.thermal_rise >= 0 ? "+" : "") + fmt(k.thermal_rise) + " °C rise</span>", spark: "temp", color: "#ef4444" },
      { key: "oil", label: "Oil Level", icon: "droplet", unit: "%", value: () => fmt(k.oil, 0), spark: "oil", color: "#f59e0b" },
      { key: "pf", label: "Power Factor", icon: "gauge", value: () => fmt(k.pf, 2), spark: "pf", color: "#a78bfa" },
      { key: "freq", label: "Frequency", icon: "activity", unit: "Hz", value: () => fmt(k.freq, 2), spark: null, color: "#15803d" },
    ];
    return defs.map(kpiCard).join("");
  }

  /* hero diagnosis callout — says exactly what the problem is, if any */
  function dxHTML() {
    const ai = S.state.ai;
    const top = (ai.diagnosis && ai.diagnosis[0]) || null;
    const n = ai.consecutive || 0, thr = ai.threshold || 12;
    const conf = top && typeof top.confidence === "number"
      ? fmt(top.confidence * 100, 0) + "%"
      : (ai.anomaly ? fmt((ai.confidence || 0) * 100, 0) + "%" : "");
    const pill = (ic, txt) => '<span class="h-dx-pill">' + ic + " " + txt + "</span>";
    if (top) {
      const sev = ai.status === "ALARM" ? "alarm" : "suspicious";
      const matched = (top.matched || []).slice(0, 4).map((f) => '<span class="h-dx-chip">' + esc(f) + "</span>").join("");
      return '<div class="h-dx ' + sev + '">' +
        '<div class="h-dx-ico">' + (sev === "alarm" ? IC.alarm : IC.activity) + "</div>" +
        '<div class="h-dx-main">' +
        '<div class="h-dx-k">Diagnosis</div>' +
        '<div class="h-dx-t">' + esc(top.label) + "</div>" +
        (top.reason ? '<div class="h-dx-d">' + esc(top.reason) + "</div>" : "") +
        (matched ? '<div class="h-dx-chips">' + matched + "</div>" : "") +
        "</div>" +
        '<div class="h-dx-side">' +
        (conf ? pill(IC.gauge, conf + " confidence") : "") +
        pill(IC.activity, n + "/" + thr + " consecutive") +
        "</div></div>";
    }
    if (ai.status === "SUSPICIOUS") {
      return '<div class="h-dx suspicious">' +
        '<div class="h-dx-ico">' + IC.activity + "</div>" +
        '<div class="h-dx-main">' +
        '<div class="h-dx-k">Diagnosis</div>' +
        '<div class="h-dx-t">Under investigation</div>' +
        '<div class="h-dx-d">Anomalous readings are accumulating (' + n + " of " + thr + " required) before the model commits to a diagnosis. Monitoring continues.</div>" +
        "</div>" +
        '<div class="h-dx-side">' + pill(IC.activity, n + "/" + thr) + "</div></div>";
    }
    return '<div class="h-dx ok">' +
      '<div class="h-dx-ico">' + IC.check + "</div>" +
      '<div class="h-dx-main">' +
      '<div class="h-dx-k">Diagnosis</div>' +
      '<div class="h-dx-t">No active diagnosis</div>' +
      '<div class="h-dx-d">Isolation Forest classifies the current reading as normal (score ' + fmt(ai.score, 3) + "). The model is watching for a fault signature.</div>" +
      "</div>" +
      '<div class="h-dx-side">' + pill(IC.brain, "NORMAL") + "</div></div>";
  }

  function heroHTML() {
    const h = S.state.health;
    const k = S.state.kpi;
    const meta = healthMeta();
    const st = S.state.ai.status;
    const top = (S.state.ai.diagnosis && S.state.ai.diagnosis[0]) || null;
    const diagDetail = h.detail || "";
    const lastTime = S.lastUpdated ? fmtClock(S.lastUpdated) : "—";
    const aiBadge = st === "ALARM" ? badge(HEALTH_COLOR.ALARM, "AI ALARM")
      : st === "SUSPICIOUS" ? badge(HEALTH_COLOR.WARNING, "AI WATCH") : "";
    const flag = top
      ? '<span class="tf-flag ' + (st === "ALARM" ? "alarm" : "warn") + '">' + esc(String(top.code || top.label).replace(/_/g, " ").toUpperCase()) + "</span>"
      : "";
    return '<div class="hero">' +
      '<div class="h-left">' +
      '<div class="h-title">Transformer Asset · Control Room View</div>' +
      '<div class="h-device">Distribution Transformer <span class="dev">T-001</span></div>' +
      '<div class="h-status"><span class="badge ' + meta.cls + '" style="padding:6px 14px;font-size:13px"><span class="bd"></span><span class="st-big">' + esc(h.label) + "</span></span>" +
      aiBadge + "</div>" +
      '<div class="h-detail">' + esc(diagDetail) + "</div>" +
      dxHTML() +
      '<div class="h-meta">' +
      '<span class="mi">Last reading: <b>' + fmtClock(S.state.reading.timestamp) + "</b></span>" +
      '<span class="mi">Last inspection: Today, ' + lastTime + "</span>" +
      '<span class="mi">Sampling: 5 s</span>' +
      '<span class="mi">Firmware: ESP32 Gateway</span>' +
      (S.state.mode ? '<span class="mi">Mode: <b>' + esc(S.state.mode) + "</b></span>" : "") +
      (S.state.scenario_active ? '<span class="mi mi-demo">' + IC.flask + " Demo: " + esc(S.state.scenario_label || S.state.scenario) + "</span>" : "") +
      "</div>" +
      "</div>" +
      '<div class="h-right"><div class="h-schematic">' + transformerSVG(meta.color, meta.cls === "alarm", { noInstr: true }) + flag + "</div></div></div>";
  }

  /* semicircular AI score gauge — left = anomaly, right = normal */
  function aiGaugeSVG(score, thr, meta) {
    const w = 260, h = 178, cx = 130, cy = 104, r = 84;
    const lo = -0.35, hi = 0.12;
    const rad = (a) => (a * Math.PI) / 180;
    const P = (a, rr) => [cx + rr * Math.cos(rad(a)), cy - rr * Math.sin(rad(a))];
    const A = (v) => clamp(180 - 180 * (v - lo) / (hi - lo), 0, 180);
    const arc = (r0, a1, a2) => {
      const [x1, y1] = P(a1, r0), [x2, y2] = P(a2, r0);
      const large = Math.abs(a1 - a2) > 180 ? 1 : 0;
      return "M" + x1.toFixed(2) + " " + y1.toFixed(2) + " A" + r0 + " " + r0 + " 0 " + large + " 1 " + x2.toFixed(2) + " " + y2.toFixed(2);
    };
    const thrA = A(thr);
    const midA = (180 + thrA) / 2;
    const scoreA = A(score);
    const needA = (90 - scoreA).toFixed(1);
    const col = meta.cls === "alarm" ? "#ef4444" : meta.cls === "suspicious" ? "#f59e0b" : "#22c55e";
    let ticks = "";
    [-0.3, -0.2, -0.1, 0.0].forEach((t) => {
      const a = A(t);
      const [x1, y1] = P(a, r - 16), [x2, y2] = P(a, r - 4);
      ticks += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="#5b6b8f" stroke-width="1.4"/>';
    });
    const [tx1, ty1] = P(thrA, r + 4), [tx2, ty2] = P(thrA, r + 15);
    const [lblX, lblY] = P(thrA, r + 27);
    const scoreTxt = (score >= 0 ? "+" : "") + score.toFixed(4);
    return '<svg viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="AI anomaly score gauge">' +
      '<path d="' + arc(r, 180, 0) + '" fill="none" stroke="#2a3552" stroke-width="13" stroke-linecap="round"/>' +
      '<path d="' + arc(r, 180, midA) + '" fill="none" stroke="#ef4444" stroke-width="13" stroke-linecap="round"/>' +
      '<path d="' + arc(r, midA, thrA) + '" fill="none" stroke="#f59e0b" stroke-width="13" stroke-linecap="round"/>' +
      '<path d="' + arc(r, thrA, 0) + '" fill="none" stroke="#22c55e" stroke-width="13" stroke-linecap="round"/>' +
      ticks +
      '<line x1="' + tx1.toFixed(1) + '" y1="' + ty1.toFixed(1) + '" x2="' + tx2.toFixed(1) + '" y2="' + ty2.toFixed(1) + '" stroke="#e2e8f0" stroke-width="2"/>' +
      '<text x="' + lblX.toFixed(1) + '" y="' + lblY.toFixed(1) + '" text-anchor="middle" fill="#cbd5e1" font-size="9" font-family="var(--mono)" font-weight="700">' + fmt(thr, 3) + "</text>" +
      '<g class="ai-needle" style="transform:rotate(' + needA + 'deg);transform-origin:' + cx + "px " + cy + "px;transition:transform .6s cubic-bezier(.4,.1,.2,1)\">" +
      '<line x1="' + cx + '" y1="' + cy + '" x2="' + cx + '" y2="' + (cy - r + 16) + '" stroke="#e8eef7" stroke-width="3" stroke-linecap="round"/>' +
      "</g>" +
      '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="#0f172a" stroke="#e8eef7" stroke-width="2"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="3" fill="#e8eef7"/>' +
      '<text x="' + cx + '" y="' + (cy + 46) + '" text-anchor="middle" fill="' + col + '" font-family="var(--mono)" font-size="16" font-weight="700">' + scoreTxt + "</text>" +
      "</svg>";
  }

  function aiCardHTML() {
    const ai = S.state.ai;
    const meta = aiMeta();
    const score = ai.score;
    const conf = ai.confidence;
    const thr = (typeof ai.decision_threshold === "number") ? ai.decision_threshold : 0;
    const scoreTxt = (score >= 0 ? "+" : "") + score.toFixed(5);
    const col = score < thr ? (meta.cls === "alarm" ? "#ef4444" : "#f59e0b") : "#22c55e";
    const confCell = ai.anomaly
      ? '<div class="ss"><div class="k">Confidence</div><div class="v">' + fmt(conf * 100, 1) + "<small>%</small></div></div>"
      : '<div class="ss"><div class="k">Confidence</div><div class="v" style="color:var(--text-3);font-size:12px">Not available</div></div>';
    return '<div class="card" style="height:100%">' +
      '<div class="card-hd"><div><div class="t">AI Condition Intelligence</div><div class="s">Isolation Forest · 49 features</div></div>' + badge(meta, meta.label) + "</div>" +
      '<div class="ai-gauge">' + aiGaugeSVG(score, thr, meta) +
      '<div class="ag-labels"><span style="color:var(--red-strong)">ANOMALY</span><span style="color:var(--green-strong)">NORMAL</span></div></div>' +
      '<div class="ai-stats">' +
      '<div class="ss"><div class="k">AI Score</div><div class="v" style="color:' + col + '">' + scoreTxt + "</div></div>" +
      '<div class="ss"><div class="k">Decision Threshold</div><div class="v">' + fmt(thr, 3) + "</div></div>" +
      confCell +
      '<div class="ss"><div class="k">Consecutive</div><div class="v">' + ai.consecutive + "<small> / " + ai.threshold + "</small></div></div>" +
      "</div></div>";
  }

  function explainHTML() {
    const ai = S.state.ai;
    const ex = S.state.explain || [];
    if (ai.status === "NORMAL" && !ex.length) {
      const feats = (ai.reasons || []).slice(0, 5);
      const chips = feats.length
        ? '<div class="sig-chips">' + feats.map((f) => '<span class="sig-chip">' + esc(f) + "</span>").join("") + "</div>"
        : "";
      return '<div class="card" style="height:100%"><div class="card-hd"><div><div class="t">Explainable AI</div><div class="s">Model feature signals</div></div></div>' +
        '<div class="state-panel">' + IC.check +
        '<div class="sp-t">No anomaly detected</div><div class="sp-d">The model is not reporting an anomaly. The signals below are the features with the highest relative deviation this reading.</div></div>' +
        chips + "</div>";
    }
    const maxDev = Math.max.apply(null, ex.map((e) => Math.abs(e.deviation_pct)).concat([1]));
    const rows = ex.map((e, i) => {
      const dev = e.deviation_pct;
      const devCls = Math.abs(dev) > 30 ? "dev-hi" : Math.abs(dev) > 8 ? "dev-lo" : "";
      return '<div class="ex-feat">' +
        '<div style="display:flex;align-items:center;gap:10px"><span class="ef-rank">' + pad(i + 1) + "</span><span class=\"ef-name\">" + esc(featName(e.feature)) + "</span></div>" +
        '<div><div class="ef-bar"><i style="width:' + clamp(Math.abs(dev) / maxDev * 100, 4, 100) + '%"></i></div></div>' +
        '<div class="ef-val">' +
        "<span>Observed <b>" + fmt(e.observed, 2) + "</b></span>" +
        "<span>Normal ref <b>" + fmt(e.normal_ref, 2) + "</b></span>" +
        '<span>Deviation <b class="' + devCls + '">' + (dev >= 0 ? "+" : "") + fmt(dev, 1) + "%</b></span>" +
        "<span>Z <b>" + fmt(e.z, 2) + "</b></span>" +
        "</div></div>";
    }).join("");
    return '<div class="card" style="height:100%"><div class="card-hd"><div><div class="t">Why did AI flag this?</div><div class="s">Ranked deviation vs recent normal reference</div></div></div>' + rows + "</div>";
  }

  function diagnosisHTML() {
    const diags = S.state.ai.diagnosis || [];
    const normal = S.state.ai.status === "NORMAL";
    if (normal || !diags.length) {
      return '<div class="card"><div class="card-hd"><div><div class="t">AI Diagnosis</div><div class="s">Rule-based fault inference</div></div></div>' +
        '<div class="diag ok"><div class="d-head">' + IC.check + "NO ABNORMAL CONDITION DETECTED</div>" +
        '<div class="d-body">The monitored transformer is operating within expected behavioural patterns. No fault signature is currently present.</div></div></div>';
    }
    const top = diags[0];
    const rows = diags.map((d, i) => {
      const pct = Math.round(d.confidence * 100);
      return i === 0 ? "" :
        '<div class="da"><span class="pct">' + pct + "%</span>" + esc(d.label) + "</div>";
    }).join("");
    return '<div class="card"><div class="card-hd"><div><div class="t">AI Diagnosis</div><div class="s">Rule-based fault inference</div></div>' +
      '<span class="badge ' + HEALTH_COLOR.ALARM.cls + '"><span class="bd"></span>FLAGGED</span></div>' +
      '<div class="diag issue"><div class="d-head">' + IC.alarm + "PROBABLE CAUSE</div>" +
      '<div class="d-body" style="font-size:16px;font-weight:750;color:var(--text)">' + esc(top.label) + "</div>" +
      '<div class="d-body">' + esc(top.reason || "") + "</div>" +
      '<div class="d-body"><ul>' + (top.matched || []).slice(0, 3).map((m) => "<li>" + esc(featName(m)) + " elevated</li>").join("") + "</ul></div>" +
      '<div class="d-conf">Confidence <b>' + Math.round(top.confidence * 100) + "%</b></div>" +
      (rows ? '<div class="d-alt">' + rows + "</div>" : "") +
      "</div></div>";
  }

  function timelineHTML() {
    const tl = S.state.timeline;
    const meta = aiMeta();
    const n = tl.threshold || 12;
    let dots = "";
    for (let i = 0; i < n; i++) {
      const filled = i < tl.count;
      const cls = filled ? (tl.count >= n ? "filled" : "hit") : "";
      dots += '<span class="tl-d ' + cls + '" title="Reading ' + (i + 1) + '">' + pad(i + 1) + "</span>";
    }
    const triggered = tl.count >= n;
    return '<div class="card" style="height:100%"><div class="card-hd"><div><div class="t">Sustained Anomaly Timeline</div><div class="s">Alarm fires after ' + n + " consecutive anomalous readings</div></div>" +
      (triggered ? badge(HEALTH_COLOR.ALARM, "ALARM TRIGGERED") : badge(meta, meta.label)) + "</div>" +
      '<div class="timeline-box"><div class="tl-dots">' + dots + "</div>" +
      '<div class="tl-meta">' +
      '<div class="tm"><span>Anomalous readings</span><b>' + tl.count + " / " + n + "</b></div>" +
      '<div class="tm"><span>Sustained for</span><b>' + fmtDuration(tl.sustained_s) + "</b></div>" +
      '<div class="tm"><span>Current state</span><b style="color:' + (meta.color) + '">' + meta.label + "</b></div>" +
      "</div></div></div>";
  }

  function thermalCardHTML() {
    const th = S.state.thermal;
    const warn = th.status === "WARNING";
    const ok = th.status === "STABLE";
    const icon = warn ? IC.alarm : IC.check;
    const head = warn ? '<span style="color:var(--amber)">THERMAL STATUS = WARNING</span>' : '<span style="color:var(--green)">THERMAL STATUS = STABLE</span>';
    return '<div class="card"><div class="card-hd"><div><div class="t">Transformer Thermal Behaviour</div><div class="s">Physics-based first-order thermal model</div></div>' +
      (warn ? badge(HEALTH_COLOR.WARNING, "WARNING") : badge(HEALTH_COLOR.NORMAL, "STABLE")) + "</div>" +
      '<div class="chart-zone" id="thermalChart" style="height:180px"></div>' +
      '<div class="balance-stat" style="margin-top:14px">' +
      '<div class="bs"><div class="bk">Winding</div><div class="bv">' + fmt(th.winding) + ' <small>°C</small></div></div>' +
      '<div class="bs"><div class="bk">Ambient</div><div class="bv">' + fmt(th.ambient) + ' <small>°C</small></div></div>' +
      '<div class="bs"><div class="bk">Thermal Rise</div><div class="bv">' + fmt(th.rise) + ' <small>°C</small></div></div>' +
      "</div>" +
      '<div style="display:flex;gap:10px;align-items:flex-start;margin-top:14px;background:var(--card-2);border:1px solid var(--border);border-radius:10px;padding:11px 13px">' +
      '<span style="color:' + (warn ? "var(--amber)" : "var(--green)") + '">' + icon + "</span>" +
      '<div><div style="font-weight:700;font-size:13px">' + head + "</div>" +
      '<div style="color:var(--text-2);font-size:12.5px;margin-top:2px">' + esc(th.insight || "") + "</div></div></div></div>";
  }

  function powerBalanceHTML() {
    const k = S.state.kpi;
    const it = k.current, ic = k.consumer, bal = k.balance;
    const devPct = k.deviation_pct;
    const diags = (S.state.ai.diagnosis) || [];
    const theft = diags.some((d) => d.code === "POWER_THEFT");
    const imbalance = Math.abs(bal) > 4;
    const hot = theft || imbalance || S.state.ai.status !== "NORMAL";
    const dur = S.state.timeline && S.state.timeline.sustained_s;
    const maxA = Math.max(it, ic, 1);
    const fillIt = clamp(it / maxA * 100, 2, 100);
    const fillIc = clamp(ic / maxA * 100, 2, 100);
    const barIt = hot ? "bad" : "info";
    const barIc = "normal";
    const theftTxt = theft ? "THEFT SUSPECTED" : imbalance ? "IMBALANCE" : "NO THEFT";
    const theftColor = theft ? "var(--red-strong)" : imbalance ? "var(--amber-strong)" : "var(--green-strong)";
    const statusTxt = hot ? (theft ? "THEFT SUSPECTED" : "DEVIATION") : "NORMAL";
    const statusBadge = hot
      ? badge(theft ? HEALTH_COLOR.ALARM : HEALTH_COLOR.WARNING, statusTxt)
      : badge(HEALTH_COLOR.NORMAL, statusTxt);
    const panelCls = theft ? "pt-theft" : (imbalance || S.state.ai.status !== "NORMAL") ? "pt-suspicious" : "pt-normal";
    const pbNote = theft
      ? '<div class="pb-warn">' + IC.shield +
        '<div><div class="pb-t">POWER THEFT SUSPECTED</div>' +
        '<div class="pb-d">Transformer output is higher than aggregate consumer consumption. AI diagnosis: ' +
        esc((diags[0] && diags[0].label) || "deviation from normal load.") + "</div></div></div>"
      : imbalance
        ? '<div class="pb-warn warn-soft">' + IC.info +
          '<div><div class="pb-t">IMBALANCE DETECTED</div>' +
          '<div class="pb-d">Current balance exceeds the ±4 A band. Verify metered connections before escalation.</div></div></div>'
        : '<div class="pb-ok">' + IC.check +
          '<div><div class="pb-t">ENERGY ACCOUNTED</div>' +
          '<div class="pb-d">Transformer output matches metered consumption — no bypass signature present.</div></div></div>';
    return '<div class="card pt-panel ' + panelCls + '"><div class="card-hd"><div><div class="t">Power Balance Intelligence</div><div class="s">Meter bypass detection · transformer vs consumer</div></div>' + statusBadge + "</div>" +
      '<div class="bars">' +
      '<div class="bar-row"><div class="b-label"><span>Transformer Output</span><span class="bv">' + fmt(it) + " A</span></div>" +
      '<div class="bar-track"><div class="bar-fill ' + barIt + '" style="width:' + fillIt + '%"></div></div></div>' +
      '<div class="bar-row"><div class="b-label"><span>Consumer Consumption</span><span class="bv">' + fmt(ic) + " A</span></div>" +
      '<div class="bar-track"><div class="bar-fill ' + barIc + '" style="width:' + fillIc + '%"></div></div></div>' +
      "</div>" +
      '<div class="balance-stat">' +
      '<div class="bs"><div class="bk">Current Balance</div><div class="bv">' + (bal >= 0 ? "+" : "") + fmt(bal, 2) + " <small>A</small></div></div>" +
      '<div class="bs"><div class="bk">Deviation</div><div class="bv">' + fmt(devPct, 2) + " <small>%</small></div></div>" +
      '<div class="bs"><div class="bk">Sustained for</div><div class="bv">' + (dur ? fmtDuration(dur) : "—") + "</div></div>" +
      '<div class="bs"><div class="bk">Theft Status</div><div class="bv" style="color:' + theftColor + '">' + theftTxt + "</div></div>" +
      "</div>" + pbNote + "</div>";
  }

  function sensorCardHTML() {
    const se = S.state.sensors;
    const rd = S.state.reading || {};
    return Object.keys(se).map((key) => {
      const s = se[key];
      const meta = s.status === "HEALTHY" ? HEALTH_COLOR.NORMAL : HEALTH_COLOR.WARNING;
      let rawLine = "", readingMeta = "Reading <b>" + fmt(s.value, 2) + " " + esc(s.unit) + "</b>";
      if (key === "HCSR04") {
        const raw = rd.oil_sensor_distance_cm;
        const lo = s.range[0], hi = s.range[1];
        readingMeta = "Oil level <b>" + fmt(s.value, 2) + "%</b>";
        if (raw == null) {
          rawLine = '<div class="s-raw">Raw distance <b>—</b></div>';
        } else {
          const inRange = raw >= lo && raw <= hi;
          rawLine = '<div class="s-raw">Raw distance <b>' + fmt(raw, 2) + " cm</b>" +
            (inRange ? "" : ' <span class="s-oor">' + (raw < lo ? "BELOW MIN RANGE (" + lo + " cm)" : "ABOVE MAX RANGE (" + hi + " cm)") + "</span>") + "</div>";
        }
      }
      return '<div class="sensor"><div class="s-top">' +
        '<div><div class="s-name">' + esc(key) + '</div><div class="s-label">' + esc(s.label) + "</div></div>" +
        badge(meta, s.status) + "</div>" +
        '<div class="s-val">' + fmt(s.value, 2) + " <small>" + esc(s.unit) + "</small></div>" +
        rawLine +
        '<div class="sig-track"><i style="width:' + clamp(s.signal, 0, 100) + '%"></i></div>' +
        '<div class="s-meta">' +
        "<span>Signal <b>" + s.signal + "%</b></span>" +
        "<span>Range <b>" + s.range[0] + " – " + s.range[1] + " " + esc(s.unit) + "</b></span>" +
        "<span>" + readingMeta + "</span>" +
        "<span>Cadence <b>5 s</b></span>" +
        "</div></div>";
    }).join("");
  }

  function alertFaultInfo(message) {
    var m = message.toLowerCase();
    if (m.indexOf("power theft") !== -1 || m.indexOf("meter bypass") !== -1) return { label: "POWER THEFT", color: "#f87171", bg: "rgba(239,68,68,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>' };
    if (m.indexOf("overload") !== -1) return { label: "OVERLOAD", color: "#fb923c", bg: "rgba(251,146,60,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>' };
    if (m.indexOf("overheat") !== -1 || m.indexOf("thermal") !== -1) return { label: "OVERHEATING", color: "#f87171", bg: "rgba(239,68,68,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4c.5-1.5 2-2 3-1s.5 2.5-.5 3.5C19 9 20 12 20 14a8 8 0 0 1-16 0c0-2 1-5 3.5-7.5C10 4.5 11.5 5.5 14 4z"/></svg>' };
    if (m.indexOf("oil leak") !== -1 || m.indexOf("oil level") !== -1) return { label: "OIL LEAK", color: "#fb923c", bg: "rgba(251,146,60,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>' };
    if (m.indexOf("cooling") !== -1) return { label: "COOLING FAIL", color: "#fb923c", bg: "rgba(251,146,60,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10M4.93 10.93l1.41 1.41M2 18h2M4 22h2M20 22h2M20 18h2M19.07 10.93l-1.41 1.41M22 2h-2M18 2h-2"/><circle cx="12" cy="14" r="4"/></svg>' };
    if (m.indexOf("voltage") !== -1) return { label: "VOLTAGE FAULT", color: "#fb923c", bg: "rgba(251,146,60,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>' };
    if (m.indexOf("power factor") !== -1) return { label: "LOW PF", color: "#fb923c", bg: "rgba(251,146,60,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 16 4-8 4 5 4-7"/></svg>' };
    if (m.indexOf("sensor") !== -1) return { label: "SENSOR FAIL", color: "#fb923c", bg: "rgba(251,146,60,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>' };
    if (m.indexOf("alarm") !== -1 && m.indexOf("sustained") !== -1) return { label: "ALARM", color: "#f87171", bg: "rgba(239,68,68,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.6 1.7-1.6a.5.5 0 0 1 .7 0l1.7 1.6"/><path d="M20 18H4a1 1 0 0 1-.9-1.4l1.1-3a2 2 0 0 0 .1-.6V10a7.7 7.7 0 0 1 6-7.6V2h4v.4a7.7 7.7 0 0 1 6 7.6v3.4c0 .2 0 .4.1.6l1.1 3A1 1 0 0 1 20 18z"/><path d="M12 6v6"/><path d="M12 18a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>' };
    if (m.indexOf("anomaly") !== -1 || m.indexOf("deviate") !== -1) return { label: "ANOMALY", color: "#fbbf24", bg: "rgba(245,158,11,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>' };
    if (m.indexOf("scenario started") !== -1) return { label: "SCENARIO", color: "#60a5fa", bg: "rgba(59,130,246,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>' };
    if (m.indexOf("scenario reset") !== -1 || m.indexOf("reset to normal") !== -1) return { label: "RESET", color: "#60a5fa", bg: "rgba(59,130,246,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>' };
    if (m.indexOf("returned to normal") !== -1 || m.indexOf("normal operation") !== -1) return { label: "RESOLVED", color: "#4ade80", bg: "rgba(34,197,94,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>' };
    if (m.indexOf("model loaded") !== -1) return { label: "MODEL", color: "#4ade80", bg: "rgba(34,197,94,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>' };
    if (m.indexOf("system online") !== -1 || m.indexOf("telemetry") !== -1) return { label: "SYSTEM", color: "#60a5fa", bg: "rgba(59,130,246,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1"/></svg>' };
    if (m.indexOf("de-escalat") !== -1) return { label: "DE-ESCALATION", color: "#fbbf24", bg: "rgba(245,158,11,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/></svg>' };
    if (m.indexOf("system reset") !== -1) return { label: "SYSTEM RESET", color: "#60a5fa", bg: "rgba(59,130,246,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>' };
    return { label: "INFO", color: "#60a5fa", bg: "rgba(59,130,246,.15)", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>' };
  }

  function alertSummaryHTML(alerts) {
    var counts = { critical: 0, warning: 0, success: 0, info: 0 };
    alerts.forEach(function(a) { if (counts[a.severity] !== undefined) counts[a.severity]++; });
    var items = [
      { sev: "critical", label: "Critical", color: "#f87171", bg: "rgba(239,68,68,.12)", border: "rgba(239,68,68,.35)" },
      { sev: "warning", label: "Warnings", color: "#fbbf24", bg: "rgba(245,158,11,.12)", border: "rgba(245,158,11,.35)" },
      { sev: "info", label: "Info", color: "#60a5fa", bg: "rgba(59,130,246,.12)", border: "rgba(59,130,246,.35)" },
      { sev: "success", label: "Resolved", color: "#4ade80", bg: "rgba(34,197,94,.12)", border: "rgba(34,197,94,.35)" },
    ];
    return '<div class="alert-summary">' + items.map(function(s) {
      return '<div class="as-item" style="background:' + s.bg + ';border-color:' + s.border + '">' +
        '<span class="as-dot" style="background:' + s.color + ';box-shadow:0 0 8px ' + s.color + '"></span>' +
        '<span class="as-count" style="color:' + s.color + '">' + counts[s.sev] + '</span>' +
        '<span class="as-label">' + s.label + '</span></div>';
    }).join("") + "</div>";
  }

  function alertHTML() {
    const alerts = S.state.alerts || [];
    if (!alerts.length) {
      return '<div class="alert-empty">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="width:48px;height:48px;color:var(--green-strong);opacity:.6"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>' +
        '<div class="alert-empty-t">All Clear</div>' +
        '<div class="alert-empty-d">No events in the system log. All sensors operating normally.</div></div>';
    }
    return alertSummaryHTML(alerts) +
      '<div class="alert-tl">' + alerts.map(function(a) {
      var acked = S.acked.has(a.id);
      var fi = alertFaultInfo(a.message);
      var isCritical = a.severity === "critical";
      return '<div class="atl-item ' + a.severity + (acked ? " acked" : "") + (isCritical ? " atl-critical-pulse" : "") + '" data-id="' + a.id + '">' +
        '<div class="atl-icon" style="color:' + fi.color + ';background:' + fi.bg + '">' + fi.icon + '</div>' +
        '<div class="atl-body">' +
        '<div class="atl-top">' +
        '<span class="atl-issue" style="color:' + fi.color + ';background:' + fi.bg + ';border-color:' + fi.color + '33">' + fi.label + '</span>' +
        '<span class="atl-sev ' + a.severity + '">' + esc(a.severity.toUpperCase()) + '</span>' +
        '<span class="atl-time">' + esc(a.time) + '</span></div>' +
        '<div class="atl-msg">' + esc(a.message) + '</div>' +
        (a.kind === "scenario" ? '<span class="atl-origin">Demo scenario injection</span>' : '') +
        '</div>' +
        '<div class="atl-ack">' +
        (acked ? '<span class="a-ack acked-badge">&#10003; Done</span>' : '<button class="a-ack" data-ack="' + a.id + '">Ack</button>') +
        '</div></div>';
    }).join("") + "</div>";
  }

  /* ------------------------------------------------------------------ */
  /* 13. Pages                                                           */
  /* ------------------------------------------------------------------ */
  /* flash KPIs whose numeric value changed on the last tick */
  const _prevKpi = {};
  function flashChangedKpis() {
  }

  /* scenario escalation ladder — stages derived live from timeline/AI data */
  function scenarioDemoHTML() {
    const state = S.state;
    const ai = state.ai || {};
    const tl = state.timeline || {};
    const n = tl.threshold || 12;
    const count = tl.count || 0;
    const alarm = ai.status === "ALARM";
    const stages = [
      { label: "Normal", st: count === 0 ? "active" : "done", dot: IC.check },
      { label: "Anomaly", st: count >= 1 ? (count >= 3 ? "done" : "active") : "todo", dot: IC.activity },
      { label: "Suspicious", st: count >= 3 ? (count >= n ? "done" : "active") : "todo", dot: IC.activity },
      { label: "Sustained", st: count >= n ? (count >= n && alarm ? "done" : "active") : "todo", dot: IC.activity },
      { label: "Alarm", st: alarm ? "active alarm-step" : "todo", dot: IC.alarm },
    ];
    const stepper = stages.map((s, i) =>
      '<div class="scen-step ' + s.st + '"><div class="sc-dot">' +
      (s.st === "done" ? IC.check : s.st.indexOf("active") >= 0 ? s.dot : '<span class="sc-num">' + (i + 1) + "</span>") +
      '</div><div class="sc-lbl">' + s.label + "</div></div>" +
      (i < stages.length - 1 ? '<div class="sc-link"></div>' : "")
    ).join("");
    const pct = clamp(count / n * 100, 0, 100);
    const diag = (ai.diagnosis && ai.diagnosis[0]) || null;
    const diagTxt = diag
      ? "<b>AI diagnosis:</b> " + esc(diag.label) + (diag.reason ? " — " + esc(diag.reason) : "")
      : ai.anomaly
        ? "<b>AI diagnosis:</b> signal present — evidence is still building toward a fault signature."
        : "<b>AI diagnosis:</b> no fault signature yet — the model is establishing a normal envelope.";
    return '<div class="card scen-panel" style="margin-top:16px">' +
      '<div class="card-hd"><div><div class="t">Scenario Escalation Ladder</div><div class="s">Simulated "' +
      esc(state.scenario_label || state.scenario || "") + '" · AI verdict ' + aiMeta().label + "</div></div>" +
      '<span class="a-chip demo">DEMO SIMULATION</span></div>' +
      '<div class="scen-stepper">' + stepper + "</div>" +
      '<div class="scen-prog' + (alarm ? " danger" : "") + '"><div class="sp-label"><span>Anomalous readings</span><b>' + count + " / " + n + "</b></div>" +
      '<div class="scen-bar"><i style="width:' + pct + '%"></i></div></div>' +
      '<div class="scen-diag">' + diagTxt + "</div></div>";
  }

  function renderOverview() {
    const wrap = byId("page-overview");
    const state = S.state;
    wrap.innerHTML =
      heroHTML() +
      (state.scenario_active ? scenarioDemoHTML() : "") +
      '<div class="card" style="margin-top:16px;padding:16px 18px"><div class="card-hd" style="margin-bottom:10px"><div class="t">Live Electrical Data</div></div><div class="kpi-grid">' + kpiCardsHTML() + "</div></div>" +
      '<div class="grid cols-2" style="margin-top:16px;align-items:start">' +
      '<div class="card"><div class="card-hd"><div class="t">Transformer Loading</div></div>' +
      '<div class="gauge-wrap">' + gaugeSVG(state.kpi.load_pct, loadColor()) +
      '<div class="gauge-readout"><span class="gv">' + fmt(state.kpi.load_pct, 1) + '%</span> <span class="gu">of rated capacity</span></div></div>' +
      '<div class="gauge-legend"><div class="gl-item"><div class="gl-k">Current Load</div><div class="gl-v">' + fmt(state.kpi.current) + " A</div></div>" +
      '<div class="gl-item"><div class="gl-k">Rated Load</div><div class="gl-v">' + fmt(state.kpi.rated_load_a, 0) + " A</div></div>" +
      '<div class="gl-item"><div class="gl-k">Percentage</div><div class="gl-v">' + fmt(state.kpi.load_pct, 1) + "%</div></div></div></div>" +
      '<div style="min-width:0">' + powerBalanceHTML() + "</div></div>" +
      '<div class="card" style="margin-top:16px">' +
      '<div class="card-hd"><div><div class="t">Electrical Behaviour</div><div class="s">Transformer current · consumer current · voltage</div></div>' +
      '<div class="seg" id="trendSeg">' + segButtons() + "</div></div>" +
      '<div class="chart-legend">' + legendHTML() + "</div>" +
      '<div class="chart-zone" id="trendChart" style="height:330px"></div></div>' +
      '<div class="grid cols-2" style="margin-top:16px;align-items:start">' +
      aiCardHTML() + explainHTML() + "</div>" +
      '<div class="grid cols-2" style="margin-top:16px;align-items:start">' +
      diagnosisHTML() + timelineHTML() + "</div>";
    initTrendChart();
    initThermalChart();
    renderSparklines();
    bindAckButtons();
    flashChangedKpis();
  }

  function segButtons() {
    return Object.keys(RANGES).map((r) =>
      '<button data-range="' + r + '" class="' + (S.histRange === r ? "active" : "") + '">' + RANGES[r].label + "</button>").join("");
  }
  function legendHTML() {
    return '<span class="lg"><i style="background:#3b82f6"></i>Transformer Current (A)</span>' +
      '<span class="lg"><i style="background:#22d3ee"></i>Consumer Current (A)</span>' +
      '<span class="lg"><i style="background:#f59e0b"></i>Voltage (V)</span>';
  }

  function loadColor() {
    const lp = S.state.kpi.load_pct;
    return lp > 100 ? "#ef4444" : lp > 80 ? "#f59e0b" : "#22c55e";
  }

  function renderLive() {
    const wrap = byId("page-live");
    const st = S.state;
    const k = st.kpi;
    const lastRows = (S.history && S.history.points.length ? S.history.points.slice(-12).reverse() : []);
    wrap.innerHTML =
      '<div class="page-head"><h1>Live Monitoring</h1><p>Real-time telemetry streamed from the digital-twin engine and scored by the deployed Isolation Forest model.</p></div>' +
      '<div class="card"><div class="card-hd"><div><div class="t">Current Readings</div><div class="s">Transformer T-001 · sampling every 5 s</div></div>' +
      badge(aiMeta(), aiMeta().label) + "</div>" +
      '<div class="stat-strip">' +
      '<div class="ss"><div class="k">Voltage</div><div class="v">' + fmt(k.voltage) + ' <small>V</small></div></div>' +
      '<div class="ss"><div class="k">Transformer Current</div><div class="v">' + fmt(k.current) + ' <small>A</small></div></div>' +
      '<div class="ss"><div class="k">Consumer Current</div><div class="v">' + fmt(k.consumer) + ' <small>A</small></div></div>' +
      '<div class="ss"><div class="k">Active Power</div><div class="v">' + fmt(k.active_power, 0) + ' <small>W</small></div></div>' +
      '<div class="ss"><div class="k">Apparent Power</div><div class="v">' + fmt(k.apparent_power, 0) + ' <small>VA</small></div></div>' +
      '<div class="ss"><div class="k">Power Factor</div><div class="v">' + fmt(k.pf, 3) + "</div></div>" +
      '<div class="ss"><div class="k">Frequency</div><div class="v">' + fmt(k.freq, 3) + ' <small>Hz</small></div></div>' +
      '<div class="ss"><div class="k">Oil Level</div><div class="v">' + fmt(k.oil, 0) + ' <small>%</small></div></div>' +
      "</div></div>" +
      '<div class="card" style="margin-top:16px"><div class="card-hd"><div><div class="t">Live Electrical Behaviour</div><div class="s">Last ' + RANGES[S.histRange].label + "</div></div>" +
      '<div class="seg" id="liveSeg">' + segButtons() + "</div></div>" +
      '<div class="chart-legend">' + legendHTML() + "</div>" +
      '<div class="chart-zone" id="liveChart" style="height:340px"></div></div>' +
      '<div class="card" style="margin-top:16px"><div class="card-hd"><div><div class="t">Recent Readings</div><div class="s">Latest telemetry frames</div></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Time</th><th>V</th><th>I transf.</th><th>I consumer</th><th>Balance</th><th>PF</th><th>Freq</th><th>Winding °C</th><th>Oil %</th><th>AI</th></tr></thead><tbody>' +
      (lastRows.length ? lastRows.map((p) =>
        "<tr><td class=\"mono\">" + esc(fmtClock(p.ts)) + "</td><td class=\"num\">" + fmt(p.v, 1) + "</td><td class=\"num\">" + fmt(p.it, 2) + "</td><td class=\"num\">" + fmt(p.ic, 2) + "</td><td class=\"num\">" + fmt(p.bal, 2) + "</td><td class=\"num\">" + fmt(p.pf, 3) + "</td><td class=\"num\">" + fmt(p.f, 2) + "</td><td class=\"num\">" + fmt(p.tw, 1) + "</td><td class=\"num\">" + fmt(p.oil, 0) + "</td><td class=\"st " + p.status + "\">" + p.status + "</td></tr>"
      ).join("") : '<tr><td colspan="10" style="text-align:center;color:var(--text-3)">Waiting for telemetry…</td></tr>') +
      "</tbody></table></div></div>";
    bindSeg("liveSeg", "liveChart");
    initLiveChart();
  }

  function renderTransformer() {
    const wrap = byId("page-transformer");
    const st = S.state;
    const k = st.kpi;
    wrap.innerHTML =
      '<div class="page-head"><h1>Transformer</h1><p>Loading, thermal state and power flow for transformer T-001, driven by the physics-based digital twin.</p></div>' +
      '<div class="grid cols-2" style="align-items:start">' +
      '<div class="card"><div class="card-hd"><div class="t">Transformer Loading</div><div class="s">Semicircular load gauge</div></div>' +
      '<div class="gauge-wrap">' + gaugeSVG(k.load_pct, loadColor()) +
      '<div class="gauge-readout"><span class="gv">' + fmt(k.load_pct, 1) + '%</span> <span class="gu">loading</span></div></div>' +
      '<div class="gauge-legend"><div class="gl-item"><div class="gl-k">Current Load</div><div class="gl-v">' + fmt(k.current) + " A</div></div>" +
      '<div class="gl-item"><div class="gl-k">Rated Load</div><div class="gl-v">' + fmt(k.rated_load_a, 0) + " A</div></div>" +
      '<div class="gl-item"><div class="gl-k">Load Factor</div><div class="gl-v">' + fmt(k.load_pct / 100, 2) + "</div></div></div>" +
      '<div class="balance-stat"><div class="bs"><div class="bk">Active Power</div><div class="bv">' + fmt(k.active_power, 0) + " <small>W</small></div></div>" +
      '<div class="bs"><div class="bk">Apparent Power</div><div class="bv">' + fmt(k.apparent_power, 0) + " <small>VA</small></div></div>" +
      '<div class="bs"><div class="bk">Reactive Power</div><div class="bv">' + fmt(k.reactive_power, 0) + " <small>VAR</small></div></div></div></div>" +
      '<div class="card"><div class="card-hd"><div><div class="t">Power Flow</div><div class="s">Grid → Transformer → Consumer</div></div></div>' + powerFlowSVG(st) + "</div>" +
      "</div>" +
      '<div class="grid cols-2" style="margin-top:16px;align-items:start">' +
      thermalCardHTML() +
      '<div class="card"><div class="card-hd"><div><div class="t">Temperature &amp; Oil History</div><div class="s">Last ' + RANGES[S.histRange].label + "</div></div>" +
      '<div class="seg" id="tfSeg">' + segButtons() + "</div></div>" +
      '<div class="chart-legend"><span class="lg"><i style="background:#ef4444"></i>Winding °C</span><span class="lg"><i style="background:#8aa2c0"></i>Ambient °C</span><span class="lg"><i style="background:#f59e0b"></i>Oil %</span></div>' +
      '<div class="chart-zone" id="tfChart" style="height:280px"></div></div></div>' +
      '<div class="grid cols-3" style="margin-top:16px;align-items:start">' +
      assetSummaryHTML() + physicalModelHTML() + sensorCardHTML2() + "</div>";
    bindSeg("tfSeg", "tfChart");
    initTFChart();
  }

  function assetSummaryHTML() {
    const k = S.state.kpi;
    return '<div class="card"><div class="card-hd"><div class="t">Asset Summary</div></div><div class="stat-strip" style="grid-template-columns:1fr 1fr">' +
      '<div class="ss"><div class="k">Type</div><div class="v" style="font-size:13px">Distribution</div></div>' +
      '<div class="ss"><div class="k">Rated</div><div class="v">' + fmt(k.rated_load_a, 0) + '<small> A</small></div></div>' +
      '<div class="ss"><div class="k">Nominal V</div><div class="v">230<small> V</small></div></div>' +
      '<div class="ss"><div class="k">Frequency</div><div class="v">50<small> Hz</small></div></div>' +
      '<div class="ss"><div class="k">Thermal τ</div><div class="v">2400<small> s</small></div></div>' +
      '<div class="ss"><div class="k">Cooling</div><div class="v">ONAN</div></div>' +
      "</div></div>";
  }
  function physicalModelHTML() {
    const k = S.state.kpi;
    const eff = k.winding_temp > 60 ? 0.8 : 1;
    return '<div class="card"><div class="card-hd"><div class="t">Physical State</div><div class="s">Digital twin internal variables</div></div><div class="phys">' +
      physLine("Load fraction", fmt(k.load_pct / 100, 2)) +
      physLine("Winding temp (eq.)", fmt(S.state.thermal.winding) + " °C") +
      physLine("Ambient temp", fmt(S.state.thermal.ambient) + " °C") +
      physLine("Cooling efficiency", fmt(eff, 2)) +
      physLine("Thermal rise", fmt(S.state.thermal.rise) + " °C") +
      physLine("Rate of change", fmt(S.state.thermal.rate_c_h, 2) + " °C/h") +
      "</div></div>";
  }
  function physLine(k, v) {
    return '<div class="phys-line"><div class="pl-k">' + esc(k) + '</div><div class="pl-b"><div style="background:var(--gray-bg);border-radius:4px;height:6px"></div></div><div class="pl-v">' + esc(v) + "</div></div>";
  }
  function sensorCardHTML2() {
    const se = S.state.sensors;
    return '<div class="card"><div class="card-hd"><div class="t">Sensor Summary</div><div class="s">Latest signal quality</div></div><div class="sensor-grid">' + sensorCardHTML() + "</div></div>";
  }

  function renderAI() {
    const wrap = byId("page-ai");
    const st = S.state;
    const ai = st.ai;
    wrap.innerHTML =
      '<div class="page-head"><h1>AI Detection</h1><p>How the Isolation Forest anomaly detector scores live telemetry and why it reaches its verdict — with full feature-level explainability.</p></div>' +
      '<div class="grid cols-2" style="align-items:start">' +
      aiCardHTML() +
      '<div class="card" style="height:100%"><div class="card-hd"><div><div class="t">Anomaly Score History</div><div class="s">Last ' + RANGES[S.histRange].label + " · decision line at " + fmt((st.ai.decision_threshold != null ? st.ai.decision_threshold : 0), 3) + "</div></div>" +
      '<div class="seg" id="aiSeg">' + segButtons() + "</div></div>" +
      '<div class="chart-zone" id="aiChart" style="height:300px"></div></div></div>' +
      '<div class="grid cols-2" style="margin-top:16px;align-items:start">' +
      explainHTML() + diagnosisHTML() + "</div>" +
      '<div class="grid cols-2" style="margin-top:16px;align-items:start">' +
      timelineHTML() +
      '<div class="card" style="height:100%"><div class="card-hd"><div><div class="t">Model</div><div class="s">Deployed artifact</div></div></div>' + modelRowsHTML() + "</div></div>";
    bindSeg("aiSeg", "aiChart");
    initAIChart();
  }

  function modelRowsHTML() {
    const m = S.modelInfo || {};
    const rows = [
      ["Model", m.model || "IsolationForest"],
      ["Version", m.version || "—"],
      ["Estimators", (m.hyperparameters && m.hyperparameters.n_estimators) || "—"],
      ["Contamination", m.contamination != null ? m.contamination : "—"],
      ["Features", (m.features && m.features.length) || "—"],
      ["ROC-AUC", m.metrics && m.metrics.roc_auc != null ? fmt(m.metrics.roc_auc, 3) : "—"],
      ["Precision", m.metrics && m.metrics.precision != null ? fmt(m.metrics.precision, 3) : "—"],
      ["Recall", m.metrics && m.metrics.recall != null ? fmt(m.metrics.recall, 3) : "—"],
    ];
    return '<div class="table-wrap" style="border:none"><table class="data" style="min-width:0"><tbody>' +
      rows.map((r) => "<tr><td style=\"color:var(--text-3)\">" + r[0] + "</td><td class=\"num\">" + esc(r[1]) + "</td></tr>").join("") +
      "</tbody></table></div>";
  }

  function renderTheft() {
    const wrap = byId("page-theft");
    const st = S.state;
    const k = st.kpi;
    const hot = st.ai.status !== "NORMAL" || Math.abs(k.balance) > 4;
    wrap.innerHTML =
      '<div class="page-head"><h1>Power Theft Detection</h1><p>Meter-bypass and feeder tampering show up as a sustained imbalance between transformer output and metered consumer consumption.</p></div>' +
      '<div class="grid cols-2" style="align-items:start">' +
      powerBalanceHTML() +
      '<div class="card" style="height:100%"><div class="card-hd"><div><div class="t">Balance History</div><div class="s">Transformer − consumer · last ' + RANGES[S.histRange].label + "</div></div>" +
      '<div class="seg" id="theftSeg">' + segButtons() + "</div></div>" +
      '<div class="chart-zone" id="theftChart" style="height:280px"></div>' +
      '<div style="display:flex;gap:10px;align-items:flex-start;margin-top:12px;background:' + (hot ? "var(--red-bg)" : "var(--card-2)") + ';border:1px solid ' + (hot ? "var(--red-border)" : "var(--border)") + ';border-radius:10px;padding:11px 13px">' +
      '<span style="color:' + (hot ? "var(--red)" : "var(--green)") + '">' + (hot ? IC.alarm : IC.shield) + "</span>" +
      '<div><div style="font-weight:700;font-size:13px;color:' + (hot ? "var(--red)" : "var(--green)") + '">' + (hot ? "Theft signature active" : "Metered load matches transformer output") + "</div>" +
      '<div style="color:var(--text-2);font-size:12.5px;margin-top:2px">' + (hot
        ? "Transformer current exceeds aggregate consumer load. When combined with a sustained AI anomaly score, this is the classic meter-bypass signature."
        : "Current balance is near zero — all energy drawn from the transformer is accounted for at the meters.") + "</div></div></div></div></div>" +
      '<div class="card" style="margin-top:16px"><div class="card-hd"><div><div class="t">Detection Chain</div><div class="s">How the system identifies theft</div></div></div>' +
      '<div class="grid cols-4">' +
      step("01", "Measure", "Transformer output current vs aggregate consumer meter current, every 5 s.", "activity") +
      step("02", "Reconstruct features", "49 rolling / lag / EMA features rebuilt from the raw stream.", "cpu") +
      step("03", "Score", "Isolation Forest assigns an anomaly score; negative = outside learned envelope.", "gauge") +
      step("04", "Diagnose", "Rule engine cross-checks current-balance features to confirm meter bypass.", "alarm") +
      "</div></div>";
    bindSeg("theftSeg", "theftChart");
    initTheftChart();
  }
  function step(num, t, d, icon) {
    return '<div class="card" style="background:var(--card-2)"><div class="card-hd"><span style="font-family:var(--mono);font-size:12px;font-weight:700;color:var(--primary)">' + num + "</span>" + IC[icon] + "</div>" +
      '<div style="font-weight:700;font-size:14px">' + t + "</div><div style=\"color:var(--text-2);font-size:12.5px;margin-top:4px\">" + d + "</div></div>";
  }

  function renderFaults() {
    const wrap = byId("page-faults");
    const alerts = S.state.alerts || [];
    const unacked = alerts.filter(function(a) { return !S.acked.has(a.id); }).length;
    wrap.innerHTML =
      '<div class="page-head"><h1>Faults &amp; Alerts</h1><p>Event timeline, severity breakdown and diagnostic rule reference.</p></div>' +
      '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div><div class="t">Alert Center</div>' +
      '<div class="s">' + alerts.length + ' events \u00b7 ' + unacked + ' unacknowledged</div></div>' +
      '<div class="alert-tools">' +
      (unacked > 0 ? '<button class="btn sm" id="ackAllBtn">' + IC.check + " Acknowledge All</button>" : "") +
      '</div></div>' +
      '<div id="alertList">' + alertHTML() + "</div></div>" +
      '<div class="grid cols-2" style="align-items:start">' +
      '<div class="card">' + timelineCardInner() + "</div>" +
      '<div class="card"><div class="card-hd"><div><div class="t">Fault Rule Reference</div><div class="s">Signatures mapped to diagnoses</div></div></div>' + faultRulesHTML() + "</div>" +
      "</div>";
    bindAckButtons();
  }
  function timelineCardInner() {
    const tl = S.state.timeline;
    const meta = aiMeta();
    const n = tl.threshold || 12;
    let dots = "";
    for (let i = 0; i < n; i++) {
      dots += '<span class="tl-d ' + (i < tl.count ? "filled" : "") + '">' + pad(i + 1) + "</span>";
    }
    const triggered = tl.count >= n;
    return '<div class="card-hd"><div><div class="t">Sustained Anomaly</div><div class="s">' + n + " consecutive readings → alarm</div></div>" +
      (triggered ? badge(HEALTH_COLOR.ALARM, "ALARM TRIGGERED") : badge(meta, meta.label)) + "</div>" +
      '<div class="timeline-box"><div class="tl-dots">' + dots + "</div>" +
      '<div class="tl-meta"><div class="tm"><span>Count</span><b>' + tl.count + " / " + n + "</b></div>" +
      '<div class="tm"><span>Sustained</span><b>' + fmtDuration(tl.sustained_s) + "</b></div></div></div>";
  }
  function faultRulesHTML() {
    const rules = [
      ["POWER THEFT", "Meter bypass", "current_balance* elevated"],
      ["OVERLOAD", "Excessive load", "transformer_current*, load_percent"],
      ["OVERHEATING", "Cooling / thermal", "winding_temperature* elevated"],
      ["OIL LEAK", "Low oil level", "oil_level_percent below band"],
      ["VOLTAGE FAULT", "Sag / swell", "voltage* outside band"],
      ["LOW POWER FACTOR", "Reactive load", "power_factor below band"],
      ["SENSOR FAILURE", "Out of range", "channel outside physical clip"],
    ];
    return '<div class="table-wrap" style="border:none"><table class="data" style="min-width:0"><thead><tr><th>Fault</th><th>Label</th><th>Signature</th></tr></thead><tbody>' +
      rules.map((r) => "<tr><td class=\"num\">" + r[0] + "</td><td>" + r[1] + "</td><td>" + r[2] + "</td></tr>").join("") +
      "</tbody></table></div>";
  }

  function renderSensors() {
    const wrap = byId("page-sensors");
    wrap.innerHTML =
      '<div class="page-head"><h1>Sensors</h1><p>Live sensor health from the datasheet-compliant measurement models, plus an interactive study of how the simulated readings resemble real ESP32 measurements.</p></div>' +
      '<div class="card"><div class="card-hd"><div><div class="t">Live Sensor Health</div><div class="s">Signal quality · range · last reading</div></div></div>' +
      '<div class="sensor-grid">' + sensorCardHTML() + "</div></div>" +
      '<div class="card" style="margin-top:16px"><div class="card-hd"><div><div class="t">Sensor Measurement Study</div><div class="s">10,000 simulated readings per sensor — accuracy error + noise + quantisation</div></div></div>' +
      '<div class="seg" id="studyTabs" style="margin-bottom:16px">' +
      Object.keys(SENSOR_MODEL).map((n) => '<button data-sensor="' + n + '" class="' + (n === "DS18B20" ? "active" : "") + '">' + n + "</button>").join("") +
      "</div>" +
      '<div id="studyBody"></div></div>';
    bindStudyTabs();
    renderStudy("DS18B20");
  }

  const SENSOR_MODEL = {
    ZMPT101B: { unit: "V", acc: 1.0, noise: 0.8, res: 0.1, clip: [0, 250], range: "0 – 250 V", nominal: 230.4, color: "#3b82f6" },
    SCT013: { unit: "A", acc: 1.5, noise: 0.25, res: 0.05, clip: [0, 100], range: "0 – 100 A", nominal: 48.6, color: "#22d3ee" },
    DS18B20: { unit: "°C", acc: 0.5, noise: 0.06, res: 0.0625, clip: [0, 125], range: "−55 to 125 °C", nominal: 58.4, color: "#ef4444" },
    HCSR04: { unit: "%", acc: 0.1, noise: 0.02, res: 0.1, clip: [0, 100], range: "2 – 400 cm (oil %)", nominal: 82.0, color: "#f59e0b" },
  };

  function renderStudy(name) {
    const m = SENSOR_MODEL[name];
    const rng = mulberry32(2026);
    const samples = [];
    for (let i = 0; i < 10000; i++) {
      let x = m.nominal;
      x += m.acc * Math.abs(x) / 100 * (rng() * 2 - 1);
      x += m.noise * (rng() * 2 - 1);
      x = Math.round(x / m.res) * m.res;
      x = clamp(x, m.clip[0], m.clip[1]);
      samples.push(x);
    }
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    const dev = Math.sqrt(samples.reduce((a, b) => a + (b - mean) * (b - mean), 0) / samples.length);
    byId("studyBody").innerHTML =
      '<div class="grid cols-3" style="align-items:start">' +
      '<div><div class="table-wrap" style="border:none"><table class="data" style="min-width:0"><tbody>' +
      [["Sensor", name], ["Measurement Range", m.range], ["Accuracy", "±" + m.acc + " % of reading"],
        ["Resolution", m.res + " " + m.unit], ["Noise σ", m.noise + " " + m.unit],
        ["Clip", m.clip[0] + " – " + m.clip[1] + " " + m.unit], ["Nominal (demo)", m.nominal + " " + m.unit],
        ["Simulated σ", fmt(dev, 3) + " " + m.unit]].map((r) =>
        "<tr><td style=\"color:var(--text-3)\">" + r[0] + "</td><td class=\"num\">" + esc(r[1]) + "</td></tr>").join("") +
      "</tbody></table></div></div>" +
      '<div class="span-2"><div class="chart-zone" id="studyHist" style="height:220px"></div></div></div>';
    byId("studyHist").innerHTML = histogramSVG(samples, 60, 560, 210, m.color);
  }
  function bindStudyTabs() {
    $$("#studyTabs button").forEach((b) => b.addEventListener("click", () => {
      $$("#studyTabs button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      renderStudy(b.dataset.sensor);
    }));
  }

  function renderAnalytics() {
    const wrap = byId("page-analytics");
    wrap.innerHTML =
      '<div class="page-head"><h1>Analytics</h1><p>Historical electrical behaviour, thermal performance, power balance and AI scoring across selectable windows. Export to CSV.</p></div>' +
      '<div class="card"><div class="card-hd"><div><div class="t">Data Window</div><div class="s">Select a range and refresh</div></div>' +
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
      '<div class="seg" id="anSeg">' +
      '<button data-r="24h" class="' + (S.histRange === "24h" ? "active" : "") + '">24 Hours</button>' +
      '<button data-r="7d" class="' + (S.histRange === "7d" ? "active" : "") + '">7 Days</button>' +
      '<button data-r="30d" class="' + (S.histRange === "30d" ? "active" : "") + '">30 Days</button>' +
      '<button data-r="custom" class="' + (S.histRange === "custom" ? "active" : "") + '">Custom</button></div>' +
      '<button class="btn" id="csvBtn">' + IC.download + "Export CSV</button></div></div>" +
      '<div id="customRange" style="display:none" class="grid cols-2" style="max-width:420px;margin-top:6px">' +
      '<div class="field"><label>From</label><input type="date" id="customFrom"></div>' +
      '<div class="field"><label>To</label><input type="date" id="customTo"></div></div></div>' +
      '<div id="analyticsCharts" class="grid cols-2" style="margin-top:16px;align-items:start"></div>' +
      '<div class="card" style="margin-top:16px"><div class="card-hd"><div><div class="t">Physics Validation</div><div class="s">Digital-twin relationships — copper loss ∝ I², voltage regulation, thermal lag (τ = 2400 s)</div></div></div>' +
      '<div id="physCharts" class="grid cols-2"></div></div>';
    bindAnalytics();
  }

  function analyticsChartHTML(title, sub, id) {
    return '<div class="card"><div class="card-hd"><div class="t">' + title + '</div><div class="s">' + sub + "</div></div>" +
      '<div class="chart-zone" id="' + id + '" style="height:230px"></div></div>';
  }

  function bindAnalytics() {
    const seg = byId("anSeg");
    const from = byId("customFrom"), to = byId("customTo");
    if (S.histRange !== "24h" && S.histRange !== "7d" && S.histRange !== "30d") {
      byId("customRange").style.display = "grid";
    }
    $$("button", seg).forEach((b) => b.addEventListener("click", () => {
      $$("button", seg).forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      const r = b.dataset.r;
      byId("customRange").style.display = r === "custom" ? "grid" : "none";
      if (r !== "custom") {
        S.histRange = r;
        loadHistory(r).then(() => drawAnalyticsCharts());
      } else {
        byId("customRange").style.display = "grid";
        const d = new Date();
        to.value = d.toISOString().slice(0, 10);
        d.setDate(d.getDate() - 6);
        from.value = d.toISOString().slice(0, 10);
      }
    }));
    from.addEventListener("change", drawCustomAnalytics);
    to.addEventListener("change", drawCustomAnalytics);
    byId("csvBtn").addEventListener("click", exportCSV);
    drawAnalyticsCharts();
    drawPhysicsCharts();
  }

  function drawCustomAnalytics() {
    const f = byId("customFrom").value, t = byId("customTo").value;
    if (!f || !t || !S.history) return;
    const pts = (S.history.points || []).filter((p) => {
      const d = p.ts.slice(0, 10);
      return d >= f && d <= t;
    });
    drawChartsFrom(pts, "Custom window");
  }

  function drawAnalyticsCharts() {
    if (!S.history) return;
    drawChartsFrom(S.history.points, "Last " + RANGES[S.histRange].label);
  }

  function drawChartsFrom(points, label) {
    const zone = byId("analyticsCharts");
    if (!points || !points.length) {
      zone.innerHTML = '<div class="card span-2"><div class="state-panel">' + IC.info + "<div class=\"sp-t\">No data in window</div><div class=\"sp-d\">Try a wider range.</div></div></div>";
      return;
    }
    zone.innerHTML =
      analyticsChartHTML("Load Profile", label + " · current vs consumer", "anLoad") +
      analyticsChartHTML("Power Balance", label + " · transformer − consumer", "anBal") +
      analyticsChartHTML("Thermal Behaviour", label + " · winding vs ambient", "anThermal") +
      analyticsChartHTML("Voltage", label + " · regulation", "anVoltage") +
      analyticsChartHTML("Power Factor", label + " · reactive load", "anPF") +
      analyticsChartHTML("AI Anomaly Score", label + " · decision at 0", "anScore");
    drawMiniChart("anLoad", [
      { key: "it", name: "Transformer", color: "#3b82f6", unit: "A" },
      { key: "ic", name: "Consumer", color: "#22d3ee", unit: "A" },
    ], points);
    drawMiniChart("anBal", [{ key: "bal", name: "Balance", color: "#f59e0b", unit: "A" }], points, { fill: true });
    drawMiniChart("anThermal", [
      { key: "tw", name: "Winding", color: "#ef4444", unit: "°C" },
      { key: "ta", name: "Ambient", color: "#8aa2c0", unit: "°C" },
    ], points);
    drawMiniChart("anVoltage", [{ key: "v", name: "Voltage", color: "#38bdf8", unit: "V" }], points);
    drawMiniChart("anPF", [{ key: "pf", name: "Power factor", color: "#a78bfa", unit: "" }], points);
    const scorePts = points.map((p) => Object.assign({}, p, { sc: p.score }));
    drawMiniChart("anScore", [{ key: "sc", name: "Score", color: "#22c55e", unit: "" }], scorePts);
    const scSvg = $("svg", byId("anScore"));
    if (scSvg) scSvg.insertAdjacentHTML("beforeend", '<line x1="' + (44) + '" x2="' + (460 - 12) + '" y1="85" y2="85" stroke="#ef4444" stroke-width="1" stroke-dasharray="4 3"/>');
  }

  function drawPhysicsCharts() {
    const zone = byId("physCharts");
    const N = 60;
    const RATED = 90, IMAG = 1.2, VN = 230, RISE = 55, TAU = 2400, AMB = 30;
    const lf = (i) => i / (N - 1);
    const itCur = (f) => { const loss = 0.006 + 0.012 * f; const cons = RATED * f; return cons * (1 + loss) + IMAG; };
    const lossCur = (f) => { const it = itCur(f); return it * it * 0.011; };
    const vCur = (f) => VN - 3 * f;
    const tCur = (f) => AMB + RISE * f * f;
    const mk = (fn) => Array.from({ length: N }, (_, i) => ({ i: i, v: fn(lf(i)) }));
    const loadPts = mk((f) => itCur(f));
    const lossPts = mk((f) => lossCur(f));
    const voltPts = mk((f) => vCur(f));
    const tempPts = mk((f) => tCur(f));
    const step = 60, M = 180;
    let eq = tCur(0.7), temp = AMB;
    const respPts = Array.from({ length: M }, (_, i) => {
      const alpha = Math.exp(-step / TAU);
      temp = eq + (temp - eq) * alpha;
      return { i: i, v: temp };
    });

    zone.innerHTML =
      analyticsChartHTML("Current vs Load", "Transformer current vs load fraction", "pv1") +
      analyticsChartHTML("Copper Loss vs Current", "P<sub>cu</sub> ∝ I²", "pv2") +
      analyticsChartHTML("Voltage vs Load", "Regulation droop · −3 V at full load", "pv3") +
      analyticsChartHTML("Temperature vs Load", "Winding equilibrium, T<sub>eq</sub> = T<sub>amb</sub> + 55·(load)²", "pv4") +
      analyticsChartHTML("Thermal Response", "First-order lag · τ = 2400 s", "pv5") +
      '<div class="card"><div class="card-hd"><div class="t">Magnetising Current</div><div class="s">No-load excitation current</div></div>' +
      '<div class="stat-strip"><div class="ss"><div class="k">I<sub>mag</sub></div><div class="v">1.2<small> A</small></div></div>' +
      '<div class="ss"><div class="k">Copper loss (full)</div><div class="v">' + fmt(lossCur(1), 1) + "<small> W</small></div></div>" +
      '<div class="ss"><div class="k">Thermal τ</div><div class="v">2400<small> s</small></div></div></div></div>';

    const numDefs = (label, color) => [
      { key: "v", name: label, color: color, unit: "" },
    ];
    drawNumChart("pv1", numDefs("Current (A)", "#3b82f6"), loadPts);
    drawNumChart("pv2", numDefs("Loss (W)", "#f59e0b"), lossPts);
    drawNumChart("pv3", numDefs("Voltage (V)", "#38bdf8"), voltPts);
    drawNumChart("pv4", numDefs("Temp (°C)", "#ef4444"), tempPts);
    drawNumChart("pv5", numDefs("Temp (°C)", "#a78bfa"), respPts);
  }

  function drawNumChart(containerId, defs, points) {
    const el = byId(containerId);
    if (!el) return;
    const w = 460, h = 210, pl = 44, pr = 14, pt = 12, pb = 24;
    const xNum = points.map((p) => p.i);
    let minX = 0, maxX = Math.max.apply(null, xNum);
    if (maxX - minX < 1e-9) maxX = minX + 1;
    const sx = (i) => pl + (w - pl - pr) * ((i - minX) / (maxX - minX));
    const vals = points.map((p) => p.v);
    let mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    if (mx - mn < 1e-9) { mx += 1; mn -= 1; }
    const pad2 = (mx - mn) * 0.1;
    const e = { min: mn - pad2, max: mx + pad2 };
    const sy = (v) => pt + (h - pt - pb) * (1 - (v - e.min) / (e.max - e.min));
    const step = Math.pow(10, Math.floor(Math.log10(e.max - e.min))) * ((e.max - e.min) / Math.pow(10, Math.floor(Math.log10(e.max - e.min))) > 3 ? 0.5 : 0.25);
    const s = Math.max(step, (e.max - e.min) / 10);
    let grid = "", labels = "";
    for (let v = Math.floor(e.min / s) * s; v <= e.max + s / 2; v += s) {
      const y = sy(v);
      grid += '<line x1="' + pl + '" x2="' + (w - pr) + '" y1="' + y + '" y2="' + y + '" stroke="#263449"/>';
      labels += '<text x="' + (pl - 7) + '" y="' + (y + 3.5) + '" text-anchor="end" fill="#8aa2c0" font-size="9.5" font-family="var(--mono)">' + fmt(v, Math.abs(v) < 10 && v % 1 ? 1 : 0) + "</text>";
    }
    const n = points.length, k = 5;
    for (let i = 0; i < k; i++) {
      const idx = Math.round(i * (n - 1) / (k - 1));
      labels += '<text x="' + sx(idx) + '" y="' + (h - 7) + '" text-anchor="middle" fill="#8aa2c0" font-size="9.5" font-family="var(--mono)">' + (containerId === "pv5" ? Math.round(idx * 60 / 60) + "m" : Math.round(idx * 100 / (n - 1)) + "%") + "</text>";
    }
    const pts = points.map((p, i) => [sx(p.i), sy(p.v)]);
    const d = smoothPath(pts);
    el.innerHTML = '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none" role="img">' + grid + labels +
      '<path d="' + d + '" fill="none" stroke="' + defs[0].color + '" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="' + d + ' L ' + sx(maxX).toFixed(1) + " " + (h - pb) + " L " + pl + " " + (h - pb) + ' Z" fill="' + defs[0].color + '" opacity="0.08"/></svg>';
  }

  function exportCSV() {
    if (!S.history || !S.history.points.length) { toast("No data to export", true); return; }
    const pts = S.history.points;
    const head = "timestamp,voltage,transformer_current,consumer_current,balance,power_factor,frequency,winding_temp,ambient_temp,oil_percent,load_percent,score,status";
    const rows = pts.map((p) => [p.ts, p.v, p.it, p.ic, p.bal, p.pf, p.f, p.tw, p.ta, p.oil, p.lp, p.score, p.status].join(","));
    const blob = new Blob([head + "\n" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "gridwatch_analytics_" + S.histRange + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast("CSV exported (" + pts.length + " rows)");
  }

  function renderTwin() {
    const wrap = byId("page-twin");
    const st = S.state;
    const k = st.kpi;
    const meta = healthMeta();
    const cv = (x) => { const c = Math.round(x * 255 / 100); return "rgb(" + (255 - c) + ", " + c + ", 255)"; };
    wrap.innerHTML =
      '<div class="page-head"><h1>Digital Twin</h1><p>Live asset model — physics state, sensors and AI verdict rendered around the transformer asset. The twin uses the same first-order thermal and electrical equations as the training simulator.</p></div>' +
      '<div class="card"><div class="card-hd"><div><div class="t">Transformer T-001 — Live Digital Twin</div><div class="s">Click any chip to see where the value comes from</div></div>' + badge(meta, meta.label) + "</div>" +
      '<div class="twin-wrap">' +
      '<div style="width:100%;max-width:560px">' + transformerSVG(meta.color, meta.cls === "alarm", { big: true, noInstr: true }) + "</div>" +
      '<div class="twin-chips">' +
      '<div class="twin-chip" style="top:6%;left:2%"><div class="tc-k">Voltage</div><div class="tc-v">' + fmt(k.voltage) + ' <small>V</small></div></div>' +
      '<div class="twin-chip" style="top:6%;right:2%"><div class="tc-k">Current</div><div class="tc-v">' + fmt(k.current) + ' <small>A</small></div></div>' +
      '<div class="twin-chip" style="top:44%;left:0"><div class="tc-k">Winding Temp</div><div class="tc-v">' + fmt(k.winding_temp) + ' <small>°C</small></div></div>' +
      '<div class="twin-chip" style="top:44%;right:0"><div class="tc-k">Oil Level</div><div class="tc-v">' + fmt(k.oil, 0) + ' <small>%</small></div></div>' +
      '<div class="twin-chip" style="bottom:4%;left:8%"><div class="tc-k">Power Factor</div><div class="tc-v">' + fmt(k.pf, 2) + "</div></div>" +
      '<div class="twin-chip" style="bottom:4%;right:8%"><div class="tc-k">Frequency</div><div class="tc-v">' + fmt(k.freq, 2) + ' <small>Hz</small></div></div>' +
      '<div class="twin-chip" style="bottom:4%;left:50%;transform:translateX(-50%)"><div class="tc-k">Load</div><div class="tc-v" style="color:' + (k.load_pct > 80 ? "var(--amber-strong)" : "var(--green-strong)") + '">' + fmt(k.load_pct, 0) + ' <small>%</small></div></div>' +
      "</div></div></div>" +
      '<div class="grid cols-2" style="margin-top:16px;align-items:start">' +
      '<div class="card"><div class="card-hd"><div><div class="t">Physics Engine</div><div class="s">Equations driving the twin</div></div></div>' +
      '<div class="table-wrap" style="border:none"><table class="data" style="min-width:0"><tbody>' +
      [["Thermal model", "T(t+1) = T_eq + (T − T_eq)·e^(−Δt/τ)"],
        ["Hot-spot rise", "T_eq = T_amb + 55 · (load)² · (2 − cooling)"],
        ["Copper loss", "P_cu = I²·R · (0.006 + 0.012·load)"],
        ["Voltage regulation", "V = 230 − 3 · load_frac"],
        ["Power factor", "pf = 0.985 − 0.05 · load_frac"],
        ["Magnetising current", "I_mag = 1.2 A"],
        ["Time constant", "τ = 2400 s (~40 min)"]].map((r) =>
        "<tr><td>" + r[0] + "</td><td class=\"mono\" style=\"color:var(--text)\">" + r[1] + "</td></tr>").join("") +
      "</tbody></table></div></div>" +
      '<div class="card"><div class="card-hd"><div><div class="t">Live Chain</div><div class="s">Physics model → sensors → AI</div></div></div>' +
      powerFlowSVG(st) +
      '<div style="margin-top:12px;display:flex;align-items:center;gap:10px;background:var(--card-2);border:1px solid var(--border);border-radius:10px;padding:11px 13px">' +
      IC.brain + '<div style="color:var(--text-2);font-size:12.5px">AI verdict: <b style="color:' + meta.color + '">' + aiMeta().label + "</b> · score " + fmt(st.ai.score, 3) +
      (st.ai.anomaly ? " · confidence " + fmt(st.ai.confidence * 100, 1) + "%" : "") + "</div></div></div></div>";
  }

  function renderDocs() {
    const wrap = byId("page-docs");
    wrap.innerHTML =
      '<div class="page-head"><h1>Documents</h1><p>Architecture overview, feature guide and API reference for the GRIDWATCH AI dashboard.</p></div>' +

      /* ---- ABOUT ---- */
      '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div><div class="t">About GRIDWATCH AI</div><div class="s">Smart Distribution Transformer Monitoring &amp; AI Power Theft Detection</div></div></div>' +
      '<div style="color:var(--text-2);font-size:13.5px;line-height:1.75;max-width:860px">' +
      '<p style="margin:0 0 12px">GRIDWATCH AI is a full-stack SCADA-style monitoring platform for distribution transformers. It combines a <b style="color:var(--text)">physics-based digital twin</b> with an <b style="color:var(--text)">Isolation Forest ML model</b> to detect anomalies and power theft in real time.</p>' +
      '<p style="margin:0 0 12px">The backend simulates realistic sensor telemetry using first-order thermal equations, voltage regulation, and gamma-distributed consumer loads across 10 feeders. Every reading is scored against 49 reconstructed features (rolling means, EMAs, lags, deltas) by a trained Isolation Forest model. Sustained anomalies (12 consecutive) escalate to ALARM, and a diagnostic rule engine maps dominant features to probable fault codes.</p>' +
      '<p style="margin:0">The frontend is a vanilla JavaScript dashboard with SVG charts, polling the Flask backend every 5 seconds. No frameworks — pure DOM manipulation with a dark OLED SCADA theme designed for control-room displays.</p>' +
      '</div></div>' +

      /* ---- ARCHITECTURE ---- */
      '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div><div class="t">Architecture</div><div class="s">System components and data flow</div></div></div>' +
      '<div class="grid cols-3" style="gap:12px">' +
      archCard("Digital Twin", "Physics engine that generates realistic sensor readings. Models daily load curves, thermal dynamics (\u03c4=2400s), voltage regulation, oil cooling, and 9 fault scenarios with smooth cosine-ramped onset.", ["TelemetryEngine", "10 consumer feeders", "Datasheet-compliant sensors"]) +
      archCard("ML Predictor", "Reconstructs 49 features from each raw reading, scales with fitted StandardScaler, and scores with the deployed Isolation Forest model. Tracks sustained anomalies for alarm escalation.", ["LivePredictor", "49 features", "Score < 0 = anomaly"]) +
      archCard("Diagnostic Layer", "Maps top deviating features to probable fault codes using signature matching and direction agreement. Returns top 3 diagnoses with confidence scores.", ["Rule engine", "7 fault types", "Confidence scoring"]) +
      "</div></div>" +

      /* ---- PAGES GUIDE ---- */
      '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div><div class="t">Dashboard Pages</div><div class="s">What each section shows and when to use it</div></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Page</th><th>Purpose</th><th>When to use</th></tr></thead><tbody>' +
      [
        ["Overview", "Command centre summary: KPIs, gauge, power balance, trend chart, AI verdict, diagnosis", "First check \u2014 30-second situational awareness"],
        ["Live Monitoring", "Real-time numeric readings, full-width trend chart, tabular last-12 frames", "Active monitoring during operations"],
        ["Transformer", "Loading gauge, power flow SVG, thermal chart, asset specs, physical state", "Asset-specific health assessment"],
        ["AI Detection", "Score gauge, score history, explainable AI, diagnosis, model metrics", "Investigating why the AI flagged something"],
        ["Power Theft", "Balance bars, balance history chart, detection chain diagram", "Theft-specific analysis"],
        ["Faults & Alerts", "Event timeline with acknowledge, sustained-anomaly counter, fault rule reference", "Event management and escalation tracking"],
        ["Sensors", "Live sensor health cards, measurement study histograms (10k samples per sensor)", "Hardware diagnostics and sensor validation"],
        ["Analytics", "6 multi-window charts, physics validation curves, CSV export", "Historical trend analysis and pattern discovery"],
        ["Digital Twin", "Transformer SVG with overlay chips, physics equations table, live chain", "Visualising the physics model"],
        ["Documents", "Architecture overview, feature guide, API reference (this page)", "Onboarding and developer reference"],
        ["System", "Model info, manual sensor input & predict, demo scenarios, API endpoints", "Administration and what-if analysis"],
      ].map(function(r) {
        return "<tr><td class=\"num\">" + r[0] + "</td><td>" + r[1] + "</td><td style=\"color:var(--text-3)\">" + r[2] + "</td></tr>";
      }).join("") +
      "</tbody></table></div></div>" +

      /* ---- API REFERENCE ---- */
      '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div><div class="t">API Reference</div><div class="s">Flask backend \u00b7 port 5000 \u00b7 JSON responses</div></div></div>' +
      apiDoc("GET /api/state", "Returns the full dashboard state: latest telemetry, KPIs, AI verdict, diagnosis, alerts, thermal data, sensor health, and sparkline history.",
        null,
        '{ "mode": "DEMO", "device": "T-001", "reading": { "transformer_current": 62.1, "consumer_current_total": 57.3, "voltage": 229.4, ... }, "kpi": { "current": 62.1, "consumer": 57.3, "load_pct": 69.0, "balance": 4.8, ... }, "ai": { "status": "SUSPICIOUS", "anomaly": true, "score": -0.18, "confidence": 0.52, "reasons": ["current_balance_rolling_mean_12", ...] }, "health": { "state": "WARNING", "label": "Suspicious", "detail": "..." }, "alerts": [...], "spark": { "current": [...], "voltage": [...], ... } }'
      ) +
      apiDoc("GET /api/history?range=6h", "Returns historical data points for charting. Supported ranges: 1h, 6h (5s resolution from in-memory buffer), 24h, 7d, 30d (5min resolution from downsampled buffer).",
        "range \u2014 query parameter: 1h | 6h | 24h | 7d | 30d",
        '{ "range": "6h", "points": [ { "ts": "2026-08-20T10:00:00", "it": 62.1, "ic": 57.3, "v": 229.4, "bal": 4.8, "pf": 0.95, "f": 50.01, "tw": 55.2, "ta": 30.1, "oil": 82.3, "score": -0.02, "status": "NORMAL", "lp": 69.0 }, ... ] }'
      ) +
      apiDoc("POST /api/scenario", "Injects a fault scenario into the digital twin. The entire dashboard reacts in real time.",
        'Body (JSON): { "scenario": "power_theft" }\n\nValid scenarios: normal, power_theft, overload, overheating, oil_leak, cooling_failure, voltage_fault, low_power_factor, sensor_failure',
        '{ "ok": true, "scenario": "power_theft" }'
      ) +
      apiDoc("POST /api/predict", "Accepts manual sensor values and returns an AI prediction. Builds a single-point feature vector and scores it against the deployed model.",
        'Body (JSON): { "transformer_current": 85, "consumer_current_total": 55, "voltage": 210, "winding_temperature": 90, "power_factor": 0.75, "frequency": 49.5, "ambient_temperature": 35, "oil_level_percent": 40 }',
        '{ "input": { ... }, "ai": { "status": "SUSPICIOUS", "anomaly": true, "score": -0.25, "confidence": 0.714, "reasons": [...] }, "diagnosis": [ { "code": "OVERLOAD", "label": "Overload", "confidence": 0.63, "rationale": "..." } ], "explain": [ { "feature": "transformer_current_day_average", "deviation": 0.77, "direction": "elevated" }, ... ] }'
      ) +
      apiDoc("POST /api/reset", "Resets the telemetry engine and predictor to a clean state. Clears all alerts and history.",
        null,
        '{ "ok": true }'
      ) +
      apiDoc("GET /api/alerts  |  POST /api/alerts", "GET returns the current alert list. POST acknowledges alerts.\n\nPOST body: { \"id\": \"alert-123\" } to acknowledge one, or {} to acknowledge all.",
        "GET: none\nPOST body (JSON): { \"id\": \"alert-123\" } or { }",
        '{ "alerts": [ { "id": "...", "severity": "warning", "msg": "...", "time": "...", "kind": "theft" }, ... ] }'
      ) +
      apiDoc("GET /api/model-info", "Returns model metadata: name, version, hyperparameters, feature list, and evaluation metrics.",
        null,
        '{ "model": "IsolationForest", "version": "v1.0.0", "contamination": 0.05, "hyperparameters": { "n_estimators": 200, ... }, "metrics": { "precision": 0.97, "recall": 0.96, "f1": 0.965, "roc_auc": 0.993 }, "features": ["transformer_current", "consumer_current_total", ...] }'
      ) +
      apiDoc("GET /api/health", "Liveness probe. Returns model name, version, and feature count.",
        null,
        '{ "status": "ok", "model": "IsolationForest", "version": "v1.0.0", "features": 49 }'
      ) +
      "</div>" +

      /* ---- SENSOR MODELS ---- */
      '<div class="card" style="margin-bottom:16px"><div class="card-hd"><div><div class="t">Sensor Models</div><div class="s">Datasheet-compliant corruption pipeline applied to each simulated reading</div></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Sensor</th><th>Model</th><th>Unit</th><th>Accuracy</th><th>Noise</th><th>Resolution</th><th>Range</th></tr></thead><tbody>' +
      [
        ["Voltage", "ZMPT101B", "V", "1.0%", "0.8", "0.1", "0 \u2013 250"],
        ["Current", "SCT013", "A", "1.5%", "0.25", "0.05", "0 \u2013 100"],
        ["Temperature", "DS18B20", "\u00b0C", "0.5%", "0.06", "0.0625", "0 \u2013 125"],
        ["Oil Level", "HC-SR04", "%", "1.0%", "0.4", "0.3", "2 \u2013 400 cm"],
        ["Oil %", "OIL_LEVEL", "%", "0.1%", "0.02", "0.1", "0 \u2013 100"],
      ].map(function(r) {
        return "<tr><td class=\"num\">" + r[0] + "</td><td>" + r[1] + "</td><td>" + r[2] + "</td><td class=\"num\">" + r[3] + "</td><td class=\"num\">" + r[4] + "</td><td class=\"num\">" + r[5] + "</td><td class=\"num\">" + r[6] + "</td></tr>";
      }).join("") +
      "</tbody></table></div>" +
      '<div style="margin-top:12px;color:var(--text-2);font-size:13px;line-height:1.7">Pipeline: true value \u2192 accuracy error (Gaussian) \u2192 noise (Gaussian) \u2192 extra offset \u2192 quantisation (round to resolution) \u2192 clipping to physical range.</div>' +
      "</div>" +

      /* ---- FAULT RULES ---- */
      '<div class="card"><div class="card-hd"><div><div class="t">Fault Rules</div><div class="s">Diagnostic signatures used by the rule engine</div></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Fault Code</th><th>Label</th><th>Key Features</th><th>Direction</th></tr></thead><tbody>' +
      [
        ["POWER_THEFT", "Power theft (meter bypass)", "current_balance, delta_current_balance", "elevated balance"],
        ["OVERLOAD", "Overload", "transformer_current, load_percent", "elevated"],
        ["OVERHEATING", "Overheating", "winding_temperature, thermal_rise", "elevated"],
        ["OIL_LEAK", "Oil leak", "oil_level_percent", "below band"],
        ["COOLING_FAIL", "Cooling failure", "winding_temperature, cooling_efficiency", "elevated temp"],
        ["VOLTAGE_FAULT", "Voltage fault", "voltage", "outside 200\u2013250 V band"],
        ["LOW_PF", "Low power factor", "power_factor", "below 0.85"],
        ["SENSOR_FAIL", "Sensor failure", "any channel outside physical clip", "out of range"],
      ].map(function(r) {
        return "<tr><td class=\"num\">" + r[0] + "</td><td>" + r[1] + "</td><td style=\"font-size:12px\">" + r[2] + "</td><td style=\"color:var(--text-3);font-size:12px\">" + r[3] + "</td></tr>";
      }).join("") +
      "</tbody></table></div></div>";
  }

  function archCard(title, desc, tags) {
    return '<div class="card" style="background:var(--card-2)"><div class="card-hd"><div class="t">' + title + '</div></div>' +
      '<div style="color:var(--text-2);font-size:13px;line-height:1.6;margin-bottom:10px">' + desc + '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:5px">' + tags.map(function(t) {
        return '<span class="h-dx-chip">' + esc(t) + '</span>';
      }).join("") + '</div></div>';
  }

  function apiDoc(endpoint, desc, params, example) {
    const paramHtml = params
      ? '<div style="margin-top:8px"><div style="font-size:11px;font-weight:700;color:var(--text-3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:4px">Parameters</div>' +
        '<pre style="margin:0;padding:8px 10px;background:var(--bg-deep);border:1px solid var(--border);border-radius:8px;font-size:12px;font-family:var(--mono);color:var(--text-2);white-space:pre-wrap;line-height:1.5">' + esc(params) + '</pre></div>'
      : "";
    return '<div style="margin-bottom:18px;padding-bottom:18px;border-bottom:1px dashed var(--border)">' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">' +
      '<code style="font-family:var(--mono);font-size:13.5px;font-weight:700;color:var(--primary-soft);background:var(--primary-bg);border:1px solid var(--blue-border);padding:4px 10px;border-radius:7px">' + esc(endpoint) + '</code>' +
      '</div>' +
      '<div style="color:var(--text-2);font-size:13px;line-height:1.6;white-space:pre-wrap">' + esc(desc) + '</div>' +
      paramHtml +
      (example ? '<div style="margin-top:8px"><div style="font-size:11px;font-weight:700;color:var(--text-3);text-transform:uppercase;letter-spacing:.08em;margin-bottom:4px">Response example</div>' +
        '<pre style="margin:0;padding:8px 10px;background:var(--bg-deep);border:1px solid var(--border);border-radius:8px;font-size:11.5px;font-family:var(--mono);color:var(--text-2);white-space:pre-wrap;line-height:1.5;max-height:200px;overflow-y:auto">' + esc(example) + '</pre></div>' : "") +
      '</div>';
  }

  function renderSystem() {
    const wrap = byId("page-system");
    const m = S.modelInfo || {};
    const st = S.state;
    wrap.innerHTML =
      '<div class="page-head"><h1>System</h1><p>Model information, demo controls and API endpoints for this deployment.</p></div>' +
      '<div class="grid cols-2" style="align-items:start">' +
      '<div class="card"><div class="card-hd"><div><div class="t">Deployed Model</div><div class="s">' + (m.model || "IsolationForest") + " · " + (m.version || "—") + "</div></div></div>" + modelRowsHTML() +
      (m.metrics ? '<div class="balance-stat" style="margin-top:12px">' +
        [["Precision", m.metrics.precision], ["Recall", m.metrics.recall], ["F1", m.metrics.f1], ["ROC-AUC", m.metrics.roc_auc]].map((x) =>
          '<div class="bs"><div class="bk">' + x[0] + '</div><div class="bv">' + fmt(x[1], 3) + "</div></div>").join("") + "</div>" : "") +
      "</div>" +
      '<div class="card"><div class="card-hd"><div><div class="t">Manual Sensor Input &amp; Predict</div><div class="s">Enter sensor readings to predict the issue with AI</div></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 12px">' +
      siField("Transformer Current (A)", "tc", "60", "transformer_current") +
      siField("Consumer Current (A)", "cc", "55", "consumer_current_total") +
      siField("Voltage (V)", "volt", "230", "voltage") +
      siField("Winding Temperature (°C)", "wt", "55", "winding_temperature") +
      siField("Power Factor", "pf", "0.95", "power_factor") +
      siField("Frequency (Hz)", "frq", "50", "frequency") +
      siField("Ambient Temperature (°C)", "at", "30", "ambient_temperature") +
      siField("Oil Level (%)", "oil", "80", "oil_level_percent") +
      '</div>' +
      '<div style="display:flex;gap:10px;align-items:center;margin-top:14px">' +
      '<button class="btn primary" id="sysPredictBtn">' + IC.brain + "Predict</button>" +
      '<button class="btn" id="sysPredReset">Reset</button>' +
      '<span id="sysPredStatus" style="font-size:12px;color:var(--text-3)"></span></div>' +
      '<div id="sysPredResult" style="margin-top:14px"></div></div>' +
      '<div class="card"><div class="card-hd"><div><div class="t">Demo Scenario</div><div class="s">Inject a fault into the digital twin — the whole dashboard reacts</div></div></div>' +
      '<div class="field" style="margin-bottom:12px"><label for="sysScen">Scenario</label><select id="sysScen">' +
      scenarioOptions(st.scenario) + "</select></div>" +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">' +
      '<div class="scen-progress" style="width:100%"><i style="width:' + Math.round(st.scenario_progress * 100) + '%"></i></div>' +
      '<span class="mono" style="font-size:12px;color:var(--text-3)">' + Math.round(st.scenario_progress * 100) + "%</span></div>" +
      '<button class="btn primary" id="sysScenGo">' + IC.play + "Apply scenario</button> " +
      '<button class="btn" id="sysReset">' + IC.refresh + "Reset system</button></div>" +
      "</div>" +
      '<div class="card" style="margin-top:16px"><div class="card-hd"><div><div class="t">API Endpoints</div><div class="s">Flask backend · port 5000</div></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Endpoint</th><th>Method</th><th>Purpose</th></tr></thead><tbody>' +
      [["/api/state", "GET", "Latest telemetry + AI verdict + alerts"], ["/api/history?range=…", "GET", "Historical series (1h/6h/24h/7d/30d)"],
        ["/api/scenario", "POST", "Set demo fault scenario"], ["/api/reset", "POST", "Reset engine and predictor"],
        ["/api/alerts", "GET/POST", "List / acknowledge alerts"], ["/api/model-info", "GET", "Model metadata & metrics"],
        ["/api/health", "GET", "Liveness probe"]].map((r) =>
        "<tr><td class=\"num\">" + r[0] + "</td><td>" + r[1] + "</td><td>" + r[2] + "</td></tr>").join("") +
      "</tbody></table></div></div>" +
      '<div class="card" style="margin-top:16px"><div class="card-hd"><div><div class="t">About</div><div class="s">' + (m.project || "") + "</div></div></div>" +
      '<div style="color:var(--text-2);font-size:13px;line-height:1.7">' +
      "Isolation Forest trained on 200,000 physics-based samples (60 simulated days, 5 s cadence, 10 consumers). " +
      "The web backend re-constructs the same 49 features from each live reading, scales them with the fitted StandardScaler and scores with the deployed model. " +
      "Sustained anomalies (12 consecutive) escalate to ALARM; a rule layer then maps the dominant features to probable causes — power theft, overload, overheating, oil leak, voltage fault, low power factor or sensor failure." +
      "</div></div>";
    bindSystem();
  }

  function scenarioOptions(active) {
    return Object.keys(SCENARIOS).map((n) =>
      '<option value="' + n + '"' + (active === n ? " selected" : "") + ">" + SCENARIOS[n].label + "</option>").join("");
  }
  const SCENARIOS = {
    normal: "Normal Operation",
    power_theft: "Power Theft",
    overload: "Overload",
    overheating: "Overheating",
    oil_leak: "Oil Leak",
    cooling_failure: "Cooling Failure",
    voltage_fault: "Voltage Fault",
    low_power_factor: "Low Power Factor",
    sensor_failure: "Sensor Failure",
  };

  function bindSystem() {
    const go = byId("sysScenGo"), sel = byId("sysScen");
    go.addEventListener("click", async () => {
      await API.scenario(sel.value);
      toast("Scenario applied: " + SCENARIOS[sel.value]);
    });
    byId("sysReset").addEventListener("click", async () => {
      await API.reset();
      S.history = null;
      toast("System reset — clean start");
    });

    const predBtn = byId("sysPredictBtn");
    const predReset = byId("sysPredReset");
    if (predBtn) predBtn.addEventListener("click", predictManual);
    if (predReset) predReset.addEventListener("click", () => {
      ["tc","cc","volt","wt","pf","frq","at","oil"].forEach((id) => {
        const el = byId("si_" + id); if (el) el.value = el.placeholder;
      });
      const r = byId("sysPredResult"); if (r) r.innerHTML = "";
      const s = byId("sysPredStatus"); if (s) s.textContent = "";
    });
  }

  function siField(label, id, placeholder, _field) {
    return '<div class="field" style="margin:0"><label for="si_' + id + '" style="font-size:11px">' + label + '</label>' +
      '<input id="si_' + id + '" type="number" step="any" placeholder="' + placeholder + '" value="' + placeholder + '" ' +
      'style="width:100%;padding:6px 8px;background:var(--bg-card);color:var(--text-1);border:1px solid var(--border);border-radius:6px;font-size:13px"></div>';
  }

  async function predictManual() {
    const v = (id, fb) => { const el = byId(id); return el ? parseFloat(el.value) || fb : fb; };
    const status = byId("sysPredStatus");
    const result = byId("sysPredResult");
    if (status) status.textContent = "Predicting...";
    try {
      const res = await API.post("/api/predict", {
        transformer_current: v("si_tc", 60),
        consumer_current_total: v("si_cc", 55),
        voltage: v("si_volt", 230),
        winding_temperature: v("si_wt", 55),
        power_factor: v("si_pf", 0.95),
        frequency: v("si_frq", 50),
        ambient_temperature: v("si_at", 30),
        oil_level_percent: v("si_oil", 80),
      });
      if (status) status.textContent = "";
      const ai = res.ai;
      const stColor = ai.status === "ALARM" ? "#ef4444" : ai.status === "SUSPICIOUS" ? "#f59e0b" : "#22c55e";
      const stBg = ai.status === "ALARM" ? "rgba(239,68,68,.12)" : ai.status === "SUSPICIOUS" ? "rgba(245,158,11,.12)" : "rgba(34,197,94,.12)";
      let html = '<div class="card" style="border:1px solid ' + stColor + '40;background:' + stBg + '">' +
        '<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">' +
        '<span class="badge" style="background:' + stColor + '22;color:' + stColor + ';border:1px solid ' + stColor + '44;padding:6px 14px;font-size:13px;font-weight:700">' +
        IC.brain + " " + esc(ai.status) + '</span>' +
        '<span style="color:var(--text-2);font-size:13px">Score: <b style="color:' + stColor + '">' + fmt(ai.score, 4) + '</b></span>' +
        (ai.anomaly ? '<span style="color:var(--text-3);font-size:12px">Confidence: ' + fmt(ai.confidence * 100, 0) + '%</span>' : '') +
        '</div>';
      if (res.diagnosis && res.diagnosis.length) {
        html += '<div style="margin-bottom:8px"><b style="font-size:12px;color:var(--text-3)">DIAGNOSIS</b></div>';
        res.diagnosis.forEach((d) => {
          const dc = d.code === "POWER_THEFT" ? "#ef4444" : d.code === "OVERLOAD" ? "#f59e0b" : "#22d3ee";
          html += '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--border)">' +
            '<span style="background:' + dc + '22;color:' + dc + ';border:1px solid ' + dc + '44;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700">' +
            esc(d.label) + '</span>' +
            '<span style="color:var(--text-2);font-size:12px">Confidence: ' + fmt(d.confidence * 100, 0) + '%</span>' +
            '<span style="color:var(--text-3);font-size:11px;margin-left:auto">' + esc(d.rationale) + '</span></div>';
        });
      } else if (!ai.anomaly) {
        html += '<div style="color:var(--green-strong);font-size:13px">' + IC.check + ' All readings within normal range — no fault detected.</div>';
      }
      if (res.explain && res.explain.length) {
        html += '<div style="margin-top:10px"><b style="font-size:12px;color:var(--text-3)">FEATURE DEVIATIONS</b></div>';
        res.explain.slice(0, 5).forEach((e) => {
          const ec = e.deviation > 3 ? "#ef4444" : e.deviation > 2 ? "#f59e0b" : "#22d3ee";
          html += '<div style="display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px">' +
            '<span style="color:var(--text-2);min-width:180px">' + esc(e.feature) + '</span>' +
            '<span style="color:' + ec + ';font-weight:600">' + fmt(e.deviation, 2) + 'σ</span>' +
            '<span style="color:var(--text-3)">' + esc(e.direction) + '</span></div>';
        });
      }
      html += '</div>';
      if (result) result.innerHTML = html;
    } catch (e) {
      if (status) status.textContent = "";
      if (result) result.innerHTML = '<div style="color:#ef4444;font-size:13px">Prediction failed: ' + esc(String(e)) + '</div>';
    }
  }

  /* ------------------------------------------------------------------ */
  /* 14. Chart initialisation (persistent SVG nodes)                     */
  /* ------------------------------------------------------------------ */
  let trendChart = null, liveChart = null, tfChart = null, aiChart = null, theftChart = null, thermalChart = null;

  function initTrendChart() {
    const el = byId("trendChart");
    if (!el) return;
    trendChart = new TrendChart(el, [
      { key: "it", name: "Transformer", color: "#3b82f6", unit: "A" },
      { key: "ic", name: "Consumer", color: "#22d3ee", unit: "A" },
      { key: "v", name: "Voltage", color: "#f59e0b", unit: "V" },
    ]);
    attachRangeSeg("trendSeg", () => { initTrendChart(); });
    pushHistoryToCharts();
  }
  function initLiveChart() {
    const el = byId("liveChart");
    if (!el) return;
    liveChart = new TrendChart(el, [
      { key: "it", name: "Transformer", color: "#3b82f6", unit: "A" },
      { key: "ic", name: "Consumer", color: "#22d3ee", unit: "A" },
      { key: "v", name: "Voltage", color: "#f59e0b", unit: "V" },
    ]);
    pushHistoryToCharts();
  }
  function initTFChart() {
    const el = byId("tfChart");
    if (!el) return;
    tfChart = new TrendChart(el, [
      { key: "tw", name: "Winding", color: "#ef4444", unit: "°C" },
      { key: "ta", name: "Ambient", color: "#8aa2c0", unit: "°C" },
      { key: "oil", name: "Oil", color: "#f59e0b", unit: "%" },
    ]);
    pushHistoryToCharts();
  }
  function initAIChart() {
    const el = byId("aiChart");
    if (!el) return;
    const ai = S.state.ai || {};
    const thr = (typeof ai.decision_threshold === "number") ? ai.decision_threshold : 0;
    aiChart = new TrendChart(el, [
      { key: "score", name: "Score", color: "#22c55e", unit: "" },
    ], {
      hlines: [{ value: thr, color: "#ef4444", label: "decision " + fmt(thr, 3) }],
      markers: true,
    });
    pushHistoryToCharts();
  }
  function initTheftChart() {
    const el = byId("theftChart");
    if (!el) return;
    theftChart = new TrendChart(el, [
      { key: "bal", name: "Balance", color: "#f59e0b", unit: "A" },
    ]);
    pushHistoryToCharts();
  }
  function initThermalChart() {
    const el = byId("thermalChart");
    if (!el || !S.history || !S.history.points.length) return;
    const pts = S.history.points.slice(-180);
    thermalChart = pts.length ? pts : null;
    drawMiniChart("thermalChart", [
      { key: "tw", name: "Winding", color: "#ef4444", unit: "°C" },
      { key: "ta", name: "Ambient", color: "#8aa2c0", unit: "°C" },
    ], thermalChart);
  }
  function pushHistoryToCharts() {
    if (!S.history || !S.history.points.length) return;
    const pts = S.history.points;
    if (trendChart && byId("page-overview").classList.contains("active")) trendChart.setData(pts);
    if (liveChart && byId("page-live").classList.contains("active")) liveChart.setData(pts);
    if (tfChart && byId("page-transformer").classList.contains("active")) tfChart.setData(pts);
    if (aiChart && byId("page-ai").classList.contains("active")) aiChart.setData(pts);
    if (theftChart && byId("page-theft").classList.contains("active")) theftChart.setData(pts);
    if (byId("page-overview").classList.contains("active")) initThermalChart();
  }

  function attachRangeSeg(segId, onChange) {
    const seg = byId(segId);
    if (!seg || seg.dataset.bound) return;
    seg.dataset.bound = "1";
    $$("button", seg).forEach((b) => b.addEventListener("click", async () => {
      $$("button", seg).forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      S.histRange = b.dataset.range;
      await loadHistory(S.histRange);
      onChange();
    }));
  }
  function bindSeg(segId, chartId) {
    attachRangeSeg(segId, () => {
      pushHistoryToCharts();
    });
  }

  /* ------------------------------------------------------------------ */
  /* 15. Sparklines                                                      */
  /* ------------------------------------------------------------------ */
  function renderSparklines() {
    const cols = {
      voltage: "#3b82f6", current: "#22d3ee", consumer: "#38bdf8",
      temp: "#ef4444", oil: "#f59e0b", pf: "#a78bfa", balance: "#f59e0b",
    };
    Object.keys(cols).forEach((key) => {
      const v = spark(key);
      if (v && v.length) renderSpark("spark-" + key, v, cols[key], { h: 30 });
    });
  }

  /* ------------------------------------------------------------------ */
  /* 16. Alert ack + misc binds                                          */
  /* ------------------------------------------------------------------ */
  function bindAckButtons() {
    const allBtn = byId("ackAllBtn");
    if (allBtn) allBtn.addEventListener("click", async () => {
      try { await API.ackAll(); (S.state.alerts || []).forEach((a) => S.acked.add(a.id)); toast("All alerts acknowledged"); refreshPage(); } catch (e) { toast("Acknowledge failed", true); }
    });
    $$("[data-ack]").forEach((b) => b.addEventListener("click", async () => {
      const id = Number(b.dataset.ack);
      try { await API.ack(id); S.acked.add(id); b.outerHTML = '<button class="a-ack" disabled style="opacity:.5">Acked</button>'; var _atl = b.closest(".atl-item") || b.closest(".alert-item"); if (_atl) _atl.classList.add("acked"); updateBell(); } catch (e) { toast("Acknowledge failed", true); }
    }));
  }

  function updateBell() {
    const n = (S.state.alerts || []).filter((a) => !S.acked.has(a.id)).length;
    const badge = $("#bell .badge-count");
    if (badge) { badge.textContent = n; badge.style.display = n ? "grid" : "none"; }
  }
  function updateConn(dot, text) {
    const el = $("#connInd");
    if (!el) return;
    el.className = "conn-ind " + (S.conn === "online" ? "online" : "offline");
    el.innerHTML = '<span class="c-dot"></span>' + (S.conn === "online" ? "CONNECTED" : "OFFLINE");
  }  /* ------------------------------------------------------------------ */
  /* 17. Topbar + scenario + header                                      */
  /* ------------------------------------------------------------------ */
  function refreshHeader() {
    const st = S.state;
    if (!st) return;
    byId("lastUpdated").textContent = S.lastUpdated ? fmtClock(S.lastUpdated) : "—";
    updateBell();
    updateConn();
    const sel = byId("headerScen");
    if (sel) sel.value = st.scenario;
    const bar = byId("headerScenBar");
    if (bar) bar.style.width = Math.round(st.scenario_progress * 100) + "%";
    const liveDot = $(".dot-live");
    if (liveDot) liveDot.classList.add("pulse");
  }

  /* ------------------------------------------------------------------ */
  /* 18. Router                                                          */
  /* ------------------------------------------------------------------ */
  const PAGE_RENDER = {
    overview: renderOverview,
    live: renderLive,
    transformer: renderTransformer,
    ai: renderAI,
    theft: renderTheft,
    faults: renderFaults,
    sensors: renderSensors,
    analytics: renderAnalytics,
    twin: renderTwin,
    docs: renderDocs,
    system: renderSystem,
  };
  const PAGE_META = {
    overview: ["Overview", "Overview"],
    live: ["Live Monitoring", "Live Monitoring"],
    transformer: ["Transformer", "Transformer"],
    ai: ["AI Detection", "AI Detection"],
    theft: ["Power Theft", "Power Theft"],
    faults: ["Faults & Alerts", "Faults & Alerts"],
    sensors: ["Sensors", "Sensors"],
    analytics: ["Analytics", "Analytics"],
    twin: ["Digital Twin", "Digital Twin"],
    docs: ["Documents", "Documents"],
    system: ["System", "System"],
  };

  function go(page, fromMobile) {
    if (!PAGE_RENDER[page]) page = "overview";
    S.page = page;
    $$(".page").forEach((p) => p.classList.remove("active"));
    byId("page-" + page).classList.add("active");
    $$(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.page === page));
    if (fromMobile) { $$(".mn-btn").forEach((b) => b.classList.toggle("active", b.dataset.mpage === page)); hideMoreSheet(); }
    $("#crumbPage").textContent = PAGE_META[page][0];
    render();
  }

  function render() {
    const page = S.page;
    if (!S.state) {
      if (byId("page-" + page).innerHTML === "") {
        const conn = S.conn;
        const connecting = conn === "connecting" || conn === "offline";
        byId("page-" + page).innerHTML = '<div class="card"><div class="state-panel">' + IC.wifi +
          '<div class="sp-t">' + (connecting ? "Connecting to transformer..." : "Waiting for telemetry...") + "</div>" +
          '<div class="sp-d">' + (connecting
            ? "Establishing a link to the GRIDWATCH backend at http://localhost:5000..."
            : "The system is connected but no recent sensor data has been received.") + "</div></div></div>";
      }
      return;
    }
    try {
      PAGE_RENDER[page]();
    } catch (e) {
      console.error(e);
      byId("page-" + page).innerHTML = '<div class="card"><div class="state-panel">' + IC.alarm +
        '<div class="sp-t">Unable to render ' + PAGE_META[page][0] + '</div><div class="sp-d">' + esc(e.message) + '</div>' +
        '<button class="btn primary" onclick="location.reload()">Retry</button></div></div>';
    }
  }

  /* ------------------------------------------------------------------ */
  /* 19. Live tick                                                       */
  /* ------------------------------------------------------------------ */
  let ticking = false;
  let lastOkAt = null;              // last successful telemetry timestamp
  const POLL_MS = 5000;
  const OFFLINE_TIMEOUT_MS = 12000; // no telemetry for >2 poll cycles => offline

  async function tick() {
    if (ticking) return;
    ticking = true;
    try {
      const st = await API.state();
      S.state = st;
      S.conn = "online";
      lastOkAt = Date.now();
      S.lastUpdated = new Date();
      S.error = false;
      $("#offlineBanner").classList.remove("show");
      refreshHeader();
      if (S.page !== "analytics") render();
      updateChartsLive();
    } catch (e) {
      console.error("API ERROR:", e);
      const stale = lastOkAt !== null && (Date.now() - lastOkAt) > OFFLINE_TIMEOUT_MS;
      if (!S.state || stale) {
        S.conn = "offline";
        S.error = true;
        $("#offlineBanner").classList.add("show");
      } else {
        S.conn = "stale";
        $("#offlineBanner").classList.add("show");
      }
      updateConn();
    } finally {
      ticking = false;
    }
  }

  function updateChartsLive() {
    if (!S.history || !S.history.points.length) return;
    if (S.page === "overview" || S.page === "live" || S.page === "transformer" || S.page === "ai" || S.page === "theft") {
      pushHistoryToCharts();
    }
    renderSparklines();
  }

  /* periodic history refresh for chart pages */
  let histTimer = null;
  async function refreshHistory() {
    const need = S.page === "overview" || S.page === "live" || S.page === "transformer" || S.page === "ai" || S.page === "theft";
    if (!need) return;
    await loadHistory(S.histRange);
    pushHistoryToCharts();
  }

  /* ------------------------------------------------------------------ */
  /* 20. Toast + misc                                                    */
  /* ------------------------------------------------------------------ */
  function toast(msg, isErr) {
    const t = byId("toast");
    t.textContent = msg;
    t.className = "show " + (isErr ? "err" : "ok");
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function initEvents() {
    byId("sidebarToggle").addEventListener("click", () => document.body.classList.toggle("collapsed"));
    $$(".nav-item").forEach((n) => n.addEventListener("click", () => go(n.dataset.page)));
    byId("bell").addEventListener("click", () => go("faults"));
    byId("headerScen").addEventListener("change", async (e) => {
      try {
        await API.scenario(e.target.value);
        toast("Scenario applied: " + SCENARIOS[e.target.value]);
      } catch (err) { toast("Failed to set scenario", true); }
    });
    /* mobile nav */
    $$(".mn-btn").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.mpage === "more") { showMoreSheet(); return; }
      go(b.dataset.mpage, true);
    }));
    $("#moreMask").addEventListener("click", hideMoreSheet);
    $$("#moreList button").forEach((b) => b.addEventListener("click", () => go(b.dataset.page, true)));
  }

  function showMoreSheet() { $("#mobileMoreSheet").classList.add("show"); }
  function hideMoreSheet() { $("#mobileMoreSheet").classList.remove("show"); }

  /* ------------------------------------------------------------------ */
  /* 21. Boot                                                            */
  /* ------------------------------------------------------------------ */
  async function boot() {
    initEvents();
    refreshHistory();
    try {
      S.modelInfo = await API.modelInfo();
      var _mn = byId("modelName");
      if (_mn) _mn.textContent = (S.modelInfo && S.modelInfo.version) || "";
    } catch (e) { /* model info optional */ }
    if (!S.history) await loadHistory("6h");
    go("overview");
    tick();
    setInterval(tick, POLL_MS);
    setInterval(refreshHistory, 30000);
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
