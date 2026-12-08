/**
 * 应用主入口（Apple HIG 桌面端审片台 · 全链路键盘/悬停/缩放与直连引擎调度）
 */

import {
  connectEventStream,
  fetchCatalogAndAnalysis,
  fetchDeviceDiagnostics,
  fetchOcrIndex,
  postCancelTask,
  postDelete,
  postRescan,
} from "./api.js";
import {
  appendLogEvent,
  clearConsoleLogs,
  initMacBookWidgetInteractions,
  renderEmptyTerminalSummary,
  setConsoleMode,
  setTermTab,
  showToast,
  updateTaskVisuals,
  updateUsbVisuals,
} from "./console.js";
import {
  closeQuickLook,
  getFlatItemsForCurrentTab,
  loadFullPhotoInQuickLook,
  loadVideoInQuickLook,
  openQuickLook,
  renderDevicePopover,
  renderGallery,
  renderSidebar,
  stepQuickLook,
  syncMonthToggleButtons,
  syncQuickLookToggleBtn,
  syncSubToolbarState,
  syncTileSelectionDOM,
  toggleItemSelection,
  updateFloatingIsland,
} from "./gallery.js";
import { icons } from "./icons.js";
import { fmtBytes, state } from "./state.js";

let searchDebounceTimer = null;

function injectStaticIcons() {
  const setHtml = (id, html) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  };
  setHtml("deviceIconSlot", icons.iphoneRealistic);
  setHtml("searchIconSlot", icons.search);
  setHtml("btnRescanIcon", icons.refresh);
  setHtml("btnShortcutsIcon", icons.keyboard);
  setHtml("alertTrashIcon", icons.trash);
  setHtml("dockTerminalIcon", icons.terminal);
  setHtml("quickLookPrevIcon", icons.chevronLeft);
  setHtml("quickLookNextIcon", icons.chevronRight);
  setHtml("sortChevronIcon", icons.chevronDown);
  setHtml("qlSpinnerSlot", icons.appleSpinner);
}

const systemDarkQuery = window.matchMedia?.("(prefers-color-scheme: dark)");

function applyThemeMode(mode) {
  const valid = mode === "light" || mode === "dark" ? mode : "auto";
  state.themeMode = valid;
  localStorage.setItem("photo_cleaner_theme_mode", valid);

  const resolved = valid === "auto"
    ? (systemDarkQuery?.matches ? "dark" : "light")
    : valid;
  state.theme = resolved;
  document.documentElement.setAttribute("data-theme", resolved);

  const btn = document.getElementById("btnThemeToggle");
  if (btn) {
    if (valid === "auto") {
      btn.innerHTML = `${icons.autoTheme}<span>自动</span>`;
    } else if (valid === "dark") {
      btn.innerHTML = `${icons.sun}<span>暗色</span>`;
    } else {
      btn.innerHTML = `${icons.moon}<span>浅色</span>`;
    }
  }
}

function positionDevicePopover() {
  const card = document.getElementById("deviceCard");
  const pop = document.getElementById("devicePopover");
  if (!card || !pop) return;
  const rect = card.getBoundingClientRect();
  pop.style.left = `${rect.left}px`;
  const popH = Math.min(540, pop.scrollHeight || 420);
  pop.style.top = `${Math.max(14, Math.min(window.innerHeight - popH - 16, rect.bottom + 8))}px`;
}

function toggleDevicePopover(forceOpen = null) {
  const card = document.getElementById("deviceCard");
  const pop = document.getElementById("devicePopover");
  if (!card || !pop) return;
  const shouldOpen = forceOpen !== null ? forceOpen : !pop.classList.contains("open");
  if (!shouldOpen) {
    pop.classList.remove("open");
    return;
  }
  closeSortMenu();
  renderDevicePopover();
  positionDevicePopover();
  pop.classList.add("open");

  if (!state.task?.running) {
    fetchDeviceDiagnostics(true).then((res) => {
      if (!res) return;
      if (res.deviceStats) {
        state.deviceStats = res.deviceStats;
      }
      if (typeof res.usbConnected === "boolean" && res.usbConnected !== state.usbConnected) {
        syncLiveStatus(true);
      } else if (pop.classList.contains("open")) {
        renderDevicePopover();
        positionDevicePopover();
      }
    });
  }
}

