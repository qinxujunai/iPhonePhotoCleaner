/**
 * 迷你 MacBook Pro 控制台（像素级居中灵动岛 + 纯净苹果文案 + 像素萌宠）
 */

import { icons } from "./icons.js";
import { initPixelPet } from "./pixelPet.js";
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

const MAX_LOG_LINES = 200;
let doneResetTimer = null;
let toastTimer = null;
let snapTimer = null;
let petCtrl = null;

function formatLogTime(tsSec) {
  const d = tsSec ? new Date(tsSec * 1000) : new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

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

  const widget = document.getElementById("macbookWidget");
  const pill = document.getElementById("macbookDockPill");
  if (!widget || !pill) return;

  if (valid === "collapsed") {
    widget.classList.add("hidden");
    widget.classList.remove("expanded");
    pill.classList.remove("hidden");
  } else {
    widget.classList.remove("hidden");
    widget.classList.toggle("expanded", valid === "expanded");
    pill.classList.add("hidden");
    requestAnimationFrame(() => clampMacBookPosition());
  }
}

export function clampMacBookPosition() {
  const widget = document.getElementById("macbookWidget");
  if (!widget || widget.classList.contains("hidden") || !widget.style.left) return;
  const rect = widget.getBoundingClientRect();
  const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
  const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
  widget.style.left = `${Math.min(maxLeft, Math.max(8, rect.left))}px`;
  widget.style.top = `${Math.min(maxTop, Math.max(8, rect.top))}px`;
}

export function renderEmptyTerminalSummary() {
  const body = document.getElementById("termLogs");
  if (!body) return;
  if (body.querySelector(".log-line")) return;

  const totalCount = state.catalog?.summary?.totalCount ?? 0;
  const estBytes = Number(state.analysis?.summary?.estimatedTotalReclaimBytes || 0);
  const ocr = state.ocrStatus || {};
  const { count: selCount, bytes: selBytes } = getSelectedSummaryStats();

  // 场景 A：已插线但设备未解锁，第一时间给足显眼引导
  if (isUsbLockedIdle()) {
    body.innerHTML = `
      <div class="term-empty-summary">
        <div class="term-empty-row"><span class="term-empty-k">状态</span><span class="term-empty-v term-warn-text">未解锁，请解锁 iPhone</span></div>
        <div class="term-empty-row"><span class="term-empty-k">操作</span><span class="term-empty-v">解锁并保持亮屏（首次连接请点“信任”）</span></div>
        <div class="term-empty-row"><span class="term-empty-k">自动</span><span class="term-empty-v">解锁后将自动就绪，无需重插数据线</span></div>
      </div>
    `;
    return;
  }

  // 场景 B：已插线且已解锁，展示高价值实时通道、可释放空间与搜索就绪度
  if (state.usbConnected) {
    const speedLabel = state.usbDevices?.[0]?.linkSpeedLabel || "";
    const channelText = speedLabel
      ? `${speedLabel} · ${state.daemonReady ? "直连就绪" : "正在就绪…"}`
      : (state.daemonReady ? "USB 直连就绪" : "USB 已连接，正在就绪…");

    let spaceText = "点右上角「同步」扫描相册";
    if (selCount > 0) {
      spaceText = `已选 ${selCount} 项 · 将释放 ${fmtBytes(selBytes)}`;
    } else if (estBytes > 0) {
      spaceText = `预计可释放 ${fmtBytes(estBytes)}`;
    } else if (state.catalog) {
      spaceText = `共 ${totalCount.toLocaleString()} 项 · 空间很干净`;
    }

    let ocrText = "悬停按空格预览 · ⌘K 快速搜索";
    if (ocr.totalCount > 0) {
      if (ocr.running && ocr.indexedCount < ocr.totalCount) {
        ocrText = `文字识别 ${ocr.indexedCount} / ${ocr.totalCount}`;
      } else if (ocr.indexedCount >= ocr.totalCount) {
        ocrText = `已索引 ${ocr.indexedCount.toLocaleString()} 张 · ⌘K 搜图内文字`;
      }
    }

    body.innerHTML = `
      <div class="term-empty-summary">
        <div class="term-empty-row"><span class="term-empty-k">通道</span><span class="term-empty-v">${escapeHtml(channelText)}</span></div>
        <div class="term-empty-row"><span class="term-empty-k">空间</span><span class="term-empty-v">${escapeHtml(spaceText)}</span></div>
        <div class="term-empty-row"><span class="term-empty-k">检索</span><span class="term-empty-v">${escapeHtml(ocrText)}</span></div>
      </div>
    `;
    return;
  }

  // 场景 C：未插线 / 离线浏览
  const connText = state.catalog ? "已断开 · 离线浏览中" : "未检测到 iPhone";
  const albumText = state.catalog
    ? `本地缓存 ${totalCount.toLocaleString()} 项${estBytes > 0 ? ` · 可释放 ${fmtBytes(estBytes)}` : ""}`
    : "请用数据线连接 iPhone 与 Mac";
  body.innerHTML = `
    <div class="term-empty-summary">
      <div class="term-empty-row"><span class="term-empty-k">连接</span><span class="term-empty-v">${escapeHtml(connText)}</span></div>
      <div class="term-empty-row"><span class="term-empty-k">相册</span><span class="term-empty-v">${escapeHtml(albumText)}</span></div>
      <div class="term-empty-row"><span class="term-empty-k">提示</span><span class="term-empty-v">插线并解锁屏幕后自动识别就绪</span></div>
    </div>
  `;
}

