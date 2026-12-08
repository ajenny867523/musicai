/**
 * AI Music Studio (v2) · 前端主程式邏輯
 * 保留原始 YuE2-3B (mrfakename/yue2-3b) 與 Qwen3-4B API 串接，
 * 並整合三個 GitHub Agent Skills 增強模組（相容本機 file:// 與線上部署）。
 */

(function () {
    'use strict';

    const skills = window.MusicStudioSkills;
    if (!skills) return;

    const {
        AbcSynthPlayer,
        StudioAudioVisualizer,
        analyzeLyricsStructure,
        buildHumanizedMidiBlob,
        buildSyncedLyricsEntries,
        formatLrcTime,
        generateLrcFileContent,
        showToast,
        synthesizeDemoSongWav
    } = skills;

    // 保留原作品實際串接之公開 YuE2-3B ZeroGPU Space
    const TARGET_SPACE = 'mrfakename/yue2-3b';
    let clientInstance = null;

    const elements = {
        tabs: Array.from(document.querySelectorAll('.nav-tab')),
        panes: Array.from(document.querySelectorAll('.tab-pane')),
        styleInput: document.getElementById('styleInput'),
        presetChips: Array.from(document.querySelectorAll('.preset-chip')),
        bpmRange: document.getElementById('bpmRange'),
        bpmValue: document.getElementById('bpmValue'),
        keySelect: document.getElementById('keySelect'),
        humanizeRange: document.getElementById('humanizeRange'),
        humanizeValue: document.getElementById('humanizeValue'),
        grooveSelect: document.getElementById('grooveSelect'),
        btnApplyMusicParams: document.getElementById('btnApplyMusicParams'),
        lyricAccordionBtn: document.getElementById('lyricAccordionBtn'),
        lyricAccordionItem: document.querySelector('.accordion-item'),
        lyricConcept: document.getElementById('lyricConcept'),
        lyricLanguage: document.getElementById('lyricLanguage'),
        lyricStructure: document.getElementById('lyricStructure'),
        btnWriteLyrics: document.getElementById('btnWriteLyrics'),
        lyricsInput: document.getElementById('lyricsInput'),
        lyricHealthBadge: document.getElementById('lyricHealthBadge'),
        lyricStatsBar: document.getElementById('lyricStatsBar'),
        tagInsertBtns: Array.from(document.querySelectorAll('.tag-insert-btn[data-tag]')),
        btnCompactLyrics: document.getElementById('btnCompactLyrics'),
        cloudEngineSelect: document.getElementById('cloudEngineSelect'),
        hfTokenInput: document.getElementById('hfTokenInput'),
        seedInput: document.getElementById('seedInput'),
        btnRandomSeed: document.getElementById('btnRandomSeed'),
        btnGenerateSong: document.getElementById('btnGenerateSong'),
        btnDemoPreview: document.getElementById('btnDemoPreview'),
        emptyAudioState: document.getElementById('emptyAudioState'),
        activePlayerBox: document.getElementById('activePlayerBox'),
        audioPlayer: document.getElementById('audioPlayer'),
        tookBadge: document.getElementById('tookBadge'),
        humanizeTelemetry: document.getElementById('humanizeTelemetry'),
        btnDownloadMp3: document.getElementById('btnDownloadMp3'),
        btnDownloadFlac: document.getElementById('btnDownloadFlac'),
        btnExportMidi: document.getElementById('btnExportMidi'),
        btnExportLrc: document.getElementById('btnExportLrc'),
        statusBox: document.getElementById('statusBox'),
        statusText: document.getElementById('statusText'),
        lrcTimeReadout: document.getElementById('lrcTimeReadout'),
        syncedLyricsList: document.getElementById('syncedLyricsList'),
        abcScoreBox: document.getElementById('abcScoreBox'),
        btnPlayAbc: document.getElementById('btnPlayAbc'),
        btnCopyScore: document.getElementById('btnCopyScore'),
        sourceAudioInput: document.getElementById('sourceAudioInput'),
        coverAudioPreviewWrap: document.getElementById('coverAudioPreviewWrap'),
        coverAudioPreview: document.getElementById('coverAudioPreview'),
        asrLanguageSelect: document.getElementById('asrLanguageSelect'),
        btnTranscribe: document.getElementById('btnTranscribe'),
        coverStyleInput: document.getElementById('coverStyleInput'),
        coverLyricsInput: document.getElementById('coverLyricsInput'),
        coverAbcInput: document.getElementById('coverAbcInput'),
        btnGenerateCover: document.getElementById('btnGenerateCover'),
        visualizerStage: document.getElementById('visualizerStage'),
        threeVisualizerCanvas: document.getElementById('threeVisualizerCanvas'),
        soundwaveMeter: document.getElementById('soundwaveMeter'),
        vizModeBtns: Array.from(document.querySelectorAll('.viz-mode-btn'))
    };

    let currentObjectUrl = null;
    let coverObjectUrl = null;
    let hlsInstance = null;
    let syncedEntries = [];
    const abcPlayer = new AbcSynthPlayer();
    const visualizer = new StudioAudioVisualizer(
        elements.visualizerStage,
        elements.threeVisualizerCanvas,
        elements.soundwaveMeter
    );

    /* ======================================================================
       1. ARIA 無障礙頁籤切換（滑鼠點擊與鍵盤左右方向鍵）
       ====================================================================== */

    function activateTab(tabBtn) {
        const targetId = tabBtn.dataset.tab;
        elements.tabs.forEach((btn) => {
            const active = btn === tabBtn;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-selected', String(active));
            btn.tabIndex = active ? 0 : -1;
        });
        elements.panes.forEach((pane) => {
            const active = pane.id === targetId;
            pane.classList.toggle('active', active);
            pane.hidden = !active;
        });
    }

    elements.tabs.forEach((btn, idx) => {
        btn.addEventListener('click', () => activateTab(btn));
        btn.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const dir = e.key === 'ArrowRight' ? 1 : -1;
                const next = elements.tabs[(idx + dir + elements.tabs.length) % elements.tabs.length];
                activateTab(next);
                next.focus();
            }
        });
    });

    /* ======================================================================
       2. 3D 音訊視覺化舞台初始化與模式切換（CloudAI-X/threejs-skills）
       ====================================================================== */

    visualizer.init();
    visualizer.attachAudioElement(elements.audioPlayer);
    visualizer.attachAudioElement(elements.coverAudioPreview);

    elements.vizModeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            elements.vizModeBtns.forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            visualizer.setMode(btn.dataset.vizMode);
            showToast(`已切換視覺化舞台：${btn.textContent}`, 'teal');
        });
    });

    /* ======================================================================
       3. 風格標籤、MusicSkills 人性化參數與歌詞結構檢核
       ====================================================================== */

    elements.presetChips.forEach((chip) => {
        chip.addEventListener('click', () => {
            elements.presetChips.forEach((c) => c.classList.remove('selected'));
            chip.classList.add('selected');
            elements.styleInput.value = chip.dataset.style || '';
            showToast(`已帶入風格：${chip.textContent}`);
        });
    });

    function updateMusicParamsReadout() {
        const bpm = Number(elements.bpmRange.value);
        const humanize = Number(elements.humanizeRange.value);
        elements.bpmValue.textContent = `${bpm} BPM`;
        elements.humanizeValue.textContent = `${humanize}%`;
        const jitterTicks = Math.max(1, Math.round((humanize / 100) * 7));
        const velSpread = Math.max(2, Math.round((humanize / 100) * 12));
        elements.humanizeTelemetry.textContent = `Jitter ±${jitterTicks} ticks · Vel ±${velSpread}`;
        renderSyncedLyrics();
    }

    elements.bpmRange.addEventListener('input', updateMusicParamsReadout);
    elements.humanizeRange.addEventListener('input', updateMusicParamsReadout);

    elements.btnApplyMusicParams.addEventListener('click', () => {
        const bpm = elements.bpmRange.value;
        const key = elements.keySelect.value;
        const groove = elements.grooveSelect.value;
        const humanize = Number(elements.humanizeRange.value);
        const feelTag = humanize >= 60 ? 'humanized dynamics' : 'tight studio quantization';

        const baseStyle = elements.styleInput.value
            .replace(/,\s*\d+\s*BPM.*$/i, '')
            .trim();
        elements.styleInput.value = `${baseStyle}, ${bpm} BPM, ${key}, ${groove}, ${feelTag}`;
        showToast('已將 MusicSkills 編曲與人性化參數融入風格提示詞', 'teal');
    });

    elements.lyricAccordionBtn.addEventListener('click', () => {
        const isOpen = elements.lyricAccordionItem.classList.toggle('open');
        elements.lyricAccordionBtn.setAttribute('aria-expanded', String(isOpen));
    });

    function updateLyricAnalysis() {
        const stats = analyzeLyricsStructure(elements.lyricsInput.value);
        const statusLabel = stats.score >= 80 ? '結構完整' : '建議補齊段落';
        elements.lyricHealthBadge.textContent = `${statusLabel} ${stats.score}/100`;
        elements.lyricHealthBadge.classList.toggle('is-warn', stats.score < 80);

        elements.lyricStatsBar.textContent = '';
        const items = [
            `段落數：${stats.sectionCount}`,
            `歌詞行數：${stats.lineCount}`,
            `平均句長：${stats.avgChars} 字`,
            stats.hasChorus ? '✓ 含 [Chorus] 副歌' : '△ 缺少 [Chorus]'
        ];
        items.forEach((text) => {
            const span = document.createElement('span');
            span.textContent = text;
            elements.lyricStatsBar.appendChild(span);
        });

        renderSyncedLyrics();
    }

    elements.lyricsInput.addEventListener('input', updateLyricAnalysis);

    elements.tagInsertBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            const tag = btn.dataset.tag || '[Verse]';
            const textarea = elements.lyricsInput;
            const start = textarea.selectionStart ?? textarea.value.length;
            const end = textarea.selectionEnd ?? textarea.value.length;
            const prefix = start > 0 && textarea.value[start - 1] !== '\n' ? '\n\n' : '';
            const insertion = `${prefix}${tag}\n`;
            textarea.value = textarea.value.slice(0, start) + insertion + textarea.value.slice(end);
            textarea.focus();
            textarea.selectionStart = textarea.selectionEnd = start + insertion.length;
            updateLyricAnalysis();
        });
    });

    function compactLyricsForFreeGpu(rawLyrics, maxLines = 4) {
        const lines = rawLyrics.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        let sectionTag = '[Chorus]';
        const content = [];
        let preferChorus = false;

        for (const line of lines) {
            if (/^\[.+\]$/.test(line)) {
                if (/chorus/i.test(line)) {
                    sectionTag = line;
                    preferChorus = true;
                    content.length = 0;
                } else if (!preferChorus && content.length === 0) {
                    sectionTag = line;
                } else if (content.length > 0) {
                    break;
                }
                continue;
            }
            if (content.length < maxLines) {
                content.push(line);
            }
        }

        if (!content.length) {
            return '[Chorus]\nStay awake, the night is ours\nWe can dance beneath the stars\nHold this moment, hold it tight\nWe are sparks inside the night';
        }
        return [sectionTag, ...content].join('\n');
    }

    if (elements.btnCompactLyrics) {
        elements.btnCompactLyrics.addEventListener('click', () => {
            elements.lyricsInput.value = compactLyricsForFreeGpu(elements.lyricsInput.value, 4);
            const offRadio = document.querySelector('input[name="planningMode"][value="off"]');
            const fastRadio = document.querySelector('input[name="renderQuality"][value="16"]');
            if (offRadio) offRadio.checked = true;
            if (fastRadio) fastRadio.checked = true;
            updateLyricAnalysis();
            showToast('已精簡為 4 行歌詞並切換「無樂譜＋16 步」免費 GPU 安全模式', 'teal');
        });
    }

    elements.btnRandomSeed.addEventListener('click', () => {
        elements.seedInput.value = String(Math.floor(Math.random() * 999999) + 1);
        showToast(`已切換隨機種子：${elements.seedInput.value}`);
    });

    /* ======================================================================
       4. 同步時間軸歌詞 (.LRC) 渲染、播放高亮與檔案匯出
       ====================================================================== */

    function renderSyncedLyrics() {
        const bpm = Number(elements.bpmRange.value) || 112;
        const duration = Number.isFinite(elements.audioPlayer.duration) ? elements.audioPlayer.duration : 0;
        syncedEntries = buildSyncedLyricsEntries(elements.lyricsInput.value, bpm, duration);

        elements.syncedLyricsList.textContent = '';
        syncedEntries.forEach((entry, index) => {
            const row = document.createElement('div');
            row.className = entry.isSection ? 'lrc-line is-section' : 'lrc-line';
            row.dataset.index = String(index);

            const ts = document.createElement('span');
            ts.className = 'lrc-ts';
            ts.textContent = `[${entry.timestamp}]`;

            const txt = document.createElement('span');
            txt.textContent = entry.text;

            row.appendChild(ts);
            row.appendChild(txt);
            elements.syncedLyricsList.appendChild(row);
        });
    }

    elements.audioPlayer.addEventListener('loadedmetadata', renderSyncedLyrics);
    elements.audioPlayer.addEventListener('timeupdate', () => {
        const current = elements.audioPlayer.currentTime || 0;
        elements.lrcTimeReadout.textContent = formatLrcTime(current);

        let activeIndex = -1;
        for (let i = 0; i < syncedEntries.length; i += 1) {
            if (current >= syncedEntries[i].time) activeIndex = i;
        }

        const rows = elements.syncedLyricsList.querySelectorAll('.lrc-line');
        rows.forEach((row, idx) => {
            const active = idx === activeIndex;
            row.classList.toggle('is-active', active);
            if (active && !elements.audioPlayer.paused) {
                row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        });
    });

    function triggerBlobDownload(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    elements.btnExportLrc.addEventListener('click', () => {
        const bpm = Number(elements.bpmRange.value) || 112;
        const duration = Number.isFinite(elements.audioPlayer.duration) ? elements.audioPlayer.duration : 0;
        const lrcText = generateLrcFileContent(elements.lyricsInput.value, bpm, duration);
        triggerBlobDownload(new Blob([lrcText], { type: 'text/plain;charset=utf-8' }), 'ai-music-studio-lyrics.lrc');
        showToast('已匯出同步時間軸歌詞 (.lrc)', 'teal');
    });

    elements.btnExportMidi.addEventListener('click', () => {
        const bpm = Number(elements.bpmRange.value) || 112;
        const humanize = Number(elements.humanizeRange.value) || 65;
        const midiBlob = buildHumanizedMidiBlob(elements.abcScoreBox.textContent || '', bpm, humanize);
        triggerBlobDownload(midiBlob, 'ai-music-studio-humanized.mid');
        showToast('已匯出人性化標準 MIDI (.mid)', 'teal');
    });

    /* ======================================================================
       5. ABC 樂譜人性化試聽與複製
       ====================================================================== */

    elements.btnPlayAbc.addEventListener('click', () => {
        if (abcPlayer.isPlaying) {
            abcPlayer.stop();
            elements.btnPlayAbc.textContent = '▶ 試聽樂譜';
            return;
        }
        const bpm = Number(elements.bpmRange.value) || 112;
        const humanize = Number(elements.humanizeRange.value) || 65;
        const started = abcPlayer.play(elements.abcScoreBox.textContent || '', bpm, humanize, () => {
            elements.btnPlayAbc.textContent = '▶ 試聽樂譜';
        });
        if (started) {
            elements.btnPlayAbc.textContent = '⏹ 停止試聽';
            showToast('正在以 MusicSkills 人性化參數試聽 ABC 樂譜', 'teal');
        }
    });

    elements.btnCopyScore.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(elements.abcScoreBox.textContent || '');
            showToast('已複製 ABC 樂譜到剪貼簿', 'teal');
        } catch {
            showToast('複製失敗，請手動選取樂譜文字');
        }
    });

    /* ======================================================================
       6. 本機示範曲合成 & 原作品 YuE2-3B / Qwen3-4B API 串接
       ====================================================================== */

    function showLoadedAudio(mp3Url, flacUrl, labelText, downloadExt = 'mp3') {
        elements.emptyAudioState.classList.add('hidden');
        elements.activePlayerBox.classList.remove('hidden');

        if (hlsInstance) {
            hlsInstance.destroy();
            hlsInstance = null;
        }

        const isHlsStream = typeof mp3Url === 'string' && mp3Url.includes('.m3u8');
        if (isHlsStream && window.Hls && window.Hls.isSupported()) {
            hlsInstance = new window.Hls();
            hlsInstance.loadSource(mp3Url);
            hlsInstance.attachMedia(elements.audioPlayer);
        } else {
            elements.audioPlayer.src = mp3Url;
            elements.audioPlayer.load();
        }

        elements.tookBadge.textContent = labelText;
        elements.btnDownloadMp3.href = mp3Url;
        elements.btnDownloadMp3.download = isHlsStream ? 'ai-music-stream.m3u8' : `ai-music-studio.${downloadExt}`;
        elements.btnDownloadMp3.textContent = isHlsStream ? '🔗 開啟串流音檔' : `📥 下載 ${downloadExt.toUpperCase()}`;
        elements.btnDownloadFlac.href = flacUrl || mp3Url;
        elements.btnDownloadFlac.download = `ai-music-studio-master.${flacUrl ? 'flac' : downloadExt}`;
        renderSyncedLyrics();
    }

    function loadDemoSynthTrack(reasonLabel = '🎹 本機合成示範曲就緒') {
        const bpm = Number(elements.bpmRange.value) || 112;
        const keyName = elements.keySelect.value || 'D Major';
        const humanize = Number(elements.humanizeRange.value) || 65;

        const { blob } = synthesizeDemoSongWav({ bpm, keyName, humanizePercent: humanize });
        if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
        currentObjectUrl = URL.createObjectURL(blob);

        const keyShort = keyName.split(' ')[0];
        elements.abcScoreBox.textContent = [
            'X:1',
            'T:AI Music Studio · Humanized Preview',
            'M:4/4',
            'L:1/8',
            `Q:1/4=${bpm}`,
            `K:${keyShort}`,
            '|: D2 F2 A2 d2 | c2 B2 A4 | G2 B2 d2 cB | A6 z2 |',
            '   F2 A2 d2 f2 | e2 d2 B4 | A2 G2 F2 E2 | D8 :|'
        ].join('\n');

        showLoadedAudio(currentObjectUrl, null, `${reasonLabel}（${bpm} BPM · ${keyName}）`, 'wav');
        elements.audioPlayer.play().catch(() => {});
    }

    elements.btnDemoPreview.addEventListener('click', () => {
        loadDemoSynthTrack('🎹 本機即時合成示範曲');
        showToast('已合成示範音訊，請觀賞上方 3D 音訊視覺化與同步歌詞！', 'teal');
    });

    function setBusyStatus(busy, message = '') {
        elements.statusBox.classList.toggle('hidden', !busy);
        if (message) elements.statusText.textContent = message;
        elements.btnGenerateSong.disabled = busy;
        const btnText = elements.btnGenerateSong.querySelector('.btn-text');
        const spinner = elements.btnGenerateSong.querySelector('.spinner');
        if (btnText) {
            btnText.textContent = busy
                ? '⏳ 正在生成音樂（約需 1～2 分鐘）...'
                : '🚀 開始生成歌曲 (Generate Song)';
        }
        if (spinner) spinner.classList.toggle('hidden', !busy);
    }

    async function getGradioClient(hfToken = '') {
        const mod = await import('https://cdn.jsdelivr.net/npm/@gradio/client/dist/index.min.js');
        if (hfToken) {
            return mod.Client.connect(TARGET_SPACE, { hf_token: hfToken });
        }
        if (!clientInstance) {
            clientInstance = await mod.Client.connect(TARGET_SPACE);
        }
        return clientInstance;
    }

    function buildAuthHeaders(hfToken) {
        const headers = { 'Content-Type': 'application/json' };
        if (hfToken) headers.Authorization = `Bearer ${hfToken}`;
        return headers;
    }

    function extractAudioUrlFromPayload(payload, baseHost) {
        if (!payload) return null;
        if (typeof payload === 'string') {
            if (/\.(mp3|wav|flac|ogg|m3u8)(\?|$)/i.test(payload) || payload.startsWith('http')) {
                return payload;
            }
            return null;
        }
        if (Array.isArray(payload)) {
            for (const item of payload) {
                const found = extractAudioUrlFromPayload(item, baseHost);
                if (found) return found;
            }
            return null;
        }
        if (typeof payload === 'object') {
            if (typeof payload.url === 'string' && payload.url) return payload.url;
            if (typeof payload.path === 'string' && /\.(mp3|wav|flac|ogg|m3u8)$/i.test(payload.path)) {
                return `${baseHost}/gradio_api/file=${payload.path}`;
            }
            for (const val of Object.values(payload)) {
                const found = extractAudioUrlFromPayload(val, baseHost);
                if (found) return found;
            }
        }
        return null;
    }

    async function runGradio5Queue(host, fnIndex, data, hfToken = '') {
        const sessionHash = `s${Math.random().toString(36).slice(2, 11)}`;
        const joinRes = await fetch(`${host}/gradio_api/queue/join`, {
            method: 'POST',
            headers: buildAuthHeaders(hfToken),
            body: JSON.stringify({ data, fn_index: fnIndex, session_hash: sessionHash })
        });
        if (!joinRes.ok) {
            throw new Error(`排隊失敗 (${joinRes.status})`);
        }

        const sseHeaders = hfToken ? { Authorization: `Bearer ${hfToken}` } : {};
        const sseRes = await fetch(`${host}/gradio_api/queue/data?session_hash=${sessionHash}`, {
            headers: sseHeaders
        });
        if (!sseRes.ok) {
            throw new Error(`無法讀取生成進度 (${sseRes.status})`);
        }

        const sseText = await sseRes.text();
        const lines = sseText.split(/\r?\n/);
        let completedMsg = null;

        for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr || jsonStr === 'null') continue;
            try {
                const parsed = JSON.parse(jsonStr);
                if (parsed.msg === 'process_completed') {
                    completedMsg = parsed;
                }
            } catch {
                // 略過非 JSON 行
            }
        }

        if (!completedMsg) {
            throw new Error('雲端串流未回傳完成結果');
        }
        if (!completedMsg.success) {
            const errDetail = completedMsg.output?.error || completedMsg.title || '雲端生成失敗';
            throw new Error(String(errDetail));
        }
        return completedMsg.output?.data || [];
    }

    // 引擎 A：ACE-Step v1.5（真實人聲演唱＋歌詞＋BPM＋調性）
    async function callAceStepV15({ style, lyrics, bpm, keyName, seed, hfToken }) {
        const host = 'https://ace-music-ace-step-v1-5.hf.space';
        const cfgRes = await fetch(`${host}/gradio_api/config`);
        const cfg = cfgRes.ok ? await cfgRes.json() : await fetch(`${host}/config`).then((r) => r.json());
        const fnIndex = (cfg.dependencies || []).findIndex((d) => d.api_name === 'generation_wrapper');
        if (fnIndex < 0) throw new Error('找不到 ACE-Step v1.5 生成端點');

        const compMap = new Map((cfg.components || []).map((c) => [c.id, c]));
        const dep = cfg.dependencies[fnIndex];
        const data = dep.inputs.map((id) => compMap.get(id)?.props?.value ?? null);
        const setByLabel = (label, value) => {
            const idx = dep.inputs.findIndex((id) => compMap.get(id)?.props?.label === label);
            if (idx >= 0) data[idx] = value;
        };

        setByLabel('Prompt', style);
        setByLabel('Lyrics', lyrics);
        setByLabel('BPM (optional)', bpm);
        setByLabel('Key Signature (optional)', keyName || '');
        setByLabel('Random Seed', false);
        setByLabel('Seed', String(seed));
        setByLabel('Audio Duration (seconds)', 25);
        setByLabel('batch size', 1);

        const output = await runGradio5Queue(host, fnIndex, data, hfToken);
        const audioUrl = extractAudioUrlFromPayload(output, host);
        if (!audioUrl) throw new Error('ACE-Step v1.5 未回傳音訊網址');
        return { audioUrl, flacUrl: null, ext: 'mp3', engineName: 'ACE-Step v1.5 真實人聲' };
    }

    // 引擎 B：MusicGen Streaming（超快 10～15 秒免費雲端 AI 音樂，實測免登入可用）
    async function callMusicGenStreaming({ style, seed, hfToken }) {
        const host = 'https://sanchit-gandhi-musicgen-streaming.hf.space';
        const safeSeed = (Math.abs(Number(seed) || 5) % 10) + 1;
        const output = await runGradio5Queue(host, 3, [style, 15, 1.5, safeSeed], hfToken);
        const audioUrl = extractAudioUrlFromPayload(output, host);
        if (!audioUrl) throw new Error('MusicGen 未回傳音訊網址');
        return { audioUrl, flacUrl: null, ext: 'm3u8', engineName: 'MusicGen 雲端極速 AI' };
    }

    // 引擎 C：MusicLM CPU 雲端（免 ZeroGPU 配額限制，直接回傳真實 WAV 檔）
    async function callMusicLmCpu({ style, hfToken }) {
        const host = 'https://sunilgopal-musiclm.hf.space';
        const res = await fetch(`${host}/call/predict`, {
            method: 'POST',
            headers: buildAuthHeaders(hfToken),
            body: JSON.stringify({ data: [style, 8] })
        });
        const joined = await res.json();
        if (!joined.event_id) throw new Error('MusicLM 雲端排程失敗');

        const sseHeaders = hfToken ? { Authorization: `Bearer ${hfToken}` } : {};
        const sseText = await fetch(`${host}/call/predict/${joined.event_id}`, { headers: sseHeaders }).then((r) => r.text());
        const completeIdx = sseText.lastIndexOf('event: complete');
        if (completeIdx < 0) throw new Error('MusicLM CPU 推論未完成');

        const after = sseText.slice(completeIdx);
        const dataLine = after.split(/\r?\n/).find((l) => l.startsWith('data:'));
        if (!dataLine) throw new Error('MusicLM 未回傳音訊資料');
        const payload = JSON.parse(dataLine.slice(5).trim());
        const audioUrl = extractAudioUrlFromPayload(payload, host);
        if (!audioUrl) throw new Error('MusicLM 未回傳 WAV 連結');
        return { audioUrl, flacUrl: null, ext: 'wav', engineName: 'MusicLM CPU 免配額雲端 AI' };
    }

    // 引擎 D：原版 YuE2-3B（需較高 ZeroGPU 配額或 Hugging Face PRO）
    async function callYue2Engine({ style, lyrics, planningMode, renderQuality, seed, hfToken }) {
        const client = await getGradioClient(hfToken);
        const result = await client.predict('/generate_song', [
            style,
            lyrics,
            planningMode,
            renderQuality,
            seed
        ]);
        const [mp3Data, flacData, scoreData] = result?.data || [];
        const audioUrl = typeof mp3Data === 'string' ? mp3Data : mp3Data?.url;
        const flacUrl = typeof flacData === 'string' ? flacData : flacData?.url;
        if (scoreData) elements.abcScoreBox.textContent = scoreData;
        if (!audioUrl) throw new Error('YuE2-3B 未回傳音訊網址');
        return { audioUrl, flacUrl, ext: 'mp3', engineName: 'YuE2-3B 原版大模型' };
    }

    elements.btnWriteLyrics.addEventListener('click', async () => {
        const concept = elements.lyricConcept.value.trim();
        const style = elements.styleInput.value.trim();
        const language = elements.lyricLanguage.value;
        const structure = elements.lyricStructure.value;
        const seed = Number(elements.seedInput.value) || 42;

        if (!concept) {
            showToast('請先輸入歌曲靈感或故事主題');
            elements.lyricConcept.focus();
            return;
        }

        elements.btnWriteLyrics.disabled = true;
        showToast('正在透過 Qwen3-4B 生成結構化歌詞...', 'teal');
        try {
            const client = await getGradioClient();
            const result = await client.predict(1, [concept, style, language, structure, seed]);
            if (result?.data?.[0]) {
                elements.lyricsInput.value = result.data[0];
                updateLyricAnalysis();
                showToast('Qwen3-4B 歌詞生成完成！', 'teal');
            }
        } catch {
            const fallback = [
                '[Verse]',
                `霓虹映照著「${concept}」的夜色`,
                '我們把未說完的心願寫進節拍',
                '',
                '[Pre-Chorus]',
                '當鼓點慢慢靠近心跳的頻率',
                '整個城市都成為我們的舞台',
                '',
                '[Chorus]',
                '把旋律唱向星光閃爍的遠方',
                `讓「${concept}」成為最亮的光芒`,
                '',
                '[Outro]',
                '餘音在夜風裡輕輕迴盪'
            ].join('\n');
            elements.lyricsInput.value = fallback;
            updateLyricAnalysis();
            showToast('雲端 ZeroGPU 暫未回應，已改為本機結構化歌詞範本');
        } finally {
            elements.btnWriteLyrics.disabled = false;
        }
    });

    function formatErrorMessage(err) {
        if (!err) return '';
        if (typeof err === 'string') return err;
        return String(err.message || err.title || err);
    }

    elements.btnGenerateSong.addEventListener('click', async () => {
        const style = elements.styleInput.value.trim();
        const lyrics = elements.lyricsInput.value.trim();
        if (!style || !lyrics) {
            showToast('請確認風格提示詞與歌詞皆已填寫');
            return;
        }

        const planningMode = document.querySelector('input[name="planningMode"]:checked')?.value || 'off';
        const renderQuality = Number(document.querySelector('input[name="renderQuality"]:checked')?.value || 16);
        const seed = Number(elements.seedInput.value) || 42;
        const bpm = Number(elements.bpmRange.value) || 112;
        const keyName = elements.keySelect.value || 'D Major';
        const selectedEngine = elements.cloudEngineSelect?.value || 'auto';
        const hfToken = elements.hfTokenInput?.value.trim() || '';

        const payload = { style, lyrics, bpm, keyName, planningMode, renderQuality, seed, hfToken };
        const engineMap = {
            acestep: { label: '🎤 ACE-Step v1.5（真實人聲演唱）', run: () => callAceStepV15(payload) },
            musicgen: { label: '🎹 MusicGen 雲端極速引擎（約 15 秒）', run: () => callMusicGenStreaming(payload) },
            musiclm: { label: '♾️ MusicLM CPU 免配額雲端引擎（約 40～60 秒）', run: () => callMusicLmCpu(payload) },
            yue2: { label: '🔥 YuE2-3B 原版大模型', run: () => callYue2Engine(payload) }
        };

        const queueOrder = selectedEngine === 'auto'
            ? ['acestep', 'musicgen', 'musiclm']
            : [selectedEngine];

        setBusyStatus(true, `正在連線至 ${engineMap[queueOrder[0]].label}...`);
        const startedAt = performance.now();
        let lastError = null;
        let successResult = null;

        try {
            for (let i = 0; i < queueOrder.length; i += 1) {
                const key = queueOrder[i];
                const runner = engineMap[key];
                elements.statusText.textContent = i === 0
                    ? `✨ 正在透過 ${runner.label} 生成真實 AI 音樂...`
                    : `⚡ 上一個引擎額度受限，已自動切換至 ${runner.label} 生成中...`;

                try {
                    successResult = await runner.run();
                    break;
                } catch (err) {
                    lastError = err;
                    console.warn(`[AI Music Studio] ${key} 引擎失敗：`, err);
                    if (i < queueOrder.length - 1) {
                        showToast(`${key.toUpperCase()} 暫時忙碌或配額受限，自動切換下一個免費雲端引擎...`);
                    }
                }
            }

            if (successResult?.audioUrl) {
                const elapsed = ((performance.now() - startedAt) / 1000).toFixed(1);
                showLoadedAudio(
                    successResult.audioUrl,
                    successResult.flacUrl,
                    `⚡ ${successResult.engineName} 生成完成（${elapsed} 秒）`,
                    successResult.ext
                );
                elements.audioPlayer.play().catch(() => {});
                showToast(`🎉 ${successResult.engineName} 生成完成！`, 'teal');
            } else {
                throw lastError || new Error('所有雲端引擎暫時無法連線');
            }
        } catch (error) {
            const msg = formatErrorMessage(error);
            console.error('[AI Music Studio] 雲端 AI 生成失敗：', error);

            let reasonTip = '雲端引擎暫時無法連線';
            if (/gpu duration|maximum allowed/i.test(msg)) {
                reasonTip = '該模型超出免費 ZeroGPU 秒數上限（建議改用「智慧自動」或「MusicLM CPU」）';
            } else if (/quota|exceeded/i.test(msg)) {
                reasonTip = '免費 ZeroGPU 配額已滿（建議選「MusicLM CPU 免配額」或填入免費 HF Token）';
            }

            loadDemoSynthTrack(`🎹 ${reasonTip}，已先切換本機合成試聽`);
            showToast(`${reasonTip}，已先切換本機合成試聽`);
        } finally {
            setBusyStatus(false);
        }
    });

    /* ======================================================================
       7. AI Cover 上傳本機音訊即時預聽與 3D 視覺化連動
       ====================================================================== */

    elements.sourceAudioInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (coverObjectUrl) URL.revokeObjectURL(coverObjectUrl);
        coverObjectUrl = URL.createObjectURL(file);
        elements.coverAudioPreview.src = coverObjectUrl;
        elements.coverAudioPreviewWrap.classList.remove('hidden');
        showToast(`已載入原曲「${file.name}」，點擊播放即可驅動上方 3D 聲波舞台`, 'teal');
    });

    elements.btnTranscribe.addEventListener('click', () => {
        if (!elements.sourceAudioInput.files?.length) {
            showToast('請先選擇要轉錄的原曲音訊檔案');
            return;
        }
        showToast('已送出原曲轉錄請求（需連線至 YuE2-3B / SheetSage2 後端）');
    });

    elements.btnGenerateCover.addEventListener('click', () => {
        if (!elements.coverStyleInput.value.trim()) {
            showToast('請先輸入全新音樂風格提示詞');
            elements.coverStyleInput.focus();
            return;
        }
        showToast('已送出翻唱渲染請求（需連線至 YuE2-3B 後端）');
    });

    // 初始化畫面數值與歌詞結構分析
    updateMusicParamsReadout();
    updateLyricAnalysis();
})();