async function syncOcrIndexFromDisk(rerenderSearchIfNeeded = false) {
  const ocr = await fetchOcrIndex();
  if (ocr && ocr.items && typeof ocr.items === "object") {
    state.ocrMap.clear();
    for (const [k, v] of Object.entries(ocr.items)) {
      if (v) state.ocrMap.set(k, String(v));
    }
    state.ocrStatus = {
      ...state.ocrStatus,
      indexedCount: Number(ocr.indexedCount || Object.keys(ocr.items).length || 0),
      totalCount: Number(ocr.totalCount || state.ocrStatus.totalCount || 0),
      textHitCount: Number(ocr.textHitCount || state.ocrMap.size || 0),
    };
    if (rerenderSearchIfNeeded && state.search) {
      renderGallery();
    }
  }
}

async function reloadAllData() {
  const [{ catalog, analysis }] = await Promise.all([
    fetchCatalogAndAnalysis(),
    syncOcrIndexFromDisk(false),
  ]);
  state.catalog = catalog;
  state.analysis = analysis;
  state.itemMap.clear();
  if (catalog && Array.isArray(catalog.items)) {
    for (const item of catalog.items) {
      state.itemMap.set(item.id, item);
    }
  }
  for (const id of Array.from(state.selectedIds)) {
    const it = state.itemMap.get(id);
    if (!it || it.deleted) state.selectedIds.delete(id);
  }
  renderSidebar();
  renderGallery();
  updateFloatingIsland();
  renderEmptyTerminalSummary();
}

function getSelectedManifestItems() {
  const items = [];
  for (const id of state.selectedIds) {
    const it = state.itemMap.get(id);
    if (it && !it.deleted) {
      items.push({
        id: it.id,
        name: it.name,
        folder: it.folder || "",
        fileSize: Number(it.fileSize || 0),
      });
    }
  }
  return items;
}

function closeSortMenu() {
  document.getElementById("sortMenuPopover")?.classList.remove("open");
  document.getElementById("sortTriggerBtn")?.setAttribute("aria-expanded", "false");
}

function openDeleteModal() {
  document.activeElement?.blur?.();
  closeSortMenu();
  if (!state.usbConnected) {
    showToast("当前处于离线浏览模式，插上 iPhone 数据线后即可执行删除");
    return;
  }
  const items = getSelectedManifestItems();
  if (items.length === 0) return;
  const totalBytes = items.reduce((acc, x) => acc + x.fileSize, 0);
  const title = document.getElementById("alertDeleteTitle");
  const desc = document.getElementById("alertDeleteDesc");
  const stack = document.getElementById("alertPreviewStack");

  if (stack) {
    const thumbItems = items.slice(0, 4).filter((x) => state.itemMap.get(x.id)?.hasThumb);
    if (thumbItems.length > 0) {
      const extraCount = items.length - thumbItems.length;
      stack.innerHTML = thumbItems.map((it, idx) => {
        const isLastWithMore = idx === thumbItems.length - 1 && extraCount > 0;
        return `
          <div class="alert-preview-thumb">
            <img src="/data/thumbs/${encodeURIComponent(it.id)}.jpg" alt="" />
            ${isLastWithMore ? `<div class="alert-preview-more">+${extraCount}</div>` : ""}
          </div>
        `;
      }).join("");
      stack.classList.remove("hidden");
    } else {
      stack.innerHTML = "";
      stack.classList.add("hidden");
    }
  }

  if (title) title.textContent = `要永久删除这 ${items.length} 项吗？`;
  if (desc) {
    desc.innerHTML = `将直接从 iPhone 永久删除（不经过「最近删除」），并立即释放约 <strong class="tabular">${fmtBytes(totalBytes)}</strong> 手机空间。`;
  }
  document.getElementById("deleteModal")?.classList.add("open");
}

