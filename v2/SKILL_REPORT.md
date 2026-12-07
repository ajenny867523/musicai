# 個人作業 A：運用 GitHub Agent Skills 增強「AI Music Studio」Web App

## 作品資訊

- **作品名稱**：AI Music Studio · YuE2-3B 音樂生成工作站
- **GitHub 儲存庫網址**：https://github.com/ajenny867523/musicai
- **線上展示網址（Hugging Face Spaces）**：https://huggingface.co/spaces/ajenny867523/music

---

## 一、發掘與引用之 3 個 GitHub Skill Repo 簡介與融入作法

### Skill 1：Aarav90-cpu / MusicSkills（核心音樂編曲與人性化功能增強）

- **Repo 網址**：https://github.com/Aarav90-cpu/MusicSkills
- **Skill 簡介**：
  - `MusicSkills` 是一套專為 AI 代理設計的詞曲創作、多軌 MIDI 編曲與人性化演奏（Humanization）Skill 工具包。
  - 其核心作法包含：透過結構化詞曲段落檢核避免歌詞結構鬆散；在編曲時引入微時差抖動（Micro-timing jitter，約 ±1～7 ticks）與力度動態變化（Velocity dynamics，約 ±12），消除 AI 音樂過於機械化的量化感；並支援多格式匯出（包含標準 `.mid` 檔與卡拉 OK 同步時間軸歌詞 `.lrc` 檔）。
- **融入本作品的具體作法**：
  1. **新增「編曲結構與人性化演奏參數」面板**：提供 BPM 速度滑桿（60～180 BPM）、調性（Key）、人性化微調強度（Jitter / Velocity）與律動感（Groove）控制，可一鍵融入 `Style Prompt` 強化生成品質。
  2. **新增「歌詞段落標籤快捷列與結構健康度檢核」**：支援一鍵插入 `[Intro]`、`[Verse]`、`[Pre-Chorus]`、`[Chorus]`、`[Bridge]`、`[Outro]`，並即時分析段落數、句長與副歌完整度評分。
  3. **新增「同步時間軸歌詞（`.lrc`）預覽與匯出」**：播放歌曲時即時捲動並高亮當前歌詞行，且可一鍵匯出標準 `.lrc` 檔。
  4. **新增「ABC 符號樂譜人性化試聽與標準 `.mid` 匯出」**：在瀏覽器端透過 Web Audio API 加入微時差與力度動態即時試聽 ABC 樂譜，並可直接將樂譜編碼成標準 MIDI（`.mid`）檔下載。

---

### Skill 2：CloudAI-X / threejs-skills（即時 3D 音訊視覺化舞台增強）

- **Repo 網址**：https://github.com/CloudAI-X/threejs-skills
- **Skill 簡介**：
  - `threejs-skills` 是一組針對現代 Three.js 與 WebGL 開發所整理出的模組化 Agent Skill 集合，涵蓋 `threejs-lighting`（環境光、點光源與效能配置）、`threejs-shaders` 與 `threejs-animation`（程序化動畫迴圈與互動控制）等最佳實踐規範。
- **融入本作品的具體作法**：
  1. **建立頂部「即時 3D 音訊頻譜視覺化舞台」**：參考其燈光與動畫迴圈設計，結合 `AmbientLight` 與雙動態 `PointLight`（琥珀金與示波器青綠），打造由 48 根 3D 環形頻譜柱、中央唱片光環與 320 顆律動星雲粒子組成的互動舞台，支援滑鼠視角微視差移動。
  2. **串接 Web Audio API `AnalyserNode`**：播放生成的歌曲、本機合成示範曲，或在「AI Cover」分頁上傳原曲試聽時，3D 頻譜柱與下方 12 根 VU 聲波條皆會即時隨音訊能量跳動。
  3. **多模式切換與效能降級方案**：提供「3D 聲波環」、「星雲律動」與「2D 示波器」三種模式切換；首幀即透過 3D 透視 Canvas 渲染不空白，線上環境自動無縫升級至 Three.js WebGL。

---

### Skill 3：pbakaus / impeccable（前端介面工藝、無障礙與微互動精修）

- **Repo 網址**：https://github.com/pbakaus/impeccable
- **Skill 簡介**：
  - `impeccable` 是專注於提升前端設計工藝的開源 Skill 框架，透過 `audit`（無障礙與對比度診斷）、`critique`（設計批判）、`polish`（視覺層級與細節精修）與 `animate`（克制且有意義的微互動動畫）等指令，協助 Web App 跳脫制式、千篇一律的 AI 紫藍漸層樣板感。
- **融入本作品的具體作法**：
  1. **重新設計「深色類比錄音室（Analog Mastering Studio）」視覺系統**：在 `style.css` 中建立高對比 Design Tokens（黑曜岩面板搭配琥珀金與示波器青綠點綴），並導入 `Plus Jakarta Sans`、`Noto Sans TC` 與等寬字型 `JetBrains Mono` 呈現專業 BPM／時間軸遙測數據。
  2. **強化無障礙與鍵盤操作（A11y Audit）**：補齊「跳至主要內容」連結、ARIA `tablist` / `tab` / `tabpanel` 語意與方向鍵切換分頁功能、清晰的 `:focus-visible` 焦點環與 `prefers-reduced-motion` 支援。
  3. **克制微動畫與非阻塞式回饋**：以右下角 Toast 通知取代生硬的彈窗提示，並為按鈕、風格標籤與分頁切換加入流暢的狀態回饋與手機／平板響應式排版（RWD）。

---

## 二、增強功能後的 Web App 畫面截圖（請自行貼上）

建議截取以下 3 張畫面貼入報告，最能展現 3 個 Skill 的增強成果：

1. **主畫面全景截圖**：呈現頂部「Three.js 3D 聲波環舞台」、左側「MusicSkills 編曲與人性化參數面板＋歌詞結構檢核」、以及深色類比錄音室整體視覺風格。
2. **音樂播放與同步互動截圖**：點擊「🎹 即時合成示範曲」（或生成完成後播放），截取 3D 頻譜即時跳動、`LIVE AUDIO SPECTRUM` 狀態燈亮起、右側「同步時間軸歌詞 `.LRC` 高亮」與「匯出 `.MID` / `.LRC`」按鈕畫面。
3. **技術架構與 Skill 增強說明分頁截圖**：切換至第三個分頁「📖 技術架構與 Skill 增強說明」，展示 3 個 GitHub Skill 卡片與作品架構總覽。
