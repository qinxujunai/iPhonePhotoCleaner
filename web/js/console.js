/**
 * 迷你 MacBook Pro 控制台 · 业务适配层
 * 机身、灵动岛、三花猫、拖拽磁吸与日志渲染统一由共享组件 ./macbook/ 提供（与「灵枢」同源）。
 */

import { icons } from "./icons.js";
import { createMacBook } from "./macbook/macbook.js";
import { escapeHtml, fmtBytes, state } from "./state.js";

function isUsbLockedIdle() {
  return Boolean(state.usbConnected && state.daemonLocked && !state.daemonReady);
}

function getSelectedSummaryStats() {
  let count = 0;
  let bytes = 0;
  for (const id of state.selectedIds) {
    const it = state.itemMap.get(id);
    if (it && !it.deleted) {
      count += 1;
      bytes += Number(it.fileSize || 0);
    }
  }
  return { count, bytes };
}

let doneResetTimer = null;
let toastTimer = null;
/** @type {ReturnType<typeof createMacBook> | null} */
let mb = null;

const GUIDE = [
  { title: "用数据线连接 iPhone 与 Mac", sub: "请使用支持数据传输的 USB 线。" },
  { title: "解锁手机并信任此电脑", sub: "首次连接若弹出「信任此电脑」，点信任并输入锁屏密码。" },
  { title: "悬停按空格预览，确认后清理", sub: "删除会直接从 iPhone 释放空间，Mac 上不留备份垃圾，删前请预览确认。" },
];

export function showToast(text) {
  const el = document.getElementById("appleToast");
  if (!el) return;
  el.textContent = text;
  el.classList.add("open");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("open");
  }, 2600);
}

export function setConsoleMode(mode) {
  const valid = mode === "collapsed" || mode === "expanded" ? mode : "mini";
  state.consoleMode = valid;
  localStorage.setItem("photo_cleaner_console_mode_v2", valid);
  mb?.setMode(valid);
}

/** 位置夹紧已由共享组件在 resize 时自动处理，保留导出以兼容旧调用。 */
export function clampMacBookPosition() {}

export function renderEmptyTerminalSummary() {
  if (!mb) return;
  const totalCount = state.catalog?.summary?.totalCount ?? 0;
  const estBytes = Number(state.analysis?.summary?.estimatedTotalReclaimBytes || 0);
  const ocr = state.ocrStatus || {};
  const { count: selCount, bytes: selBytes } = getSelectedSummaryStats();

  // 场景 A：已插线但设备未解锁
  if (isUsbLockedIdle()) {
    mb.setEmpty([
      ["状态", "未解锁，请解锁 iPhone", "warn"],
      ["操作", "解锁并保持亮屏（首次连接请点「信任」）"],
      ["自动", "解锁后自动就绪，无需重插数据线"],
    ]);
    return;
  }

  // 场景 B：已连接
  if (state.usbConnected) {
    const speedLabel = state.usbDevices?.[0]?.linkSpeedLabel || "";
    const channelText = speedLabel
      ? `${speedLabel} · ${state.daemonReady ? "直连就绪" : "正在就绪…"}`
      : (state.daemonReady ? "USB 直连就绪" : "USB 已连接，正在就绪…");

    let spaceText = "点右上角「同步」扫描相册";
    if (selCount > 0) spaceText = `已选 ${selCount} 项 · 将释放 ${fmtBytes(selBytes)}`;
    else if (estBytes > 0) spaceText = `预计可释放 ${fmtBytes(estBytes)}`;
    else if (state.catalog) spaceText = `共 ${totalCount.toLocaleString()} 项 · 空间很干净`;

    let ocrText = "悬停按空格预览 · ⌘K 快速搜索";
    if (ocr.totalCount > 0) {
      if (ocr.running && ocr.indexedCount < ocr.totalCount) ocrText = `文字识别 ${ocr.indexedCount} / ${ocr.totalCount}`;
      else if (ocr.indexedCount >= ocr.totalCount) ocrText = `已索引 ${ocr.indexedCount.toLocaleString()} 张 · ⌘K 搜图内文字`;
    }
    mb.setEmpty([
      ["通道", channelText, state.daemonReady ? "ok" : undefined],
      ["空间", spaceText],
      ["检索", ocrText],
    ]);
    return;
  }

  // 场景 C：未插线 / 离线浏览
  mb.setEmpty([
    ["连接", state.catalog ? "已断开 · 离线浏览中" : "未检测到 iPhone"],
    ["相册", state.catalog
      ? `本地缓存 ${totalCount.toLocaleString()} 项${estBytes > 0 ? ` · 可释放 ${fmtBytes(estBytes)}` : ""}`
      : "请用数据线连接 iPhone 与 Mac"],
    ["提示", "插线并解锁屏幕后自动识别就绪"],
  ]);
}