function closeDeleteModal() {
  document.getElementById("deleteModal")?.classList.remove("open");
}

async function triggerRescan(allThumbs = false) {
  try {
    if (state.consoleMode === "collapsed") setConsoleMode("mini");
    setTermTab("logs");
    await postRescan({ allThumbs, maxThumbs: 2000 });
  } catch (err) {
    if (err.code === "NO_USB_DEVICE") {
      updateTaskVisuals({ running: false, phase: "idle", last_error: "" }, false);
      updateUsbVisuals({ connected: false, devices: [] });
      setTermTab("guide");
      showToast("未检测到已连接的 iPhone，请先插好数据线并解锁");
    } else {
      showToast(err.message);
    }
  }
}

function selectTabSuggested(select) {
  const groups = state.activeTab === "similarGroups"
    ? (state.analysis?.similarGroups || [])
    : (state.analysis?.exactDuplicates || []);
  for (const g of groups) {
    for (const m of g.members || []) {
      if (select && m.suggestedDelete) state.selectedIds.add(m.id);
      if (!select) state.selectedIds.delete(m.id);
      syncTileSelectionDOM(m.id);
    }
  }
  updateFloatingIsland();
  syncSubToolbarState();
}

function selectVisibleItems(select) {
  if (state.activeTab === "similarGroups" || state.activeTab === "exactDuplicates") {
    selectTabSuggested(select);
    return;
  }
  const list = getFlatItemsForCurrentTab().slice(0, state.pageLimit);
  for (const it of list) {
    if (select) state.selectedIds.add(it.id);
    else state.selectedIds.delete(it.id);
    syncTileSelectionDOM(it.id);
  }
  updateFloatingIsland();
  syncMonthToggleButtons();
}