export function setTermTab(tab) {
  state.termTab = tab === "guide" ? "guide" : "logs";
  const logsEl = document.getElementById("termLogs");
  const guideEl = document.getElementById("guidePane");
  const segLogs = document.getElementById("segLogs");
  const segGuide = document.getElementById("segGuide");

  logsEl?.classList.toggle("hidden", state.termTab !== "logs");
  guideEl?.classList.toggle("active", state.termTab === "guide");
  segLogs?.classList.toggle("active", state.termTab === "logs");
  segGuide?.classList.toggle("active", state.termTab === "guide");
}

export function setCharacterMood(mood, captionText, islandText, pctText = "") {
  const widget = document.getElementById("macbookWidget");
  const caption = document.getElementById("petCaption");
  const diText = document.getElementById("diText");
  const petPct = document.getElementById("petPct");

  if (widget) widget.setAttribute("data-mood", mood);
  if (caption && captionText !== undefined) caption.textContent = captionText;
  if (diText && islandText !== undefined) diText.textContent = islandText;
  if (petPct) petPct.textContent = pctText || "";
  if (petCtrl) petCtrl.setMood(mood);
}

export function clearConsoleLogs() {
  const body = document.getElementById("termLogs");
  if (body) {
    body.innerHTML = "";
    renderEmptyTerminalSummary();
  }
}

export function appendLogEvent(evt) {
  const body = document.getElementById("termLogs");
  if (!body) return;

  const emptySummary = body.querySelector(".term-empty-summary");
  if (emptySummary) emptySummary.remove();

  const row = document.createElement("div");
  row.className = "log-line";
  const tag = escapeHtml(evt.tag || "SYS");
  const level = escapeHtml(evt.level || "info");
  const msg = escapeHtml(evt.msg || "");
  row.innerHTML = `
    <span class="log-ts">${formatLogTime(evt.ts)}</span>
    <span class="log-tag ${tag}">${tag}</span>
    <span class="log-msg ${level}">${msg}</span>
  `;
  body.appendChild(row);

  while (body.childNodes.length > MAX_LOG_LINES) {
    body.removeChild(body.firstChild);
  }
  body.scrollTop = body.scrollHeight;
}

