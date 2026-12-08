/*! mini-macbook v2.0.0 · sources · shared by 灵枢 & iPhone 相册瘦身 · MIT */
/**
 * 数据源适配器：把后端事件统一成 { type: "log" | "task" | "hello", data }。
 * - sseSource：Server-Sent Events，断线指数退避重连。
 * - pollSource：增量轮询（since=seq），不重叠请求；后端重启（boot 变化）时自动从头读取。
 */

export function sseSource(url, onEvent, { types = ["log", "task", "hello"], onState = () => {} } = {}) {
  let es = null;
  let closed = false;
  let retry = 800;
  let timer = null;

  function open() {
    if (closed) return;
    es = new EventSource(url);
    es.onopen = () => {
      retry = 800;
      onState("open");
    };
    for (const t of types) {
      es.addEventListener(t, (e) => {
        try {
          onEvent({ type: t, data: JSON.parse(e.data) });
        } catch {
          /* 忽略残缺帧 */
        }
      });
    }
    es.onerror = () => {
      onState("retry");
      es?.close();
      if (closed) return;
      clearTimeout(timer);
      timer = setTimeout(open, retry);
      retry = Math.min(retry * 1.8, 8000);
    };
  }
  open();
  return {
    close() {
      closed = true;
      clearTimeout(timer);
      es?.close();
    },
  };
}

export function pollSource(url, onEvent, { interval = 800, headers = {}, onState = () => {} } = {}) {
  let since = 0;
  let boot = null;
  let closed = false;
  let timer = null;

  async function tick() {
    if (closed) return;
    try {
      const sep = url.includes("?") ? "&" : "?";
      const res = await fetch(`${url}${sep}since=${since}`, { headers, cache: "no-store" });
      const json = await res.json();
      if (json.boot && boot && json.boot !== boot) since = 0;
      boot = json.boot || boot;
      for (const ev of json.events || []) {
        since = Math.max(since, ev.seq || 0);
        onEvent({ type: "log", data: ev });
      }
      if (json.task) onEvent({ type: "task", data: json.task });
      onState("open");
    } catch {
      onState("retry");
    } finally {
      if (!closed) timer = setTimeout(tick, document.hidden ? interval * 4 : interval);
    }
  }
  tick();
  return {
    close() {
      closed = true;
      clearTimeout(timer);
    },
  };
}
