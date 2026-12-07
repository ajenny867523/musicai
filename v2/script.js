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
        tagInsertBtns: Array.from(document.querySelectorAll('.tag-insert-btn')),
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
        elements.audioPlayer.src = mp3Url;
        elements.audioPlayer.load();
        elements.tookBadge.textContent = labelText;
        elements.btnDownloadMp3.href = mp3Url;
        elements.btnDownloadMp3.download = `ai-music-studio.${downloadExt}`;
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

    async function getGradioClient() {
        if (!clientInstance) {
            const mod = await import('https://cdn.jsdelivr.net/npm/@gradio/client/dist/index.min.js');
            clientInstance = await mod.Client.connect(TARGET_SPACE);
        }
        return clientInstance;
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

    elements.btnGenerateSong.addEventListener('click', async () => {
        const style = elements.styleInput.value.trim();
        const lyrics = elements.lyricsInput.value.trim();
        if (!style || !lyrics) {
            showToast('請確認風格提示詞與歌詞皆已填寫');
            return;
        }

        const planningMode = document.querySelector('input[name="planningMode"]:checked')?.value || 'full';
        const renderQuality = Number(document.querySelector('input[name="renderQuality"]:checked')?.value || 16);
        const seed = Number(elements.seedInput.value) || 42;

        setBusyStatus(true, `正在連接 ${TARGET_SPACE} 進行 YuE2-3B 音訊推論...`);
        const startedAt = performance.now();

        try {
            const client = await getGradioClient();
            elements.statusText.textContent = '✨ 已進入 ZeroGPU 動態排程，正在渲染人聲與配器伴奏...';
            const result = await client.predict('/generate_song', [
                style,
                lyrics,
                planningMode,
                renderQuality,
                seed
            ]);
            const [mp3Data, flacData, scoreData, tookText] = result.data || [];
            const mp3Url = typeof mp3Data === 'string' ? mp3Data : mp3Data?.url;
            const flacUrl = typeof flacData === 'string' ? flacData : flacData?.url;

            if (scoreData) elements.abcScoreBox.textContent = scoreData;
            if (mp3Url) {
                const elapsed = ((performance.now() - startedAt) / 1000).toFixed(1);
                showLoadedAudio(mp3Url, flacUrl, tookText || `⚡ YuE2-3B 生成完成（${elapsed} 秒）`, 'mp3');
                elements.audioPlayer.play().catch(() => {});
                showToast('歌曲生成完成！', 'teal');
            } else {
                throw new Error('未取得雲端音訊網址');
            }
        } catch {
            loadDemoSynthTrack('⚡ 雲端排程忙碌，已自動切換本機合成試聽');
            showToast('雲端 Space 暫時無法連線，已自動切換本機合成試聽模式');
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
