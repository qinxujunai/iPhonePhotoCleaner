/*! mini-macbook v2.0.0 · pixelPet · shared by 灵枢 & iPhone 相册瘦身 · MIT */
/**
 * 像素三花猫（零依赖 · Retina 锐利渲染 · 页面隐藏时自动休眠省电）
 * 逻辑网格 29×14（CSS 尺寸 58×28，像素放大 2×）
 *
 * 情绪：idle · offline · locked · scanning · deleting · done · thinking · error
 */

const PALETTE = {
  ".": null,
  K: "#27272a", // 轮廓
  W: "#fafaf9", // 奶白
  S: "#e7e5e4", // 阴影白
  O: "#f59e0b", // 三花 · 橘
  B: "#3f3f46", // 三花 · 黑
  P: "#fda4af", // 耳蜗 / 腮红
  E: "#18181b", // 眼睛
  H: "#fb7185", // 爱心
  Z: "#94a3b8", // zZ
  R: "#ff453a", // 警示
};

// 端坐（朝右）· 左耳橘、右耳黑、背部黑橘双斑
const SIT = [
  "............",
  "...KK..KK...",
  "..KOKKKBPK..",
  "..KOOWWBBK..",
  "..KWWKWWKE..",
  "..KPWWWWPK..",
  "...KWWWWK...",
  "..KWWSSBBK..",
  ".KOOWWWBBWK.",
  "KK.KWWWWK...",
  ".K..KWOWK...",
  "....KK.KK...",
];

const SIT_BLINK = [
  "............",
  "...KK..KK...",
  "..KOKKKBPK..",
  "..KOOWWBBK..",
  "..KWWKWWKK..",
  "..KPWWWWPK..",
  "...KWWWWK...",
  ".KKWWSSBBK..",
  "K.KOOWWWBBK.",
  "...KWWWWK...",
  "....KWOWK...",
  "....KK.KK...",
];

// 托腮思考：前爪抬到下巴
const THINK = [
  "............",
  "...KK..KK...",
  "..KOKKKBPK..",
  "..KOOWWBBK..",
  "..KWWKWWKK..",
  "..KPWWWWPK..",
  "...KWWWKWK..",
  "..KWWSKWWK..",
  ".KOOWWWBBWK.",
  "KK.KWWWWK...",
  ".K..KWOWK...",
  "....KK.KK...",
];

const SLEEP = [
  "............",
  "............",
  "............",
  "............",
  "...KK..KK...",
  "..KOKKKBPK..",
  "..KOOWWBBK..",
  "..KWWKKWKK..",
  ".KKOOWWBBWK.",
  "KWWOOSSBBWWK",
  ".KKKKKKKKKK.",
  "............",
];

const RUN_1 = [
  "............",
  "....KK..KK..",
  "...KOKKKBPK.",
  "...KOOWWBBK.",
  "...KWWKWWKE.",
  "...KPWWWWPK.",
  ".KK.KWWWWK..",
  "K..KWWSBBWK.",
  "...KOOWWBBK.",
  "..KKWWWWKK..",
  ".K..K..K..K.",
  "............",
];

const RUN_2 = [
  "............",
  "....KK..KK..",
  "...KOKKKBPK.",
  "...KOOWWBBK.",
  "...KWWKWWKE.",
  "...KPWWWWPK.",
  "....KWWWWK..",
  ".KKKWWSBBWK.",
  "K..KOOWWBBK.",
  "...KWWWWKK..",
  "...K..K.K...",
  "............",
];

const HAPPY = [
  "...KK..KK...",
  "..KOKKKBPK..",
  "..KOOWWBBK..",
  "..KWWKWWKE..",
  "..KPWWWWPK..",
  "...KWWWWK...",
  ".KKWWSSBBKK.",
  "K..KOOWBBK.K",
  "...KWWWWK...",
  "..K.K..K.K..",
  "............",
  "............",
];

// 炸毛（出错）
const PUFF = [
  "..K.K..K.K..",
  "...KK..KK...",
  "..KOKKKBPK..",
  ".KKOOWWBBKK.",
  "..KWWKWWKE..",
  ".KKPWWWWPKK.",
  "...KWWWWK...",
  ".K.KWSSBBK.K",
  "K.KOOWWWBBK.",
  "..KKWWWWKK..",
  "..K.KWOWK.K.",
  "....KK.KK...",
];

const HEART = [
  ".HH.HH.",
  "HHHHHHH",
  "HHHHHHH",
  ".HHHHH.",
  "..HHH..",
  "...H...",
];

const ZZ = ["ZZZ", "..Z", "ZZZ"];
const BANG = ["R", "R", "R", ".", "R"];

function draw(ctx, rows, ox, oy, scale, flip = false) {
  const w = rows[0].length;
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const color = PALETTE[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(flip ? ox + (w - 1 - x) * scale : ox + x * scale, oy + y * scale, scale, scale);
    }
  }
}

const CONFETTI = ["#ff3b30", "#ff9f0a", "#ffd60a", "#30d158", "#38bdf8", "#bf5af2"];
export const PET_MOODS = ["idle", "offline", "locked", "scanning", "deleting", "done", "thinking", "error"];

