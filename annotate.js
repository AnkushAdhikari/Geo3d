/*!
 * Atlas Ink: a sleek, drop-in "notes mode" for any web page & 3D model viewer.
 *
 *   <script src="annotate.js" defer></script>
 *
 * Adds a compact 3D floating button. When opened on a page with a 3D model
 * (canvas, <model-viewer>, or 3D iframe), it automatically enters 3D Model
 * Focus mode—hiding surrounding page panels so only the 3D model remains on a
 * clean background.
 *
 * Tools: Interact, Tapered Smooth Pen, Textured Pencil, Arrow, Color Laser,
 * Spotlight, 1-click Stroke Eraser, 1-click Clear (undoable), and Shrink mode.
 * Zero dependencies, Shadow DOM isolated, works on mouse, touch, and stylus.
 *
 * Shortcuts (while notes mode is open):
 *   Alt+N open/expand/close   0 or V Interact   1 Pen   2 Pencil   3 Arrow
 *   4 Laser                   5 Spot            6 or E 1-click Eraser
 *   [ ] size                  Ctrl/Cmd+Z undo   Ctrl+Shift+Z or Ctrl+Y redo   Esc close
 */
(function () {
  'use strict';
  if (window.__atlasInk) return;
  window.__atlasInk = true;

  /* ───────────── safe storage ───────────── */
  const NS = 'atlas-ink:';
  const store = {
    get(k) { try { return localStorage.getItem(NS + k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(NS + k, v); return true; } catch (_) { return false; } }
  };
  const readJSON = (k, d) => { try { const v = store.get(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } };
  const PAGE = 'page:' + location.pathname + location.search;

  /* ───────────── configuration ───────────── */
  const VALID_TOOLS = { interact: 1, pen: 1, pencil: 1, arrow: 1, laser: 1, spot: 1, eraser: 1 };
  const COLORS = ['#1c2420', '#e5484d', '#f76b15', '#f5c518', '#3da653', '#12a594', '#2d7ff9', '#8e4ec6', '#ff4da6', '#ffffff'];
  const BG = {
    none:  { name: 'Page',  css: 'transparent' },
    dim:   { name: 'Dim',   css: 'rgba(14,22,18,.64)' },
    white: { name: 'White', css: '#ffffff' },
    board: { name: 'Board', css: '#17261f' }
  };
  const BG_ORDER = ['none', 'dim', 'white', 'board'];
  const MAX_HISTORY = 60;

  /* ───────────── compact bold 3D SVG icons (per-instance unique IDs) ───────────── */
  const ICON = {
    interact: `<defs>
      <linearGradient id="ai-cur" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#dce4ee"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient>
      <filter id="ai-sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.4" stdDeviation="1" flood-color="#0f172a" flood-opacity=".3"/></filter>
    </defs>
    <path filter="url(#ai-sh)" d="M5.2 2.8L19.5 11.4c.7.4.5 1.6-.3 1.8l-5.3 1.3-2.6 5.4c-.4.7-1.6.6-1.8-.2L4 4c-.2-.9.5-1.6 1.2-1.2z" fill="url(#ai-cur)" stroke="#334155" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M6.4 5.2l3.1 9.6 1.7-3.4 3.5-.9z" fill="#fff" opacity=".65"/>`,

    pen: `<defs>
      <linearGradient id="ai-pb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b82f6"/><stop offset="52%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>
      <linearGradient id="ai-pn" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient>
      <linearGradient id="ai-pc" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#93c5fd"/><stop offset="100%" stop-color="#1d4ed8"/></linearGradient>
      <filter id="ai-sh2" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.5" stdDeviation="1" flood-color="#1e3a8a" flood-opacity=".38"/></filter>
    </defs>
    <g filter="url(#ai-sh2)" stroke="#1e293b" stroke-width="1.15" stroke-linejoin="round">
      <path d="M16.2 2.7a2.9 2.9 0 0 1 4.1 4.1l-1.5 1.5-4.1-4.1 1.5-1.5z" fill="url(#ai-pc)"/>
      <path d="M14.7 4.2l4.1 4.1-9.2 9.2-4.1-4.1 9.2-9.2z" fill="url(#ai-pb)"/>
      <path d="M5.5 13.4l4.1 4.1-6.1 2.7c-.6.3-1.3-.4-1-1l3-5.8z" fill="url(#ai-pn)"/>
      <path d="M3.2 19.6l2.1-.9-1.2-1.2-.9 2.1z" fill="#0f172a" stroke="none"/>
    </g>
    <path d="M14.9 5.9l1.3 1.3-7.9 7.9-1.3-1.3z" fill="#fff" opacity=".42"/>`,

    pencil: `<defs>
      <linearGradient id="ai-yw" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde047"/><stop offset="55%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#b45309"/></linearGradient>
      <linearGradient id="ai-er" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fda4af"/><stop offset="100%" stop-color="#e11d48"/></linearGradient>
      <linearGradient id="ai-wd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef3c7"/><stop offset="100%" stop-color="#d97706"/></linearGradient>
      <filter id="ai-sh3" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.5" stdDeviation="1" flood-color="#78350f" flood-opacity=".32"/></filter>
    </defs>
    <g filter="url(#ai-sh3)" stroke="#451a03" stroke-width=".95" stroke-linejoin="round">
      <path d="M16.5 2.9a2.5 2.5 0 0 1 3.6 3.6l-1.2 1.2-3.6-3.6 1.2-1.2z" fill="url(#ai-er)"/>
      <path d="M14.3 5.1l3.6 3.6-1.2 1.2-3.6-3.6 1.2-1.2z" fill="#e2e8f0"/>
      <path d="M13.1 6.3l3.6 3.6-7.6 7.6-3.6-3.6 7.6-7.6z" fill="url(#ai-yw)"/>
      <path d="M5.5 13.9l3.6 3.6-5.4 2.2c-.5.2-1-.3-.8-.8l2.6-5z" fill="url(#ai-wd)"/>
      <path d="M3.5 19.3l2-.8-1.2-1.2-.8 2z" fill="#1e293b" stroke="none"/>
    </g>
    <path d="M13.9 7.5l1 1-6.7 6.7-1-1z" fill="#fff" opacity=".45"/>`,

    arrow: `<defs>
      <linearGradient id="ai-ar" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#34d399"/><stop offset="55%" stop-color="#10b981"/><stop offset="100%" stop-color="#047857"/></linearGradient>
      <filter id="ai-sha" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.4" stdDeviation="1" flood-color="#064e3b" flood-opacity=".3"/></filter>
    </defs>
    <g filter="url(#ai-sha)">
      <path d="M5 19l11.4-11.4" stroke="url(#ai-ar)" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M9.8 4.8h9.4v9.4l-3.3-3.3-6.1-6.1z" fill="url(#ai-ar)" stroke="#065f46" stroke-width="1" stroke-linejoin="round"/>
      <path d="M6 17.6l9.8-9.8" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".5"/>
    </g>`,

    laser: `<defs>
      <radialGradient id="ai-ls" cx="45%" cy="40%" r="55%"><stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#ff6b6b"/><stop offset="100%" stop-color="#dc2626"/></radialGradient>
      <filter id="ai-shl" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="0" stdDeviation="1.6" flood-color="#ef4444" flood-opacity=".65"/></filter>
    </defs>
    <g filter="url(#ai-shl)">
      <path d="M12 2.5v3.8M12 17.7v3.8M2.5 12h3.8M17.7 12h3.8" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="12" cy="12" r="4.8" fill="url(#ai-ls)" stroke="#b91c1c" stroke-width="1"/>
    </g>`,

    spot: `<defs>
      <radialGradient id="ai-sp" cx="42%" cy="38%" r="58%"><stop offset="0%" stop-color="#fffbeb"/><stop offset="50%" stop-color="#fde047"/><stop offset="100%" stop-color="#f59e0b"/></radialGradient>
      <filter id="ai-shs" x="-25%" y="-25%" width="150%" height="150%"><feDropShadow dx="0" dy="1.3" stdDeviation="1.2" flood-color="#b45309" flood-opacity=".35"/></filter>
    </defs>
    <g filter="url(#ai-shs)">
      <rect x="2.8" y="2.8" width="18.4" height="18.4" rx="5" fill="#1e293b"/>
      <circle cx="12" cy="12" r="5.8" fill="url(#ai-sp)"/>
      <circle cx="10.4" cy="10.2" r="1.7" fill="#ffffff" opacity=".82"/>
    </g>`,

    eraser: `<defs>
      <linearGradient id="ai-ep" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fbcfe8"/><stop offset="55%" stop-color="#f472b6"/><stop offset="100%" stop-color="#be185d"/></linearGradient>
      <linearGradient id="ai-eb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#bae6fd"/><stop offset="100%" stop-color="#0284c7"/></linearGradient>
      <filter id="ai-sh4" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.5" stdDeviation="1" flood-color="#831843" flood-opacity=".3"/></filter>
    </defs>
    <g filter="url(#ai-sh4)" stroke="#4c0519" stroke-width=".9" stroke-linejoin="round">
      <path d="M12.1 4.2a2.1 2.1 0 0 1 3 0l4.7 4.7a2.1 2.1 0 0 1 0 3l-3.9 3.9-7.7-7.7 3.9-3.9z" fill="url(#ai-ep)"/>
      <path d="M8.2 8.1l7.7 7.7-2.9 2.9a2 2 0 0 1-1.4.6H8.2a2 2 0 0 1-1.4-.6l-2.7-2.7a2.1 2.1 0 0 1 0-3l4.1-4.9z" fill="url(#ai-eb)"/>
    </g>
    <path d="M12.7 6l4.5 4.5" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".55"/>
    <path d="M12.5 19.6h7.2" stroke="#64748b" stroke-width="1.8" stroke-linecap="round"/>`,

    focus: `<defs>
      <linearGradient id="ai-fc" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a78bfa"/><stop offset="100%" stop-color="#5b21b6"/></linearGradient>
      <filter id="ai-shf" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.2" stdDeviation="1" flood-color="#4c1d95" flood-opacity=".28"/></filter>
    </defs>
    <g filter="url(#ai-shf)">
      <path d="M8 3.5H5.5a2 2 0 0 0-2 2V8M16 3.5h2.5a2 2 0 0 1 2 2V8M8 20.5H5.5a2 2 0 0 1-2-2V16M16 20.5h2.5a2 2 0 0 0 2-2V16" fill="none" stroke="#6d28d9" stroke-width="2.1" stroke-linecap="round"/>
      <polygon points="12,7 16.4,9.5 16.4,14.5 12,17 7.6,14.5 7.6,9.5" fill="url(#ai-fc)"/>
      <path d="M12 7l4.4 2.5-4.4 2.5-4.4-2.5z" fill="#ddd6fe" opacity=".75"/>
    </g>`,

    undo: `<defs><linearGradient id="ai-u" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#475569"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs>
    <path d="M8.5 7.5L4.5 11.5l4 4" fill="none" stroke="url(#ai-u)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M5.2 11.5h8.3a5 5 0 0 1 0 10H11" fill="none" stroke="url(#ai-u)" stroke-width="2.4" stroke-linecap="round"/>`,

    redo: `<defs><linearGradient id="ai-r" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#475569"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs>
    <path d="M15.5 7.5l4 4-4 4" fill="none" stroke="url(#ai-r)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M18.8 11.5h-8.3a5 5 0 0 0 0 10H13" fill="none" stroke="url(#ai-r)" stroke-width="2.4" stroke-linecap="round"/>`,

    trash: `<defs>
      <linearGradient id="ai-tr" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fb7185"/><stop offset="100%" stop-color="#be123c"/></linearGradient>
      <filter id="ai-sh5" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.3" stdDeviation="1" flood-color="#881337" flood-opacity=".28"/></filter>
    </defs>
    <g filter="url(#ai-sh5)">
      <rect x="4.5" y="6" width="15" height="2.6" rx="1.3" fill="#e11d48"/>
      <path d="M9.5 6V4.6a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V6" fill="none" stroke="#be123c" stroke-width="1.8"/>
      <path d="M6.2 8.6h11.6l-1 10.6a1.6 1.6 0 0 1-1.6 1.5H8.8a1.6 1.6 0 0 1-1.6-1.5l-1-10.6z" fill="url(#ai-tr)"/>
      <path d="M10 11.4v5.8M14 11.4v5.8" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
    </g>`,

    bg: `<defs><linearGradient id="ai-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient></defs>
    <rect x="4" y="4" width="16" height="16" rx="4" fill="url(#ai-bg)" stroke="#475569" stroke-width="1.4"/>
    <path d="M12 4h4a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-4V4z" fill="#334155"/>`,

    eye: `<defs><linearGradient id="ai-ey" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0369a1"/></linearGradient></defs>
    <path d="M2.5 12s3.6-6.2 9.5-6.2S21.5 12 21.5 12s-3.6 6.2-9.5 6.2S2.5 12 2.5 12z" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.6"/>
    <circle cx="12" cy="12" r="3.3" fill="url(#ai-ey)"/>
    <circle cx="13" cy="11" r="1.1" fill="#fff"/>`,

    keep: `<defs><linearGradient id="ai-kp" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4ade80"/><stop offset="100%" stop-color="#15803d"/></linearGradient></defs>
    <path d="M6.5 4.2A1.7 1.7 0 0 1 8.2 2.5h7.6a1.7 1.7 0 0 1 1.7 1.7v16.5l-5.5-3.8-5.5 3.8V4.2z" fill="url(#ai-kp)" stroke="#166534" stroke-width="1.2"/>
    <path d="M8.5 5v8" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".5"/>`,

    save: `<defs><linearGradient id="ai-sv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#34d399"/><stop offset="100%" stop-color="#059669"/></linearGradient></defs>
    <path d="M12 4v10.5m0 0l-3.8-3.8M12 14.5l3.8-3.8" fill="none" stroke="url(#ai-sv)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="4.5" y="17.5" width="15" height="2.8" rx="1.4" fill="#0f766e"/>`,

    minus: `<path d="M5.5 12h13" fill="none" stroke="#334155" stroke-width="2.5" stroke-linecap="round"/>`,
    close: `<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="#334155" stroke-width="2.4" stroke-linecap="round"/>`,
    chevron: `<path d="M6.5 9.5l5.5 5.5 5.5-5.5" fill="none" stroke="#334155" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,

    grip: `<circle cx="9.5" cy="7" r="1.3" fill="#94a3b8"/><circle cx="14.5" cy="7" r="1.3" fill="#94a3b8"/>
    <circle cx="9.5" cy="12" r="1.3" fill="#94a3b8"/><circle cx="14.5" cy="12" r="1.3" fill="#94a3b8"/>
    <circle cx="9.5" cy="17" r="1.3" fill="#94a3b8"/><circle cx="14.5" cy="17" r="1.3" fill="#94a3b8"/>`
  };

  /* Give every rendered SVG instance unique gradient/filter IDs so hiding one never breaks another */
  let svgUid = 0;
  function svg(n) {
    const p = 'u' + (++svgUid) + '-';
    const body = (ICON[n] || '')
      .replace(/id="ai-/g, 'id="' + p)
      .replace(/url\(#ai-/g, 'url(#' + p);
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>';
  }

  const TOOLS = [
    { id: 'interact', name: 'Interact', tip: 'Use the 3D model / page normally (rotate, zoom, scroll) · V or 0' },
    { id: 'pen',      name: 'Pen',      tip: 'Tapered smooth pen · 1' },
    { id: 'pencil',   name: 'Pencil',   tip: 'Textured pencil · 2' },
    { id: 'arrow',    name: 'Arrow',    tip: 'Arrow (hold Shift to snap) · 3' },
    { id: 'laser',    name: 'Laser',    tip: 'Color laser pointer (uses active ink color) · 4' },
    { id: 'spot',     name: 'Spot',     tip: 'Spotlight beam (use [ ] or slider to resize) · 5' },
    { id: 'eraser',   name: 'Eraser',   tip: '1-click stroke eraser (tap or swipe to delete) · 6 or E' }
  ];

  /* ───────────── state ───────────── */
  const saved = readJSON(PAGE, null);
  const S = {
    open: false,
    mini: false,
    focusPref: readJSON('focus', true),
    prevBg: 'none',
    tool: 'pen',
    color: readJSON('color', '#2d7ff9'),
    size: readJSON('size', 4),
    bg: 'none',
    hidden: false,
    more: readJSON('more', true),
    keepPref: saved && typeof saved.k === 'boolean' ? saved.k : null,
    strokes: [],
    undoStack: [],
    redoStack: []
  };
  if (!COLORS.includes(S.color) && !/^#[0-9a-f]{6}$/i.test(S.color)) S.color = '#2d7ff9';
  if (!(S.size >= 1 && S.size <= 36)) S.size = 4;
  const isKeep = () => S.keepPref === null ? document.documentElement.scrollHeight > window.innerHeight * 1.15 : S.keepPref;

  /* ───────────── Shadow DOM & compact 3D CSS ───────────── */
  const CSS = `
:host{all:initial}
*{box-sizing:border-box}
button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
svg{width:18px;height:18px;display:block;flex:none}
.bg,.base,.top{position:absolute;inset:0;width:100%;height:100%}
.bg{pointer-events:none;transition:background .2s}
.base{pointer-events:none}
.top{pointer-events:none;touch-action:none}
.top.live{pointer-events:auto}
.ring{position:fixed;display:none;pointer-events:none;border-radius:50%;transform:translate(-50%,-50%);
  border:1.5px solid rgba(15,23,42,.82);box-shadow:0 0 0 1px rgba(255,255,255,.92)}
.fab,.dock,.toast{font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}

/* Compact 3D Floating Button */
.fab{position:fixed;right:14px;top:50%;transform:translateY(-50%);width:42px;height:42px;border-radius:50%;pointer-events:auto;
  background:radial-gradient(circle at 30% 25%,#ffffff 0%,#e2e8f0 58%,#cbd5e1 100%);
  display:flex;align-items:center;justify-content:center;
  box-shadow:0 8px 18px rgba(15,23,42,.24),0 2px 4px rgba(15,23,42,.16),inset 0 2px 3px rgba(255,255,255,.95),inset 0 -3px 5px rgba(15,23,42,.14);
  border:1px solid rgba(255,255,255,.85);touch-action:none;user-select:none;-webkit-user-select:none;transition:transform .15s ease,box-shadow .15s ease}
.fab svg{width:22px;height:22px}
.fab.small{width:34px;height:34px;opacity:.94}.fab.small svg{width:18px;height:18px}
.fab:hover{transform:translateY(calc(-50% - 1px)) scale(1.05);box-shadow:0 10px 22px rgba(15,23,42,.28),inset 0 2px 3px #fff}
.fab:active{transform:translateY(-50%) scale(.96)}
.fab[hidden],.dock[hidden]{display:none}

/* Compact 3D Pill Dock */
.dock{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 16px);pointer-events:auto;
  background:linear-gradient(180deg,rgba(255,255,255,.96) 0%,rgba(241,245,249,.94) 100%);
  -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);
  border:1px solid rgba(255,255,255,.9);border-radius:16px;
  box-shadow:0 12px 30px rgba(15,23,42,.22),0 2px 6px rgba(15,23,42,.1),inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -2px 4px rgba(15,23,42,.06);
  padding:5px 7px;display:flex;flex-direction:column;gap:5px;color:#1e293b;user-select:none;-webkit-user-select:none}
.row{display:flex;align-items:center;gap:4px}
.row.r2{border-top:1px solid rgba(148,163,184,.25);padding-top:5px;gap:5px;flex-wrap:wrap}
.dock.slim .r2{display:none}
.grp{display:flex;align-items:center;gap:3px}
.grp+.grp:before{content:"";width:1px;height:18px;background:rgba(148,163,184,.35);margin:0 2px}
.grip{width:14px;height:30px;display:flex;align-items:center;justify-content:center;cursor:grab;touch-action:none;opacity:.75}
.grip:active{cursor:grabbing}
.grip svg{width:12px;height:16px}

/* Small 3D Tactile Icon Buttons */
.tb{display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:10px;
  background:linear-gradient(180deg,#ffffff 0%,#eef2f6 100%);
  border:1px solid rgba(203,213,225,.75);
  box-shadow:0 2px 3px rgba(15,23,42,.1),inset 0 1px 0 rgba(255,255,255,.95),inset 0 -1.5px 2px rgba(15,23,42,.06);
  transition:transform .1s ease,box-shadow .12s ease,background .12s ease}
.tb[hidden]{display:none}
.tb:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 4px 8px rgba(15,23,42,.14),inset 0 1px 0 #fff}
.tb:active:not(:disabled){transform:translateY(.5px);box-shadow:0 1px 2px rgba(15,23,42,.12),inset 0 1.5px 3px rgba(15,23,42,.14)}
.tb[aria-pressed=true]{background:linear-gradient(180deg,#dbeafe 0%,#bfdbfe 100%);border-color:#60a5fa;
  box-shadow:inset 0 2px 4px rgba(30,64,175,.18),0 1px 0 rgba(255,255,255,.9)}
.tb[data-id=eraser][aria-pressed=true]{background:linear-gradient(180deg,#fce7f3 0%,#fbcfe8 100%);border-color:#f472b6}
.tb[data-id=laser][aria-pressed=true]{background:linear-gradient(180deg,#fee2e2 0%,#fecaca 100%);border-color:#f87171}
.tb[data-id=spot][aria-pressed=true]{background:linear-gradient(180deg,#fef9c3 0%,#fde68a 100%);border-color:#f59e0b}
.tb[data-id=arrow][aria-pressed=true]{background:linear-gradient(180deg,#d1fae5 0%,#a7f3d0 100%);border-color:#34d399}
.tb[data-id=focus][aria-pressed=true]{background:linear-gradient(180deg,#ede9fe 0%,#ddd6fe 100%);border-color:#a78bfa}
.tb[data-id=trash]:hover:not(:disabled){background:linear-gradient(180deg,#fff1f2 0%,#ffe4e6 100%);border-color:#fda4af}
.tb:disabled{opacity:.36;cursor:default;box-shadow:none}

/* Compact 3D Color Orbs */
.sw{width:18px;height:18px;border-radius:50%;border:1.5px solid rgba(255,255,255,.95);
  box-shadow:0 2px 4px rgba(15,23,42,.22),inset 0 2px 3px rgba(255,255,255,.45),inset 0 -2px 3px rgba(0,0,0,.22);
  position:relative;transition:transform .12s ease}
.sw:hover{transform:scale(1.14)}
.sw[aria-pressed=true]{transform:scale(1.16);box-shadow:0 0 0 2px #1e293b,0 2px 5px rgba(15,23,42,.28)}
.custom{background:conic-gradient(#e5484d,#f5c518,#3da653,#2d7ff9,#8e4ec6,#e5484d);overflow:hidden}
.custom input{position:absolute;inset:-6px;width:30px;height:30px;opacity:0;cursor:pointer}

/* Compact Size Slider */
.size{display:flex;align-items:center;gap:5px;padding:0 2px}
.size input{width:76px;height:4px;accent-color:#2563eb;cursor:pointer}
.pv{width:24px;height:24px;display:flex;align-items:center;justify-content:center;border-radius:8px;
  background:#e2e8f0;box-shadow:inset 0 1.5px 3px rgba(15,23,42,.15)}
.pv i{display:block;border-radius:50%}

.collapse svg{transition:transform .2s}
.dock.slim .collapse svg{transform:rotate(180deg)}

.toast{position:fixed;left:50%;top:14px;transform:translate(-50%,-8px);background:rgba(15,23,42,.92);color:#fff;
  padding:7px 13px;border-radius:10px;font-size:12px;font-weight:500;opacity:0;pointer-events:none;
  transition:opacity .18s,transform .18s;max-width:calc(100% - 24px);text-align:center;box-shadow:0 8px 20px rgba(0,0,0,.24)}
.toast.on{opacity:1;transform:translate(-50%,0)}

@media (max-width:640px){
  .dock{left:8px;transform:none;max-width:calc(100vw - 16px);padding:4px 6px}
  .row,.row.r2{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
  .row::-webkit-scrollbar,.row.r2::-webkit-scrollbar{display:none}
  .tb{width:32px;height:32px;flex:none}
  .sw{flex:none}
  .size input{width:68px}
}
@media print{:host{display:none}}
`;

  const host = document.createElement('div');
  host.id = 'atlas-ink-host';
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${CSS}</style>
<div class="bg"></div><canvas class="base"></canvas><canvas class="top"></canvas><div class="ring"></div>
<button class="fab" type="button" aria-label="Open notes mode" title="Atlas Ink (Alt+N)">${svg('pen')}</button>
<div class="dock" role="toolbar" aria-label="Notes tools" hidden>
  <div class="row r1">
    <div class="grip" title="Drag toolbar">${svg('grip')}</div>
    <div class="grp tools"></div>
    <div class="grp quick"></div>
    <button class="tb shrink" type="button" title="Shrink to small icon while drawing" aria-label="Shrink toolbar">${svg('minus')}</button>
    <button class="tb collapse" type="button" title="Toggle colors & options" aria-label="Toggle options">${svg('chevron')}</button>
    <button class="tb close" type="button" title="Close (Esc)" aria-label="Close notes mode">${svg('close')}</button>
  </div>
  <div class="row r2">
    <div class="grp colors"></div>
    <div class="grp size"><input type="range" min="1" max="36" step="1" aria-label="Brush size"><div class="pv"><i></i></div></div>
    <div class="grp extras"></div>
  </div>
</div>
<div class="toast" role="status" aria-live="polite"></div>`;
  document.documentElement.appendChild(host);

  const $ = s => root.querySelector(s);
  const bgEl = $('.bg'), base = $('.base'), top = $('.top'), ring = $('.ring');
  const fab = $('.fab'), dock = $('.dock'), toastEl = $('.toast');
  const bctx = base.getContext('2d'), tctx = top.getContext('2d');

  const mk = (cls, id, icon, name, tip, pressed) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.dataset.id = id; b.title = tip || name; b.setAttribute('aria-label', name);
    if (pressed !== undefined) b.setAttribute('aria-pressed', 'false');
    b.innerHTML = svg(icon);
    return b;
  };
  const toolsBox = $('.tools'), quickBox = $('.quick'), colorsBox = $('.colors'), extrasBox = $('.extras');
  TOOLS.forEach(t => toolsBox.appendChild(mk('tb tool', t.id, t.id, t.name, t.tip, false)));
  [
    ['undo',  'Undo',  'Undo · Ctrl+Z'],
    ['redo',  'Redo',  'Redo · Ctrl+Shift+Z'],
    ['trash', 'Clear', 'Erase all in 1 click (Undoable)']
  ].forEach(([id, name, tip]) => quickBox.appendChild(mk('tb act', id, id, name, tip)));

  COLORS.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sw'; b.dataset.c = c; b.style.background = c;
    b.setAttribute('aria-label', 'Color ' + c); b.setAttribute('aria-pressed', 'false');
    colorsBox.appendChild(b);
  });
  const custom = document.createElement('label');
  custom.className = 'sw custom'; custom.title = 'Custom color';
  custom.innerHTML = '<input type="color" aria-label="Custom color">';
  colorsBox.appendChild(custom);
  const colorInput = custom.querySelector('input');

  [
    ['focus', '3D Model Focus', 'Show only the 3D model on a clean background', false],
    ['bg',    'Background',     'Background: White, Board, Page or Dim', false],
    ['eye',   'Visibility',     'Hide or show notes', false],
    ['keep',  'Keep',           'Keep notes when you return to this page', false],
    ['save',  'Save PNG',       'Download notes as PNG', undefined]
  ].forEach(([id, name, tip, pr]) => extrasBox.appendChild(mk('tb act', id, id, name, tip, pr)));

  const sizeInput = $('.size input'), pvDot = $('.pv i');

  /* ───────────── 3D model focus mode (supports <canvas>, <model-viewer>, & 3D <iframe>) ───────────── */
  const focusCSS = document.createElement('style');
  focusCSS.textContent =
    '[data-ink-hide]{display:none!important}' +
    'html[data-ink-fbg] [data-ink-anc]{max-width:none!important;width:100%!important;height:100%!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;box-shadow:none!important}' +
    'html[data-ink-fbg] [data-ink-model]{width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;display:block!important}' +
    'html[data-ink-fbg="white"],html[data-ink-fbg="white"] body,html[data-ink-fbg="white"] [data-ink-anc]{background:#ffffff!important}' +
    'html[data-ink-fbg="board"],html[data-ink-fbg="board"] body,html[data-ink-fbg="board"] [data-ink-anc]{background:#17261f!important}';
  document.documentElement.appendChild(focusCSS);

  let mainModel = null, focusOn = false;
  function findModel() {
    let best = null, area = 0;
    const candidates = document.querySelectorAll('canvas, model-viewer, iframe');
    candidates.forEach(el => {
      if (el === host || host.contains(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 100) return;
      const a = r.width * r.height;
      // Prefer canvas / model-viewer slightly over generic iframes when equal
      const weight = el.tagName === 'IFRAME' ? 0.9 : 1;
      if (a * weight > area) { area = a * weight; best = el; }
    });
    const minArea = Math.min(32000, window.innerWidth * window.innerHeight * 0.08);
    return best && area >= minArea ? best : null;
  }
  const nudge = () => {
    window.dispatchEvent(new Event('resize'));
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
  };
  const focusBg = () => S.bg === 'board' ? 'board' : S.bg === 'none' ? 'orig' : 'white';
  const bgChoices = () => focusOn ? ['white', 'board', 'none'] : BG_ORDER;

  function setFocus(on) {
    if (on === focusOn) return;
    if (on) {
      if (!mainModel || !mainModel.isConnected) mainModel = findModel();
      if (!mainModel) return;
      mainModel.setAttribute('data-ink-model', '');
      let n = mainModel;
      while (n && n !== document.body && n.parentElement) {
        for (const sib of n.parentElement.children) {
          if (sib !== n && sib !== host && !/^(SCRIPT|STYLE|LINK|META|TEMPLATE)$/.test(sib.tagName)) {
            sib.setAttribute('data-ink-hide', '');
          }
        }
        n.setAttribute('data-ink-anc', '');
        n = n.parentElement;
      }
      document.body.setAttribute('data-ink-anc', '');
      S.prevBg = S.bg;
      S.bg = 'white';
      document.documentElement.setAttribute('data-ink-fbg', focusBg());
    } else {
      document.querySelectorAll('[data-ink-hide]').forEach(e => e.removeAttribute('data-ink-hide'));
      document.querySelectorAll('[data-ink-anc]').forEach(e => e.removeAttribute('data-ink-anc'));
      document.querySelectorAll('[data-ink-model]').forEach(e => e.removeAttribute('data-ink-model'));
      document.documentElement.removeAttribute('data-ink-fbg');
      S.bg = S.prevBg || 'none';
    }
    focusOn = on; nudge(); applyMode(); syncUI();
  }

  /* ───────────── canvas sizing ───────────── */
  let dpr = 1, W = 0, H = 0;
  const scrollX = () => window.pageXOffset || document.documentElement.scrollLeft || 0;
  const scrollY = () => window.pageYOffset || document.documentElement.scrollTop || 0;
  function resize() {
    dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    W = host.clientWidth; H = host.clientHeight;
    for (const c of [base, top]) { c.width = Math.max(1, Math.round(W * dpr)); c.height = Math.max(1, Math.round(H * dpr)); }
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw(); drawLive(); clampDock(); clampFab();
  }

  /* ───────────── color helper & smooth drawing engine ───────────── */
  function hexRgb(h) {
    h = String(h || '#ff3b30').replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return isNaN(n) ? [255, 59, 48] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pathThrough(ctx, p, ox, oy) {
    const n = p.length / 3;
    ctx.beginPath();
    ctx.moveTo(p[0] + ox, p[1] + oy);
    if (n === 1) { ctx.lineTo(p[0] + ox + 0.01, p[1] + oy); return; }
    for (let i = 1; i < n - 1; i++) {
      ctx.quadraticCurveTo(
        p[i * 3] + ox, p[i * 3 + 1] + oy,
        (p[i * 3] + p[i * 3 + 3]) * 0.5 + ox,
        (p[i * 3 + 1] + p[i * 3 + 4]) * 0.5 + oy
      );
    }
    ctx.lineTo(p[(n - 1) * 3] + ox, p[(n - 1) * 3 + 1] + oy);
  }

  /* Smooth variable-width filled ribbon with pronounced calligraphic start & end taper */
  function sampleSmoothRibbon(p, w, ox, oy) {
    const n = p.length / 3;
    const rad = pr => Math.max(0.35, w * 0.5 * Math.max(0.18, Math.min(1.65, 0.22 + 1.35 * pr)));
    if (n === 1) return [{ x: p[0] + ox, y: p[1] + oy, r: Math.max(0.6, w * 0.5) }];

    const out = [];
    let totalLen = 0;
    const pushPt = (x, y, r) => {
      const prev = out[out.length - 1];
      if (!prev) { out.push({ x, y, r, d: 0 }); return; }
      const seg = Math.hypot(x - prev.x, y - prev.y);
      if (seg >= 0.45) { totalLen += seg; out.push({ x, y, r, d: totalLen }); }
    };

    let sx = p[0] + ox, sy = p[1] + oy, sr = rad(p[2]);
    pushPt(sx, sy, sr);

    const stepPx = Math.max(1.5, w * 0.26);
    for (let i = 1; i < n; i++) {
      const cx = p[i * 3] + ox, cy = p[i * 3 + 1] + oy, cr = rad(p[i * 3 + 2]);
      const ex = i < n - 1 ? (cx + p[i * 3 + 3] + ox) * 0.5 : cx;
      const ey = i < n - 1 ? (cy + p[i * 3 + 4] + oy) * 0.5 : cy;
      const er = i < n - 1 ? (cr + rad(p[i * 3 + 5])) * 0.5 : cr;
      const approxLen = Math.hypot(cx - sx, cy - sy) + Math.hypot(ex - cx, ey - cy);
      const steps = Math.max(1, Math.min(12, Math.ceil(approxLen / stepPx)));
      for (let k = 1; k <= steps; k++) {
        const t = k / steps, mt = 1 - t;
        const x = mt * mt * sx + 2 * mt * t * cx + t * t * ex;
        const y = mt * mt * sy + 2 * mt * t * cy + t * t * ey;
        const r = mt * mt * sr + 2 * mt * t * cr + t * t * er;
        pushPt(x, y, r);
      }
      sx = ex; sy = ey; sr = er;
    }

    // Smooth radii along the path
    if (out.length > 2) {
      for (let i = 1; i < out.length - 1; i++) {
        out[i].r = (out[i - 1].r + out[i].r * 2 + out[i + 1].r) * 0.25;
      }
    }

    // Pronounced start & end taper (keeps tiny dots round, gives strokes a sleek calligraphic tip & tail)
    if (out.length > 4 && totalLen > Math.max(8, w * 1.6)) {
      const lead = Math.min(totalLen * 0.22, Math.max(10, w * 3.2));
      const tail = Math.min(totalLen * 0.34, Math.max(16, w * 5.2));
      for (let i = 0; i < out.length; i++) {
        const d0 = out[i].d;
        const d1 = totalLen - d0;
        let mul = 1;
        if (d0 < lead) {
          const t = d0 / lead;
          mul = Math.min(mul, 0.22 + 0.78 * (1 - (1 - t) * (1 - t)));
        }
        if (d1 < tail) {
          const t = d1 / tail;
          mul = Math.min(mul, 0.12 + 0.88 * (1 - (1 - t) * (1 - t)));
        }
        out[i].r = Math.max(0.32, out[i].r * mul);
      }
    }
    return out;
  }

  function drawSmoothPen(ctx, st, ox, oy) {
    const sp = sampleSmoothRibbon(st.p, st.w, ox, oy);
    ctx.fillStyle = st.c;
    if (sp.length < 2) {
      ctx.beginPath();
      ctx.arc(sp[0].x, sp[0].y, sp[0].r, 0, 6.2832);
      ctx.fill();
      return;
    }
    const m = sp.length;
    const lx = new Float32Array(m), ly = new Float32Array(m);
    const rx = new Float32Array(m), ry = new Float32Array(m);
    let angStart = 0, angEnd = 0;

    for (let i = 0; i < m; i++) {
      const prev = sp[i > 0 ? i - 1 : i];
      const next = sp[i < m - 1 ? i + 1 : i];
      let dx = next.x - prev.x, dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      if (i === 0) angStart = Math.atan2(dy, dx);
      if (i === m - 1) angEnd = Math.atan2(dy, dx);
      const nx = -dy, ny = dx, r = sp[i].r;
      lx[i] = sp[i].x + nx * r; ly[i] = sp[i].y + ny * r;
      rx[i] = sp[i].x - nx * r; ry[i] = sp[i].y - ny * r;
    }

    ctx.beginPath();
    ctx.moveTo(lx[0], ly[0]);
    for (let i = 1; i < m; i++) ctx.lineTo(lx[i], ly[i]);
    ctx.arc(sp[m - 1].x, sp[m - 1].y, sp[m - 1].r, angEnd + Math.PI / 2, angEnd - Math.PI / 2, true);
    for (let i = m - 1; i >= 0; i--) ctx.lineTo(rx[i], ry[i]);
    ctx.arc(sp[0].x, sp[0].y, sp[0].r, angStart - Math.PI / 2, angStart + Math.PI / 2, true);
    ctx.closePath();
    ctx.fill();
  }

  function drawSmoothPencil(ctx, st, ox, oy) {
    const p = st.p, w = st.w, n = p.length / 3, r = rng(st.s);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = st.c; ctx.fillStyle = st.c;
    ctx.globalAlpha = 0.36; ctx.lineWidth = Math.max(0.9, w * 0.52);
    pathThrough(ctx, p, ox, oy); ctx.stroke();

    const step = Math.max(0.8, w * 0.24);
    const dot = (x, y, pr) => {
      const sc = 0.65 + 0.6 * pr;
      for (let k = 0; k < 4; k++) {
        const a = r() * 6.2832, d = Math.sqrt(r()) * w * 0.48 * sc;
        ctx.globalAlpha = 0.65 * (0.35 + r() * 0.65);
        ctx.beginPath();
        ctx.arc(x + ox + Math.cos(a) * d, y + oy + Math.sin(a) * d, Math.max(0.42, w * 0.11 * (0.5 + r() * 0.8)), 0, 6.2832);
        ctx.fill();
      }
    };
    if (n === 1) { dot(p[0], p[1], p[2]); return; }
    let carry = 0;
    for (let i = 0; i < n - 1; i++) {
      const x0 = p[i * 3], y0 = p[i * 3 + 1], pr0 = p[i * 3 + 2];
      const x1 = p[i * 3 + 3], y1 = p[i * 3 + 4], pr1 = p[i * 3 + 5];
      const len = Math.hypot(x1 - x0, y1 - y0);
      let d = carry;
      while (d <= len) {
        const t = len ? d / len : 0;
        dot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, pr0 + (pr1 - pr0) * t);
        d += step;
      }
      carry = d - len;
    }
  }

  function drawArrow(ctx, st, ox, oy) {
    const p = st.p, w = st.w;
    const x0 = p[0] + ox, y0 = p[1] + oy, x1 = p[2] + ox, y1 = p[3] + oy;
    const a = Math.atan2(y1 - y0, x1 - x0), head = Math.max(12, w * 3.8);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = w; ctx.strokeStyle = st.c; ctx.fillStyle = st.c;
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - head * Math.cos(a - 0.45), y1 - head * Math.sin(a - 0.45));
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - head * Math.cos(a + 0.45), y1 - head * Math.sin(a + 0.45));
    ctx.stroke();
  }

  function drawStroke(ctx, st, ox, oy) {
    ctx.save();
    if (st.t === 'arrow') drawArrow(ctx, st, ox, oy);
    else if (st.t === 'pencil') drawSmoothPencil(ctx, st, ox, oy);
    else drawSmoothPen(ctx, st, ox, oy);
    ctx.restore();
  }

  function bbox(st) {
    const p = st.p, step = st.t === 'arrow' ? 2 : 3;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i + 1 < p.length; i += step) {
      if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i];
      if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1];
    }
    const pad = (st.t === 'arrow' ? Math.max(14, st.w * 4.5) : st.w * 2) + 12;
    return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
  }

  /* ───────────── 1-click stroke eraser hit-testing ───────────── */
  function distToSegSq(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    if (!l2) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    const vx = x1 + t * dx - px, vy = y1 + t * dy - py;
    return vx * vx + vy * vy;
  }

  function hitTestStroke(x, y, pad) {
    for (let i = S.strokes.length - 1; i >= 0; i--) {
      const st = S.strokes[i], b = st.b;
      if (x < b[0] - pad || x > b[2] + pad || y < b[1] - pad || y > b[3] + pad) continue;
      const p = st.p, thresh = Math.max(8, st.w * 0.75 + pad), thSq = thresh * thresh;
      if (st.t === 'arrow') {
        if (distToSegSq(x, y, p[0], p[1], p[2], p[3]) <= thSq) return i;
        continue;
      }
      const n = p.length / 3;
      if (n === 1) {
        if ((x - p[0]) * (x - p[0]) + (y - p[1]) * (y - p[1]) <= thSq) return i;
        continue;
      }
      for (let j = 0; j < n - 1; j++) {
        if (distToSegSq(x, y, p[j * 3], p[j * 3 + 1], p[j * 3 + 3], p[j * 3 + 4]) <= thSq) return i;
      }
    }
    return -1;
  }

  /* ───────────── history (undoable Draw, Arrow, 1-click Erase & 1-click Clear) ───────────── */
  function pushHistory(snapshot) {
    S.undoStack.push(snapshot);
    if (S.undoStack.length > MAX_HISTORY) S.undoStack.shift();
    S.redoStack.length = 0;
  }

  /* ───────────── color-aware tapered laser pointer & spotlight ───────────── */
  let laser = [], laserPos = null, laserRaf = 0, spotPos = null;

  function laserPush(e) {
    const r = top.getBoundingClientRect();
    laserPos = { x: e.clientX - r.left, y: e.clientY - r.top };
    laser.push({ x: laserPos.x, y: laserPos.y, t: performance.now(), c: S.color });
    if (!laserRaf) laserRaf = requestAnimationFrame(laserLoop);
  }

  function laserLoop() {
    laserRaf = 0;
    tctx.clearRect(0, 0, W, H);
    if (S.tool !== 'laser' || !S.open) { laser = []; laserPos = null; return; }
    const now = performance.now(), life = 750;
    laser = laser.filter(p => now - p.t < life);
    const tipColor = S.color;
    const baseW = Math.max(4, S.size * 1.5);
    tctx.save();
    tctx.lineCap = 'round'; tctx.lineJoin = 'round';
    tctx.shadowColor = tipColor; tctx.shadowBlur = 12 * dpr;
    for (let i = 1; i < laser.length; i++) {
      const a = Math.max(0, 1 - (now - laser[i].t) / life);
      const [cr, cg, cb] = hexRgb(laser[i].c || tipColor);
      tctx.strokeStyle = 'rgba(' + cr + ',' + cg + ',' + cb + ',' + a.toFixed(3) + ')';
      tctx.lineWidth = 0.6 + baseW * (a * a);
      tctx.beginPath(); tctx.moveTo(laser[i - 1].x, laser[i - 1].y); tctx.lineTo(laser[i].x, laser[i].y); tctx.stroke();
    }
    if (laserPos) {
      tctx.fillStyle = tipColor; tctx.beginPath(); tctx.arc(laserPos.x, laserPos.y, Math.max(6, S.size * 1.15), 0, 6.2832); tctx.fill();
      tctx.shadowBlur = 0; tctx.fillStyle = '#fff'; tctx.beginPath(); tctx.arc(laserPos.x, laserPos.y, Math.max(2.4, S.size * 0.42), 0, 6.2832); tctx.fill();
    }
    tctx.restore();
    if (laser.length) laserRaf = requestAnimationFrame(laserLoop);
  }

  function drawSpotlight() {
    tctx.clearRect(0, 0, W, H);
    if (!spotPos || S.tool !== 'spot' || !S.open) return;
    const rad = Math.max(46, S.size * 11);
    tctx.save();
    tctx.fillStyle = 'rgba(10,16,24,0.68)';
    tctx.fillRect(0, 0, W, H);
    tctx.globalCompositeOperation = 'destination-out';
    const g = tctx.createRadialGradient(spotPos.x, spotPos.y, rad * 0.68, spotPos.x, spotPos.y, rad);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    tctx.fillStyle = g;
    tctx.beginPath(); tctx.arc(spotPos.x, spotPos.y, rad, 0, 6.2832); tctx.fill();
    tctx.globalCompositeOperation = 'source-over';
    tctx.strokeStyle = 'rgba(254,240,138,0.45)';
    tctx.lineWidth = 2;
    tctx.beginPath(); tctx.arc(spotPos.x, spotPos.y, rad * 0.84, 0, 6.2832); tctx.stroke();
    tctx.restore();
  }

  /* ───────────── rendering ───────────── */
  let raf = 0, hoverIdx = -1;
  function queueRedraw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; redraw(); drawLive(); }); }
  function redraw() {
    bctx.clearRect(0, 0, W, H);
    if (S.hidden) return;
    const sx = scrollX(), sy = scrollY();
    for (const st of S.strokes) {
      const b = st.b;
      if (b[2] < sx || b[0] > sx + W || b[3] < sy || b[1] > sy + H) continue;
      drawStroke(bctx, st, -sx, -sy);
    }
  }
  function drawLive() {
    if (S.tool === 'laser') return;
    if (S.tool === 'spot') { drawSpotlight(); return; }
    tctx.clearRect(0, 0, W, H);
    const sx = scrollX(), sy = scrollY();
    if (act) {
      drawStroke(tctx, act.st, -sx, -sy);
    } else if (S.tool === 'eraser' && hoverIdx >= 0 && hoverIdx < S.strokes.length && !S.hidden) {
      const st = S.strokes[hoverIdx];
      tctx.save();
      tctx.globalAlpha = 0.45;
      tctx.lineCap = 'round'; tctx.lineJoin = 'round';
      tctx.strokeStyle = '#fb7185';
      tctx.lineWidth = Math.max(6, st.w + 6);
      if (st.t === 'arrow') {
        drawArrow(tctx, { t: 'arrow', c: '#fb7185', w: Math.max(6, st.w + 6), p: st.p }, -sx, -sy);
      } else {
        pathThrough(tctx, st.p, -sx, -sy);
        tctx.stroke();
      }
      tctx.restore();
    }
  }

  /* ───────────── pointer input with adaptive smoothing & expressive taper ───────────── */
  let act = null, erasing = null, penSeen = false, panning = false, panC = null;
  const touches = new Map();
  const isDraw = () => S.open && S.tool !== 'interact';
  const r1 = n => Math.round(n * 10) / 10;

  function ptr(e) {
    const r = top.getBoundingClientRect();
    const isPen = e.pointerType === 'pen';
    return {
      x: e.clientX - r.left + scrollX(),
      y: e.clientY - r.top + scrollY(),
      t: e.timeStamp || performance.now(),
      pr: isPen ? Math.max(0.06, Math.min(1, e.pressure || 0.5)) : null
    };
  }
  const centroid = () => {
    let x = 0, y = 0;
    touches.forEach(t => { x += t.x; y += t.y; });
    return { x: x / touches.size, y: y / touches.size };
  };

  function startStroke(e) {
    const t = S.tool, pt = ptr(e);
    if (t === 'arrow') {
      const st = { t: 'arrow', c: S.color, w: S.size, s: 0, p: [r1(pt.x), r1(pt.y), r1(pt.x), r1(pt.y)] };
      act = { id: e.pointerId, st };
      drawLive();
      return;
    }
    const pr0 = pt.pr !== null ? pt.pr : 0.48;
    const st = { t, c: S.color, w: S.size, s: (Math.random() * 1e9) | 0, p: [r1(pt.x), r1(pt.y), Math.round(pr0 * 100) / 100] };
    act = { id: e.pointerId, st, fx: pt.x, fy: pt.y, fpr: pr0, lt: pt.t, raw: pt };
    drawLive();
  }

  function addPoint(ev) {
    const pt = ptr(ev);
    if (act.st.t === 'arrow') {
      let x = pt.x, y = pt.y;
      if (ev.shiftKey) {
        const dx = x - act.st.p[0], dy = y - act.st.p[1];
        const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), d = Math.hypot(dx, dy);
        x = act.st.p[0] + d * Math.cos(a); y = act.st.p[1] + d * Math.sin(a);
      }
      act.st.p[2] = r1(x); act.st.p[3] = r1(y);
      return;
    }
    act.raw = pt;
    const dt = Math.max(1, pt.t - act.lt);
    const dist = Math.hypot(pt.x - act.fx, pt.y - act.fy);
    if (dist < 0.9) return;

    const speed = dist / dt;
    const alpha = Math.max(0.32, Math.min(0.72, 0.34 + speed * 0.22));
    act.fx += (pt.x - act.fx) * alpha;
    act.fy += (pt.y - act.fy) * alpha;

    // Wider velocity-to-pressure curve for expressive taper on mouse & touch
    const targetPr = pt.pr !== null ? pt.pr : Math.max(0.18, Math.min(0.86, 0.84 - speed * 0.36));
    act.fpr += (targetPr - act.fpr) * 0.32;
    act.lt = pt.t;

    const p = act.st.p, n = p.length;
    const rx = r1(act.fx), ry = r1(act.fy);
    if (Math.hypot(rx - p[n - 3], ry - p[n - 2]) < 1.1) return;
    p.push(rx, ry, Math.round(act.fpr * 100) / 100);
  }

  function commit() {
    if (!act) return;
    const st = act.st, raw = act.raw; act = null;
    tctx.clearRect(0, 0, W, H);
    if (st.t !== 'arrow' && raw && st.p.length >= 6) {
      const n = st.p.length;
      if (Math.hypot(raw.x - st.p[n - 3], raw.y - st.p[n - 2]) > 1.5) {
        st.p.push(r1(raw.x), r1(raw.y), 0.14);
      }
    }
    if (st.t === 'arrow' && Math.hypot(st.p[2] - st.p[0], st.p[3] - st.p[1]) < 3) return;
    st.b = bbox(st);
    pushHistory(S.strokes.slice());
    S.strokes.push(st);
    drawStroke(bctx, st, -scrollX(), -scrollY());
    save(); syncUI();
  }

  function cancelActive() {
    if (act) { act = null; tctx.clearRect(0, 0, W, H); }
    if (erasing) { erasing = null; }
  }

  function tryEraseAt(pt) {
    const idx = hitTestStroke(pt.x, pt.y, Math.max(6, S.size * 0.6));
    if (idx < 0) return;
    if (!erasing.changed) {
      pushHistory(S.strokes.slice());
      erasing.changed = true;
    }
    S.strokes.splice(idx, 1);
    hoverIdx = -1;
    redraw(); drawLive(); save(); syncUI();
  }

  function updateRing(e) {
    if (!isDraw() || S.tool === 'laser' || S.tool === 'spot' || S.tool === 'arrow' || e.pointerType === 'touch') {
      ring.style.display = 'none'; return;
    }
    const d = S.tool === 'eraser' ? Math.max(14, S.size * 2.2) : Math.max(6, S.size);
    ring.style.cssText = 'display:block;width:' + d + 'px;height:' + d + 'px;left:' + e.clientX + 'px;top:' + e.clientY + 'px;' +
      (S.tool === 'eraser' ? 'border-color:#e11d48;background:rgba(251,113,133,.14)' : '');
  }

  top.addEventListener('pointerdown', e => {
    if (!isDraw()) return;
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (penSeen || touches.size >= 2) {
        cancelActive(); panning = true; panC = centroid();
        try { top.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault(); return;
      }
    } else {
      if (e.pointerType === 'pen') penSeen = true;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
    }
    e.preventDefault();
    try { top.setPointerCapture(e.pointerId); } catch (_) {}

    if (S.tool === 'laser') { laserPush(e); return; }
    if (S.tool === 'spot') {
      const r = top.getBoundingClientRect();
      spotPos = { x: e.clientX - r.left, y: e.clientY - r.top };
      drawSpotlight(); return;
    }
    if (S.hidden) { S.hidden = false; syncUI(); redraw(); }

    if (S.tool === 'eraser') {
      erasing = { id: e.pointerId, changed: false };
      tryEraseAt(ptr(e));
      return;
    }
    startStroke(e);
  });

  top.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (panning) {
        const c = centroid();
        window.scrollBy({ left: panC.x - c.x, top: panC.y - c.y, behavior: 'instant' });
        panC = c; return;
      }
    }
    updateRing(e);
    if (S.tool === 'laser') { laserPush(e); return; }
    if (S.tool === 'spot') {
      const r = top.getBoundingClientRect();
      spotPos = { x: e.clientX - r.left, y: e.clientY - r.top };
      drawSpotlight(); return;
    }
    if (erasing && erasing.id === e.pointerId) {
      const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of (list.length ? list : [e])) tryEraseAt(ptr(ev));
      return;
    }
    if (S.tool === 'eraser' && !act) {
      const idx = hitTestStroke(ptr(e).x, ptr(e).y, Math.max(6, S.size * 0.6));
      if (idx !== hoverIdx) { hoverIdx = idx; drawLive(); }
      return;
    }
    if (!act || act.id !== e.pointerId) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of (list.length ? list : [e])) addPoint(ev);
    drawLive();
  });

  const endPointer = e => {
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId);
      if (panning) { if (!touches.size) panning = false; else panC = centroid(); return; }
    }
    if (S.tool === 'laser' && e.pointerType !== 'mouse') {
      laserPos = null;
      if (!laserRaf) laserRaf = requestAnimationFrame(laserLoop);
      return;
    }
    if (S.tool === 'spot' && e.pointerType !== 'mouse') {
      spotPos = null; drawSpotlight(); return;
    }
    if (erasing && erasing.id === e.pointerId) { erasing = null; return; }
    if (act && act.id === e.pointerId) commit();
  };
  top.addEventListener('pointerup', endPointer);
  top.addEventListener('pointercancel', endPointer);
  top.addEventListener('pointerleave', e => {
    ring.style.display = 'none';
    if (S.tool === 'laser' && !e.buttons) { laserPos = null; if (!laserRaf) laserRaf = requestAnimationFrame(laserLoop); }
    if (S.tool === 'spot' && !e.buttons) { spotPos = null; drawSpotlight(); }
    if (hoverIdx !== -1) { hoverIdx = -1; drawLive(); }
  });
  top.addEventListener('contextmenu', e => { if (isDraw()) e.preventDefault(); });

  /* ───────────── persistence (with unload flush) ───────────── */
  let saveTimer = 0;
  function flushSave() {
    if (!saveTimer) return;
    clearTimeout(saveTimer); saveTimer = 0;
    const keep = isKeep();
    const data = { k: S.keepPref, s: keep ? S.strokes.map(({ t, c, w, s, p }) => ({ t, c, w, s, p })) : [] };
    if (!store.set(PAGE, JSON.stringify(data)) && keep) toast('Notes are too large to save on this page');
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 300);
  }
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });

  if (saved && Array.isArray(saved.s)) {
    S.strokes = saved.s
      .filter(s => s && s.p && s.p.length && (s.t === 'pen' || s.t === 'pencil' || s.t === 'arrow'))
      .map(s => { s.b = bbox(s); return s; });
  }

  /* ───────────── UI sync & actions ───────────── */
  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2200);
  }
  function syncUI() {
    root.querySelectorAll('.tool').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === S.tool)));
    root.querySelectorAll('.sw[data-c]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c.toLowerCase() === S.color.toLowerCase())));
    colorInput.value = S.color;
    sizeInput.value = S.size;
    const d = Math.min(18, Math.max(2, S.size * 0.65));
    pvDot.style.cssText = 'width:' + d + 'px;height:' + d + 'px;background:' + S.color + ';box-shadow:0 0 0 1px rgba(0,0,0,.15)';
    const q = id => root.querySelector('.act[data-id="' + id + '"]');
    q('undo').disabled = !S.undoStack.length;
    q('redo').disabled = !S.redoStack.length;
    q('trash').disabled = !S.strokes.length;
    q('focus').setAttribute('aria-pressed', String(focusOn));
    q('focus').hidden = !(focusOn || findModel());
    q('bg').setAttribute('aria-pressed', String(S.bg !== 'none'));
    q('bg').title = 'Background: ' + (focusOn && S.bg === 'none' ? 'Original' : BG[S.bg].name);
    q('eye').setAttribute('aria-pressed', String(S.hidden));
    q('eye').title = S.hidden ? 'Show notes' : 'Hide notes';
    q('keep').setAttribute('aria-pressed', String(isKeep()));
    if (S.open && S.mini) fab.innerHTML = svg(S.tool);
    dock.classList.toggle('slim', !S.more);
  }
  function applyMode() {
    const draw = isDraw();
    top.classList.toggle('live', draw);
    top.style.cursor = draw && S.tool === 'arrow' ? 'crosshair' : draw ? 'none' : '';
    bgEl.style.background = S.open && !focusOn ? BG[S.bg].css : 'transparent';
    if (focusOn) document.documentElement.setAttribute('data-ink-fbg', focusBg());
    if (!draw) { ring.style.display = 'none'; hoverIdx = -1; laser = []; laserPos = null; spotPos = null; tctx.clearRect(0, 0, W, H); }
  }
  function layoutChrome() {
    dock.hidden = !(S.open && !S.mini);
    fab.hidden = S.open && !S.mini;
    fab.classList.toggle('small', S.open && S.mini);
    fab.innerHTML = svg(S.open && S.mini ? S.tool : 'pen');
    fab.title = S.open && S.mini ? 'Expand notes toolbar (Alt+N)' : 'Atlas Ink (Alt+N)';
  }
  function setMini(v) {
    S.mini = v; layoutChrome();
    if (!v) { placeDock(); clampDock(); }
    applyMode();
  }
  function setTool(id) {
    if (!VALID_TOOLS[id]) return;
    cancelActive();
    S.tool = id; hoverIdx = -1; laser = []; laserPos = null; spotPos = null;
    if (laserRaf) { cancelAnimationFrame(laserRaf); laserRaf = 0; }
    tctx.clearRect(0, 0, W, H);
    syncUI(); applyMode();
  }
  function setOpen(v) {
    S.open = v;
    if (!v) S.mini = false;
    layoutChrome();
    if (v) {
      placeDock();
      mainModel = findModel();
      if (S.focusPref !== false && mainModel) setFocus(true);
      syncUI();
    } else {
      cancelActive();
      setFocus(false);
    }
    applyMode();
  }
  function undo() {
    if (!S.undoStack.length) return;
    S.redoStack.push(S.strokes.slice());
    S.strokes = S.undoStack.pop();
    hoverIdx = -1; redraw(); drawLive(); save(); syncUI();
  }
  function redo() {
    if (!S.redoStack.length) return;
    S.undoStack.push(S.strokes.slice());
    S.strokes = S.redoStack.pop();
    hoverIdx = -1; redraw(); drawLive(); save(); syncUI();
  }
  function clearAll() {
    if (!S.strokes.length) return;
    pushHistory(S.strokes.slice());
    S.strokes = [];
    hoverIdx = -1; redraw(); drawLive(); save(); syncUI();
    toast('Erased all notes · Ctrl+Z to undo');
  }
  function setColor(c) {
    S.color = c;
    store.set('color', JSON.stringify(c));
    syncUI();
    if (S.tool === 'laser' && laserPos && !laserRaf) laserRaf = requestAnimationFrame(laserLoop);
  }
  function setSize(n) {
    S.size = Math.max(1, Math.min(36, n));
    store.set('size', JSON.stringify(S.size));
    syncUI();
    if (S.tool === 'spot' && spotPos) drawSpotlight();
  }

  function savePNG() {
    const c = document.createElement('canvas');
    c.width = base.width; c.height = base.height;
    const x = c.getContext('2d');
    if (S.bg !== 'none') { x.fillStyle = BG[S.bg].css; x.fillRect(0, 0, c.width, c.height); }
    if (S.hidden) {
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sx = scrollX(), sy = scrollY();
      for (const st of S.strokes) drawStroke(x, st, -sx, -sy);
    } else {
      x.drawImage(base, 0, 0);
    }
    c.toBlob(b => {
      if (!b) return;
      const a = document.createElement('a');
      const name = (location.pathname.split('/').pop() || 'page').replace(/\.html?$/i, '') || 'page';
      a.href = URL.createObjectURL(b); a.download = 'notes-' + name + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      toast('Saved notes as PNG');
    });
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('tool')) return setTool(b.dataset.id);
    if (b.classList.contains('sw') && b.dataset.c) return setColor(b.dataset.c);
    if (b.classList.contains('close')) return setOpen(false);
    if (b.classList.contains('shrink')) return setMini(true);
    if (b.classList.contains('collapse')) { S.more = !S.more; store.set('more', JSON.stringify(S.more)); syncUI(); return clampDock(); }
    if (!b.classList.contains('act')) return;
    switch (b.dataset.id) {
      case 'undo': return undo();
      case 'redo': return redo();
      case 'trash': return clearAll();
      case 'focus': S.focusPref = !focusOn; store.set('focus', JSON.stringify(S.focusPref)); return setFocus(!focusOn);
      case 'bg': { const o = bgChoices(); S.bg = o[(o.indexOf(S.bg) + 1) % o.length]; syncUI(); return applyMode(); }
      case 'eye': S.hidden = !S.hidden; redraw(); return syncUI();
      case 'keep': S.keepPref = !isKeep(); save(); syncUI(); return toast(S.keepPref ? 'Notes will be kept on this page' : 'Notes will not be kept after you leave');
      case 'save': return savePNG();
    }
  });
  colorInput.addEventListener('input', () => setColor(colorInput.value));
  sizeInput.addEventListener('input', () => setSize(+sizeInput.value));

  document.addEventListener('keydown', e => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'KeyN' || /^n$/i.test(e.key))) {
      e.preventDefault();
      if (S.open && S.mini) setMini(false); else setOpen(!S.open);
      return;
    }
    if (!S.open) return;
    const src = (e.composedPath && e.composedPath()[0]) || e.target;
    if (src && (src.isContentEditable || /^(TEXTAREA|SELECT)$/.test(src.tagName) || (src.tagName === 'INPUT' && src.type !== 'range' && src.type !== 'color'))) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if (k === 'y') { e.preventDefault(); redo(); }
      return;
    }
    if (e.altKey) return;
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') { setOpen(false); return; }
    if (k === '0' || k === 'v') { setTool('interact'); return; }
    if (k === '1') { setTool('pen'); return; }
    if (k === '2') { setTool('pencil'); return; }
    if (k === '3') { setTool('arrow'); return; }
    if (k === '4') { setTool('laser'); return; }
    if (k === '5') { setTool('spot'); return; }
    if (k === '6' || k === 'e') { setTool('eraser'); return; }
    if (e.key === '[') setSize(S.size - 1);
    if (e.key === ']') setSize(S.size + 1);
  });

  /* ───────────── multi-touch safe draggable dock & button ───────────── */
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function placeAt(el, x, y) {
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
  }
  function clampEl(el) {
    if (el.hidden || el.style.transform !== 'none') return;
    const r = el.getBoundingClientRect();
    const x = clamp(r.left, 4, Math.max(4, window.innerWidth - r.width - 4));
    const y = clamp(r.top, 4, Math.max(4, window.innerHeight - r.height - 4));
    if (Math.abs(x - r.left) > 0.5 || Math.abs(y - r.top) > 0.5) placeAt(el, x, y);
  }
  const clampDock = () => clampEl(dock);
  const clampFab = () => clampEl(fab);
  function placeDock() {
    const p = readJSON('dock', null);
    if (p && typeof p.x === 'number') { placeAt(dock, p.x, p.y); clampDock(); }
  }
  function makeDraggable(handle, el, key, onTap) {
    let d = null;
    handle.addEventListener('pointerdown', e => {
      if (d || (e.button !== undefined && e.button !== 0)) return;
      const r = el.getBoundingClientRect();
      d = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, moved: false };
      try { handle.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    handle.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
      d.moved = true;
      const r = el.getBoundingClientRect();
      placeAt(el, clamp(e.clientX - d.dx, 4, window.innerWidth - r.width - 4), clamp(e.clientY - d.dy, 4, window.innerHeight - r.height - 4));
    });
    const up = e => {
      if (!d || e.pointerId !== d.id) return;
      const moved = d.moved; d = null;
      if (moved) { const r = el.getBoundingClientRect(); store.set(key, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) })); }
      else if (onTap) onTap();
    };
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', e => { if (d && e.pointerId === d.id) d = null; });
  }
  makeDraggable($('.grip'), dock, 'dock');
  makeDraggable(fab, fab, 'fab', () => (S.open && S.mini ? setMini(false) : setOpen(true)));
  { const p = readJSON('fab', null); if (p && typeof p.x === 'number') placeAt(fab, p.x, p.y); }

  /* ───────────── wire up & public API ───────────── */
  window.addEventListener('scroll', queueRedraw, { passive: true });
  window.addEventListener('resize', () => { clearTimeout(resize.t); resize.t = setTimeout(resize, 60); });
  if (window.ResizeObserver) new ResizeObserver(() => { clearTimeout(resize.t); resize.t = setTimeout(resize, 60); }).observe(host);
  window.addEventListener('pageshow', e => { if (e.persisted) resize(); });
  fab.addEventListener('click', e => { if (e.detail === 0) (S.open && S.mini ? setMini(false) : setOpen(true)); });

  window.AtlasInk = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!S.open),
    tool: id => setTool(id),
    focus: on => setFocus(!!on),
    clear: () => clearAll(),
    undo: () => undo(),
    redo: () => redo()
  };

  resize(); syncUI(); applyMode();
})();