# iPhone 相册瘦身 · iPhonePhotoCleaner

基于 Apple macOS Liquid Glass 原生交互美学打造的本地 iPhone 相册体检与精准清理工作台（体积仅 **5.6 MB**，原生 `arm64` 客户端 + 模块化 Web 界面）。

## 核心特性

- **Apple Liquid Glass 光学界面**：克制石墨主按钮、0.5px 光学高光边框、浅色/纯黑 OLED 自适应主题。
- **右下角悬浮迷你 MacBook Pro 实时工作台**：内置居中灵动岛、像素三花小猫状态桌宠、实时后端扫描终端流与进度条，支持自由拖拽与收起成灵动胶囊。
- **键盘第一生产力**：`⌘K` 聚焦搜索（支持图片 OCR 文字）、`Space` 悬停 Quick Look 无缝看大图与原片视频、`X` 一键标记待删、`Enter` 原生 Alert Sheet 确认永久清理。

## 目录结构

```text
iPhonePhotoCleaner/
├── web/
│   ├── index.html          # 应用骨架与悬浮迷你 MacBook / Quick Look / 快捷键弹窗
│   ├── styles/
│   │   ├── tokens.css      # Apple Liquid Glass 光学材质与双主题设计变量
│   │   └── app.css         # 主工作区、画廊网格与迷你 MacBook 控件样式
│   └── js/
│       ├── app.js          # 主应用控制器
│       ├── api.js          # 本地设备与相册接口封装
│       ├── console.js      # 迷你 MacBook 终端、灵动岛与状态联动
│       ├── pixelPet.js     # 8-bit 像素三花小猫桌宠 Canvas 引擎
│       ├── gallery.js      # 虚拟画廊与 Quick Look 预览
│       ├── icons.js        # 矢量图标库
│       └── state.js        # 全局前端状态管理
└── Info.plist.example      # macOS 原生应用打包描述模板
```

## 待补充演示截图

> 实机运行截图建议保存至 `docs/screenshots/` 并在 GitHub 仓库右上角绑定 Pages 演示地址。