/**
 * @param {HTMLCanvasElement} canvas
 * @returns {{ setMood(m:string):void, poke():void, destroy():void, get mood():string }}
 */
export function createPixelPet(canvas) {
  if (!canvas) return { setMood() {}, poke() {}, destroy() {}, mood: "idle" };
  const W = 58;
  const H = 28;
  const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;

  const S = 2;
  let mood = "idle";
  let tick = 0;
  let posX = 7;
  let dir = 1;
  let pokeTicks = 0;
  let particles = [];
  let timer = null;

  function burst(ox = 28, oy = 12, n = 12) {
    for (let i = 0; i < n; i++) {
      if (particles.length >= 28) particles.shift();
      const a = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
      const v = 1.1 + Math.random() * 1.9;
      particles.push({
        x: ox + (Math.random() - 0.5) * 8,
        y: oy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 0.8,
        c: CONFETTI[i % CONFETTI.length],
        life: 9 + Math.floor(Math.random() * 5),
      });
    }
  }

  function drawParticles() {
    if (!particles.length) return;
    particles = particles.filter((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.34;
      p.life -= 1;
      if (p.life <= 0 || p.x < 0 || p.x > W || p.y > 26) return false;
      ctx.fillStyle = p.c;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      return true;
    });
  }

  function render() {
    tick++;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(2, 26, W - 4, 1);

    if (pokeTicks > 0) {
      pokeTicks--;
      draw(ctx, HAPPY, Math.round(posX) * S, pokeTicks % 2 ? 3 : 1, S, dir < 0);
      draw(ctx, HEART, (Math.round(posX) + 12) * S, 1, 1);
      drawParticles();
      return;
    }

    switch (mood) {
      case "scanning":
      case "deleting": {
        const speed = mood === "deleting" ? 1.25 : 0.75;
        posX += dir * speed;
        if (posX >= 15) { posX = 15; dir = -1; }
        if (posX <= 1) { posX = 1; dir = 1; }
        draw(ctx, tick % 2 ? RUN_2 : RUN_1, Math.round(posX) * S, 2, S, dir < 0);
        if (mood === "deleting") {
          ctx.fillStyle = tick % 2 ? "#fbbf24" : "#fb7185";
          ctx.fillRect(dir > 0 ? Math.round(posX) * S - 4 : (Math.round(posX) + 13) * S, 18, 2, 2);
        }
        break;
      }
      case "thinking": {
        posX = 7; dir = 1;
        const tilt = tick % 16 < 8 ? 2 : 3;
        draw(ctx, THINK, posX * S, tilt, S);
        // 思考气泡：三个点依次亮起
        const lit = Math.floor(tick / 3) % 4;
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i < lit ? "#e5e7eb" : "rgba(229,231,235,0.22)";
          ctx.fillRect(40 + i * 4, 6, 2, 2);
        }
        ctx.fillStyle = "rgba(229,231,235,0.35)";
        ctx.fillRect(36, 10, 1, 1);
        break;
      }
      case "error": {
        posX = 7; dir = 1;
        const jitter = tick % 2 ? 1 : -1;
        draw(ctx, PUFF, posX * S + jitter, 2, S);
        if (tick % 6 < 4) draw(ctx, BANG, 42, 4, 2);
        break;
      }
      case "locked": {
        posX = 7; dir = 1;
        draw(ctx, tick % 16 === 0 ? SIT_BLINK : SIT, posX * S, 2, S);
        if (tick % 8 < 5) {
          ctx.fillStyle = "#ff9f0a";
          ctx.fillRect(21 * S, 3, 4, 4);
        }
        break;
      }
      case "done": {
        draw(ctx, HAPPY, 8 * S, tick % 4 < 2 ? 1 : 3, S);
        if (tick % 6 < 4) draw(ctx, HEART, 22 * S, 2, 1);
        break;
      }
      case "offline": {
        posX = 5; dir = 1;
        draw(ctx, SLEEP, posX * S, 4, S);
        const z = Math.floor((tick % 12) / 4);
        draw(ctx, ZZ, 20 * S, 8 - z * 2, 1);
        if (tick % 12 >= 4) draw(ctx, ZZ, 24 * S, 4 - z, 1);
        break;
      }
      default: {
        posX = 7; dir = 1;
        const blink = tick % 26 === 0 || tick % 26 === 1;
        draw(ctx, blink ? SIT_BLINK : SIT, posX * S, 2, S);
      }
    }
    drawParticles();
  }

  function start() {
    if (timer) return;
    timer = setInterval(render, 125); // 8 fps
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);

  render();
  start();

  return {
    get mood() {
      return mood;
    },
    setMood(next) {
      if (!PET_MOODS.includes(next) || next === mood) return;
      mood = next;
      if (next === "scanning" || next === "deleting") { posX = 6; dir = 1; }
      if (next === "done") burst(28, 11);
      render();
    },
    poke() {
      pokeTicks = 10;
      burst((Math.round(posX) + 6) * S, 10);
      render();
    },
    destroy() {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    },
  };
}
