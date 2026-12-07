---
title: AI Music Studio
emoji: 🎵
colorFrom: purple
colorTo: indigo
sdk: static
pinned: false
---

# 🎵 AI Music Studio · YuE2-3B 音樂生成工作站（原版 v1 ＋ Skills 增強版 v2）

基於開源全歌曲生成模型 **YuE2-3B**、旋律抽取模型 **SheetSage2** 與 **Qwen3** 系列大模型打造的純前端 Web App（HTML5 / CSS3 / Vanilla JavaScript），透過 Hugging Face 官方 `@gradio/client` 連線至雲端 ZeroGPU 伺服器進行非同步音樂與歌詞生成。

本儲存庫同時保留 **原版作品（v1）** 與 **融入 3 個 GitHub Agent Skills 的升級版本（v2）**，方便前後對照展示：

- **線上展示（Hugging Face Spaces）**：https://huggingface.co/spaces/ajenny867523/music
- **原版作品（v1）入口**：根目錄 [`index.html`](./index.html)
- **Skills 增強版（v2）入口**：[`v2/index.html`](./v2/index.html)（線上部署可直接存取 `/v2/`）

---

## 📁 專案目錄結構

```text
musicai/
├── index.html                   # 原版作品 (v1) 網頁結構
├── style.css                    # 原版作品 (v1) 樣式表
├── script.js                    # 原版作品 (v1) 前端互動與 YuE2-3B API 串接
├── v2/                          # ✨ 融入 3 個 GitHub Skills 之後的升級版本 (v2)
│   ├── index.html               # v2 語意化與 ARIA 無障礙介面（含 3D 舞台與編曲面板）
│   ├── style.css                # v2 深色類比錄音室設計系統（Analog Mastering Studio）
│   ├── skills-enhancements.js   # 三大 Skill 增強模組（MusicSkills / Three.js / Toast）
│   ├── script.js                # v2 主程式（完整保留 YuE2-3B API + 本機合成試聽）
│   └── SKILL_REPORT.md          # 個人作業 A 報告與截圖清單
├── vercel.json                  # 靜態部署設定
└── README.md                    # 專案與引用 Skills 完整說明（就是這份）
```

---

## 🧩 v2 引用與融入之 3 個 GitHub Agent Skills

本次從 GitHub 發掘 3 個開源 Agent Skill 儲存庫，參考其核心作法並實際融入至 `v2/` 作品中：

### 1. Aarav90-cpu / MusicSkills（核心音樂編曲與人性化功能增強）
- **Repo 網址**：https://github.com/Aarav90-cpu/MusicSkills
- **Skill 簡介**：專為 AI 代理打造的詞曲創作、多軌 MIDI 編曲與人性化演奏（Humanization）工具包。核心作法包含結構化歌曲段落檢核、透過微時差抖動（Micro-timing jitter，約 ±1～7 ticks）與力度動態（Velocity dynamics，約 ±12）消除 AI 音樂的機械量化感，並支援標準 `.mid` 與同步歌詞 `.lrc` 多格式輸出。
- **融入 v2 的實作內容**：
  - **編曲結構與人性化參數面板**：提供 BPM（60～180）、調性（Key）、人性化微調強度（Jitter / Velocity）與律動感（Groove）控制，可一鍵融入 `Style Prompt`。
  - **歌詞段落快捷列與結構健康度檢核**：一鍵插入 `[Intro]`、`[Verse]`、`[Pre-Chorus]`、`[Chorus]`、`[Bridge]`、`[Outro]`，並即時計算結構評分與句長統計。
  - **同步時間軸歌詞（`.LRC`）預覽與匯出**：播放音樂時同步捲動並高亮當前歌詞，支援匯出標準 `.lrc` 檔。
  - **ABC 符號樂譜人性化試聽與 `.MID` 匯出**：透過 Web Audio API 加入微時差與力度動態即時試聽 ABC 旋律，並可直接編碼下載標準 SMF Type-0 `.mid` 檔。