function bindEvents() {
  document.getElementById("sidebarNav")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".nav-item");
    if (!btn) return;
    btn.blur?.();
    state.activeTab = btn.dataset.tab;
    state.pageLimit = 120;
    state.hoveredId = null;
    renderSidebar();
    renderGallery();
  });

  const contentArea = document.getElementById("contentArea");

  // 悬停即锁定 Quick Look 目标（离开卡片或空白处立即释放），按空格直接预览无需先勾选
  contentArea?.addEventListener("mouseover", (e) => {
    const tile = e.target.closest(".photo-tile");
    state.hoveredId = tile ? tile.dataset.id : null;
  });
  contentArea?.addEventListener("mouseout", (e) => {
    const tile = e.target.closest(".photo-tile");
    if (tile && (!e.relatedTarget || !tile.contains(e.relatedTarget))) {
      if (state.hoveredId === tile.dataset.id) {
        state.hoveredId = null;
      }
    }
  });
  contentArea?.addEventListener("mouseleave", () => {
    state.hoveredId = null;
  });

  contentArea?.addEventListener("dblclick", (e) => {
    if (e.target.closest('[data-action="check"]')) return;
    const tile = e.target.closest(".photo-tile");
    if (tile) {
      openQuickLook(tile.dataset.id);
    }
  });

  contentArea?.addEventListener("click", (e) => {
    const welcomeBtn = e.target.closest('[data-action="welcome-scan"]');
    if (welcomeBtn) {
      triggerRescan(false);
      return;
    }

    const jumpCard = e.target.closest("[data-jump-tab]");
    if (jumpCard) {
      state.activeTab = jumpCard.dataset.jumpTab;
      state.pageLimit = 120;
      state.hoveredId = null;
      renderSidebar();
      renderGallery();
      return;
    }

    const monthBtn = e.target.closest('[data-action="month-toggle"]');
    if (monthBtn) {
      const section = monthBtn.closest(".month-section");
      if (!section) return;
      const tiles = Array.from(section.querySelectorAll(".photo-tile"));
      const allSelected = tiles.length > 0 && tiles.every((t) => state.selectedIds.has(t.dataset.id));
      for (const t of tiles) {
        if (allSelected) state.selectedIds.delete(t.dataset.id);
        else state.selectedIds.add(t.dataset.id);
        syncTileSelectionDOM(t.dataset.id);
      }
      monthBtn.textContent = allSelected ? "全选本月" : "取消本月";
      updateFloatingIsland();
      return;
    }

    const zoomBtn = e.target.closest('[data-action="zoom"]');
    if (zoomBtn) {
      e.stopPropagation();
      openQuickLook(zoomBtn.dataset.id);
      return;
    }

    const tile = e.target.closest(".photo-tile");
    if (tile) {
      document.activeElement?.blur?.();
      toggleItemSelection(tile.dataset.id, e.shiftKey);
      syncSubToolbarState();
      syncMonthToggleButtons();
    }
  });

  document.getElementById("subToolbar")?.addEventListener("click", (e) => {
    if (e.target.id === "btnNeedAllThumbs") {
      triggerRescan(true);
      return;
    }
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    btn.blur?.();
    const action = btn.dataset.action;
    if (action === "select-suggested") selectTabSuggested(true);
    else if (action === "select-visible") selectVisibleItems(true);
    else if (action === "deselect-tab") selectVisibleItems(false);
  });

  const searchInput = document.getElementById("searchInput");
  const btnSearchClear = document.getElementById("btnSearchClear");
  const kbdBadge = document.querySelector(".search-box .kbd-badge");

  const syncSearchClearUI = (hasText) => {
    btnSearchClear?.classList.toggle("hidden", !hasText);
    kbdBadge?.classList.toggle("hidden", hasText);
  };

  searchInput?.addEventListener("input", (e) => {
    const val = e.target.value.trim().toLowerCase();
    syncSearchClearUI(val.length > 0);
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      state.search = val;
      state.pageLimit = 120;
      if (val && state.activeTab === "overview") {
        state.activeTab = "all";
        renderSidebar();
      }
      renderGallery();
    }, 120);
  });

  btnSearchClear?.addEventListener("click", () => {
    if (searchInput) {
      searchInput.value = "";
      searchInput.blur();
    }
    clearTimeout(searchDebounceTimer);
    state.search = "";
    state.pageLimit = 120;
    syncSearchClearUI(false);
    renderGallery();
  });

  const sortMenuWrap = document.getElementById("sortMenuWrap");
  const sortTriggerBtn = document.getElementById("sortTriggerBtn");
  const sortMenuPopover = document.getElementById("sortMenuPopover");

  sortTriggerBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleDevicePopover(false);
    const nextOpen = !sortMenuPopover?.classList.contains("open");
    sortMenuPopover?.classList.toggle("open", Boolean(nextOpen));
    sortTriggerBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
    if (!nextOpen) sortTriggerBtn.blur?.();
  });

  sortMenuPopover?.addEventListener("click", (e) => {
    const item = e.target.closest("[data-sort-value]");
    if (!item) return;
    state.sortByTab[state.activeTab] = item.dataset.sortValue;
    state.pageLimit = 120;
    closeSortMenu();
    document.activeElement?.blur?.();
    renderGallery();
  });

  const zoomRange = document.getElementById("zoomSlider");
  const syncZoomProgressVar = (val) => {
    if (!zoomRange) return;
    const min = Number(zoomRange.min || 132);
    const max = Number(zoomRange.max || 260);
    const pct = Math.max(0, Math.min(100, ((Number(val) - min) / Math.max(1, max - min)) * 100));
    zoomRange.style.setProperty("--slider-pct", `${pct.toFixed(1)}%`);
  };
  if (zoomRange) {
    zoomRange.value = String(state.thumbSize);
    syncZoomProgressVar(state.thumbSize);
    zoomRange.addEventListener("input", (e) => {
      state.thumbSize = Number(e.target.value);
      syncZoomProgressVar(state.thumbSize);
      localStorage.setItem("photo_cleaner_thumb_size", String(state.thumbSize));
      document.getElementById("contentArea")?.style.setProperty("--thumb-size", `${state.thumbSize}px`);
    });
    zoomRange.addEventListener("change", () => zoomRange.blur?.());
  }

  document.getElementById("btnThemeToggle")?.addEventListener("click", () => {
    const order = ["auto", "light", "dark"];
    const next = order[(order.indexOf(state.themeMode) + 1) % order.length];
    applyThemeMode(next);
  });
  systemDarkQuery?.addEventListener?.("change", () => {
    if (state.themeMode === "auto") {
      applyThemeMode("auto");
    }
  });

  const deviceCard = document.getElementById("deviceCard");
  const devicePopover = document.getElementById("devicePopover");
  deviceCard?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleDevicePopover();
  });
  deviceCard?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleDevicePopover();
    }
  });
  devicePopover?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    if (btn.dataset.action === "close-popover") {
      toggleDevicePopover(false);
    }
  });
  document.addEventListener("click", (e) => {
    if (devicePopover?.classList.contains("open") && !devicePopover.contains(e.target) && !deviceCard?.contains(e.target)) {
      toggleDevicePopover(false);
    }
    if (sortMenuPopover?.classList.contains("open") && !sortMenuWrap?.contains(e.target)) {
      closeSortMenu();
    }
  });
  document.getElementById("btnShortcuts")?.addEventListener("click", (e) => {
    e.currentTarget.blur?.();
    document.getElementById("shortcutsModal")?.classList.add("open");
  });
  document.getElementById("btnCloseShortcuts")?.addEventListener("click", () => {
    document.getElementById("shortcutsModal")?.classList.remove("open");
  });

  document.getElementById("btnRescan")?.addEventListener("click", async (e) => {
    e.currentTarget.blur?.();
    if (state.task?.running && state.task?.kind !== "delete") {
      try {
        await postCancelTask();
        showToast("已取消同步");
      } catch (err) {
        showToast(err.message || "取消同步失败");
      }
      return;
    }
    triggerRescan(false);
  });

  document.getElementById("btnClearSelection")?.addEventListener("click", () => {
    const prev = Array.from(state.selectedIds);
    state.selectedIds.clear();
    for (const id of prev) syncTileSelectionDOM(id);
    updateFloatingIsland();
    syncSubToolbarState();
    syncMonthToggleButtons();
  });

  document.getElementById("btnExportManifest")?.addEventListener("click", () => {
    const items = getSelectedManifestItems();
    if (items.length === 0) return;
    const blob = new Blob([JSON.stringify({ items }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `delete_manifest_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已导出 ${items.length} 项待删清单`);
  });

  document.getElementById("btnOpenDelete")?.addEventListener("click", openDeleteModal);
  document.getElementById("btnCancelDelete")?.addEventListener("click", closeDeleteModal);
  document.getElementById("btnConfirmDelete")?.addEventListener("click", async () => {
    const items = getSelectedManifestItems();
    if (items.length === 0) return;
    try {
      closeDeleteModal();
      if (state.consoleMode === "collapsed") setConsoleMode("mini");
      setTermTab("logs");
      await postDelete(items);
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById("quickLookClose")?.addEventListener("click", closeQuickLook);
  document.getElementById("quickLookPrev")?.addEventListener("click", () => stepQuickLook(-1));
  document.getElementById("quickLookNext")?.addEventListener("click", () => stepQuickLook(1));
  document.getElementById("quickLookToggleBtn")?.addEventListener("click", () => {
    if (!state.previewId) return;
    toggleItemSelection(state.previewId);
    syncSubToolbarState();
    syncMonthToggleButtons();
    syncQuickLookToggleBtn(state.previewId);
  });

  ["quickLookModal", "deleteModal", "shortcutsModal"].forEach((modalId) => {
    document.getElementById(modalId)?.addEventListener("click", (e) => {
      if (e.target.id === modalId) {
        if (modalId === "quickLookModal") closeQuickLook();
        else e.target.classList.remove("open");
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    const tagName = (e.target.tagName || "").toLowerCase();
    const isTyping = tagName === "input" || tagName === "textarea" || tagName === "select";

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      closeSortMenu();
      document.getElementById("searchInput")?.focus();
      return;
    }

    if (e.key === "Escape") {
      toggleDevicePopover(false);
      closeSortMenu();
      closeQuickLook();
      closeDeleteModal();
      document.getElementById("shortcutsModal")?.classList.remove("open");
      return;
    }

    const deleteModalOpen = document.getElementById("deleteModal")?.classList.contains("open") === true;
    const shortcutsModalOpen = document.getElementById("shortcutsModal")?.classList.contains("open") === true;
    const anyModalOpen = deleteModalOpen || shortcutsModalOpen || Boolean(state.previewId);

    if (e.key === "Enter") {
      if (deleteModalOpen) {
        e.preventDefault();
        document.getElementById("btnConfirmDelete")?.click();
        return;
      }
      if (shortcutsModalOpen) {
        e.preventDefault();
        document.getElementById("shortcutsModal")?.classList.remove("open");
        return;
      }
      const sortMenuOpen = sortMenuPopover?.classList.contains("open") === true;
      const popoverOpen = devicePopover?.classList.contains("open") === true;
      if (!isTyping && !anyModalOpen && !sortMenuOpen && !popoverOpen && state.selectedIds.size > 0) {
        e.preventDefault();
        openDeleteModal();
        return;
      }
    }

    if (isTyping) return;

    if (e.key === "?") {
      e.preventDefault();
      document.getElementById("shortcutsModal")?.classList.toggle("open");
      return;
    }

    if (e.key === " ") {
      if (deleteModalOpen || shortcutsModalOpen) return;
      if (state.previewId) {
        e.preventDefault();
        document.activeElement?.blur?.();
        closeQuickLook();
      } else {
        const targetId = state.hoveredId || state.lastClickedId || state.flatOrderIds[0];
        if (targetId) {
          e.preventDefault();
          openQuickLook(targetId);
        }
      }
      return;
    }

    if ((e.key.toLowerCase() === "p" || e.key.toLowerCase() === "k") && state.previewId) {
      const it = state.itemMap.get(state.previewId);
      const videoEl = document.getElementById("quickLookVideo");
      if (it?.mediaType === "video" && videoEl && !videoEl.classList.contains("hidden")) {
        e.preventDefault();
        if (videoEl.paused) videoEl.play().catch(() => {});
        else videoEl.pause();
      }
      return;
    }

    if (e.key.toLowerCase() === "x") {
      if (state.previewId) {
        e.preventDefault();
        toggleItemSelection(state.previewId);
        syncSubToolbarState();
        syncMonthToggleButtons();
        syncQuickLookToggleBtn(state.previewId);
        return;
      }
      if (!anyModalOpen && state.hoveredId) {
        e.preventDefault();
        toggleItemSelection(state.hoveredId);
        syncSubToolbarState();
        syncMonthToggleButtons();
        return;
      }
    }

    if (state.previewId) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepQuickLook(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepQuickLook(1);
      }
    }
  });
}

let sseSource = null;
let sseReconnectTimer = null;
let lastStatusSyncAt = 0;

function applyStatusPayload(snap, resetLogs = true) {
  if (!snap) return;
  if (snap.daemon) {
    state.daemonReady = Boolean(snap.daemon.catalogReady);
    state.daemonLocked = Boolean(snap.daemon.locked);
    state.daemonInfo = snap.daemon;
  }
  if (snap.deviceStats) {
    state.deviceStats = snap.deviceStats;
  }
  if (snap.ocr) {
    state.ocrStatus = { ...state.ocrStatus, ...snap.ocr };
  }
  updateUsbVisuals(snap.usb);
  updateTaskVisuals(snap.task, false);
  if (resetLogs) {
    clearConsoleLogs();
    for (const evt of snap.recentEvents || []) {
      appendLogEvent(evt);
    }
  }
  renderEmptyTerminalSummary();
  if (document.getElementById("devicePopover")?.classList.contains("open")) {
    renderDevicePopover();
    positionDevicePopover();
  }
}

async function syncLiveStatus(force = false) {
  const now = Date.now();
  if (!force && now - lastStatusSyncAt < 2500) return;
  lastStatusSyncAt = now;
  try {
    const res = await fetch("/api/status", { cache: "no-store" });
    if (!res.ok) return;
    const snap = await res.json();
    applyStatusPayload(snap, false);
  } catch (_) {
    // 忽略瞬时网络波动
  }
}

function scheduleSseReconnect() {
  if (sseReconnectTimer) return;
  sseReconnectTimer = setInterval(async () => {
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (!res.ok) return;
      const snap = await res.json();
      clearInterval(sseReconnectTimer);
      sseReconnectTimer = null;
      applyStatusPayload(snap, true);
      startEventStreamLoop();
    } catch (_) {
      // 等待服务端重启就绪后自动恢复
    }
  }, 2800);
}

function startEventStreamLoop() {
  if (sseSource) {
    try { sseSource.close(); } catch (_) {}
    sseSource = null;
  }
  sseSource = connectEventStream({
    onSnapshot(snap) {
      if (sseReconnectTimer) {
        clearInterval(sseReconnectTimer);
        sseReconnectTimer = null;
      }
      applyStatusPayload(snap);
    },
    async onOcrProgress(ocrSnap) {
      if (!ocrSnap) return;
      state.ocrStatus = { ...state.ocrStatus, ...ocrSnap };
      renderEmptyTerminalSummary();
      await syncOcrIndexFromDisk(true);
    },
    onDaemonReady(daemonSnap) {
      const prevLocked = state.daemonLocked;
      if (daemonSnap) {
        state.daemonInfo = { ...state.daemonInfo, ...daemonSnap };
      }
      state.daemonReady = Boolean(daemonSnap?.catalogReady);
      state.daemonLocked = Boolean(daemonSnap?.locked);
      if (!state.task.running && prevLocked !== state.daemonLocked) {
        clearConsoleLogs();
      }
      updateUsbVisuals({ connected: state.usbConnected, devices: state.usbDevices });
      if (document.getElementById("devicePopover")?.classList.contains("open")) {
        renderDevicePopover();
      }
      // 若正停在视频报错浮层或照片锁屏提示等待解锁/连线，自动恢复加载
      if (state.daemonReady && !state.daemonLocked && state.previewId) {
        const it = state.itemMap.get(state.previewId);
        const retryVisible = !document.getElementById("qlRetryBtn")?.classList.contains("hidden");
        const photoBadge = document.getElementById("qlPhotoBadge");
        const waitingUnlockPhoto = photoBadge && !photoBadge.classList.contains("hidden") && photoBadge.textContent.includes("解锁");
        if (it?.mediaType === "video" && retryVisible) {
          loadVideoInQuickLook(state.previewId);
        } else if (it?.mediaType === "photo" && waitingUnlockPhoto) {
          loadFullPhotoInQuickLook(state.previewId);
        }
      }
    },
    onDeviceDiagnostics(payload) {
      if (payload?.deviceStats) {
        state.deviceStats = payload.deviceStats;
      } else if (payload?.diagnostics) {
        state.deviceStats = { ...(state.deviceStats || {}), diagnostics: payload.diagnostics };
      }
      updateUsbVisuals({ connected: state.usbConnected, devices: state.usbDevices });
      if (document.getElementById("devicePopover")?.classList.contains("open")) {
        renderDevicePopover();
        positionDevicePopover();
      }
    },
    onUsbStatus(usb) {
      const prev = state.usbConnected;
      updateUsbVisuals(usb);
      if (document.getElementById("devicePopover")?.classList.contains("open")) {
        renderDevicePopover();
      }
      if (!prev && usb?.connected) {
        showToast("已检测到 iPhone，点击右上角「同步」即可更新");
        fetchDeviceDiagnostics(true).then((res) => {
          if (res?.deviceStats) {
            state.deviceStats = res.deviceStats;
            updateUsbVisuals({ connected: state.usbConnected, devices: state.usbDevices });
            if (document.getElementById("devicePopover")?.classList.contains("open")) {
              renderDevicePopover();
              positionDevicePopover();
            }
          }
        });
      }
    },
    onLog(evt) {
      appendLogEvent(evt);
      const isRunning = evt.running !== undefined
        ? Boolean(evt.running)
        : (evt.phase !== "idle" && evt.phase !== "done" && evt.phase !== "error");
      updateTaskVisuals({
        running: isRunning,
        phase: evt.phase || state.task.phase,
        current: evt.total > 0 ? evt.current : state.task.current,
        total: evt.total > 0 ? evt.total : state.task.total,
        last_log: evt.msg || state.task.last_log,
        last_error: evt.level === "error" ? (evt.msg || "") : "",
      }, false);
    },
    async onJobDone(payload) {
      let deletedCaption = "";
      const deletedTileIds = [];

      if (payload.kind === "delete" && payload.report) {
        let freedBytes = 0;
        for (const r of payload.report.results || []) {
          if (r.status === "deleted") {
            freedBytes += Number(state.itemMap.get(r.id)?.fileSize || 0);
            state.selectedIds.delete(r.id);
            deletedTileIds.push(r.id);
          }
        }
        const freedText = fmtBytes(freedBytes);
        deletedCaption = freedBytes > 0
          ? `刚帮 iPhone 减重 ${freedText}`
          : `已清理 ${payload.report.deletedCount || 0} 项`;
        showToast(
          freedBytes > 0
            ? `已永久清理 ${payload.report.deletedCount || 0} 项，释放 ${freedText}`
            : `永久删除完成：已清理 ${payload.report.deletedCount || 0} 项`
        );
      } else if (payload.cancelled) {
        showToast("已取消同步");
      } else if (payload.ok) {
        showToast("相册同步完成");
      } else if (payload.error && payload.error.includes("未检测到")) {
        setTermTab("guide");
        showToast("未检测到 iPhone，请检查数据线并解锁屏幕");
      }

      if (deletedTileIds.length > 0) {
        for (const id of deletedTileIds) {
          document.querySelectorAll(`.photo-tile[data-id="${id}"]`).forEach((el) => {
            el.classList.add("is-removing");
          });
        }
        await new Promise((r) => setTimeout(r, 240));
      }

      if (payload.snapshot?.deviceStats) {
        state.deviceStats = payload.snapshot.deviceStats;
      }
      if (payload.snapshot?.task) {
        updateTaskVisuals(payload.snapshot.task, payload.ok, deletedCaption);
      } else {
        updateTaskVisuals({ running: false, phase: payload.ok ? "done" : "error", last_error: payload.error || "" }, payload.ok, deletedCaption);
      }
      await reloadAllData();
      if (document.getElementById("devicePopover")?.classList.contains("open")) {
        renderDevicePopover();
      }
    },
    onError() {
      scheduleSseReconnect();
    },
  });
}

async function init() {
  injectStaticIcons();
  applyThemeMode(state.themeMode);
  initMacBookWidgetInteractions();
  bindEvents();
  await reloadAllData();
  startEventStreamLoop();
  window.addEventListener("focus", () => {
    syncLiveStatus(false);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      syncLiveStatus(false);
    }
  });
}

init();
