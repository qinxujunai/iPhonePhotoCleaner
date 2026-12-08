/*! mini-macbook v2.0.0 · shared by 灵枢 & iPhone 相册瘦身 · MIT */
/**
 * 悬浮迷你 MacBook Pro 实时终端（零依赖 ES Module）
 *
 *   const mb = createMacBook({ storageKey: "app.mbk", tags: { USB: "blue" } });
 *   mb.setStatus({ mood: "scanning", island: "同步中", caption: "正在读取相册…", pct: 42 });
 *   mb.log({ tag: "USB", level: "info", msg: "已连接" });
 *
 * 设计要点
 * - 自己生成 DOM，宿主只需引入 macbook.css；类名统一 mbk- 前缀，不与宿主样式冲突。
 * - 拖拽 · 四角磁吸 · 位置记忆 · 窗口缩放自动夹紧 · 双击底座归位 · 双击菜单栏放大。
 * - 灵动岛随内容伸缩；有进度时显示进度环；完成时弹出对勾；悬停预览最新一条日志。
 * - 日志：标签固定色、仅看异常、一键复制、上翻时暂停跟随并出现「回到最新」。
 * - 所有文本均以 textContent 写入，杜绝注入。
 */

import { createPixelPet } from "./pixelPet.js";

const TAG_HUES = {
  blue: ["rgba(10,132,255,.25)", "#7cc4ff"],
  purple: ["rgba(175,82,222,.25)", "#e2b9ff"],
  cyan: ["rgba(90,200,250,.22)", "#7dd3fc"],
  green: ["rgba(48,209,88,.24)", "#86efac"],
  red: ["rgba(255,69,58,.26)", "#fca5a5"],
  orange: ["rgba(255,159,10,.24)", "#fdba74"],
  yellow: ["rgba(255,214,10,.2)", "#fde68a"],
  pink: ["rgba(255,55,95,.22)", "#fda4af"],
  indigo: ["rgba(94,92,230,.28)", "#c7d2fe"],
  gray: ["rgba(255,255,255,.1)", "#e5e7eb"],
};

const BUSY_MOODS = new Set(["scanning", "deleting", "thinking"]);
const MODES = ["mini", "expanded", "collapsed"];
const EDGE = 8;
const PAD_X = 24;
const PAD_Y = 22;
const TOP_X = 20;
const TOP_Y = 56;
const SNAP = 48;

function el(tag, cls, attrs = {}) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") n.textContent = v;
    else n.setAttribute(k, v);
  }
  return n;
}

function hhmmss(ts) {
  const d = ts ? new Date(ts > 1e12 ? ts : ts * 1000) : new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, "0")).join(":");
}

const RING_C = 2 * Math.PI * 5; // r=5

function ring(cls) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 14 14");
  svg.setAttribute("class", cls);
  svg.setAttribute("aria-hidden", "true");
  const track = document.createElementNS(ns, "circle");
  track.setAttribute("cx", "7"); track.setAttribute("cy", "7"); track.setAttribute("r", "5");
  track.setAttribute("class", "mbk-ring-track");
  const bar = document.createElementNS(ns, "circle");
  bar.setAttribute("cx", "7"); bar.setAttribute("cy", "7"); bar.setAttribute("r", "5");
  bar.setAttribute("class", "mbk-ring-bar");
  bar.setAttribute("stroke-dasharray", String(RING_C));
  bar.setAttribute("stroke-dashoffset", String(RING_C));
  svg.append(track, bar);
  return { svg, bar };
}

