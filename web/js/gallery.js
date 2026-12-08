/**
 * 画廊渲染：双段分组导航、苹果精选集拼贴总览、按月时间线与 Quick Look 审片
 */

import { refreshIdleConsoleStatus } from "./console.js";
import { icons } from "./icons.js";
import { escapeHtml, fmtBytes, fmtDate, fmtDuration, fmtMonthKey, state, TABS } from "./state.js";

let scrollObserver = null;
let activeVideoPollTimer = null;
let activeVideoProbeAbort = null;
let activeSpinnerDelayTimer = null;
let activePhotoBadgeTimer = null;
let activePhotoRetryTimer = null;
let activePrefetchTimer = null;
let activePhotoAbort = null;
let activePrefetchAbort = null;
let activePhotoObjectURL = null;
let activeQuickLookToken = 0;

export function getTabCounts() {
  const c = state.catalog;
  const a = state.analysis;
  if (!c || !a) return {};
  const activeAll = (c.items || []).filter((x) => !x.deleted).length;
  return {
    overview: activeAll,
    all: activeAll,
    largeVideos: (a.largeVideos || []).length,
    similarGroups: (a.similarGroups || []).length,
    exactDuplicates: (a.exactDuplicates || []).length,
    screenshots: (a.screenshots || []).length,
    blurryOrDark: (a.blurryOrDark || []).length,
  };
}

export function renderSidebar() {
  const c = state.catalog;
  const nav = document.getElementById("sidebarNav");
  const devName = document.getElementById("deviceName");
  const devCap = document.getElementById("deviceCapacity");
  const devCapSub = document.getElementById("deviceCapSub");
  const meterVideo = document.getElementById("meterVideo");
  const meterPhoto = document.getElementById("meterPhoto");
  const counts = getTabCounts();

  if (c) {
    if (devName) devName.textContent = c.deviceName || "iPhone";
    const total = Math.max(1, c.summary?.totalBytes || 1);
    const vPct = Math.round(((c.summary?.videoBytes || 0) / total) * 100);
    const pPct = Math.max(0, 100 - vPct);
    if (meterVideo) meterVideo.style.width = `${vPct}%`;
    if (meterPhoto) meterPhoto.style.width = `${pPct}%`;
    if (devCap) {
      devCap.innerHTML = `
        <span>照片与视频</span>
        <strong class="tabular" style="color:var(--text-primary); font-weight:600;">${fmtBytes(c.summary?.totalBytes ?? 0)}</strong>
      `;
    }
    if (devCapSub) {
      const pCnt = (c.summary?.photoCount ?? 0).toLocaleString();
      const vCnt = (c.summary?.videoCount ?? 0).toLocaleString();
      devCapSub.textContent = `${pCnt} 张照片，${vCnt} 个视频`;
    }
  }

  if (!nav) return;
  const sections = ["图库", "整理"];
  nav.innerHTML = sections.map((sec) => {
    const groupTabs = TABS.filter((t) => t.section === sec);
    const rows = groupTabs.map((t) => {
      const num = counts[t.key] ?? 0;
      const active = state.activeTab === t.key ? "active" : "";
      const iconSvg = icons[t.iconKey] || "";
      return `
        <button class="nav-item ${active}" data-tab="${t.key}" type="button">
          <span class="nav-item-left">
            <span class="nav-icon-slot">${iconSvg}</span>
            <span>${escapeHtml(t.label)}</span>
          </span>
          <span class="nav-badge tabular">${num}</span>
        </button>
      `;
    }).join("");
    return `<div class="nav-section-title">${sec}</div>${rows}`;
  }).join("");
}

const SORT_PRESETS = {
  flat: [
    { value: "newest", label: "按最新" },
    { value: "oldest", label: "按最早" },
    { value: "largest", label: "按大小" },
  ],
  largeVideos: [
    { value: "largest", label: "按大小" },
    { value: "longest", label: "按时长" },
    { value: "newest", label: "按最新" },
    { value: "oldest", label: "按最早" },
  ],
  groups: [
    { value: "reclaim", label: "按空间" },
    { value: "newest", label: "按最新" },
    { value: "oldest", label: "按最早" },
  ],
};

function getSortPresetForTab(tabKey) {
  if (tabKey === "largeVideos") return SORT_PRESETS.largeVideos;
  if (tabKey === "similarGroups" || tabKey === "exactDuplicates") return SORT_PRESETS.groups;
  return SORT_PRESETS.flat;
}

export function renderSortOptions() {
  const wrap = document.getElementById("sortMenuWrap");
  const labelEl = document.getElementById("sortTriggerLabel");
  const menuEl = document.getElementById("sortMenuPopover");
  if (!wrap || !labelEl || !menuEl) return;

  const options = getSortPresetForTab(state.activeTab);
  const current = state.sortByTab[state.activeTab] || options[0].value;
  const matched = options.find((o) => o.value === current) || options[0];
  state.sortByTab[state.activeTab] = matched.value;

  labelEl.textContent = matched.label;
  menuEl.innerHTML = options.map((o) => {
    const active = o.value === matched.value;
    return `
      <button class="glass-menu-item ${active ? "active" : ""}" type="button" role="option" aria-selected="${active}" data-sort-value="${o.value}">
        <span>${escapeHtml(o.label)}</span>
        <span class="glass-menu-check">${active ? icons.check : ""}</span>
      </button>
    `;
  }).join("");
}

const CJK_TOKEN_RE = /^[\u4e00-\u9fff]{2,8}$/;
const CJK_CHAR_RE = /[\u4e00-\u9fff]/;

function fuzzyFindInOcr(ocrText, token) {
  if (!ocrText || !token) return -1;
  const lower = ocrText.toLowerCase();
  const exactPos = lower.indexOf(token);
  if (exactPos !== -1) return exactPos;

  // 仅对连续 2~8 个中文汉字启动 1 字错别字滑动窗口容错，避免短数字/英文噪音召回
  if (!CJK_TOKEN_RE.test(token)) return -1;
  const len = token.length;
  if (lower.length < len) return -1;

  for (let i = 0; i <= lower.length - len; i++) {
    let mismatches = 0;
    let cjkMatched = 0;
    for (let k = 0; k < len; k++) {
      const ch = lower[i + k];
      if (!CJK_CHAR_RE.test(ch)) {
        mismatches = 99;
        break;
      }
      if (ch === token[k]) {
        cjkMatched++;
      } else {
        mismatches++;
        if (mismatches > 1) break;
      }
    }
    if (mismatches <= 1 && cjkMatched >= len - 1) {
      return i;
    }
  }
  return -1;
}

export function itemMatchesFilter(item) {
  if (!item || item.deleted) return false;
  if (state.search) {
    const tokens = state.search.split(/\s+/).filter(Boolean);
    if (tokens.length > 0) {
      const typeWords = item.mediaType === "video" ? "视频 video" : (item.isScreenshot ? "照片 截图 screenshot" : "照片 photo");
      const ocrText = state.ocrMap.get(item.id) || "";
      const baseHay = `${item.name} ${item.folder} ${item.creationDate} ${typeWords}`.toLowerCase();
      for (const tok of tokens) {
        if (baseHay.includes(tok)) continue;
        if (fuzzyFindInOcr(ocrText, tok) !== -1) continue;
        return false;
      }
    }
  }
  return true;
}