function renderIdleStatusFromUsb() {
  const dot = document.getElementById("deviceStatusDot");
  const statusText = document.getElementById("deviceStatusText");
  const dockDot = document.getElementById("dockStatusDot");
  const dockText = document.getElementById("dockPillText");

  if (isUsbLockedIdle()) {
    dot?.classList.remove("offline", "busy");
    dot?.classList.add("locked");
    dockDot?.classList.remove("offline", "busy");
    dockDot?.classList.add("locked");
    if (statusText) statusText.textContent = "未解锁 · 请解锁";
    setCharacterMood("locked", "手机未解锁，请解锁 iPhone 后自动就绪", "未解锁", "");
    if (dockText) dockText.textContent = "未解锁";
    return;
  }

  dot?.classList.remove("locked");
  dockDot?.classList.remove("locked");

  if (state.usbConnected) {
    dot?.classList.remove("offline");
    dockDot?.classList.remove("offline");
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
    setCharacterMood("idle", idleCaption, "已连接", "");
    if (dockText) dockText.textContent = "已连接";
  } else if (state.catalog) {
    dot?.classList.add("offline");
    dockDot?.classList.add("offline");
    if (statusText) statusText.textContent = "已断开 · 离线浏览";
    setCharacterMood("offline", "离线浏览中，插上数据线可播视频或清理", "离线", "");
    if (dockText) dockText.textContent = "离线";
  } else {
    dot?.classList.add("offline");
    dockDot?.classList.add("offline");
    if (statusText) statusText.textContent = "未连接";
    setCharacterMood("offline", "用数据线连接 iPhone 以同步相册", "未连接", "");
    if (dockText) dockText.textContent = "未连接";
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
  const dockDot = document.getElementById("dockStatusDot");
  const dockText = document.getElementById("dockPillText");
  const progressFill = document.getElementById("termProgressFill");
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
    if (dockDot) {
      dockDot.classList.remove("offline");
      dockDot.classList.toggle("busy", !isLocked);
      dockDot.classList.toggle("locked", isLocked);
    }

    if (isLocked) {
      if (statusText) statusText.textContent = "未解锁";
      setCharacterMood(
        "locked",
        "手机未解锁，请解锁 iPhone 后自动继续",
        "未解锁",
        ""
      );
      if (dockText) dockText.textContent = "未解锁";
      return;
    }

    const isChecking = t.phase === "checking";
    if (statusText) {
      statusText.textContent = isChecking
        ? "检测中…"
        : (t.kind === "delete" ? "正在清理…" : "正在扫描…");
    }

    const pct = t.total > 0 ? Math.min(100, Math.round((t.current / t.total) * 100)) : 20;
    if (progressFill) progressFill.style.width = `${pct}%`;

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
      t.total > 0 && !isChecking ? `${pct}%` : ""
    );
    if (dockText) dockText.textContent = diLabel;
  } else {
    dot?.classList.remove("busy", "locked");
    dockDot?.classList.remove("busy", "locked");

    if (t.last_error) {
      if (progressFill) progressFill.style.width = "0%";
      const isNoDevice = t.last_error.includes("未检测到") || t.last_error.includes("断开") || !state.usbConnected;
      if (dot) dot.classList.toggle("offline", isNoDevice);
      if (dockDot) dockDot.classList.toggle("offline", isNoDevice);
      if (statusText) statusText.textContent = isNoDevice ? "未连接" : "请解锁手机";

      setCharacterMood(
        "offline",
        isNoDevice ? "用数据线连接 iPhone 以同步相册" : t.last_error,
        isNoDevice ? "未连接" : "需解锁",
        ""
      );
      if (dockText) dockText.textContent = isNoDevice ? "未连接" : "需解锁";
    } else if (isJobFinished) {
      dot?.classList.remove("offline");
      dockDot?.classList.remove("offline");
      if (statusText) statusText.textContent = state.usbConnected ? "已连接" : "已完成";
      if (progressFill) progressFill.style.width = "100%";
      setCharacterMood("done", customDoneCaption || "全部处理完成", "已完成", "");
      if (dockText) dockText.textContent = "已完成";
      clearTimeout(doneResetTimer);
      doneResetTimer = setTimeout(() => {
        if (!state.task.running) {
          renderIdleStatusFromUsb();
        }
      }, 2400);
    } else {
      if (progressFill) progressFill.style.width = t.phase === "done" ? "100%" : "0%";
      renderIdleStatusFromUsb();
      if (!state.catalog) setTermTab("guide");
    }
  }
}

