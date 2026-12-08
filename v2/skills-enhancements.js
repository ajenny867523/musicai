/**
 * AI Music Studio (v2) · GitHub Agent Skills 增強模組
 * --------------------------------------------------------------------------
 * 採用無模組打包依賴的 IIFE 封裝，同時相容本機 file:// 開啟與線上 HTTPS 部署。
 * 1. Aarav90-cpu/MusicSkills：
 *    - 結構化詞曲段落檢核與標籤插入
 *    - 人性化演奏參數（Micro-timing jitter / Velocity dynamics）
 *    - 同步時間軸歌詞 (.lrc) 預覽、即時高亮與匯出
 *    - ABC 符號樂譜解析、人性化 Web Audio 試聽與標準 MIDI (.mid) 匯出
 * 2. CloudAI-X/threejs-skills：
 *    - 首幀即呈現 3D 透視音訊聲波環與星雲舞台（絕不空白）
 *    - 線上環境自動無縫升級至 Three.js WebGL（AmbientLight + 雙動態 PointLight）
 *    - 支援 Web Audio API AnalyserNode 即時頻譜分析與 2D 示波器切換
 * 3. pbakaus/impeccable：
 *    - 非阻塞式 Toast 通知與克制互動回饋
 */

(function (global) {
    'use strict';

    const NOTE_BASE_MIDI = {
        C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71,
        c: 72, d: 74, e: 76, f: 77, g: 79, a: 81, b: 83
    };

    const KEY_SCALES = {
        'C Major': [60, 62, 64, 65, 67, 69, 71, 72],
        'A Minor': [57, 59, 60, 62, 64, 65, 67, 69],
        'D Major': [62, 64, 66, 67, 69, 71, 73, 74],
        'G Major': [55, 57, 59, 60, 62, 64, 66, 67],
        'F Minor': [53, 55, 56, 58, 60, 61, 63, 65],
        'Eb Major': [63, 65, 67, 68, 70, 72, 74, 75]
    };

    /**
     * 顯示非阻塞式 Toast 通知（參考 pbakaus/impeccable 互動回饋原則）
     */
    function showToast(message, variant = 'amber') {
        const container = document.getElementById('toastContainer');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = variant === 'teal' ? 'toast is-teal' : 'toast';
        toast.textContent = message;
        container.appendChild(toast);

        window.setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(8px)';
            toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
            window.setTimeout(() => toast.remove(), 200);
        }, 2800);
    }

    /* ======================================================================
       Skill 1：Aarav90-cpu/MusicSkills（詞曲檢核、LRC、ABC 試聽與 MIDI 匯出）
       ====================================================================== */

    function analyzeLyricsStructure(lyricsText) {
        const lines = lyricsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
        const sections = [];
        const contentLines = [];

        for (const line of lines) {
            if (/^\[.+\]$/.test(line)) {
                sections.push(line.toLowerCase());
            } else {
                contentLines.push(line);
            }
        }

        const hasVerse = sections.some((s) => s.includes('verse'));
        const hasChorus = sections.some((s) => s.includes('chorus'));
        const hasOutroOrBridge = sections.some((s) => s.includes('outro') || s.includes('bridge'));
        const avgChars = contentLines.length
            ? Math.round(contentLines.reduce((sum, l) => sum + l.length, 0) / contentLines.length)
            : 0;

        let score = 40;
        if (hasVerse) score += 20;
        if (hasChorus) score += 25;
        if (hasOutroOrBridge) score += 10;
        if (contentLines.length >= 6) score += 5;

        return {
            sectionCount: sections.length,
            lineCount: contentLines.length,
            avgChars,
            hasVerse,
            hasChorus,
            score: Math.min(100, score)
        };
    }

    function formatLrcTime(seconds) {
        const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
        const mins = Math.floor(safe / 60);
        const secs = Math.floor(safe % 60);
        const centis = Math.floor((safe - Math.floor(safe)) * 100);
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
    }

    function buildSyncedLyricsEntries(lyricsText, bpm = 112, totalDuration = 0) {
        const rawLines = lyricsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
        if (!rawLines.length) return [];

        const beatsPerBar = 4;
        const defaultSecPerLine = (60 / Math.max(60, bpm)) * beatsPerBar;
        const singableCount = rawLines.filter((l) => !/^\[.+\]$/.test(l)).length || 1;
        const secPerLine = totalDuration > 4
            ? Math.max(1.2, (totalDuration - 1.5) / singableCount)
            : defaultSecPerLine;

        const entries = [];
        let currentTime = 0.5;

        for (const line of rawLines) {
            const isSection = /^\[.+\]$/.test(line);
            entries.push({
                time: currentTime,
                timestamp: formatLrcTime(currentTime),
                text: line,
                isSection
            });
            currentTime += isSection ? 0.35 : secPerLine;
        }

        return entries;
    }

    function generateLrcFileContent(lyricsText, bpm, totalDuration) {
        const entries = buildSyncedLyricsEntries(lyricsText, bpm, totalDuration);
        const header = [
            '[ti:AI Music Studio Composition]',
            '[ar:YuE2-3B x MusicSkills]',
            `[by:AI Music Studio (${bpm} BPM)]`,
            ''
        ];
        const body = entries.map((item) => `[${item.timestamp}]${item.text}`);
        return [...header, ...body].join('\n');
    }

    function parseAbcNotes(abcText, defaultBpm = 112) {
        const bpmMatch = abcText.match(/Q:\s*(?:\d+\/\d+\s*=\s*)?(\d+)/i);
        const bpm = bpmMatch ? Math.max(60, Math.min(200, Number(bpmMatch[1]))) : defaultBpm;

        const bodyLines = abcText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l && !/^[A-Za-z]:/.test(l) && !l.startsWith('%'));

        const tokenRegex = /(\^{1,2}|_{1,2}|=)?([A-Ga-gz])([,']*)(\d+)?(\/\d*)?/g;
        const notes = [];
        const rawBody = bodyLines.join(' ');

        let match;
        while ((match = tokenRegex.exec(rawBody)) !== null) {
            const [, accidental, letter, octaveMarks, multStr, divStr] = match;
            let units = 1;
            if (multStr) units *= Number(multStr);
            if (divStr) {
                const denom = divStr === '/' ? 2 : Number(divStr.slice(1)) || 2;
                units /= denom;
            }

            const beats = units * 0.5;
            if (letter === 'z') {
                notes.push({ midi: null, beats });
                continue;
            }

            let midi = NOTE_BASE_MIDI[letter] ?? 60;
            if (accidental === '^') midi += 1;
            if (accidental === '^^') midi += 2;
            if (accidental === '_') midi -= 1;
            if (accidental === '__') midi -= 2;
            if (octaveMarks) {
                for (const ch of octaveMarks) {
                    if (ch === "'") midi += 12;
                    if (ch === ',') midi -= 12;
                }
            }
            notes.push({ midi: Math.max(36, Math.min(96, midi)), beats });
        }

        return { bpm, notes };
    }

    function encodeVarLen(value) {
        let buffer = value & 0x7f;
        const bytes = [];
        let v = value >> 7;
        while (v > 0) {
            buffer <<= 8;
            buffer |= (v & 0x7f) | 0x80;
            v >>= 7;
        }
        while (true) {
            bytes.push(buffer & 0xff);
            if (buffer & 0x80) {
                buffer >>= 8;
            } else {
                break;
            }
        }
        return bytes;
    }

    function buildHumanizedMidiBlob(abcText, bpm = 112, humanizePercent = 65) {
        const parsed = parseAbcNotes(abcText, bpm);
        const activeBpm = parsed.bpm || bpm;
        const notes = parsed.notes.length
            ? parsed.notes
            : [62, 66, 69, 74, 73, 71, 69].map((midi) => ({ midi, beats: 1 }));

        const ppq = 480;
        const tempoMicros = Math.round(60000000 / activeBpm);
        const trackBytes = [];

        trackBytes.push(
            0x00, 0xff, 0x51, 0x03,
            (tempoMicros >> 16) & 0xff,
            (tempoMicros >> 8) & 0xff,
            tempoMicros & 0xff
        );
        trackBytes.push(0x00, 0xc0, 0x04);

        const scale = humanizePercent / 100;
        let carryDelta = 0;

        for (let i = 0; i < notes.length; i += 1) {
            const note = notes[i];
            const baseTicks = Math.max(60, Math.round(note.beats * ppq));

            if (note.midi === null) {
                carryDelta += baseTicks;
                continue;
            }

            const jitter = Math.round(Math.sin(i * 2.17) * 7 * scale);
            const velocity = Math.max(48, Math.min(120, Math.round(86 + Math.cos(i * 1.73) * 12 * scale)));
            const startDelta = Math.max(0, carryDelta + Math.max(0, jitter));
            const durationTicks = Math.max(45, Math.round(baseTicks * (0.92 - 0.06 * scale)));
            const gapTicks = Math.max(0, baseTicks - durationTicks);

            trackBytes.push(...encodeVarLen(startDelta), 0x90, note.midi & 0x7f, velocity & 0x7f);
            trackBytes.push(...encodeVarLen(durationTicks), 0x80, note.midi & 0x7f, 0x40);
            carryDelta = gapTicks;
        }

        trackBytes.push(0x00, 0xff, 0x2f, 0x00);

        const header = [
            0x4d, 0x54, 0x68, 0x64,
            0x00, 0x00, 0x00, 0x06,
            0x00, 0x00,
            0x00, 0x01,
            (ppq >> 8) & 0xff, ppq & 0xff
        ];

        const trackLen = trackBytes.length;
        const trackHeader = [
            0x4d, 0x54, 0x72, 0x6b,
            (trackLen >> 24) & 0xff,
            (trackLen >> 16) & 0xff,
            (trackLen >> 8) & 0xff,
            trackLen & 0xff
        ];

        return new Blob([new Uint8Array([...header, ...trackHeader, ...trackBytes])], {
            type: 'audio/midi'
        });
    }

    function synthesizeDemoSongWav({ bpm = 112, keyName = 'D Major', humanizePercent = 65 }) {
        const sampleRate = 44100;
        const beatSec = 60 / Math.max(60, Math.min(180, bpm));
        const totalBeats = 32;
        const duration = totalBeats * beatSec;
        const numSamples = Math.floor(sampleRate * duration);

        const left = new Float32Array(numSamples);
        const right = new Float32Array(numSamples);
        const scale = KEY_SCALES[keyName] || KEY_SCALES['D Major'];
        const humanScale = humanizePercent / 100;

        const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
        const chordProgression = [0, 4, 5, 3, 0, 4, 5, 4];

        for (let bar = 0; bar < 8; bar += 1) {
            const degree = chordProgression[bar];
            const root = scale[degree % scale.length];
            const third = scale[(degree + 2) % scale.length];
            const fifth = scale[(degree + 4) % scale.length];
            const chordNotes = [root - 12, root, third, fifth];

            const barStart = Math.floor(bar * 4 * beatSec * sampleRate);
            const barLen = Math.floor(4 * beatSec * sampleRate);

            for (let i = 0; i < barLen && barStart + i < numSamples; i += 1) {
                const t = i / sampleRate;
                const env = Math.min(1, t / 0.08) * Math.exp(-t * 0.45);
                let sampleL = 0;
                let sampleR = 0;

                for (let n = 0; n < chordNotes.length; n += 1) {
                    const freq = midiToFreq(chordNotes[n]);
                    const detune = n % 2 === 0 ? 1.002 : 0.998;
                    const val = Math.sin(2 * Math.PI * freq * t) * 0.65
                        + Math.sin(2 * Math.PI * freq * 2 * t) * 0.18;
                    sampleL += val * (n % 2 === 0 ? 0.12 : 0.08);
                    sampleR += Math.sin(2 * Math.PI * freq * detune * t) * (n % 2 === 0 ? 0.08 : 0.12);
                }

                left[barStart + i] += sampleL * env;
                right[barStart + i] += sampleR * env;
            }

            for (let beat = 0; beat < 4; beat += 1) {
                const jitterSec = Math.sin((bar * 4 + beat) * 1.9) * 0.012 * humanScale;
                const hitStart = Math.max(0, Math.floor(((bar * 4 + beat) * beatSec + jitterSec) * sampleRate));
                const hitLen = Math.floor(0.18 * sampleRate);
                const accent = beat === 0 ? 1.0 : beat === 2 ? 0.85 : 0.45;

                for (let i = 0; i < hitLen && hitStart + i < numSamples; i += 1) {
                    const t = i / sampleRate;
                    if (beat % 2 === 0) {
                        const kickFreq = 128 * Math.exp(-t * 24) + 42;
                        const kick = Math.sin(2 * Math.PI * kickFreq * t) * Math.exp(-t * 15) * 0.34 * accent;
                        left[hitStart + i] += kick;
                        right[hitStart + i] += kick;
                    } else {
                        const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
                        const hat = noise * Math.exp(-t * 48) * 0.08;
                        left[hitStart + i] += hat * 0.8;
                        right[hitStart + i] += hat * 1.1;
                    }
                }
            }
        }

        const melodyPattern = [0, 2, 4, 7, 6, 5, 4, 4, 3, 5, 7, 6, 4, 2, 1, 0];
        for (let step = 0; step < 32; step += 1) {
            const idx = melodyPattern[step % melodyPattern.length];
            const midi = scale[idx % scale.length] + (idx >= 7 ? 12 : 0);
            const freq = midiToFreq(midi);
            const jitterSec = Math.sin(step * 2.31) * 0.015 * humanScale;
            const velocity = 0.22 + Math.cos(step * 1.43) * 0.05 * humanScale;
            const noteStart = Math.max(0, Math.floor((step * beatSec + jitterSec) * sampleRate));
            const noteLen = Math.floor(beatSec * 0.88 * sampleRate);

            for (let i = 0; i < noteLen && noteStart + i < numSamples; i += 1) {
                const t = i / sampleRate;
                const env = Math.min(1, t / 0.018) * Math.exp(-t * 2.8);
                const tone = Math.sin(2 * Math.PI * freq * t) * 0.72
                    + Math.sin(2 * Math.PI * freq * 2 * t) * 0.22
                    + Math.sin(2 * Math.PI * freq * 3 * t) * 0.06;
                const pan = 0.5 + Math.sin(step * 0.6) * 0.22;
                left[noteStart + i] += tone * env * velocity * (1 - pan * 0.3);
                right[noteStart + i] += tone * env * velocity * (0.7 + pan * 0.3);
            }
        }

        const dataByteLength = numSamples * 4;
        const buffer = new ArrayBuffer(44 + dataByteLength);
        const view = new DataView(buffer);

        const writeString = (offset, str) => {
            for (let i = 0; i < str.length; i += 1) {
                view.setUint8(offset + i, str.charCodeAt(i));
            }
        };

        writeString(0, 'RIFF');
        view.setUint32(4, 36 + dataByteLength, true);
        writeString(8, 'WAVE');
        writeString(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 2, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 4, true);
        view.setUint16(32, 4, true);
        view.setUint16(34, 16, true);
        writeString(36, 'data');
        view.setUint32(40, dataByteLength, true);

        let offset = 44;
        for (let i = 0; i < numSamples; i += 1) {
            const l = Math.max(-1, Math.min(1, left[i]));
            const r = Math.max(-1, Math.min(1, right[i]));
            view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
            view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
            offset += 4;
        }

        return {
            blob: new Blob([buffer], { type: 'audio/wav' }),
            duration
        };
    }

    class AbcSynthPlayer {
        constructor() {
            this.ctx = null;
            this.timers = [];
            this.isPlaying = false;
        }

        stop() {
            this.timers.forEach((id) => window.clearTimeout(id));
            this.timers = [];
            if (this.ctx) {
                this.ctx.close().catch(() => {});
                this.ctx = null;
            }
            this.isPlaying = false;
        }

        play(abcText, bpm = 112, humanizePercent = 65, onEnded = () => {}) {
            this.stop();
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) {
                showToast('此瀏覽器不支援 Web Audio API 試聽');
                return false;
            }

            const parsed = parseAbcNotes(abcText, bpm);
            if (!parsed.notes.length) {
                showToast('目前沒有可播放的 ABC 音符');
                return false;
            }

            this.ctx = new AudioCtx();
            this.isPlaying = true;
            const beatSec = 60 / (parsed.bpm || bpm);
            const scale = humanizePercent / 100;
            let cursor = this.ctx.currentTime + 0.05;

            parsed.notes.forEach((note, idx) => {
                const dur = Math.max(0.08, note.beats * beatSec);
                if (note.midi !== null) {
                    const jitter = Math.sin(idx * 2.1) * 0.012 * scale;
                    const start = Math.max(this.ctx.currentTime, cursor + jitter);
                    const vel = 0.16 + Math.cos(idx * 1.6) * 0.04 * scale;
                    const freq = 440 * Math.pow(2, (note.midi - 69) / 12);

                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(freq, start);

                    gain.gain.setValueAtTime(0.001, start);
                    gain.gain.linearRampToValueAtTime(vel, start + 0.02);
                    gain.gain.exponentialRampToValueAtTime(0.001, start + dur * 0.92);

                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start(start);
                    osc.stop(start + dur);
                }
                cursor += dur;
            });

            const totalMs = Math.max(300, Math.round((cursor - this.ctx.currentTime) * 1000) + 120);
            const endTimer = window.setTimeout(() => {
                this.isPlaying = false;
                onEnded();
            }, totalMs);
            this.timers.push(endTimer);
            return true;
        }
    }

    /* ======================================================================
       Skill 2：CloudAI-X/threejs-skills（即時 3D 透視 + Three.js WebGL 升級）
       ====================================================================== */

    class StudioAudioVisualizer {
        constructor(stageEl, webglCanvas, meterEl) {
            this.stageEl = stageEl;
            this.webglCanvas = webglCanvas;
            this.meterBars = meterEl ? Array.from(meterEl.querySelectorAll('.bar')) : [];
            this.mode = 'ring'; // 'ring' | 'nebula' | 'minimal'
            this.threeReady = false;
            this.isAudioLive = false;
            this.mouseX = 0;
            this.mouseY = 0;

            this.audioCtx = null;
            this.analyser = null;
            this.freqData = new Uint8Array(64);
            this.smoothData = new Float32Array(64);
            this.connectedAudioEls = new WeakSet();

            // 建立獨立的 2D/透視畫布，首幀立即顯示效果，待 WebGL 載入完成後再無縫切換
            this.canvas2d = document.createElement('canvas');
            this.canvas2d.className = 'visualizer-canvas';
            this.webglCanvas.classList.add('hidden');
            this.stageEl.insertBefore(this.canvas2d, this.webglCanvas.nextSibling);
            this.ctx2d = this.canvas2d.getContext('2d');

            // 預設粒子種子（給透視星雲模式用）
            this.nebulaSeeds = Array.from({ length: 140 }, (_, i) => ({
                angle: (i / 140) * Math.PI * 10,
                radius: 0.25 + (i % 20) * 0.045,
                yOffset: ((i % 15) - 7) * 0.05,
                speed: 0.35 + (i % 7) * 0.08,
                isAmber: i % 2 === 0
            }));

            this.bindPointerParallax();
            this.handleResize();
            window.addEventListener('resize', () => this.handleResize());
        }

        async init() {
            // 先立即啟動動畫迴圈，確保使用者打開頁面第 1 毫秒就有視覺化效果
            this.startLoop();

            // 在線上環境（或本機伺服器）非同步載入 Three.js WebGL 升級體驗
            try {
                const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/+esm');
                this.setupThreeScene(THREE);
                this.threeReady = true;
                this.applyCanvasVisibility();
            } catch {
                // 離線或 CDN 無法存取時維持高幀率 3D 透視 Canvas 渲染
                this.threeReady = false;
            }
        }

        setupThreeScene(THREE) {
            const width = this.stageEl.clientWidth || 900;
            const height = this.stageEl.clientHeight || 220;

            this.scene = new THREE.Scene();
            this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
            this.camera.position.set(0, 1.85, 7.5);
            this.camera.lookAt(0, 0, 0);

            this.renderer = new THREE.WebGLRenderer({
                canvas: this.webglCanvas,
                antialias: true,
                alpha: true
            });
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            this.renderer.setSize(width, height, false);

            // 參考 CloudAI-X/threejs-skills（threejs-lighting）
            const ambient = new THREE.AmbientLight(0xdbeafe, 0.85);
            this.scene.add(ambient);

            this.amberLight = new THREE.PointLight(0xf59e0b, 16, 26);
            this.amberLight.position.set(-4.2, 2.8, 4.5);
            this.scene.add(this.amberLight);

            this.tealLight = new THREE.PointLight(0x14b8a6, 14, 26);
            this.tealLight.position.set(4.2, -1.2, 4.5);
            this.scene.add(this.tealLight);

            this.ringGroup = new THREE.Group();
            this.bars = [];
            const barCount = 48;
            const radius = 2.65;
            const barGeo = new THREE.BoxGeometry(0.11, 1, 0.18);

            for (let i = 0; i < barCount; i += 1) {
                const angle = (i / barCount) * Math.PI * 2;
                const color = i % 2 === 0 ? 0xf59e0b : 0x14b8a6;
                const mat = new THREE.MeshStandardMaterial({
                    color,
                    roughness: 0.25,
                    metalness: 0.72,
                    emissive: color,
                    emissiveIntensity: 0.35
                });
                const mesh = new THREE.Mesh(barGeo, mat);
                mesh.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
                mesh.rotation.y = -angle;
                this.ringGroup.add(mesh);
                this.bars.push(mesh);
            }

            const coreGeo = new THREE.TorusGeometry(1.15, 0.055, 16, 64);
            const coreMat = new THREE.MeshStandardMaterial({
                color: 0xfbbf24,
                metalness: 0.85,
                roughness: 0.2,
                emissive: 0xf59e0b,
                emissiveIntensity: 0.45
            });
            this.coreRing = new THREE.Mesh(coreGeo, coreMat);
            this.coreRing.rotation.x = Math.PI / 2.6;
            this.ringGroup.add(this.coreRing);
            this.scene.add(this.ringGroup);

            const particleCount = 320;
            const positions = new Float32Array(particleCount * 3);
            const colors = new Float32Array(particleCount * 3);
            const cAmber = new THREE.Color(0xf59e0b);
            const cTeal = new THREE.Color(0x14b8a6);

            for (let i = 0; i < particleCount; i += 1) {
                const theta = (i / particleCount) * Math.PI * 10;
                const r = 1.4 + (i % 24) * 0.16;
                positions[i * 3] = Math.cos(theta) * r;
                positions[i * 3 + 1] = ((i % 17) - 8) * 0.14;
                positions[i * 3 + 2] = Math.sin(theta) * r;

                const mix = cAmber.clone().lerp(cTeal, (i % 10) / 10);
                colors[i * 3] = mix.r;
                colors[i * 3 + 1] = mix.g;
                colors[i * 3 + 2] = mix.b;
            }

            const particleGeo = new THREE.BufferGeometry();
            particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            const particleMat = new THREE.PointsMaterial({
                size: 0.095,
                vertexColors: true,
                transparent: true,
                opacity: 0.9
            });
            this.particles = new THREE.Points(particleGeo, particleMat);
            this.scene.add(this.particles);
        }

        attachAudioElement(audioEl) {
            if (!audioEl || this.connectedAudioEls.has(audioEl)) return;
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;

            const connect = () => {
                // 僅針對本機 blob: 音訊串接 Web Audio MediaElementSource，避免遠端 Hugging Face 音檔因 CORS 被瀏覽器靜音
                const src = audioEl.currentSrc || audioEl.src || '';
                if (!src.startsWith('blob:')) return;

                try {
                    if (!this.audioCtx) {
                        this.audioCtx = new AudioCtx();
                        this.analyser = this.audioCtx.createAnalyser();
                        this.analyser.fftSize = 128;
                        this.analyser.smoothingTimeConstant = 0.82;
                        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
                    }
                    if (this.audioCtx.state === 'suspended') {
                        this.audioCtx.resume().catch(() => {});
                    }
                    if (!this.connectedAudioEls.has(audioEl)) {
                        const source = this.audioCtx.createMediaElementSource(audioEl);
                        source.connect(this.analyser);
                        this.analyser.connect(this.audioCtx.destination);
                        this.connectedAudioEls.add(audioEl);
                    }
                } catch {
                    // 若瀏覽器不允許則維持動態模擬律動
                }
            };

            audioEl.addEventListener('play', () => {
                connect();
                this.setLiveState(true);
            });
            audioEl.addEventListener('pause', () => this.setLiveState(false));
            audioEl.addEventListener('ended', () => this.setLiveState(false));
        }

        setLiveState(live) {
            this.isAudioLive = live;
            const led = document.getElementById('vizLed');
            const label = document.getElementById('vizStateLabel');
            if (led) led.classList.toggle('is-live', live);
            if (label) label.textContent = live ? 'LIVE AUDIO SPECTRUM' : 'STUDIO STANDBY';
        }

        applyCanvasVisibility() {
            const useWebGL = this.threeReady && this.mode !== 'minimal';
            this.webglCanvas.classList.toggle('hidden', !useWebGL);
            this.canvas2d.classList.toggle('hidden', useWebGL);

            if (this.threeReady && this.ringGroup && this.particles) {
                this.ringGroup.visible = this.mode === 'ring';
                this.particles.visible = true;
                this.particles.scale.setScalar(this.mode === 'nebula' ? 1.35 : 0.92);
            }
        }

        setMode(mode) {
            this.mode = mode;
            this.applyCanvasVisibility();
        }

        bindPointerParallax() {
            this.stageEl.addEventListener('pointermove', (e) => {
                const rect = this.stageEl.getBoundingClientRect();
                this.mouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
                this.mouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
            });
            this.stageEl.addEventListener('pointerleave', () => {
                this.mouseX = 0;
                this.mouseY = 0;
            });
        }

        handleResize() {
            const width = this.stageEl.clientWidth || 900;
            const height = this.stageEl.clientHeight || 220;

            this.canvas2d.width = width;
            this.canvas2d.height = height;

            if (this.threeReady && this.renderer && this.camera) {
                this.camera.aspect = width / height;
                this.camera.updateProjectionMatrix();
                this.renderer.setSize(width, height, false);
            }
        }

        sampleSpectrum(timeSec) {
            let hasRealSignal = false;
            if (this.analyser && this.isAudioLive) {
                this.analyser.getByteFrequencyData(this.freqData);
                for (let i = 0; i < this.freqData.length; i += 1) {
                    if (this.freqData[i] > 2) {
                        hasRealSignal = true;
                        break;
                    }
                }
            }

            if (!hasRealSignal) {
                const amp = this.isAudioLive ? 175 : 88;
                for (let i = 0; i < this.freqData.length; i += 1) {
                    const wave = Math.sin(timeSec * (this.isAudioLive ? 4.8 : 2.1) + i * 0.38) * 0.5 + 0.5;
                    const wave2 = Math.cos(timeSec * 2.7 - i * 0.21) * 0.5 + 0.5;
                    this.freqData[i] = Math.round((wave * 0.62 + wave2 * 0.38) * amp + 24);
                }
            }

            for (let i = 0; i < this.freqData.length; i += 1) {
                this.smoothData[i] += (this.freqData[i] - this.smoothData[i]) * 0.25;
            }

            // 同步驅動 12 根 VU 聲波條
            if (this.meterBars.length) {
                for (let i = 0; i < this.meterBars.length; i += 1) {
                    const val = this.smoothData[(i * 3) % this.smoothData.length] || 24;
                    const h = Math.max(7, Math.min(28, Math.round((val / 255) * 28)));
                    this.meterBars[i].style.height = `${h}px`;
                }
            }
        }

        renderCanvasFallback(timeSec) {
            if (!this.ctx2d) return;
            const w = this.canvas2d.width;
            const h = this.canvas2d.height;
            const ctx = this.ctx2d;
            const cx = w * 0.5 + this.mouseX * 18;
            const cy = h * 0.54 + this.mouseY * 10;

            ctx.clearRect(0, 0, w, h);

            // 背景細微錄音室格線
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
            ctx.lineWidth = 1;
            for (let y = 28; y < h; y += 36) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(w, y);
                ctx.stroke();
            }

            if (this.mode === 'minimal') {
                // 2D 示波器模式
                const count = 48;
                const gap = w / count;
                for (let i = 0; i < count; i += 1) {
                    const val = this.smoothData[i % this.smoothData.length] / 255;
                    const barH = Math.max(10, val * (h * 0.66));
                    const x = i * gap + gap * 0.25;
                    const y = h - barH - 16;
                    ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.82)' : 'rgba(20, 184, 166, 0.78)';
                    ctx.fillRect(x, y, Math.max(3, gap * 0.45), barH);
                }

                ctx.beginPath();
                ctx.strokeStyle = '#fbbf24';
                ctx.lineWidth = 2.2;
                for (let x = 0; x <= w; x += 8) {
                    const idx = Math.floor((x / w) * (this.smoothData.length - 1));
                    const energy = (this.smoothData[idx] || 24) / 255;
                    const y = h * 0.5 + Math.sin(x * 0.022 + timeSec * 4.2) * (14 + energy * 44);
                    if (x === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
                return;
            }

            if (this.mode === 'nebula') {
                // 3D 透視星雲律動模式
                const avgEnergy = this.smoothData[4] / 255;
                const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.min(w, h) * 0.65);
                glow.addColorStop(0, `rgba(245, 158, 11, ${0.22 + avgEnergy * 0.25})`);
                glow.addColorStop(0.55, `rgba(20, 184, 166, ${0.12 + avgEnergy * 0.16})`);
                glow.addColorStop(1, 'rgba(11, 13, 17, 0)');
                ctx.fillStyle = glow;
                ctx.fillRect(0, 0, w, h);

                this.nebulaSeeds.forEach((p, idx) => {
                    const energy = this.smoothData[idx % this.smoothData.length] / 255;
                    const theta = p.angle + timeSec * p.speed * (this.isAudioLive ? 1.5 : 0.75);
                    const rx = Math.min(w * 0.36, 260) * p.radius * (1 + energy * 0.35);
                    const px = cx + Math.cos(theta) * rx;
                    const depth = Math.sin(theta);
                    const py = cy + depth * rx * 0.32 + p.yOffset * h + Math.sin(timeSec * 2 + idx) * 6;
                    const size = Math.max(1.4, (2.2 + depth * 1.4) * (0.9 + energy * 0.9));

                    ctx.beginPath();
                    ctx.arc(px, py, size, 0, Math.PI * 2);
                    ctx.fillStyle = p.isAmber
                        ? `rgba(251, 191, 36, ${0.38 + (depth + 1) * 0.3})`
                        : `rgba(45, 212, 191, ${0.35 + (depth + 1) * 0.3})`;
                    ctx.fill();
                });
                return;
            }

            // 預設：3D 透視環形聲波舞台（即使在 file:// 也呈現立體環形聲波與中央唱片光環）
            const radiusX = Math.min(w * 0.28, 220);
            const radiusY = Math.min(h * 0.22, 48);
            const bass = this.smoothData[3] / 255;

            // 中央發光環
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(cx, cy + 8, radiusX * (0.45 + bass * 0.08), radiusY * (0.48 + bass * 0.08), 0, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
            ctx.lineWidth = 3;
            ctx.shadowColor = '#f59e0b';
            ctx.shadowBlur = 16;
            ctx.stroke();
            ctx.restore();

            // 依 Z 軸深度排序 48 根 3D 環形柱
            const barCount = 48;
            const projected = [];
            for (let i = 0; i < barCount; i += 1) {
                const angle = (i / barCount) * Math.PI * 2 + timeSec * (this.isAudioLive ? 0.65 : 0.28);
                const z = Math.sin(angle);
                const x = cx + Math.cos(angle) * radiusX;
                const y = cy + z * radiusY;
                const energy = this.smoothData[i % this.smoothData.length] / 255;
                const scale = 0.72 + (z + 1) * 0.28;
                projected.push({ i, x, y, z, energy, scale });
            }
            projected.sort((a, b) => a.z - b.z);

            for (const b of projected) {
                const barH = (16 + b.energy * 68) * b.scale;
                const barW = Math.max(3, 6.2 * b.scale);
                const alpha = 0.42 + (b.z + 1) * 0.28;
                ctx.fillStyle = b.i % 2 === 0
                    ? `rgba(245, 158, 11, ${alpha.toFixed(2)})`
                    : `rgba(20, 184, 166, ${alpha.toFixed(2)})`;
                ctx.fillRect(b.x - barW * 0.5, b.y - barH * 0.75, barW, barH);
            }
        }

        startLoop() {
            const tick = (nowMs) => {
                const t = nowMs * 0.001;
                this.sampleSpectrum(t);

                if (this.threeReady && this.mode !== 'minimal' && this.renderer && this.scene && this.camera) {
                    let bassSum = 0;
                    for (let i = 0; i < 8; i += 1) bassSum += this.smoothData[i];
                    const bassNorm = bassSum / (8 * 255);

                    if (this.ringGroup.visible) {
                        this.ringGroup.rotation.y = t * (this.isAudioLive ? 0.5 : 0.2);
                        for (let i = 0; i < this.bars.length; i += 1) {
                            const energy = (this.smoothData[i % this.smoothData.length] || 20) / 255;
                            const targetScaleY = 0.28 + energy * 2.25;
                            this.bars[i].scale.y += (targetScaleY - this.bars[i].scale.y) * 0.24;
                            this.bars[i].material.emissiveIntensity = 0.22 + energy * 0.8;
                        }
                        const coreScale = 1 + bassNorm * 0.28;
                        this.coreRing.scale.set(coreScale, coreScale, coreScale);
                        this.coreRing.rotation.z = t * 0.6;
                    }

                    this.particles.rotation.y = -t * (this.mode === 'nebula' ? 0.36 : 0.14);
                    this.particles.rotation.x = Math.sin(t * 0.4) * 0.18;
                    this.amberLight.intensity = 12 + bassNorm * 16;
                    this.tealLight.intensity = 10 + bassNorm * 14;

                    this.camera.position.x += (this.mouseX * 1.15 - this.camera.position.x) * 0.06;
                    this.camera.position.y += (1.85 - this.mouseY * 0.65 - this.camera.position.y) * 0.06;
                    this.camera.lookAt(0, 0, 0);

                    this.renderer.render(this.scene, this.camera);
                } else {
                    this.renderCanvasFallback(t);
                }

                window.requestAnimationFrame(tick);
            };

            window.requestAnimationFrame(tick);
        }
    }

    const exported = {
        showToast,
        analyzeLyricsStructure,
        formatLrcTime,
        buildSyncedLyricsEntries,
        generateLrcFileContent,
        parseAbcNotes,
        buildHumanizedMidiBlob,
        synthesizeDemoSongWav,
        AbcSynthPlayer,
        StudioAudioVisualizer
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = exported;
    } else {
        global.MusicStudioSkills = exported;
    }
})(typeof window !== 'undefined' ? window : globalThis);