export function getOcrMatchSnippet(id, query) {
  if (!query) return "";
  const ocrText = state.ocrMap.get(id) || "";
  if (!ocrText) return "";
  const tokens = query.split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    const pos = fuzzyFindInOcr(ocrText, tok);
    if (pos !== -1) {
      const start = Math.max(0, pos - 12);
      const end = Math.min(ocrText.length, pos + tok.length + 20);
      const prefix = start > 0 ? "…" : "";
      const suffix = end < ocrText.length ? "…" : "";
      return prefix + ocrText.slice(start, end).trim() + suffix;
    }
  }
  return "";
}

export function getFlatItemsForCurrentTab() {
  const c = state.catalog;
  const a = state.analysis;
  if (!c || !a) return [];
  let list = [];
  if (state.activeTab === "largeVideos") list = (a.largeVideos || []).filter(itemMatchesFilter);
  else if (state.activeTab === "screenshots") list = (a.screenshots || []).filter(itemMatchesFilter);
  else if (state.activeTab === "blurryOrDark") list = (a.blurryOrDark || []).filter(itemMatchesFilter);
  else if (state.activeTab === "all") list = (c.items || []).filter(itemMatchesFilter);
  else return [];

  const sortKey = state.sortByTab[state.activeTab] || "newest";
  const sorted = [...list];
  if (sortKey === "largest") {
    sorted.sort((x, y) => Number(y.fileSize || 0) - Number(x.fileSize || 0));
  } else if (sortKey === "longest") {
    sorted.sort((x, y) => Number(y.duration || 0) - Number(x.duration || 0));
  } else if (sortKey === "oldest") {
    sorted.sort((x, y) => Number(x.creationTimestamp || 0) - Number(y.creationTimestamp || 0));
  } else {
    sorted.sort((x, y) => Number(y.creationTimestamp || 0) - Number(x.creationTimestamp || 0));
  }
  return sorted;
}

function fmtCompactVideoSize(bytes) {
  const b = Number(bytes || 0);
  if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (b >= 1024 * 1024) return `${Math.round(b / (1024 * 1024))} MB`;
  return fmtBytes(b);
}

function buildTileHtml(item, opts = {}) {
  const full = state.itemMap.get(item.id) || item;
  const selected = state.selectedIds.has(item.id);
  const hasThumb = full.hasThumb;
  const thumbSrc = `/data/thumbs/${encodeURIComponent(item.id)}.jpg`;

  const keepHtml = opts.recommendedKeep
    ? `<span class="tile-keep-tag">${opts.groupKind === "exact" ? "原片" : "最佳"}</span>`
    : "";
  const isVideo = full.mediaType === "video";
  const videoSize = Number(full.fileSize || item.fileSize || 0);
  const sizeTierClass = videoSize >= 1024 * 1024 * 1024
    ? "tier-giant"
    : (videoSize >= 300 * 1024 * 1024 ? "tier-large" : "");
  const videoSizeHtml = isVideo
    ? `<span class="tile-size-badge tabular ${sizeTierClass}">${videoSize >= 1024 * 1024 * 1024 ? '<span class="tier-dot"></span>' : ""}${fmtCompactVideoSize(videoSize)}</span>`
    : "";
  const durationHtml = isVideo
    ? `<span class="tile-duration tabular">${icons.play}${full.duration > 0 ? fmtDuration(full.duration) : "视频"}</span>`
    : "";

  return `
    <div class="photo-tile ${selected ? "selected" : ""} ${opts.recommendedKeep ? "keep" : ""}" data-id="${item.id}">
      ${hasThumb
        ? `<img loading="lazy" src="${thumbSrc}" alt="${escapeHtml(item.name)}" />`
        : `<div style="padding:14px;color:var(--text-tertiary);font-size:12px;">${escapeHtml(item.name)}</div>`}
      ${keepHtml}
      ${videoSizeHtml}
      ${durationHtml}
      <button class="tile-check" type="button" data-action="check" data-id="${item.id}" title="勾选">${icons.check}</button>
      <div class="tile-hover-bar">
        <span class="tabular">${fmtBytes(item.fileSize)}</span>
        <button class="tile-zoom-btn" type="button" data-action="zoom" data-id="${item.id}">预览</button>
      </div>
    </div>
  `;
}

export function syncTileSelectionDOM(id) {
  const selected = state.selectedIds.has(id);
  document.querySelectorAll(`.photo-tile[data-id="${id}"]`).forEach((tile) => {
    tile.classList.toggle("selected", selected);
    const metaLabel = tile.parentElement?.querySelector(".member-dup-label");
    if (metaLabel) {
      metaLabel.classList.toggle("is-selected", selected);
      metaLabel.textContent = selected ? "待删" : (metaLabel.dataset.defaultText || "副本");
    }
  });
}

export function updateFloatingIsland() {
  const island = document.getElementById("floatingIsland");
  const countEl = document.getElementById("selectedCount");
  const bytesEl = document.getElementById("selectedBytes");
  if (!island || !countEl || !bytesEl) return;

  let bytes = 0;
  for (const id of state.selectedIds) {
    const it = state.itemMap.get(id);
    if (it) bytes += Number(it.fileSize || 0);
  }
  countEl.textContent = String(state.selectedIds.size);
  bytesEl.textContent = fmtBytes(bytes);
  island.classList.toggle("visible", state.selectedIds.size > 0);
  refreshIdleConsoleStatus();
}

export function toggleItemSelection(id, shiftKey = false) {
  if (shiftKey && state.lastClickedId && state.flatOrderIds.length > 0) {
    const idxA = state.flatOrderIds.indexOf(state.lastClickedId);
    const idxB = state.flatOrderIds.indexOf(id);
    if (idxA !== -1 && idxB !== -1) {
      const start = Math.min(idxA, idxB);
      const end = Math.max(idxA, idxB);
      const shouldSelect = !state.selectedIds.has(id);
      for (let i = start; i <= end; i++) {
        const targetId = state.flatOrderIds[i];
        if (shouldSelect) state.selectedIds.add(targetId);
        else state.selectedIds.delete(targetId);
        syncTileSelectionDOM(targetId);
      }
      state.lastClickedId = id;
      updateFloatingIsland();
      return;
    }
  }

  if (state.selectedIds.has(id)) {
    state.selectedIds.delete(id);
  } else {
    state.selectedIds.add(id);
  }
  state.lastClickedId = id;
  syncTileSelectionDOM(id);
  updateFloatingIsland();
}

function buildCollageHtml(previewItems, emptyIconKey, emptyColor, emptyText) {
  const valid = (previewItems || []).filter((it) => {
    const full = state.itemMap.get(it.id) || it;
    return full && !full.deleted && full.hasThumb;
  });

  if (valid.length === 0) {
    return `
      <div class="collage-wrap empty">
        <span style="color:${emptyColor};">${icons[emptyIconKey] || icons.overview}</span>
        <span>${escapeHtml(emptyText)}</span>
      </div>
    `;
  }

  if (valid.length < 3) {
    return `
      <div class="collage-wrap single">
        <div class="collage-slot">
          <img loading="lazy" src="/data/thumbs/${encodeURIComponent(valid[0].id)}.jpg" alt="" />
        </div>
      </div>
    `;
  }

  return `
    <div class="collage-wrap">
      <div class="collage-slot main">
        <img loading="lazy" src="/data/thumbs/${encodeURIComponent(valid[0].id)}.jpg" alt="" />
      </div>
      <div class="collage-slot">
        <img loading="lazy" src="/data/thumbs/${encodeURIComponent(valid[1].id)}.jpg" alt="" />
      </div>
      <div class="collage-slot">
        <img loading="lazy" src="/data/thumbs/${encodeURIComponent(valid[2].id)}.jpg" alt="" />
      </div>
    </div>
  `;
}