export function setTermTab(tab) {
  state.termTab = tab === "guide" ? "guide" : "logs";
  mb?.setTab(state.termTab);
}

export function setCharacterMood(mood, captionText, islandText, pct = null) {
  mb?.setStatus({
    mood,
    caption: captionText,
    island: islandText,
    pct: typeof pct === "number" ? pct : null,
  });
}

export function clearConsoleLogs() {
  mb?.clear();
  renderEmptyTerminalSummary();
}

export function appendLogEvent(evt) {
  mb?.log(evt);
}

function renderIdleStatusFromUsb() {
  const dot = document.getElementById("deviceStatusDot");
  const statusText = document.getElementById("deviceStatusText");

  if (isUsbLockedIdle()) {
    dot?.classList.remove("offline", "busy");
    dot?.classList.add("locked");
    if (statusText) statusText.textContent = "未解锁 · 请解锁";
    setCharacterMood("locked", "手机未解锁，请解锁 iPhone 后自动就绪", "未解锁", null);
    return;
  }

  dot?.classList.remove("locked");

  if (state.usbConnected) {
    dot?.classList.remove("offline");
    const batObj = state.deviceStats?.diagnostics?.battery;
    const pct = (batObj?.currentCapacity > 0)
      ? Number(batObj.currentCapacity)
      : (state.daemonInfo?.batteryAvailable && Number(state.daemonInfo?.batteryLevel || 0) > 0
        ? Number(state.daemonInfo.batteryLevel)
        : 0);
    if (statusText) {
      if (pct > 0) {
        const boltHtml = batObj?.isCharging
          ? `<span class="charge-bolt-icon" title="正在充电">${icons.boltMini}</span>`
          : "";
        statusText.innerHTML = `<span class="tabular">已连接 · ${pct}%</span>${boltHtml}`;
      } else {
        statusText.textContent = "已连接";
      }
    }
    const { count: selCount } = getSelectedSummaryStats();
    let idleCaption = "已连接，点右上角「同步」更新最新相册";
    if (selCount > 0) {
      idleCaption = `已选 ${selCount} 项待清理，按 Enter 一键删除`;
    } else if (state.daemonReady) {
      idleCaption = "直连就绪，悬停按空格秒看原图与视频";
    }
    // 右下角迷你 MacBook 灵动岛与收起胶囊保持极简连接状态
    setCharacterMood("idle", idleCaption, "已连接", null);
  } else if (state.catalog) {
    dot?.classList.add("offline");
    if (statusText) statusText.textContent = "已断开 · 离线浏览";
    setCharacterMood("offline", "离线浏览中，插上数据线可播视频或清理", "离线", null);
  } else {
    dot?.classList.add("offline");
    if (statusText) statusText.textContent = "未连接";
    setCharacterMood("offline", "用数据线连接 iPhone 以同步相册", "未连接", null);
  }
}

export function refreshIdleConsoleStatus() {
  if (state.task?.running) return;
  renderIdleStatusFromUsb();
  renderEmptyTerminalSummary();
}

export function updateUsbVisuals(usb) {
  if (!usb) return;
  state.usbConnected = Boolean(usb.connected);
  state.usbDevices = Array.isArray(usb.devices) ? usb.devices : [];
  if (!state.usbConnected) {
    state.daemonReady = false;
    state.daemonLocked = false;
  }
  if (!state.task.running) {
    renderIdleStatusFromUsb();
    renderEmptyTerminalSummary();
  }
}

