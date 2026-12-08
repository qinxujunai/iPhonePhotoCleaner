/**
 * Apple SF Symbols 6 纯净单色线框图标 + 写实钛金属 iPhone 16 Pro Max + 原生 12 瓣菊花加载器
 */

const sfWrap = (body, size = 16) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons = {
  // 写实微缩 iPhone 16 Pro Max（原色钛金属边框 + 纤细黑边 + 深邃官方壁纸 + 灵动岛）
  iphoneRealistic: `
    <svg width="32" height="44" viewBox="0 0 36 50" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="tiEdge" x1="0" y1="0" x2="36" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ded9d0"/>
          <stop offset="50%" stop-color="#9b958c"/>
          <stop offset="100%" stop-color="#69645d"/>
        </linearGradient>
        <linearGradient id="iosWall" x1="6" y1="4" x2="30" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#111827"/>
          <stop offset="38%" stop-color="#1d4ed8"/>
          <stop offset="72%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <linearGradient id="glassGlare" x1="6" y1="4" x2="24" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <!-- 实体侧键 -->
      <rect x="2.2" y="13" width="1.2" height="3.2" rx="0.5" fill="#a8a299"/>
      <rect x="2.2" y="18" width="1.2" height="4.8" rx="0.5" fill="#a8a299"/>
      <rect x="32.6" y="16" width="1.2" height="6.4" rx="0.5" fill="#a8a299"/>
      <!-- 钛金属中框 -->
      <rect x="3.4" y="1.5" width="29.2" height="47" rx="7.2" fill="url(#tiEdge)"/>
      <!-- 超窄屏幕黑边 -->
      <rect x="4.8" y="2.9" width="26.4" height="44.2" rx="5.8" fill="#09090b"/>
      <!-- 壁纸显示区 -->
      <rect x="5.9" y="4" width="24.2" height="42" rx="4.8" fill="url(#iosWall)"/>
      <!-- 灵动岛 -->
      <rect x="13.4" y="5.5" width="9.2" height="2.6" rx="1.3" fill="#050507"/>
      <circle cx="20.4" cy="6.8" r="0.55" fill="#1e40af"/>
      <!-- 底部 Home 指示条 -->
      <rect x="13.5" y="43.5" width="9" height="1" rx="0.5" fill="#ffffff" fill-opacity="0.72"/>
      <!-- 玻璃斜向高光 -->
      <path d="M5.9 8.8C5.9 6.1 8.1 4 10.7 4H24.4L11.2 35H5.9V8.8Z" fill="url(#glassGlare)"/>
    </svg>
  `,

  // 严格对标 Apple SF Symbols 6 纯净单色几何线框
  overview: sfWrap(
    `<rect x="3" y="3" width="6" height="6" rx="1.6"></rect><rect x="11" y="3" width="6" height="6" rx="1.6"></rect><rect x="3" y="11" width="6" height="6" rx="1.6"></rect><rect x="11" y="11" width="6" height="6" rx="1.6"></rect>`
  ),
  library: sfWrap(
    `<rect x="2.8" y="3.8" width="14.4" height="12.4" rx="2.4"></rect><circle cx="7.2" cy="7.8" r="1.15" fill="currentColor" stroke="none"></circle><path d="m17.2 13.4-3.6-3.6a1.1 1.1 0 0 0-1.6 0l-5.2 5.2"></path>`
  ),
  video: sfWrap(
    `<rect x="2.4" y="5.2" width="10.8" height="9.6" rx="2"></rect><path d="m13.2 8.4 4.2-2.4v8l-4.2-2.4z"></path>`
  ),
  burst: sfWrap(
    `<rect x="5.6" y="5.6" width="11.6" height="11.6" rx="2.2"></rect><path d="M3.2 13.8V5.4A2.2 2.2 0 0 1 5.4 3.2h8.4"></path>`
  ),
  duplicate: sfWrap(
    `<rect x="7" y="7" width="10" height="10" rx="2"></rect><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"></path>`
  ),
  screenshot: sfWrap(
    `<rect x="5.4" y="2.4" width="9.2" height="15.2" rx="2.2"></rect><line x1="8.6" y1="15.2" x2="11.4" y2="15.2"></line>`
  ),
  blur: sfWrap(
    `<circle cx="10" cy="10" r="7"></circle><path d="M10 3a7 7 0 0 0 0 14z" fill="currentColor" stroke="none"></path>`
  ),

  // 通用控制图标
  search: sfWrap(`<circle cx="9.2" cy="9.2" r="5.6"></circle><path d="m16.5 16.5-3.2-3.2"></path>`, 14),
  sun: sfWrap(
    `<circle cx="10" cy="10" r="3.2"></circle><path d="M10 2.2v1.6m0 12.4v1.6M4.5 4.5l1.1 1.1m8.8 8.8 1.1 1.1M2.2 10h1.6m12.4 0h1.6M4.5 15.5l1.1-1.1m8.8-8.8 1.1-1.1"></path>`,
    15
  ),
  moon: sfWrap(`<path d="M16.8 12.1A6.8 6.8 0 0 1 7.9 3.2a5.8 5.8 0 1 0 8.9 8.9z"></path>`, 15),
  autoTheme: sfWrap(`<circle cx="10" cy="10" r="6.8"></circle><path d="M10 3.2a6.8 6.8 0 0 1 0 13.6z" fill="currentColor" stroke="none"></path>`, 15),
  keyboard: sfWrap(
    `<rect x="2.2" y="5" width="15.6" height="10" rx="2"></rect><path d="M5.2 8.4h.01M8.4 8.4h.01M11.6 8.4h.01M14.8 8.4h.01M6.2 11.8h7.6"></path>`,
    15
  ),
  refresh: sfWrap(
    `<path d="M16.5 9.2a6.6 6.6 0 0 0-12-3.6L2.8 7.5"></path><path d="M2.8 3.6v3.9h3.9"></path><path d="M3.5 10.8a6.6 6.6 0 0 0 12 3.6l1.7-1.9"></path><path d="M17.2 16.4v-3.9h-3.9"></path>`,
    14
  ),
  terminal: sfWrap(
    `<rect x="2.5" y="3.5" width="15" height="13" rx="2.2"></rect><path d="m6.2 7.8 2.5 2.2-2.5 2.2"></path><line x1="10.2" y1="12.2" x2="13.8" y2="12.2"></line>`,
    14
  ),
  trash: sfWrap(
    `<path d="M3.5 5.5h13"></path><path d="M7.2 5.5V4a1 1 0 0 1 1-1h3.6a1 1 0 0 1 1 1v1.5"></path><path d="M15.4 5.5l-.8 10.5a1.6 1.6 0 0 1-1.6 1.5H7a1.6 1.6 0 0 1-1.6-1.5L4.6 5.5"></path>`,
    18
  ),
  check: sfWrap(`<polyline points="16.5 5.5 8 14 3.5 9.5"></polyline>`, 12),
  chevronLeft: sfWrap(`<path d="m12.5 15-5-5 5-5"></path>`, 15),
  chevronRight: sfWrap(`<path d="m7.5 15 5-5-5-5"></path>`, 15),
  chevronDown: sfWrap(`<path d="m5.5 7.8 4.5 4.6 4.5-4.6"></path>`, 12),
  boltMini: `<svg width="9.5" height="11" viewBox="0 0 12 14" fill="currentColor" aria-hidden="true"><path d="M6.9 1.1c.2-.4.8-.2.7.2L6.8 5.6h2.9c.4 0 .7.5.4.8l-5 6.5c-.3.4-.9.1-.8-.3l.8-4.4H2.3c-.4 0-.7-.5-.4-.8l5-6.3z"/></svg>`,
  play: `<svg width="9" height="9" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M3 2.2v7.6c0 .5.5.8.9.5l6.2-3.8a.6.6 0 0 0 0-1L3.9 1.7a.6.6 0 0 0-.9.5z"/></svg>`,

  // Apple 原生 12 瓣菊花加载指示器（NSProgressIndicator / UIActivityIndicatorView）
  appleSpinner: `
    <svg class="apple-spinner-svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <g stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="1.0"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.92" transform="rotate(30 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.84" transform="rotate(60 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.76" transform="rotate(90 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.68" transform="rotate(120 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.60" transform="rotate(150 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.52" transform="rotate(180 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.44" transform="rotate(210 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.36" transform="rotate(240 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.28" transform="rotate(270 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.20" transform="rotate(300 12 12)"/>
        <line x1="12" y1="2.5" x2="12" y2="6.2" opacity="0.14" transform="rotate(330 12 12)"/>
      </g>
    </svg>
  `,
};
