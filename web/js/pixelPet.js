/**
 * 高精像素小猫桌宠状态轨引擎（零外部依赖 · Retina HiDPI 锐利渲染）
 * 逻辑网格 29×14（基准 CSS 尺寸 58×28）
 */

const PALETTE = {
  ".": null,
  "K": "#27272a", // 深炭灰轮廓
  "W": "#fafaf9", // 奶白毛色
  "S": "#e7e5e4", // 阴影灰白
  "O": "#f59e0b", // 三花橘斑
  "B": "#3f3f46", // 三花黑斑
  "P": "#fda4af", // 粉嫩耳蜗/腮红
  "E": "#18181b", // 亮黑眼睛
  "H": "#fb7185", // 像素小爱心
  "Z": "#94a3b8", // 睡眠 zZ
  "F": "#38bdf8", // 工作小火花
};

// 14x12 端坐朝右像素小猫（帧 A：尾巴自然垂下）
const CAT_SIT_A = [
  "............",
  "...KK..KK...",
  "..KPKKKOPK..",
  "..KOWWWWWK..",
  "..KWWKWWKE..",
  "..KPWWWWPK..",
  "...KWWWWK...",
  "..KWWSSWWK..",
  ".KWWWWWWWWK.",
  "KK.KWWWWK...",
  ".K..KWWWK...",
  "....KK.KK...",
];

// 端坐眨眼 + 翘尾
const CAT_SIT_BLINK = [
  "............",
  "...KK..KK...",
  "..KPKKKOPK..",
  "..KOWWWWWK..",
  "..KWWKWWKK..",
  "..KPWWWWPK..",
  "...KWWWWK...",
  ".KKWWSSWWK..",
  "K.KWWWWWWWK.",
  "...KWWWWK...",
  "....KWWWK...",
  "....KK.KK...",
];

// 趴着打盹（未连接待机）
const CAT_SLEEP = [
  "............",
  "............",
  "............",
  "............",
  "...KK..KK...",
  "..KPKKKOPK..",
  "..KOWWWWWK..",
  "..KWWKKWKK..",
  ".KKWWWWWWWK.",
  "KWWWWSSWWWWK",
  ".KKKKKKKKKK.",
  "............",
];

// 欢快小跑帧 1
const CAT_RUN_1 = [
  "............",
  "....KK..KK..",
  "...KPKKKOPK.",
  "...KOWWWWWK.",
  "...KWWKWWKE.",
  "...KPWWWWPK.",
  ".KK.KWWWWK..",
  "K..KWWSSWWK.",
  "...KWWWWWWK.",
  "..KKWWWWKK..",
  ".K..K..K..K.",
  "............",
];

// 欢快小跑帧 2
const CAT_RUN_2 = [
  "............",
  "....KK..KK..",
  "...KPKKKOPK.",
  "...KOWWWWWK.",
  "...KWWKWWKE.",
  "...KPWWWWPK.",
  "....KWWWWK..",
  ".KKKWWSSWWK.",
  "K..KWWWWWWK.",
  "...KWWWWKK..",
  "...K..K.K...",
  "............",
];

// 开心蹦跳
const CAT_HAPPY = [
  "...KK..KK...",
  "..KPKKKOPK..",
  "..KOWWWWWK..",
  "..KWWKWWKE..",
  "..KPWWWWPK..",
  "...KWWWWK...",
  ".KKWWSSWWKK.",
  "K..KWWWWK..K",
  "...KWWWWK...",
  "..K.K..K.K..",
  "............",
  "............",
];

const HEART_SPRITE = [
  ".HH.HH.",
  "HHHHHHH",
  "HHHHHHH",
  ".HHHHH.",
  "..HHH..",
  "...H...",
];

const ZZ_SMALL = [
  "ZZZ",
  "..Z",
  "ZZZ",
];

function drawSprite(ctx, rows, ox, oy, scale, flipX = false) {
  const h = rows.length;
  const w = rows[0].length;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = PALETTE[ch];
      if (!color) continue;
      const drawX = flipX ? ox + (w - 1 - x) * scale : ox + x * scale;
      ctx.fillStyle = color;
      ctx.fillRect(drawX, oy + y * scale, scale, scale);
    }
  }
}