export function updateTaskVisuals(task, isJobFinished = false, customDoneCaption = "") {
  if (task) {
    state.task = { ...state.task, ...task };
  }
  const t = state.task;
  const dot = document.getElementById("deviceStatusDot");
  const statusText = document.getElementById("deviceStatusText");
  const btnRescan = document.getElementById("btnRescan");
  const btnRescanText = document.getElementById("btnRescanText");
  const isScanningJob = Boolean(t.running) && t.kind !== "delete" && t.phase !== "deleting";

  if (btnRescan) {
    btnRescan.disabled = Boolean(t.running) && !isScanningJob;
    btnRescan.classList.toggle("is-scanning", isScanningJob);
    btnRescan.classList.toggle("is-cancellable", isScanningJob);
    btnRescan.title = isScanningJob ? "点击取消当前同步" : "同步 iPhone 相册";
  }
  if (btnRescanText) {
    btnRescanText.textContent = isScanningJob ? "取消同步" : "同步";
  }

  if (t.running) {
    clearTimeout(doneResetTimer);
    const isLocked = t.phase === "locked";
    if (isLocked && state.consoleMode === "collapsed") {
      setConsoleMode("mini");
    }
    if (state.termTab !== "logs") setTermTab("logs");

    if (dot) {
      dot.classList.remove("offline");
      dot.classList.toggle("busy", !isLocked);
      dot.classList.toggle("locked", isLocked);
    }

    if (isLocked) {
      if (statusText) statusText.textContent = "未解锁";
      setCharacterMood(
        "locked",
        "手机未解锁，请解锁 iPhone 后自动继续",
        "未解锁",
        null
      );
      return;
    }

    const isChecking = t.phase === "checking";
    if (statusText) {
      statusText.textContent = isChecking
        ? "检测中…"
        : (t.kind === "delete" ? "正在清理…" : "正在扫描…");
    }

    const pct = t.total > 0 ? Math.min(100, Math.round((t.current / t.total) * 100)) : 20;

    const isDeleting = t.kind === "delete" || t.phase === "deleting";
    const diLabel = isChecking
      ? "检测中"
      : isDeleting
        ? (t.total > 0 ? `清理中 ${pct}%` : "准备清理")
        : (t.total > 0 ? `同步中 ${pct}%` : "同步中");

    setCharacterMood(
      isDeleting ? "deleting" : "scanning",
      isChecking
        ? "正在检测连接与解锁状态…"
        : (t.last_log || (isDeleting ? "正在清理选中项目…" : "正在同步相册…")),
      diLabel,
      t.total > 0 && !isChecking ? pct : null
    );
  } else {
    dot?.classList.remove("busy", "locked");

    if (t.last_error) {
      const isNoDevice = t.last_error.includes("未检测到") || t.last_error.includes("断开") || !state.usbConnected;
      if (dot) dot.classList.toggle("offline", isNoDevice);
      if (statusText) statusText.textContent = isNoDevice ? "未连接" : "请解锁手机";

      setCharacterMood(
        "offline",
        isNoDevice ? "用数据线连接 iPhone 以同步相册" : t.last_error,
        isNoDevice ? "未连接" : "需解锁",
        null
      );
    } else if (isJobFinished) {
      dot?.classList.remove("offline");
      if (statusText) statusText.textContent = state.usbConnected ? "已连接" : "已完成";
      setCharacterMood("done", customDoneCaption || "全部处理完成", "已完成", 100);
      clearTimeout(doneResetTimer);
      doneResetTimer = setTimeout(() => {
        if (!state.task.running) {
          renderIdleStatusFromUsb();
        }
      }, 2400);
    } else {
      renderIdleStatusFromUsb();
      if (!state.catalog) setTermTab("guide");
    }
  }
}

export function initMacBookWidgetInteractions() {
  if (mb) return;
  mb = createMacBook({
    storageKey: "photo_cleaner.mbk",
    label: "连接与运行终端",
    defaultMode: state.consoleMode === "expanded" || state.consoleMode === "mini" ? state.consoleMode : "collapsed",
    guide: GUIDE,
    tags: { USB: "blue", CACHE: "purple", THUMB: "cyan", VISION: "green", OCR: "green", DELETE: "red", DONE: "green", SYS: "gray" },
    idleIsland: "未连接",
    idleCaption: "用数据线连接 iPhone 以同步相册",
    onToast: showToast,
  });
  setConsoleMode(state.consoleMode);
  setTermTab(state.termTab);
  mb.setStatus({ mood: "offline", island: "未连接", caption: "用数据线连接 iPhone 以同步相册" });
  renderEmptyTerminalSummary();
}