export function initMacBookWidgetInteractions() {
  const widget = document.getElementById("macbookWidget");
  const menubar = document.getElementById("macbookMenubar");
  const base = document.getElementById("macbookBase");
  if (!widget) return;

  petCtrl = initPixelPet("pixelPetCanvas");
  const stage = document.querySelector(".pet-stage");
  stage?.addEventListener("click", () => {
    petCtrl?.poke();
  });

  setConsoleMode(state.consoleMode, false);
  setTermTab(state.termTab);

  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;

  function snapToNearestCornerIfClose() {
    if (!moved || !widget.style.left) return;
    const rect = widget.getBoundingClientRect();
    const padX = 24;
    const padY = 22;
    const snapDist = 44;
    const rightLeft = Math.max(8, window.innerWidth - rect.width - padX);
    const bottomTop = Math.max(8, window.innerHeight - rect.height - padY);
    const corners = [
      { left: padX, top: 68 },          // 左上安全区
      { left: rightLeft, top: 68 },     // 右上安全区
      { left: padX, top: bottomTop },   // 左下角
      { left: rightLeft, top: bottomTop }, // 右下默认角
    ];
    let target = null;
    for (const c of corners) {
      if (Math.hypot(rect.left - c.left, rect.top - c.top) <= snapDist) {
        target = c;
        break;
      }
    }
    if (target) {
      widget.classList.add("is-snapping");
      widget.style.left = `${target.left}px`;
      widget.style.top = `${target.top}px`;
      clearTimeout(snapTimer);
      snapTimer = setTimeout(() => widget.classList.remove("is-snapping"), 360);
    }
  }

  function resetMacBookPosition() {
    if (!widget.style.left) return;
    const rect = widget.getBoundingClientRect();
    const targetLeft = Math.max(8, window.innerWidth - rect.width - 24);
    const targetTop = Math.max(8, window.innerHeight - rect.height - 22);
    widget.classList.add("is-snapping");
    widget.style.left = `${targetLeft}px`;
    widget.style.top = `${targetTop}px`;
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      widget.classList.remove("is-snapping");
      widget.style.left = "";
      widget.style.top = "";
      widget.style.right = "";
      widget.style.bottom = "";
    }, 360);
    showToast("小电脑已归位");
  }

  function onPointerDown(e) {
    if (e.target.closest("button")) return;
    dragging = true;
    moved = false;
    widget.classList.remove("is-snapping");
    const rect = widget.getBoundingClientRect();
    widget.style.left = `${rect.left}px`;
    widget.style.top = `${rect.top}px`;
    widget.style.right = "auto";
    widget.style.bottom = "auto";
    startX = e.clientX;
    startY = e.clientY;
    startLeft = rect.left;
    startTop = rect.top;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
    const rect = widget.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    const nextLeft = Math.min(maxLeft, Math.max(8, startLeft + dx));
    const nextTop = Math.min(maxTop, Math.max(8, startTop + dy));
    widget.style.left = `${nextLeft}px`;
    widget.style.top = `${nextTop}px`;
  }

  function onPointerUp() {
    if (!dragging) return;
    dragging = false;
    snapToNearestCornerIfClose();
  }

  [menubar, base].forEach((handle) => {
    if (!handle) return;
    handle.addEventListener("pointerdown", onPointerDown);
    handle.addEventListener("pointermove", onPointerMove);
    handle.addEventListener("pointerup", onPointerUp);
    handle.addEventListener("pointercancel", onPointerUp);
  });

  base?.addEventListener("dblclick", resetMacBookPosition);

  document.getElementById("tlClose")?.addEventListener("click", () => setConsoleMode("collapsed"));
  document.getElementById("tlMinimize")?.addEventListener("click", () => setConsoleMode("collapsed"));
  document.getElementById("tlExpand")?.addEventListener("click", () => {
    setConsoleMode(state.consoleMode === "expanded" ? "mini" : "expanded");
  });
  menubar?.addEventListener("dblclick", (e) => {
    if (e.target.closest("button")) return;
    setConsoleMode(state.consoleMode === "expanded" ? "mini" : "expanded");
  });
  window.addEventListener("resize", clampMacBookPosition);
  document.getElementById("macbookDockPill")?.addEventListener("click", () => setConsoleMode("mini"));
  document.getElementById("segLogs")?.addEventListener("click", () => setTermTab("logs"));
  document.getElementById("segGuide")?.addEventListener("click", () => setTermTab("guide"));
}