### 2. CloudAI-X / threejs-skills（即時 3D 音訊視覺化舞台增強）
- **Repo 網址**：https://github.com/CloudAI-X/threejs-skills
- **Skill 簡介**：整理現代 Three.js 與 WebGL 最佳實踐的模組化 Agent Skill 集合，涵蓋燈光系統（`threejs-lighting`）、著色器（`threejs-shaders`）與程序化動畫迴圈（`threejs-animation`）。
- **融入 v2 的實作內容**：
  - **頂部互動式 3D 音訊頻譜舞台**：採用 `AmbientLight` 搭配琥珀金與青綠雙動態 `PointLight`，建構 48 根 3D 環形音訊頻譜柱、中央唱片光環與 320 顆星雲粒子，並支援滑鼠微視差視角互動。
  - **即時 Web Audio API `AnalyserNode` 連動**：播放生成歌曲、本機合成示範曲，或在「AI Cover」上傳原曲時，3D 聲波舞台與 12 根 VU 聲波條皆隨真實頻譜即時跳動。
  - **三模式切換與零空白降級機制**：提供「3D 聲波環」、「星雲律動」與「2D 示波器」切換；首幀即以 3D 透視 Canvas 渲染確保不空白，線上環境自動無縫升級至 Three.js WebGL。

### 3. pbakaus / impeccable（前端介面工藝、無障礙與微互動精修）
- **Repo 網址**：https://github.com/pbakaus/impeccable
- **Skill 簡介**：專注於前端設計品質審查與精修的開源 Skill 框架，透過 `audit`（無障礙與對比度健檢）、`critique`（體驗診斷）、`polish`（視覺層級打磨）與 `animate`（克制微動畫）流程，協助 Web App 跳脫制式 AI 紫藍漸層樣板感。
- **融入 v2 的實作內容**：
  - **深色類比錄音室視覺系統**：以黑曜岩面板搭配琥珀金（`#f59e0b`）與示波器青綠（`#14b8a6`）點綴，導入 `Plus Jakarta Sans`、`Noto Sans TC` 與 `JetBrains Mono` 呈現專業音訊遙測介面。
  - **完整無障礙與鍵盤支援**：補齊「跳至主要內容」連結、ARIA `tablist` / `tab` / `tabpanel` 語意與方向鍵切換、高對比 `:focus-visible` 焦點環與 `prefers-reduced-motion` 響應。
  - **非阻塞式互動回饋**：以右下角 Toast 通知取代生硬的 `alert()`，並優化桌面與手機／平板響應式排版（RWD）。

---

## 🔄 原版（v1）與升級版（v2）功能對照

| 項目 | 原版作品（v1 · 根目錄） | 增強版本（v2 · `v2/`） |
| --- | --- | --- |
| 視覺風格 | 紫藍漸層深色主題 | 深色類比錄音室系統（高對比、等寬遙測字型） |
| 音訊視覺化 | 12 根靜態 CSS 動畫條 | Three.js 3D 聲波環／星雲律動／2D 示波器＋真實頻譜連動 |
| 編曲與風格控制 | 文字輸入＋ 6 個快速風格標籤 | 新增 BPM／調性／人性化微調／律動感建構器 |
| 歌詞編輯與輸出 | 純文字框輸入 | 段落標籤快捷列＋結構評分＋同步 `.LRC` 高亮預覽與匯出 |
| 樂譜與下載格式 | 複製 ABC 文字、下載 MP3／FLAC | 新增 ABC 人性化試聽、標準 `.MID` 匯出、本機即時合成示範曲 |
| 無障礙與回饋 | 基礎點擊切換、`alert()` 提示 | ARIA 鍵盤導覽、高對比焦點環、非阻塞 Toast 通知 |

---

## 🚀 本機執行方式

- **直接開啟**：在 `v2/` 資料夾中直接雙擊 `index.html` 即可看到完整的 3D 透視聲波舞台、人性化編曲面板與「🎹 即時合成示範曲」試聽。
- **啟動本機伺服器（推薦，啟用完整 WebGL Three.js 與雲端 API）**：
  ```powershell
  npx serve .
  ```
  接著在瀏覽器開啟 `http://localhost:3000/`（原版 v1）或 `http://localhost:3000/v2/`（升級版 v2）。
