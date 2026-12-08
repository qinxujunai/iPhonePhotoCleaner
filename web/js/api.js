/**
 * 本地 REST API 与 SSE 事件流客户端（支持秒级 USB 预检错误码与热插拔推送）
 */

export async function fetchCatalogAndAnalysis() {
  try {
    const ts = Date.now();
    const [catRes, anaRes] = await Promise.all([
      fetch(`/data/catalog.json?t=${ts}`),
      fetch(`/data/analysis.json?t=${ts}`),
    ]);
    if (!catRes.ok || !anaRes.ok) {
      return { catalog: null, analysis: null };
    }
    const [catalog, analysis] = await Promise.all([catRes.json(), anaRes.json()]);
    return { catalog, analysis };
  } catch (_) {
    return { catalog: null, analysis: null };
  }
}

export async function fetchOcrIndex() {
  try {
    const res = await fetch(`/data/ocr_index.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

export async function fetchDeviceDiagnostics(refresh = false) {
  try {
    const qs = refresh ? "?refresh=1" : "";
    const res = await fetch(`/api/device/diagnostics${qs}`, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

export async function postRescan({ allThumbs = false, maxThumbs = 2000 } = {}) {
  const res = await fetch("/api/rescan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ all_thumbs: allThumbs, max_thumbs: maxThumbs }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    const err = new Error(data.error || "启动相册扫描失败");
    err.code = data.code || "";
    throw err;
  }
  return data;
}

export async function postCancelTask() {
  const res = await fetch("/api/task/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "取消同步失败");
  }
  return data;
}

export async function postDelete(items) {
  const res = await fetch("/api/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: true, items }),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    const err = new Error(data.error || "启动永久删除任务失败");
    err.code = data.code || "";
    throw err;
  }
  return data;
}

export function connectEventStream({ onSnapshot, onUsbStatus, onDaemonReady, onDeviceDiagnostics, onOcrProgress, onLog, onJobDone, onError }) {
  const source = new EventSource("/api/events");

  source.addEventListener("snapshot", (e) => {
    try {
      onSnapshot?.(JSON.parse(e.data));
    } catch (err) {
      console.error("解析 snapshot 失败", err);
    }
  });

  source.addEventListener("usb_status", (e) => {
    try {
      onUsbStatus?.(JSON.parse(e.data));
    } catch (err) {
      console.error("解析 usb_status 失败", err);
    }
  });

  source.addEventListener("daemon_ready", (e) => {
    try {
      onDaemonReady?.(JSON.parse(e.data));
    } catch (err) {
      console.error("解析 daemon_ready 失败", err);
    }
  });

  source.addEventListener("device_diagnostics", (e) => {
    try {
      onDeviceDiagnostics?.(JSON.parse(e.data));
    } catch (err) {
      console.error("解析 device_diagnostics 失败", err);
    }
  });

  source.addEventListener("ocr_progress", (e) => {
    try {
      onOcrProgress?.(JSON.parse(e.data));
    } catch (err) {
      console.error("解析 ocr_progress 失败", err);
    }
  });

  source.addEventListener("log", (e) => {
    try {
      onLog?.(JSON.parse(e.data));
    } catch (err) {
      console.error("解析 log 失败", err);
    }
  });

  source.addEventListener("job_done", (e) => {
    try {
      onJobDone?.(JSON.parse(e.data));
    } catch (err) {
      console.error("解析 job_done 失败", err);
    }
  });

  source.onerror = (err) => {
    onError?.(err);
  };

  return source;
}