export function initPixelPet(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) {
    return { setMood() {}, poke() {} };
  }
  const cssW = 58;
  const cssH = 28;
  const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
  canvas.width = cssW * dpr;
  canvas.height = cssH * dpr;

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;

  const scale = 2; // 58x28 逻辑画布 -> 29x14 逻辑网格
  let mood = "idle"; // "idle" | "offline" | "locked" | "scanning" | "deleting" | "done"
  let tick = 0;
  let posX = 7;
  let dir = 1;
  let pokeTicks = 0;

  // 8-bit 彩色小礼花粒子池（纯 Canvas 零资源彩蛋）
  const CONFETTI_COLORS = ["#ff3b30", "#ff9f0a", "#ffd60a", "#30d158", "#38bdf8", "#bf5af2"];
  let confetti = [];

  function spawnConfetti(ox = 28, oy = 12) {
    for (let i = 0; i < 12; i++) {
      if (confetti.length >= 24) confetti.shift();
      const angle = (-Math.PI * 0.9) + (Math.random() * Math.PI * 0.8);
      const speed = 1.1 + Math.random() * 1.9;
      confetti.push({
        x: ox + (Math.random() - 0.5) * 8,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 9 + Math.floor(Math.random() * 5),
      });
    }
  }

  function renderConfetti() {
    if (confetti.length === 0) return;
    const alive = [];
    for (const p of confetti) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.34;
      p.life -= 1;
      if (p.life > 0 && p.x >= 0 && p.x <= cssW && p.y <= 26) {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
        alive.push(p);
      }
    }
    confetti = alive;
  }

  function render() {
    tick++;
    ctx.clearRect(0, 0, cssW, cssH);

    // 底部柔和像素地平线
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(2, 26, cssW - 4, 1);

    if (pokeTicks > 0) {
      pokeTicks--;
      const bounceY = pokeTicks % 2 === 0 ? 1 : 3;
      drawSprite(ctx, CAT_HAPPY, Math.round(posX) * scale, bounceY, scale, dir < 0);
      drawSprite(ctx, HEART_SPRITE, (Math.round(posX) + 12) * scale, 1, 1, false);
      renderConfetti();
      return;
    }

    if (mood === "locked") {
      posX = 7;
      dir = 1;
      const isBlink = (tick % 16 === 0);
      drawSprite(ctx, isBlink ? CAT_SIT_BLINK : CAT_SIT_A, posX * scale, 2, scale, false);
      // 头顶呼吸闪烁柔和琥珀橙等待提示点
      if (tick % 8 < 5) {
        ctx.fillStyle = "#ff9f0a";
        ctx.fillRect(21 * scale, 3, 4, 4);
      }
      renderConfetti();
      return;
    }

    if (mood === "scanning" || mood === "deleting") {
      const speed = mood === "deleting" ? 1.25 : 0.75;
      posX += dir * speed;
      if (posX >= 15) {
        posX = 15;
        dir = -1;
      } else if (posX <= 1) {
        posX = 1;
        dir = 1;
      }
      const frame = (tick % 2 === 0) ? CAT_RUN_1 : CAT_RUN_2;
      drawSprite(ctx, frame, Math.round(posX) * scale, 2, scale, dir < 0);

      if (mood === "deleting") {
        // 清理时尾后冒出像素火花
        ctx.fillStyle = tick % 2 === 0 ? "#fb7185" : "#fbbf24";
        const fx = dir > 0 ? Math.round(posX) * scale - 4 : (Math.round(posX) + 13) * scale;
        ctx.fillRect(fx, 18, 2, 2);
      }
      renderConfetti();
      return;
    }

    if (mood === "done") {
      const yOff = (tick % 4 < 2) ? 1 : 3;
      drawSprite(ctx, CAT_HAPPY, 8 * scale, yOff, scale, false);
      if (tick % 6 < 4) {
        drawSprite(ctx, HEART_SPRITE, 22 * scale, 2, 1, false);
      }
      renderConfetti();
      return;
    }

    if (mood === "offline") {
      posX = 5;
      dir = 1;
      drawSprite(ctx, CAT_SLEEP, posX * scale, 4, scale, false);
      // 呼吸飘浮 zZ
      const zShift = Math.floor((tick % 12) / 4);
      drawSprite(ctx, ZZ_SMALL, 20 * scale, 8 - zShift * 2, 1, false);
      if (tick % 12 >= 4) {
        drawSprite(ctx, ZZ_SMALL, 24 * scale, 4 - zShift, 1, false);
      }
      renderConfetti();
      return;
    }

    // 默认 idle：端坐偶尔眨眼
    posX = 7;
    dir = 1;
    const isBlink = (tick % 26 === 0) || (tick % 26 === 1);
    drawSprite(ctx, isBlink ? CAT_SIT_BLINK : CAT_SIT_A, posX * scale, 2, scale, false);
    renderConfetti();
  }

  render();
  const timer = setInterval(render, 125); // 8fps，极其省电且灵动

  canvas.addEventListener("click", () => {
    pokeTicks = 10;
    spawnConfetti((Math.round(posX) + 6) * scale, 10);
    render();
  });

  window.addEventListener("beforeunload", () => clearInterval(timer));

  return {
    setMood(nextMood) {
      if (mood !== nextMood) {
        mood = nextMood;
        if (nextMood === "scanning" || nextMood === "deleting") {
          posX = 6;
          dir = 1;
        } else if (nextMood === "done") {
          spawnConfetti(28, 11);
        }
        render();
      }
    },
    poke() {
      pokeTicks = 10;
      spawnConfetti((Math.round(posX) + 6) * scale, 10);
      render();
    },
  };
}