function renderOverview(area) {
  const cs = state.catalog.summary;
  const as = state.analysis.summary;
  const totalBytes = Math.max(1, cs.totalBytes || 1);

  const dupBytes = (as.exactDuplicateReclaimBytes || 0) + (as.similarReclaimBytes || 0);
  const shotBytes = as.screenshotBytes || 0;
  const videoBytes = cs.videoBytes || 0;
  const otherPhotoBytes = Math.max(0, (cs.totalBytes || 0) - videoBytes - shotBytes - dupBytes);

  const videoPct = (videoBytes / totalBytes) * 100;
  const shotPct = (shotBytes / totalBytes) * 100;
  const dupPct = (dupBytes / totalBytes) * 100;
  const normalPhotoPct = Math.max(0, 100 - videoPct - shotPct - dupPct);

  const reclaimTotal = dupBytes + shotBytes;

  const simPreview = (state.analysis.similarGroups || []).flatMap((g) => g.members || []).slice(0, 6);
  const exactPreview = (state.analysis.exactDuplicates || []).flatMap((g) => g.members || []).slice(0, 6);

  const neutral = "var(--text-tertiary)";
  const collections = [
    {
      tab: "largeVideos",
      title: "视频",
      sub: `共 ${fmtBytes(as.largeVideoBytes)}`,
      count: `${as.largeVideoCount}`,
      previews: (state.analysis.largeVideos || []).slice(0, 4),
      emptyIcon: "video",
      emptyColor: neutral,
      emptyText: "暂无视频",
    },
    {
      tab: "similarGroups",
      title: "连拍",
      sub: as.similarReclaimBytes > 0 ? `可释放 ${fmtBytes(as.similarReclaimBytes)}` : "连拍冗余",
      count: `${as.similarGroupCount} 组`,
      previews: simPreview,
      emptyIcon: "burst",
      emptyColor: neutral,
      emptyText: "无相似连拍",
    },
    {
      tab: "exactDuplicates",
      title: "重复项",
      sub: as.exactDuplicateReclaimBytes > 0 ? `可释放 ${fmtBytes(as.exactDuplicateReclaimBytes)}` : "重复副本",
      count: `${as.exactDuplicateGroupCount} 组`,
      previews: exactPreview,
      emptyIcon: "duplicate",
      emptyColor: neutral,
      emptyText: "无重复项",
    },
    {
      tab: "screenshots",
      title: "截屏",
      sub: `共 ${fmtBytes(as.screenshotBytes)}`,
      count: `${as.screenshotCount}`,
      previews: (state.analysis.screenshots || []).slice(0, 4),
      emptyIcon: "screenshot",
      emptyColor: neutral,
      emptyText: "无截屏",
    },
    {
      tab: "blurryOrDark",
      title: "模糊",
      sub: `共 ${fmtBytes(as.blurryOrDarkBytes)}`,
      count: `${as.blurryOrDarkCount}`,
      previews: (state.analysis.blurryOrDark || []).slice(0, 4),
      emptyIcon: "blur",
      emptyColor: neutral,
      emptyText: "画质良好",
    },
  ];

  area.innerHTML = `
    <div class="overview-hero">
      <div class="overview-hero-top">
        <div>
          <div style="font-size:12.5px; color:var(--text-secondary); margin-bottom:4px;">相册储存空间</div>
          <h2 class="tabular">${fmtBytes(cs.totalBytes)} <span style="font-size:14px; font-weight:500; color:var(--text-secondary);">· ${cs.totalCount.toLocaleString()} 项</span></h2>
        </div>
        <div class="overview-reclaim-badge ${reclaimTotal > 0 ? "has-reclaim" : ""}">
          ${reclaimTotal > 0 ? `<span class="reclaim-dot"></span>可释放 <strong class="tabular">${fmtBytes(reclaimTotal)}</strong>` : "空间整洁"}
        </div>
      </div>
      <div class="storage-bar">
        <div class="storage-seg" style="width:${videoPct.toFixed(2)}%; background: var(--bar-video);"></div>
        <div class="storage-seg" style="width:${normalPhotoPct.toFixed(2)}%; background: var(--bar-photo);"></div>
        <div class="storage-seg" style="width:${shotPct.toFixed(2)}%; background: var(--bar-screenshot);"></div>
        <div class="storage-seg" style="width:${dupPct.toFixed(2)}%; background: var(--bar-reclaim);"></div>
      </div>
      <div class="storage-legend">
        <span class="legend-item"><span class="legend-dot" style="background:var(--bar-video)"></span>视频 ${fmtBytes(videoBytes)}</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--bar-photo)"></span>照片 ${fmtBytes(otherPhotoBytes)}</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--bar-screenshot)"></span>截屏 ${fmtBytes(shotBytes)}</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--bar-reclaim)"></span>重复与连拍 ${fmtBytes(dupBytes)}</span>
      </div>
    </div>

    <div class="collection-grid">
      ${collections.map((c) => `
        <div class="collection-card ${c.tab === "largeVideos" ? "hero-card" : ""}" data-jump-tab="${c.tab}">
          ${buildCollageHtml(c.previews, c.emptyIcon, c.emptyColor, c.emptyText)}
          <div class="collection-meta">
            <div>
              <div class="collection-title">${escapeHtml(c.title)}</div>
              <div class="collection-sub tabular">${escapeHtml(c.sub)}</div>
            </div>
            <div class="collection-count tabular">${escapeHtml(c.count)}</div>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

function fmtDecimalStorage(bytes) {
  const n = Number(bytes || 0);
  if (n <= 0) return "0 GB";
  if (n >= 1_000_000_000_000) return `${(n / 1_000_000_000_000).toFixed(2)} TB`;
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)} GB`;
  return `${(n / 1_000_000).toFixed(0)} MB`;
}

export function renderDevicePopover() {
  const pop = document.getElementById("devicePopover");
  if (!pop) return;

  const c = state.catalog;
  const usbDev = (state.usbDevices || [])[0] || {};
  const dInfo = state.daemonInfo || {};
  const lastHw = state.deviceStats?.lastHardware || {};
  const diag = state.deviceStats?.diagnostics?.ok ? state.deviceStats.diagnostics : null;

  const catalogBytes = Math.max(0, Number(c?.summary?.totalBytes || 0));
  const videoBytes = Math.max(0, Number(c?.summary?.videoBytes || 0));
  const photoBytes = Math.max(0, catalogBytes - videoBytes);

  // 1. 顶部纯硬件身份头
  const modelName = diag?.device?.modelName || c?.deviceName || "iPhone";
  const chip = usbDev.chip || lastHw.chip || "";
  const iosLine = diag?.device?.productVersion
    ? `iOS ${diag.device.productVersion}${diag.device.buildVersion ? ` · ${diag.device.buildVersion}` : ""}`
    : (state.usbConnected ? "正在读取系统与硬件参数…" : "连接 iPhone 后生成验机报告");
  const liveTagHtml = state.usbConnected
    ? `<span class="hw-conn-badge is-live"><span class="hw-conn-dot"></span>USB 直连</span>`
    : (diag ? `<span class="hw-conn-badge">历史快照</span>` : "");

  // 2. 机身存储卡（Apple 设置 1000 进制对齐）
  let storageHtml = "";
  const st = diag?.storage;
  if (st && (st.nominalCapacityGb > 0 || st.totalDiskCapacity > 0)) {
    const nominalBytes = st.nominalCapacityGb > 0
      ? st.nominalCapacityGb * 1_000_000_000
      : st.totalDiskCapacity;
    const availBytes = Math.max(0, Number(st.availableBytes || 0));
    const usedTotal = Math.max(0, nominalBytes - availBytes);
    const mediaInTotal = Math.min(usedTotal, Math.max(catalogBytes, Number(st.photoUsage || 0)));
    const vidSegBytes = Math.min(mediaInTotal, videoBytes);
    const phoSegBytes = Math.max(0, Math.min(mediaInTotal - vidSegBytes, photoBytes));
    const otherSegBytes = Math.max(0, usedTotal - vidSegBytes - phoSegBytes);

    const vidPct = Math.max(0, (vidSegBytes / Math.max(1, nominalBytes)) * 100);
    const phoPct = Math.max(0, (phoSegBytes / Math.max(1, nominalBytes)) * 100);
    const otherPct = Math.max(0, (otherSegBytes / Math.max(1, nominalBytes)) * 100);
    const availRatio = availBytes / Math.max(1, nominalBytes);
    const usedPctLabel = nominalBytes > 0 ? ((usedTotal / nominalBytes) * 100).toFixed(1) : "0.0";
    const isLowSpace = availRatio < 0.15;

    storageHtml = `
      <div class="diag-card">
        <div class="diag-card-top">
          <span class="diag-card-title">机身存储 · ${escapeHtml(st.nominalCapacityLabel || fmtDecimalStorage(nominalBytes))}</span>
          <span class="diag-card-emphasis tabular ${isLowSpace ? "is-warn" : ""}">可用 ${escapeHtml(fmtDecimalStorage(availBytes))}</span>
        </div>
        <div class="diag-storage-bar" role="img" aria-label="整机存储分布">
          ${vidPct > 0.3 ? `<span class="diag-seg seg-video" style="width:${vidPct.toFixed(2)}%"></span>` : ""}
          ${phoPct > 0.3 ? `<span class="diag-seg seg-photo" style="width:${phoPct.toFixed(2)}%"></span>` : ""}
          ${otherPct > 0.3 ? `<span class="diag-seg seg-other" style="width:${otherPct.toFixed(2)}%"></span>` : ""}
        </div>
        <div class="diag-storage-meta tabular">
          <span>已用 ${escapeHtml(fmtDecimalStorage(usedTotal))} (${usedPctLabel}%)</span>
          ${catalogBytes > 0 ? `<span>相册 ${escapeHtml(fmtBytes(catalogBytes))}</span>` : ""}
        </div>
      </div>
    `;
  }

  // 3. 电池深度报告卡（2×2 爱思级专业布局 + 精细健康进度条）
  let batteryHtml = "";
  const bat = diag?.battery;
  if (bat && bat.available) {
    const hasHealth = typeof bat.healthPercent === "number" && bat.healthPercent > 0;
    const healthPct = hasHealth ? Number(bat.healthPercent) : 0;
    const healthDisplay = hasHealth ? `${healthPct.toFixed(1)}%` : "--";
    let batTone = "good";
    let batTagText = "极佳";
    if (hasHealth) {
      if (healthPct >= 90) {
        batTone = "good";
        batTagText = "极佳";
      } else if (healthPct >= 80) {
        batTone = "blue";
        batTagText = "良好";
      } else {
        batTone = "warn";
        batTagText = "建议维护";
      }
    }

    const cycleVal = bat.cycleCount !== undefined && bat.cycleCount !== null ? `${bat.cycleCount} 次` : "--";
    const actualMah = bat.actualMaxCapacity ? `${Number(bat.actualMaxCapacity).toLocaleString()} mAh` : "--";
    const designMahSub = bat.designCapacity ? `设计 ${Number(bat.designCapacity).toLocaleString()} mAh` : "实际最大容量";

    const livePct = (state.usbConnected && dInfo.batteryAvailable && Number(dInfo.batteryLevel || 0) > 0)
      ? Number(dInfo.batteryLevel)
      : (bat.currentCapacity ?? (Number(lastHw.batteryLevel || 0) || null));
    const isChargingNow = Boolean(state.usbConnected && bat.isCharging);
    const boltSvg = isChargingNow ? `<span class="charge-bolt-icon">${icons.boltMini}</span>` : "";
    const pctHtml = livePct !== null ? `<span class="tabular">${livePct}%</span>${boltSvg}` : "--";

    const sysWatts = Number(bat.systemPowerInMw || 0) > 0 ? (Number(bat.systemPowerInMw) / 1000) : 0;
    const batWatts = (bat.voltageMv && bat.instantAmperageMa)
      ? (Math.abs(Number(bat.voltageMv) * Number(bat.instantAmperageMa)) / 1_000_000)
      : 0;
    const realWatts = sysWatts >= 1.0 ? sysWatts : batWatts;
    const voltText = bat.voltageMv ? `${(Number(bat.voltageMv) / 1000).toFixed(2)}V` : "";
    const tempText = typeof bat.temperatureC === "number" ? `${bat.temperatureC.toFixed(1)}°C` : "";

    let powerSub = "当前电量";
    if (isChargingNow) {
      const wStr = realWatts >= 1.0 ? `${realWatts.toFixed(1)}W` : (bat.adapterWatts ? `${bat.adapterWatts}W` : "充电中");
      powerSub = [wStr, voltText].filter(Boolean).join(" · ");
    } else if (tempText || voltText) {
      powerSub = [tempText, voltText].filter(Boolean).join(" · ");
    }

    const mfrName = bat.manufacturer || (bat.manufacturerCode ? `编码 ${bat.manufacturerCode}` : "原厂电芯");
    const mfrSub = bat.manufacturer && bat.manufacturerCode ? `电芯 · ${bat.manufacturerCode}` : "电池厂商";

    batteryHtml = `
      <div class="diag-card">
        <div class="diag-card-top">
          <span class="diag-card-title">电池健康</span>
          <span class="diag-bat-hero tabular">
            <strong>${escapeHtml(healthDisplay)}</strong>
            ${hasHealth ? `<span class="hw-tag ${batTone}">${batTagText}</span>` : ""}
          </span>
        </div>
        ${hasHealth ? `
          <div class="diag-bat-bar" aria-hidden="true">
            <span class="diag-bat-fill tone-${batTone}" style="width:${Math.min(100, Math.max(4, healthPct)).toFixed(1)}%"></span>
          </div>
        ` : ""}
        <div class="diag-bat-grid-2x2 tabular">
          <div class="diag-bat-cell">
            <div class="diag-bat-val">${escapeHtml(cycleVal)}</div>
            <div class="diag-bat-key">充电循环</div>
          </div>
          <div class="diag-bat-cell">
            <div class="diag-bat-val">${escapeHtml(actualMah)}</div>
            <div class="diag-bat-key">${escapeHtml(designMahSub)}</div>
          </div>
          <div class="diag-bat-cell">
            <div class="diag-bat-val ${isChargingNow ? "is-charging" : ""}">${pctHtml}</div>
            <div class="diag-bat-key">${escapeHtml(powerSub)}</div>
          </div>
          <div class="diag-bat-cell">
            <div class="diag-bat-val">${escapeHtml(mfrName)}</div>
            <div class="diag-bat-key">${escapeHtml(mfrSub)}</div>
          </div>
        </div>
      </div>
    `;
  } else {
    batteryHtml = `
      <div class="diag-empty-hint">${state.usbConnected ? "请解锁手机并点击「信任此电脑」以读取完整硬件参数" : "连接并信任此电脑后，将展示电池健康、屏幕厂商与存储参数"}</div>
    `;
  }

  // 4. 核心硬件档案行（屏幕面板 / 闪存硬盘 / 后置镜头 / 前置镜头 / 销售版本）
  const specRows = [];
  if (diag?.display?.panelCode) {
    const dispLabel = diag.display.manufacturer && diag.display.manufacturer !== "原厂未知"
      ? diag.display.manufacturer
      : "原厂面板";
    specRows.push({
      k: "屏幕面板",
      v: `<span>${escapeHtml(dispLabel)}</span><span class="hw-code-pill">${escapeHtml(diag.display.panelCode)}</span>`,
    });
  }
  if (diag?.nand && (diag.nand.manufacturer || diag.nand.model || diag.nand.cellType)) {
    const nandDesc = [diag.nand.manufacturer, diag.nand.cellType].filter(Boolean).join(" · ")
      || diag.nand.manufacturerHex
      || "原厂闪存";
    const nandCode = diag.nand.model || diag.nand.chipId || "";
    specRows.push({
      k: "闪存硬盘",
      v: `<span>${escapeHtml(nandDesc)}</span>${nandCode ? `<span class="hw-code-pill">${escapeHtml(nandCode)}</span>` : ""}`,
    });
  }
  const renderCamChip = (m) => {
    const vendorText = m.manufacturer || m.code;
    const codeHtml = m.manufacturer ? `<span class="hw-cam-code">${escapeHtml(m.code)}</span>` : "";
    return `<span class="hw-cam-chip"><span class="hw-cam-pos">${escapeHtml(m.label)}</span><span class="hw-cam-vendor">${escapeHtml(vendorText)}</span>${codeHtml}</span>`;
  };
  const backCams = [
    diag?.cameras?.backWide,
    diag?.cameras?.backUltraWide,
    diag?.cameras?.backTele,
  ].filter(Boolean);
  if (backCams.length > 0) {
    const warnHtml = diag?.cameras?.validationPassed === false
      ? `<span class="hw-badge-warn">校验异常</span>`
      : "";
    specRows.push({
      k: "后置镜头",
      v: `<span class="hw-cam-chips">${backCams.map(renderCamChip).join("")}${warnHtml}</span>`,
    });
  }
  if (diag?.cameras?.front) {
    const front = diag.cameras.front;
    const frontVendor = front.manufacturer || "原厂模组";
    specRows.push({
      k: "前置镜头",
      v: `<span>${escapeHtml(frontVendor)}</span><span class="hw-code-pill">${escapeHtml(front.code)}</span>`,
    });
  }
  if (diag?.device?.regionLabel || diag?.device?.saleType || diag?.device?.modelFull) {
    const saleDesc = `${diag.device.regionLabel || ""}${diag.device.saleType || ""}` || diag.device.regionInfo || "";
    const modelCode = diag.device.modelFull || diag.device.modelNumber || "";
    specRows.push({
      k: "销售版本",
      v: `${saleDesc ? `<span>${escapeHtml(saleDesc)}</span>` : ""}${modelCode ? `<span class="hw-code-pill">${escapeHtml(modelCode)}</span>` : ""}`,
    });
  }

  const specsHtml = specRows.length > 0
    ? `
      <div class="hw-spec-list">
        ${specRows.map((r) => `
          <div class="hw-spec-row">
            <span class="hw-spec-k">${r.k}</span>
            <span class="hw-spec-v tabular">${r.v}</span>
          </div>
        `).join("")}
      </div>
    `
    : "";

  pop.innerHTML = `
    <div class="hw-hero">
      <div class="hw-hero-main">
        <div class="diag-model-row">
          <span class="diag-model-name">${escapeHtml(modelName)}</span>
          ${chip ? `<span class="hw-tag chip">${escapeHtml(chip)}</span>` : ""}
        </div>
        <div class="diag-model-sub tabular">${escapeHtml(iosLine)}</div>
      </div>
      ${liveTagHtml}
    </div>

    ${storageHtml}
    ${batteryHtml}
    ${specsHtml}
  `;
}

export function syncSubToolbarState() {
  if (state.activeTab !== "similarGroups" && state.activeTab !== "exactDuplicates") return;
  const btn = document.querySelector('#subToolbar [data-action]');
  if (!btn) return;
  const rawGroups = state.activeTab === "similarGroups"
    ? (state.analysis?.similarGroups || [])
    : (state.analysis?.exactDuplicates || []);
  const filtered = rawGroups.filter((g) => (g.members || []).some((m) => itemMatchesFilter(m)));
  const sug = [];
  for (const g of filtered) {
    for (const m of g.members || []) {
      if (!(state.itemMap.get(m.id)?.deleted) && m.suggestedDelete) sug.push(m.id);
    }
  }
  const allSel = sug.length > 0 && sug.every((id) => state.selectedIds.has(id));
  btn.dataset.action = allSel ? "deselect-tab" : "select-suggested";
  btn.className = allSel ? "" : "primary";
  btn.textContent = allSel ? "取消全选" : `全选多余项 (${sug.length})`;
}

export function syncMonthToggleButtons() {
  document.querySelectorAll(".month-section").forEach((section) => {
    const btn = section.querySelector('[data-action="month-toggle"]');
    if (!btn) return;
    const tiles = Array.from(section.querySelectorAll(".photo-tile"));
    const allSel = tiles.length > 0 && tiles.every((t) => state.selectedIds.has(t.dataset.id));
    btn.textContent = allSel ? "取消本月" : "全选本月";
  });
}

function resolveKeepReason(group, member) {
  const shortMap = {
    "已编辑精修": "已编辑",
    "原图分辨率更高": "高分辨率",
    "原图画质更高": "高画质",
    "最早原片": "原片",
    "未闭眼 · 神态更自然": "神态佳",
    "神态更自然": "神态佳",
    "神态自然 · 更清晰": "神态佳",
    "人物对焦更清晰": "更清晰",
    "主体对焦更清晰": "更清晰",
    "画面最清晰": "更清晰",
    "画面更清晰": "更清晰",
    "构图与观感更佳": "观感佳",
    "构图清晰度俱佳": "观感佳",
    "构图更佳": "观感佳",
    "曝光与色彩更自然": "曝光佳",
    "画质与分辨率更高": "高画质",
    "画质细节更完整": "高画质",
    "综合表现最佳": "首选",
    "综合画质最佳": "首选",
    "人像综合最佳": "首选",
  };
  if (member.keepReason) return shortMap[member.keepReason] || member.keepReason;
  const members = group?.members || [];
  if (group?.kind === "exact") {
    const sizes = members.map((x) => Number(x.fileSize || 0));
    const minSz = sizes.length > 0 ? Math.min(...sizes) : 0;
    return Number(member.fileSize || 0) > minSz * 1.03 ? "高画质" : "原片";
  }
  const sharps = members.map((x) => Number(x.sharpness || 0));
  const maxSharp = sharps.length > 0 ? Math.max(...sharps) : 0;
  return Number(member.sharpness || 0) >= maxSharp * 0.96 ? "更清晰" : "首选";
}

function setupLazySentinel(hasMore, shown, total) {
  if (scrollObserver) {
    scrollObserver.disconnect();
    scrollObserver = null;
  }
  const sentinel = document.getElementById("scrollSentinel");
  if (!sentinel) return;
  if (!hasMore) {
    sentinel.textContent = total > 0 ? `已显示全部 ${total} 项` : "";
    return;
  }
  sentinel.textContent = `向下滚动继续加载（已显示 ${shown} / ${total}）...`;
  scrollObserver = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      state.pageLimit += 120;
      renderGallery();
    }
  }, { rootMargin: "220px" });
  scrollObserver.observe(sentinel);
}

export function renderGallery() {
  const area = document.getElementById("contentArea");
  const subBar = document.getElementById("subToolbar");
  const viewTitle = document.getElementById("viewTitle");
  if (!area || !subBar) return;

  const currentTabObj = TABS.find((t) => t.key === state.activeTab) || TABS[0];
  if (viewTitle) viewTitle.textContent = currentTabObj.label;

  const hideGalleryControls = !state.catalog || !state.analysis || state.activeTab === "overview";
  const sortWrap = document.getElementById("sortMenuWrap");
  sortWrap?.classList.toggle("toolbar-control-hidden", hideGalleryControls);
  if (hideGalleryControls) {
    document.getElementById("sortMenuPopover")?.classList.remove("open");
    document.getElementById("sortTriggerBtn")?.setAttribute("aria-expanded", "false");
  }
  document.querySelector(".zoom-control")?.classList.toggle("toolbar-control-hidden", hideGalleryControls);
  if (!hideGalleryControls) renderSortOptions();

  if (!state.catalog || !state.analysis) {
    subBar.innerHTML = "";
    area.innerHTML = `
      <div class="welcome-card">
        <h2>整理你的 iPhone 相册</h2>
        <p>用数据线连接 iPhone，自动找出重复照片、多余连拍、截图与占空间的大视频。</p>
        <div class="welcome-steps">
          <div class="welcome-step"><strong>1. 连接手机</strong>用 USB 数据线连上 Mac，并解锁屏幕信任此电脑。</div>
          <div class="welcome-step"><strong>2. 快速扫描</strong>在本地找出完全重复、相似连拍与占空间的旧视频。</div>
          <div class="welcome-step"><strong>3. 一键瘦身</strong>鼠标悬停按空格预览确认后，一键彻底释放手机空间。</div>
        </div>
        <button class="primary btn-pill" type="button" data-action="welcome-scan">扫描 iPhone 相册</button>
      </div>
    `;
    return;
  }

  area.style.setProperty("--thumb-size", `${state.thumbSize}px`);

  if (state.activeTab === "overview") {
    const needMoreThumbs = (state.catalog.summary?.thumbCount || 0) < (state.catalog.summary?.totalCount || 0);
    subBar.innerHTML = `
      <div class="sub-toolbar-meta">仅整理相册媒体，不影响微信或系统文件</div>
      <div class="sub-toolbar-actions">
        ${needMoreThumbs ? `<button id="btnNeedAllThumbs" class="text-link" type="button">补齐预览图</button>` : ""}
      </div>
    `;
    state.flatOrderIds = [];
    renderOverview(area);
    setupLazySentinel(false, 0, 0);
    return;
  }

  if (state.activeTab === "similarGroups" || state.activeTab === "exactDuplicates") {
    const rawGroups = state.activeTab === "similarGroups"
      ? (state.analysis.similarGroups || [])
      : (state.analysis.exactDuplicates || []);
    const groupSortKey = state.sortByTab[state.activeTab] || "reclaim";
    const filtered = rawGroups
      .filter((g) => (g.members || []).some((m) => itemMatchesFilter(m)))
      .sort((a, b) => {
        if (groupSortKey === "newest") {
          return Number(b.members?.[0]?.creationTimestamp || 0) - Number(a.members?.[0]?.creationTimestamp || 0);
        }
        if (groupSortKey === "oldest") {
          return Number(a.members?.[0]?.creationTimestamp || 0) - Number(b.members?.[0]?.creationTimestamp || 0);
        }
        return Number(b.reclaimableBytes || 0) - Number(a.reclaimableBytes || 0);
      });
    const suggestedIds = [];
    let reclaimSum = 0;
    for (const g of filtered) {
      for (const m of g.members || []) {
        const deleted = state.itemMap.get(m.id)?.deleted;
        if (!deleted && m.suggestedDelete) {
          suggestedIds.push(m.id);
          reclaimSum += Number(m.fileSize || 0);
        }
      }
    }
    const allSuggestedSelected = suggestedIds.length > 0 && suggestedIds.every((id) => state.selectedIds.has(id));

    subBar.innerHTML = `
      <div class="sub-toolbar-meta tabular">${filtered.length} 组 · 可释放 ${fmtBytes(reclaimSum)}</div>
      <div class="sub-toolbar-actions">
        ${suggestedIds.length > 0 ? `
          <button class="${allSuggestedSelected ? "" : "primary"}" type="button" data-action="${allSuggestedSelected ? "deselect-tab" : "select-suggested"}">
            ${allSuggestedSelected ? "取消全选" : `全选多余项 (${suggestedIds.length})`}
          </button>
        ` : ""}
      </div>
    `;

    if (filtered.length === 0) {
      state.flatOrderIds = [];
      area.innerHTML = `<div class="empty-state">暂无可清理的${currentTabObj.label}。</div>`;
      setupLazySentinel(false, 0, 0);
      return;
    }

    const slice = filtered.slice(0, state.pageLimit);
    const orderIds = [];
    area.innerHTML = slice.map((g, idx) => {
      const members = (g.members || []).filter((m) => !(state.itemMap.get(m.id)?.deleted));
      for (const m of members) orderIds.push(m.id);
      return `
        <div class="group-card">
          <div class="group-card-head">
            <div>
              <strong class="group-title">第 ${idx + 1} 组（${members.length} 张）</strong>
              <span class="group-sub tabular">可释放 ${fmtBytes(g.reclaimableBytes)} · ${fmtDate(members[0]?.creationDate, members[0]?.creationTimestamp).slice(0, 16)}</span>
            </div>
          </div>
          <div class="photo-grid">
            ${members.map((m) => {
              const isSelected = state.selectedIds.has(m.id);
              const keepReason = m.recommendedKeep ? resolveKeepReason(g, m) : "";
              const dupDefault = g.kind === "exact" ? "副本" : "多余";
              return `
                <div>
                  ${buildTileHtml(m, { recommendedKeep: m.recommendedKeep, suggestedDelete: m.suggestedDelete, groupKind: g.kind })}
                  <div class="group-member-meta tabular">
                    <span>${fmtBytes(m.fileSize)}</span>
                    ${m.recommendedKeep
                      ? `<span class="member-keep-reason">${escapeHtml(keepReason)}</span>`
                      : `<span class="member-dup-label ${isSelected ? "is-selected" : ""}" data-default-text="${dupDefault}">${isSelected ? "待删" : dupDefault}</span>`}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }).join("") + `<div id="scrollSentinel" class="sentinel"></div>`;

    state.flatOrderIds = orderIds;
    setupLazySentinel(filtered.length > slice.length, slice.length, filtered.length);
    return;
  }

  // 平面画廊视图
  const flat = getFlatItemsForCurrentTab();
  const totalFlatBytes = flat.reduce((acc, x) => acc + Number(x.fileSize || 0), 0);
  let flatMetaText = `共 ${flat.length} 项 · ${fmtBytes(totalFlatBytes)}`;
  if (state.activeTab === "largeVideos") {
    const giantCount = flat.filter((x) => Number(x.fileSize || 0) >= 1024 * 1024 * 1024).length;
    flatMetaText = `${flat.length} 个视频 · 共 ${fmtBytes(totalFlatBytes)}${giantCount > 0 ? ` · ${giantCount} 个超 1 GB` : ""}`;
  } else if (state.activeTab === "screenshots") {
    flatMetaText = `${flat.length} 张 · 共 ${fmtBytes(totalFlatBytes)}`;
  }

  subBar.innerHTML = `
    <div class="sub-toolbar-meta tabular">${flatMetaText}</div>
    <div class="sub-toolbar-actions">
      <button type="button" data-action="select-visible">全选</button>
      <button type="button" data-action="deselect-tab">清空</button>
    </div>
  `;

  if (flat.length === 0) {
    state.flatOrderIds = [];
    area.innerHTML = `<div class="empty-state">当前条件下暂无符合项目。</div>`;
    setupLazySentinel(false, 0, 0);
    return;
  }

  const slice = flat.slice(0, state.pageLimit);
  state.flatOrderIds = slice.map((x) => x.id);
  const currentSortKey = state.sortByTab[state.activeTab] || "newest";
  const showFlatUnbucketed = currentSortKey === "largest" || currentSortKey === "longest";

  if (showFlatUnbucketed) {
    area.innerHTML = `
      <div class="photo-grid">
        ${slice.map((it) => buildTileHtml(it)).join("")}
      </div>
      <div id="scrollSentinel" class="sentinel"></div>
    `;
  } else {
    const monthBuckets = [];
    const bucketMap = new Map();
    for (const it of slice) {
      const mKey = fmtMonthKey(it.creationDate, it.creationTimestamp);
      if (!bucketMap.has(mKey)) {
        const arr = [];
        bucketMap.set(mKey, arr);
        monthBuckets.push({ month: mKey, items: arr });
      }
      bucketMap.get(mKey).push(it);
    }

    area.innerHTML = monthBuckets.map((b) => `
      <section class="month-section">
        <div class="month-header">
          <div>
            <span class="month-title">${escapeHtml(b.month)}</span>
            <span class="month-count tabular">${b.items.length} 项</span>
          </div>
          <button class="month-toggle-btn" type="button" data-action="month-toggle">全选本月</button>
        </div>
        <div class="photo-grid">
          ${b.items.map((it) => buildTileHtml(it)).join("")}
        </div>
      </section>
    `).join("") + `<div id="scrollSentinel" class="sentinel"></div>`;
  }

  setupLazySentinel(flat.length > slice.length, slice.length, flat.length);
}

function setPhotoBadge(text = "", spinning = false) {
  const badge = document.getElementById("qlPhotoBadge");
  if (!badge) return;
  if (!text) {
    badge.classList.add("hidden");
    badge.innerHTML = "";
    return;
  }
  badge.innerHTML = `${spinning ? '<span class="ql-badge-dot"></span>' : ""}<span>${escapeHtml(text)}</span>`;
  badge.classList.remove("hidden");
}

function revokePhotoObjectURL() {
  if (activePhotoObjectURL) {
    URL.revokeObjectURL(activePhotoObjectURL);
    activePhotoObjectURL = null;
  }
}

function resetVideoPlayer() {
  clearTimeout(activeVideoPollTimer);
  clearTimeout(activeSpinnerDelayTimer);
  clearTimeout(activePhotoBadgeTimer);
  clearTimeout(activePhotoRetryTimer);
  clearTimeout(activePrefetchTimer);
  activeVideoPollTimer = null;
  activeSpinnerDelayTimer = null;
  activePhotoBadgeTimer = null;
  activePhotoRetryTimer = null;
  activePrefetchTimer = null;
  if (activePhotoAbort) {
    activePhotoAbort.abort();
    activePhotoAbort = null;
  }
  if (activeVideoProbeAbort) {
    activeVideoProbeAbort.abort();
    activeVideoProbeAbort = null;
  }
  if (activePrefetchAbort) {
    activePrefetchAbort.abort();
    activePrefetchAbort = null;
  }
  setPhotoBadge("");
  const video = document.getElementById("quickLookVideo");
  const overlay = document.getElementById("quickLookVideoOverlay");
  const img = document.getElementById("quickLookImg");
  if (video) {
    video.onloadeddata = null;
    video.oncanplay = null;
    video.onerror = null;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.classList.add("hidden");
    video.classList.remove("ready");
  }
  overlay?.classList.add("hidden");
  overlay?.classList.remove("is-error");
  img?.classList.remove("hidden");
}

function setVideoOverlayState({ loading = false, error = false, text = "" }) {
  const overlay = document.getElementById("quickLookVideoOverlay");
  const spinner = document.getElementById("qlSpinnerSlot");
  const textEl = document.getElementById("qlOverlayText");
  const retry = document.getElementById("qlRetryBtn");
  if (!overlay) return;

  if (!loading && !error) {
    overlay.classList.add("hidden");
    overlay.classList.remove("is-error");
    return;
  }

  overlay.classList.remove("hidden");
  overlay.classList.toggle("is-error", error);
  spinner?.classList.toggle("hidden", !loading);
  if (textEl) {
    textEl.textContent = text || "";
    textEl.classList.toggle("hidden", !error || !text);
  }
  retry?.classList.toggle("hidden", !error);
}

function startPlayingVideo(streamUrl, token) {
  if (token !== activeQuickLookToken) return;
  const video = document.getElementById("quickLookVideo");
  const img = document.getElementById("quickLookImg");
  if (!video) return;

  // 若 250ms 内完成首帧缓冲，完全不出现任何加载菊花，实现原生零闪屏秒开
  clearTimeout(activeSpinnerDelayTimer);
  activeSpinnerDelayTimer = setTimeout(() => {
    if (token === activeQuickLookToken && !video.classList.contains("ready")) {
      setVideoOverlayState({ loading: true });
    }
  }, 250);

  const reveal = () => {
    if (token !== activeQuickLookToken) return;
    clearTimeout(activeSpinnerDelayTimer);
    setVideoOverlayState({});
    img?.classList.add("hidden");
    video.classList.remove("hidden");
    video.classList.add("ready");
  };

  video.onloadeddata = reveal;
  video.oncanplay = reveal;
  video.onerror = () => {
    if (token !== activeQuickLookToken) return;
    clearTimeout(activeSpinnerDelayTimer);
    setVideoOverlayState({ error: true, text: "无法播放该视频，请点击重试" });
  };

  video.classList.remove("hidden");
  video.src = streamUrl;
  video.play().catch(() => {});
}

export async function loadVideoInQuickLook(id, token = activeQuickLookToken) {
  if (!state.usbConnected) {
    setVideoOverlayState({
      error: true,
      text: "当前处于离线浏览模式，插上 iPhone 数据线即可观看视频",
    });
    return;
  }

  clearTimeout(activeSpinnerDelayTimer);
  activeSpinnerDelayTimer = setTimeout(() => {
    if (token === activeQuickLookToken) setVideoOverlayState({ loading: true });
  }, 250);

  const directUrl = `/api/video/direct/${encodeURIComponent(id)}`;
  if (activeVideoProbeAbort) activeVideoProbeAbort.abort();
  const probeCtrl = new AbortController();
  activeVideoProbeAbort = probeCtrl;
  try {
    const probe = await fetch(directUrl, {
      headers: { Range: "bytes=0-1" },
      cache: "no-store",
      signal: probeCtrl.signal,
    });
    if (token !== activeQuickLookToken) return;

    if (probe.ok || probe.status === 206) {
      startPlayingVideo(directUrl, token);
      return;
    }

    let errData = {};
    try {
      errData = await probe.json();
    } catch (_) {}

    if (probe.status === 503 || errData.code === "DAEMON_WARMING") {
      activeVideoPollTimer = setTimeout(() => loadVideoInQuickLook(id, token), 260);
      return;
    }

    clearTimeout(activeSpinnerDelayTimer);
    if (probe.status === 423 || errData.code === "DEVICE_LOCKED") {
      setVideoOverlayState({
        error: true,
        text: "iPhone 已锁屏，解锁后自动继续播放",
      });
      return;
    }

    setVideoOverlayState({
      error: true,
      text: errData.error || "请用数据线连接 iPhone 后再观看视频",
    });
  } catch (err) {
    if (err?.name === "AbortError" || token !== activeQuickLookToken) return;
    clearTimeout(activeSpinnerDelayTimer);
    setVideoOverlayState({ error: true, text: err.message || "暂时无法读取视频" });
  }
}

export function syncQuickLookToggleBtn(id = state.previewId) {
  const btn = document.getElementById("quickLookToggleBtn");
  if (!btn || !id) return;
  const marked = state.selectedIds.has(id);
  btn.textContent = marked ? "取消待删 (X)" : "待删 (X)";
  btn.classList.toggle("is-marked", marked);
}

export async function loadFullPhotoInQuickLook(id, token = activeQuickLookToken, attempt = 0) {
  if (!state.usbConnected || token !== activeQuickLookToken || state.previewId !== id) return;
  const img = document.getElementById("quickLookImg");
  if (!img) return;

  if (activePhotoAbort) activePhotoAbort.abort();
  const controller = new AbortController();
  activePhotoAbort = controller;

  clearTimeout(activePhotoBadgeTimer);
  activePhotoBadgeTimer = setTimeout(() => {
    if (token === activeQuickLookToken && state.previewId === id) {
      setPhotoBadge("加载原图", true);
    }
  }, 200);

  try {
    const resp = await fetch(`/api/photo/full/${encodeURIComponent(id)}`, {
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(activePhotoBadgeTimer);
    if (token !== activeQuickLookToken || state.previewId !== id) return;

    if (resp.ok) {
      const blob = await resp.blob();
      if (token !== activeQuickLookToken || state.previewId !== id) return;
      const objUrl = URL.createObjectURL(blob);
      await new Promise((resolve) => {
        const probe = new Image();
        probe.onload = resolve;
        probe.onerror = resolve;
        probe.src = objUrl;
      });
      if (token !== activeQuickLookToken || state.previewId !== id) {
        URL.revokeObjectURL(objUrl);
        return;
      }
      revokePhotoObjectURL();
      activePhotoObjectURL = objUrl;
      img.src = objUrl;
      setPhotoBadge("");

      // 延迟 350ms 静默预取下一张照片到后端内存 LRU，避免快速连按翻页拥塞 USB 队列
      const curIdx = state.flatOrderIds.indexOf(id);
      if (curIdx >= 0 && curIdx + 1 < state.flatOrderIds.length) {
        const nextId = state.flatOrderIds[curIdx + 1];
        const nextItem = state.itemMap.get(nextId);
        if (nextItem && nextItem.mediaType === "photo") {
          clearTimeout(activePrefetchTimer);
          activePrefetchTimer = setTimeout(() => {
            if (token !== activeQuickLookToken || state.previewId !== id) return;
            if (activePrefetchAbort) activePrefetchAbort.abort();
            activePrefetchAbort = new AbortController();
            fetch(`/api/photo/full/${encodeURIComponent(nextId)}`, {
              cache: "no-store",
              signal: activePrefetchAbort.signal,
            }).catch(() => {});
          }, 350);
        }
      }
      return;
    }

    if (resp.status === 503 && attempt < 6) {
      setPhotoBadge("连接手机中", true);
      activePhotoRetryTimer = setTimeout(() => {
        loadFullPhotoInQuickLook(id, token, attempt + 1);
      }, 350);
      return;
    }

    if (resp.status === 423) {
      setPhotoBadge("解锁手机后显示原图", false);
      return;
    }
    setPhotoBadge("");
  } catch (err) {
    clearTimeout(activePhotoBadgeTimer);
    if (err?.name === "AbortError") return;
    if (token === activeQuickLookToken) setPhotoBadge("");
  }
}

export function openQuickLook(id) {
  const it = state.itemMap.get(id);
  if (!it) return;
  activeQuickLookToken += 1;
  const token = activeQuickLookToken;
  resetVideoPlayer();

  state.previewId = id;
  const img = document.getElementById("quickLookImg");
  const backdrop = document.getElementById("quickLookBackdrop");
  const meta = document.getElementById("quickLookMeta");
  const toggleBtn = document.getElementById("quickLookToggleBtn");
  const modal = document.getElementById("quickLookModal");
  const retryBtn = document.getElementById("qlRetryBtn");
  if (!img || !meta || !toggleBtn || !modal) return;

  revokePhotoObjectURL();
  const thumbUrl = it.hasThumb ? `/data/thumbs/${encodeURIComponent(id)}.jpg` : "";
  img.src = thumbUrl;
  if (backdrop) {
    backdrop.src = thumbUrl;
    backdrop.classList.toggle("hidden", !thumbUrl);
  }
  const idx = state.flatOrderIds.indexOf(id);
  const total = state.flatOrderIds.length;
  const posText = idx >= 0 && total > 0 ? ` · 第 ${idx + 1} / ${total} 项` : "";
  const prevBtn = document.getElementById("quickLookPrev");
  const nextBtn = document.getElementById("quickLookNext");
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx === -1 || idx >= total - 1;

  const ocrSnippet = state.search ? getOcrMatchSnippet(id, state.search) : "";
  const ocrLine = ocrSnippet ? `<div class="ql-ocr-match">识别到文字：「${escapeHtml(ocrSnippet)}」</div>` : "";
  const typeLabel = it.mediaType === "video"
    ? `视频 ${fmtDuration(it.duration)}`
    : (it.isScreenshot ? "屏幕截图" : "照片");

  meta.innerHTML = `
    <div class="ql-meta-title">
      <span>${escapeHtml(it.name)}</span>
      <span class="ql-meta-folder">${escapeHtml(it.folder)}</span>
    </div>
    <div class="ql-meta-sub tabular">${fmtBytes(it.fileSize)} · ${it.width}×${it.height} · ${typeLabel} · ${fmtDate(it.creationDate, it.creationTimestamp)}${posText}</div>
    ${ocrLine}
  `;
  syncQuickLookToggleBtn(id);
  modal.classList.add("open");

  if (it.mediaType === "video") {
    if (retryBtn) {
      retryBtn.onclick = () => {
        if (state.previewId === id) {
          loadVideoInQuickLook(id, activeQuickLookToken);
        }
      };
    }
    loadVideoInQuickLook(id, token);
  } else if (state.usbConnected) {
    loadFullPhotoInQuickLook(id, token);
  }
}

export function closeQuickLook() {
  activeQuickLookToken += 1;
  resetVideoPlayer();
  revokePhotoObjectURL();
  const backdrop = document.getElementById("quickLookBackdrop");
  if (backdrop) {
    backdrop.classList.add("hidden");
    backdrop.removeAttribute("src");
  }
  state.previewId = null;
  document.getElementById("quickLookModal")?.classList.remove("open");
}

export function stepQuickLook(delta) {
  if (!state.previewId || state.flatOrderIds.length === 0) return;
  const idx = state.flatOrderIds.indexOf(state.previewId);
  if (idx === -1) return;
  const nextIdx = idx + delta;
  if (nextIdx >= 0 && nextIdx < state.flatOrderIds.length) {
    openQuickLook(state.flatOrderIds[nextIdx]);
  }
}
