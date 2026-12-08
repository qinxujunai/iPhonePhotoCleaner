/**
 * 全局应用状态与格式化工具（V9：Apple Photos 对齐体验 + 悬浮即预览）
 */

export const state = {
  catalog: null,
  analysis: null,
  itemMap: new Map(),
  ocrMap: new Map(),
  ocrStatus: {
    running: false,
    indexedCount: 0,
    totalCount: 0,
    textHitCount: 0,
  },
  selectedIds: new Set(),
  hoveredId: null,
  lastClickedId: null,
  activeTab: "overview",
  search: "",
  sortByTab: {
    all: "newest",
    largeVideos: "largest",
    similarGroups: "reclaim",
    exactDuplicates: "reclaim",
    screenshots: "newest",
    blurryOrDark: "newest",
  },
  thumbSize: Number(localStorage.getItem("photo_cleaner_thumb_size") || "176"),
  themeMode: localStorage.getItem("photo_cleaner_theme_mode") || "auto", // "auto" | "light" | "dark"
  theme: "light",
  pageLimit: 120,
  flatOrderIds: [],
  previewId: null,
  consoleMode: localStorage.getItem("photo_cleaner_console_mode_v2") || "collapsed", // "collapsed" | "mini" | "expanded"
  termTab: "logs", // "logs" | "guide"
  usbConnected: false,
  usbDevices: [],
  daemonInfo: {},
  deviceStats: {
    totalFreedBytes: 0,
    totalFreedCount: 0,
    lastHardware: {},
  },
  daemonReady: false,
  daemonLocked: false,
  task: {
    running: false,
    kind: null,
    phase: "idle",
    current: 0,
    total: 0,
    startedAt: null,
    last_log: "",
    last_error: "",
  },
};

export const TABS = [
  { key: "overview", label: "总览", iconKey: "overview", section: "图库", desc: "" },
  { key: "all", label: "全部照片", iconKey: "library", section: "图库", desc: "" },
  { key: "largeVideos", label: "视频", iconKey: "video", section: "整理", desc: "" },
  { key: "similarGroups", label: "连拍", iconKey: "burst", section: "整理", desc: "" },
  { key: "exactDuplicates", label: "重复项", iconKey: "duplicate", section: "整理", desc: "" },
  { key: "screenshots", label: "截屏", iconKey: "screenshot", section: "整理", desc: "" },
  { key: "blurryOrDark", label: "模糊", iconKey: "blur", section: "整理", desc: "" },
];

export function fmtBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let idx = 0;
  let val = Number(bytes);
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return (idx >= 2 ? val.toFixed(2) : val.toFixed(0)) + " " + units[idx];
}

export function fmtDate(isoOrTs, tsFallback) {
  if (isoOrTs) {
    return String(isoOrTs).replace("T", " ").slice(0, 19);
  }
  if (tsFallback > 0) {
    return new Date(tsFallback * 1000).toLocaleString("zh-CN");
  }
  return "未知时间";
}

export function fmtMonthKey(isoOrTs, tsFallback) {
  if (isoOrTs && String(isoOrTs).length >= 7) {
    const s = String(isoOrTs);
    return `${s.slice(0, 4)} 年 ${Number(s.slice(5, 7))} 月`;
  }
  if (tsFallback > 0) {
    const d = new Date(tsFallback * 1000);
    return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`;
  }
  return "更早之前";
}

export function fmtDuration(sec) {
  if (!sec || sec <= 0) return "";
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}:${String(r).padStart(2, "0")}` : `${r}s`;
}

export function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