/**
 * @param {object} opts
 * @param {HTMLElement} [opts.mount=document.body]
 * @param {string} [opts.storageKey="mbk"]          位置与模式记忆键
 * @param {Record<string,string>} [opts.tags]        日志标签 → 色系（blue/purple/cyan/green/red/orange/yellow/pink/indigo/gray）
 * @param {{title:string, sub?:string}[]} [opts.guide] 「指引」分页内容；为空则不显示分段控件
 * @param {string} [opts.label="运行终端"]            无障碍名称
 * @param {"mini"|"expanded"|"collapsed"} [opts.defaultMode="mini"]
 * @param {"bottom-right"|"top-right"} [opts.defaultCorner="bottom-right"] 默认停靠角落
 * @param {{label:string, title?:string, onClick:Function}[]} [opts.actions] 日志工具栏附加按钮
 * @param {string} [opts.hotkey="j"]                ⌘/Ctrl + 该键 呼出 / 收起；传空串关闭
 * @param {number} [opts.maxLines=240]
 * @param {(text:string)=>void} [opts.onToast]
 * @param {string} [opts.idleIsland="就绪"]
 * @param {string} [opts.idleCaption=""]
 */
export function createMacBook(opts = {}) {
  const {
    mount = document.body,
    storageKey = "mbk",
    tags = {},
    guide = [],
    label = "运行终端",
    defaultMode = "mini",
    defaultCorner = "bottom-right",
    actions = [],
    hotkey = "j",
    maxLines = 240,
    onToast = () => {},
    idleIsland = "就绪",
    idleCaption = "",
  } = opts;

  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(`${storageKey}.${k}`);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(`${storageKey}.${k}`, JSON.stringify(v));
      } catch {
        /* 隐私模式下静默 */
      }
    },
  };

  /* ---------- DOM ---------- */
  const corner = defaultCorner === "top-right" ? "top-right" : "bottom-right";
  const root = el("aside", "mbk", { "aria-label": label, "data-mood": "idle", "data-corner": corner });
  const lid = el("div", "mbk-lid");
  const cam = el("div", "mbk-cam", { "aria-hidden": "true" });
  const screen = el("div", "mbk-screen");

  const bar = el("div", "mbk-menubar", { title: "按住拖动 · 双击放大" });
  const lights = el("div", "mbk-lights");
  const btnClose = el("button", "mbk-btn mbk-tl mbk-tl--red", { type: "button", "aria-label": "收起" });
  const btnMin = el("button", "mbk-btn mbk-tl mbk-tl--yellow", { type: "button", "aria-label": "收起" });
  const btnZoom = el("button", "mbk-btn mbk-tl mbk-tl--green", { type: "button", "aria-label": "放大或还原" });
  lights.append(btnClose, btnMin, btnZoom);

  const slot = el("div", "mbk-island-slot");
  const island = el("div", "mbk-island", { role: "status", "aria-live": "polite" });
  const diDot = el("span", "mbk-di-dot");
  const diSpin = el("span", "mbk-di-spin");
  const diRing = ring("mbk-di-ring");
  const diText = el("span", "mbk-di-text", { text: idleIsland });
  const diCheck = el("span", "mbk-di-check", { "aria-hidden": "true", text: "✓" });
  island.append(diDot, diSpin, diRing.svg, diText, diCheck);
  slot.append(island);

  const right = el("div", "mbk-menu-right");
  const seg = el("div", "mbk-seg", { role: "tablist" });
  const segLogs = el("button", "mbk-btn mbk-seg-btn is-active", { type: "button", role: "tab", text: "终端" });
  const segGuide = el("button", "mbk-btn mbk-seg-btn", { type: "button", role: "tab", text: "指引" });
  seg.append(segLogs, segGuide);
  right.append(seg);
  bar.append(lights, slot, right);

  const peek = el("div", "mbk-peek", { "aria-hidden": "true" });

  const viewport = el("div", "mbk-viewport");
  const pane = el("div", "mbk-pane");
  const logs = el("div", "mbk-logs", { role: "log", "aria-label": "运行日志" });
  const empty = el("div", "mbk-empty");
  logs.append(empty);
  const guidePane = el("div", "mbk-guide");
  const tools = el("div", "mbk-tools");
  const btnErr = el("button", "mbk-btn mbk-tool", { type: "button", "aria-pressed": "false", text: "仅异常" });
  const btnCopy = el("button", "mbk-btn mbk-tool", { type: "button", text: "复制" });
  tools.append(btnErr, btnCopy);
  for (const act of actions || []) {
    if (!act || !act.label || typeof act.onClick !== "function") continue;
    const b = el("button", "mbk-btn mbk-tool", { type: "button", text: act.label, ...(act.title ? { title: act.title } : {}) });
    b.addEventListener("click", () => act.onClick());
    tools.append(b);
  }
  const follow = el("button", "mbk-btn mbk-follow", { type: "button", text: "回到最新 ↓" });
  pane.append(logs, guidePane, tools, follow);

  const petBar = el("div", "mbk-pet-bar");
  const petStage = el("button", "mbk-btn mbk-pet-stage", { type: "button", "aria-label": "摸摸小猫" });
  const canvas = el("canvas", "mbk-pet-canvas", { width: "58", height: "28" });
  petStage.append(canvas);
  const caption = el("div", "mbk-caption", { text: idleCaption });
  const pctEl = el("div", "mbk-pct");
  petBar.append(petStage, caption, pctEl);

  const progress = el("div", "mbk-progress");
  const progressFill = el("div", "mbk-progress-fill");
  progress.append(progressFill);

  viewport.append(pane, petBar, progress);
  screen.append(bar, peek, viewport);
  lid.append(cam, screen);
  const base = el("div", "mbk-base", { title: "按住拖动 · 双击归位" });
  const feet = el("div", "mbk-feet", { "aria-hidden": "true" });
  feet.append(el("span"), el("span"));
  root.append(lid, base, feet);

  const dock = el("button", "mbk-btn mbk-dock", { type: "button", "aria-label": `展开${label}` });
  const dockRing = ring("mbk-dock-ring");
  const dockDot = el("span", "mbk-dock-dot");
  const dockWrap = el("span", "mbk-dock-indicator");
  dockWrap.append(dockRing.svg, dockDot);
  const dockText = el("span", "mbk-dock-text", { text: idleIsland });
  dock.append(dockWrap, dockText);

  mount.append(root, dock);

  const pet = createPixelPet(canvas);

  /* ---------- 状态 ---------- */
  let mode = MODES.includes(store.get("mode")) ? store.get("mode") : defaultMode;
  let tab = "logs";
  let errorsOnly = false;
  let following = true;
  let lastMsg = "";
  let doneTimer = null;
  let snapTimer = null;
  let clampTimer = null;
  let lineCount = 0;
  let emptyRows = [];

  /* ---------- 指引 ---------- */
  function setGuide(steps = []) {
    guidePane.replaceChildren();
    steps.forEach((s, i) => {
      const row = el("div", "mbk-guide-step");
      const num = el("span", "mbk-guide-num", { text: String(i + 1) });
      const body = el("div");
      body.append(el("div", "mbk-guide-title", { text: s.title || "" }));
      if (s.sub) body.append(el("div", "mbk-guide-sub", { text: s.sub }));
      row.append(num, body);
      guidePane.append(row);
    });
    seg.hidden = steps.length === 0;
    if (!steps.length) setTab("logs");
  }

  function setTab(next) {
    tab = next === "guide" && !seg.hidden ? "guide" : "logs";
    root.dataset.tab = tab;
    segLogs.classList.toggle("is-active", tab === "logs");
    segGuide.classList.toggle("is-active", tab === "guide");
    segLogs.setAttribute("aria-selected", String(tab === "logs"));
    segGuide.setAttribute("aria-selected", String(tab === "guide"));
  }

  /* ---------- 空态摘要 ---------- */
  function setEmpty(rows = []) {
    emptyRows = rows;
    empty.replaceChildren();
    for (const r of rows) {
      const [k, v, tone] = Array.isArray(r) ? r : [r.k, r.v, r.tone];
      const row = el("div", "mbk-empty-row");
      row.append(el("span", "mbk-empty-k", { text: k }), el("span", `mbk-empty-v${tone ? ` is-${tone}` : ""}`, { text: v }));
      empty.append(row);
    }
    root.classList.toggle("has-empty", rows.length > 0);
  }

  /* ---------- 日志 ---------- */
  function tagStyle(tag) {
    const hue = TAG_HUES[tags[tag]] || TAG_HUES.gray;
    return `background:${hue[0]};color:${hue[1]}`;
  }

  function log(evt = {}) {
    const level = ["warn", "error", "success"].includes(evt.level) ? evt.level : "info";
    const tag = String(evt.tag || "SYS").slice(0, 12);
    const msg = String(evt.msg ?? "");
    const row = el("div", `mbk-line is-${level}`);
    const t = el("span", "mbk-ts", { text: hhmmss(evt.ts) });
    const g = el("span", "mbk-tag", { text: tag });
    g.setAttribute("style", tagStyle(tag));
    const m = el("span", "mbk-msg", { text: msg });
    row.append(t, g, m);
    logs.append(row);
    lineCount++;
    root.classList.add("has-logs");
    while (lineCount > maxLines) {
      const first = logs.querySelector(".mbk-line");
      if (!first) break;
      first.remove();
      lineCount--;
    }
    lastMsg = msg;
    peek.textContent = msg;
    if (following) logs.scrollTop = logs.scrollHeight;
    else follow.classList.add("is-visible");
  }

  function clear() {
    logs.querySelectorAll(".mbk-line").forEach((n) => n.remove());
    lineCount = 0;
    root.classList.remove("has-logs");
    follow.classList.remove("is-visible");
    following = true;
  }

  logs.addEventListener("scroll", () => {
    const atBottom = logs.scrollHeight - logs.scrollTop - logs.clientHeight < 18;
    following = atBottom;
    if (atBottom) follow.classList.remove("is-visible");
  });
  follow.addEventListener("click", () => {
    following = true;
    logs.scrollTo({ top: logs.scrollHeight, behavior: "smooth" });
    follow.classList.remove("is-visible");
  });
  btnErr.addEventListener("click", () => {
    errorsOnly = !errorsOnly;
    root.classList.toggle("is-errors-only", errorsOnly);
    btnErr.setAttribute("aria-pressed", String(errorsOnly));
  });
  btnCopy.addEventListener("click", async () => {
    const text = [...logs.querySelectorAll(".mbk-line")]
      .map((r) => [...r.children].map((c) => c.textContent).join("  "))
      .join("\n");
    try {
      await navigator.clipboard.writeText(text || "（暂无日志）");
      onToast("日志已复制");
    } catch {
      onToast("复制失败，请手动选择文本");
    }
  });

  /* ---------- 状态 / 灵动岛 ---------- */
  function setRing(r, pct) {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    r.bar.setAttribute("stroke-dashoffset", String(RING_C * (1 - p / 100)));
  }

  /**
   * @param {{mood?:string, island?:string, caption?:string, pct?:number|null, dock?:string}} s
   */
  function setStatus(s = {}) {
    const prev = root.dataset.mood;
    const mood = s.mood || prev || "idle";
    root.dataset.mood = mood;
    dock.dataset.mood = mood;
    pet.setMood(mood);
    if (s.island !== undefined) diText.textContent = s.island;
    if (s.caption !== undefined) caption.textContent = s.caption;
    if (s.dock !== undefined || s.island !== undefined) dockText.textContent = s.dock ?? s.island;

    const hasPct = typeof s.pct === "number" && Number.isFinite(s.pct);
    root.classList.toggle("has-pct", hasPct && BUSY_MOODS.has(mood));
    dock.classList.toggle("has-pct", hasPct && BUSY_MOODS.has(mood));
    if (hasPct) {
      setRing(diRing, s.pct);
      setRing(dockRing, s.pct);
      pctEl.textContent = `${Math.round(s.pct)}%`;
      progressFill.style.width = `${Math.max(0, Math.min(100, s.pct))}%`;
    } else if (s.pct === null || !BUSY_MOODS.has(mood)) {
      pctEl.textContent = "";
      progressFill.style.width = mood === "done" ? "100%" : BUSY_MOODS.has(mood) ? "" : "0%";
    }
    root.classList.toggle("is-indeterminate", BUSY_MOODS.has(mood) && !hasPct);

    if (mood === "done" && prev !== "done") {
      root.classList.remove("is-pop");
      void island.offsetWidth; // 重新触发动画
      root.classList.add("is-pop");
    }
    clearTimeout(doneTimer);
  }

  /** 完成后若干毫秒回到 idle 文案 */
  function settle(ms = 2400, idle = {}) {
    clearTimeout(doneTimer);
    doneTimer = setTimeout(() => {
      setStatus({ mood: "idle", island: idleIsland, caption: idleCaption, pct: null, ...idle });
    }, ms);
  }

  /* ---------- 模式 ---------- */
  function setMode(next, persist = true) {
    mode = MODES.includes(next) ? next : "mini";
    root.classList.toggle("is-collapsed", mode === "collapsed");
    root.classList.toggle("is-expanded", mode === "expanded");
    dock.classList.toggle("is-visible", mode === "collapsed");
    root.setAttribute("aria-hidden", String(mode === "collapsed"));
    if (persist) store.set("mode", mode);
    if (mode !== "collapsed") {
      // 打开 / 放大时按“最终尺寸”夹紧，过渡结束后再校一次，保证整机始终完整可见
      clamp(mode);
      requestAnimationFrame(() => clamp(mode));
      clearTimeout(clampTimer);
      clampTimer = setTimeout(() => clamp(mode), 380);
    }
  }

  btnClose.addEventListener("click", () => setMode("collapsed"));
  btnMin.addEventListener("click", () => setMode("collapsed"));
  btnZoom.addEventListener("click", () => setMode(mode === "expanded" ? "mini" : "expanded"));
  dock.addEventListener("click", () => setMode("mini"));
  segLogs.addEventListener("click", () => setTab("logs"));
  segGuide.addEventListener("click", () => setTab("guide"));
  petStage.addEventListener("click", () => pet.poke());

  if (hotkey) {
    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === hotkey) {
        e.preventDefault();
        setMode(mode === "collapsed" ? "mini" : "collapsed");
      }
    });
  }

  /* ---------- 拖拽 · 磁吸 · 记忆 ---------- */
  function place(left, top) {
    root.style.left = `${left}px`;
    root.style.top = `${top}px`;
    root.style.right = "auto";
    root.style.bottom = "auto";
  }

  /** 预期布局尺寸（不受收起动画 scale 或宽度过渡中值影响） */
  function expectedSize(targetMode = mode) {
    const targetW = Math.min(targetMode === "expanded" ? 480 : 368, Math.max(120, window.innerWidth - 16));
    const targetScreenH = Math.min(targetMode === "expanded" ? 300 : 224, Math.max(100, window.innerHeight - 150));
    const chromeH = Math.max(24, (root.offsetHeight && screen.offsetHeight ? root.offsetHeight - screen.offsetHeight : 36));
    const targetH = targetScreenH + chromeH;
    return {
      w: targetMode === "expanded" ? Math.max(root.offsetWidth || 0, targetW) : (root.offsetWidth || targetW),
      h: targetMode === "expanded" ? Math.max(root.offsetHeight || 0, targetH) : (root.offsetHeight || targetH),
    };
  }
  function size() {
    return expectedSize(mode);
  }
  function bounds(targetMode = mode) {
    const { w, h } = expectedSize(targetMode);
    return { maxL: Math.max(EDGE, window.innerWidth - w - EDGE), maxT: Math.max(EDGE, window.innerHeight - h - EDGE), w, h };
  }
  function clamp(targetMode = mode) {
    const { maxL, maxT, w, h } = bounds(targetMode);
    if (!root.style.left) {
      if (targetMode === "collapsed") return;
      const cssL = corner === "top-right" ? window.innerWidth - TOP_X - w : window.innerWidth - PAD_X - w;
      const cssT = corner === "top-right" ? TOP_Y : window.innerHeight - PAD_Y - h;
      if (cssL >= EDGE && cssT >= EDGE && cssL <= maxL && cssT <= maxT) return;
      place(Math.min(maxL, Math.max(EDGE, cssL)), Math.min(maxT, Math.max(EDGE, cssT)));
      return;
    }
    const l = parseFloat(root.style.left) || 0;
    const t = parseFloat(root.style.top) || 0;
    place(Math.min(maxL, Math.max(EDGE, l)), Math.min(maxT, Math.max(EDGE, t)));
  }

  function animateTo(left, top, after) {
    root.classList.add("is-snapping");
    place(left, top);
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      root.classList.remove("is-snapping");
      after?.();
    }, 380);
  }

  function home() {
    const { w, h } = expectedSize(mode);
    const targetL = Math.max(EDGE, window.innerWidth - w - (corner === "top-right" ? TOP_X : PAD_X));
    const targetT = corner === "top-right" ? Math.max(EDGE, TOP_Y) : Math.max(EDGE, window.innerHeight - h - PAD_Y);
    animateTo(targetL, targetT, () => {
      root.style.left = root.style.top = root.style.right = root.style.bottom = "";
      store.set("pos", null);
    });
    onToast("已回到默认位置");
  }

  let drag = null;
  function onDown(e) {
    if (e.button !== 0 || e.target.closest("button")) return;
    const r = root.getBoundingClientRect();
    root.classList.remove("is-snapping");
    place(r.left, r.top);
    drag = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, moved: false, id: e.pointerId, h: e.currentTarget };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    root.classList.add("is-dragging");
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    const { maxL, maxT } = bounds();
    place(Math.min(maxL, Math.max(EDGE, drag.l + dx)), Math.min(maxT, Math.max(EDGE, drag.t + dy)));
  }
  function onUp(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const moved = drag.moved;
    drag = null;
    root.classList.remove("is-dragging");
    if (!moved) return;
    const r = root.getBoundingClientRect();
    const { w, h } = size();
    const rightL = Math.max(EDGE, window.innerWidth - w - PAD_X);
    const bottomT = Math.max(EDGE, window.innerHeight - h - PAD_Y);
    const topT = 64;
    const corners = [
      [PAD_X, topT],
      [rightL, topT],
      [PAD_X, bottomT],
      [rightL, bottomT],
    ];
    const hit = corners.find(([l, t]) => Math.hypot(r.left - l, r.top - t) <= SNAP);
    if (hit) animateTo(hit[0], hit[1]);
    const fin = hit || [r.left, r.top];
    const { maxL, maxT } = bounds(mode);
    const clampedFin = [Math.min(maxL, Math.max(EDGE, fin[0])), Math.min(maxT, Math.max(EDGE, fin[1]))];
    store.set("pos", { l: clampedFin[0] / window.innerWidth, t: clampedFin[1] / window.innerHeight });
  }
  for (const h of [bar, base]) {
    h.addEventListener("pointerdown", onDown);
    h.addEventListener("pointermove", onMove);
    h.addEventListener("pointerup", onUp);
    h.addEventListener("pointercancel", onUp);
    h.addEventListener("lostpointercapture", onUp);
  }
  base.addEventListener("dblclick", home);
  bar.addEventListener("dblclick", (e) => {
    if (e.target.closest("button")) return;
    setMode(mode === "expanded" ? "mini" : "expanded");
  });
  root.addEventListener("transitionend", (e) => {
    if (e.target === root && (e.propertyName === "width" || e.propertyName === "transform")) clamp(mode);
  });
  window.addEventListener("resize", () => clamp(mode));

  /* ---------- 初始化 ---------- */
  setGuide(guide);
  setTab("logs");
  setEmpty([]);
  setMode(mode, false);
  const saved = store.get("pos");
  if (saved && typeof saved.l === "number") {
    requestAnimationFrame(() => {
      place(Math.round(saved.l * window.innerWidth), Math.round(saved.t * window.innerHeight));
      clamp("mini");
    });
  }
  requestAnimationFrame(() => root.classList.add("is-ready"));

  return {
    root,
    dock,
    setStatus,
    settle,
    log,
    clear,
    setEmpty,
    setGuide,
    setTab,
    setMode,
    home,
    poke: () => pet.poke(),
    get mode() {
      return mode;
    },
    get tab() {
      return tab;
    },
    get hasLogs() {
      return lineCount > 0;
    },
    get emptyRows() {
      return emptyRows;
    },
    get lastMessage() {
      return lastMsg;
    },
  };
}
