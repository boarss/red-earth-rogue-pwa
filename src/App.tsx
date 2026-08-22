import { useLayoutEffect, useRef, useState, useEffect } from 'react';
import StartGame, { EventBus, PHASE_CHANGED, HUD_UPDATED, DRUM_SECRET_FOUND, QUIP_TRIGGERED, audioEngine } from './game/main';

export interface IRefPhaserGame {
    game: Phaser.Game | null;
    scene: Phaser.Scene | null;
}

interface HudData {
    drops: number; maxDrops: number; score: number; combo: number;
    stage: number; stageName: string; progress: number;
    dashCooldown: number; powerup: string | null; seed: string;
    runCount: number; quip: string;
}

interface SecretCard {
    title: string; proverb: string; attribution: string; lore: string;
}

interface QuipData {
    speaker: string; text: string; duration: number;
}

type GamePhase = 'MENU' | 'COUNTDOWN' | 'PLAYING' | 'PAUSED' | 'FINISHED' | 'LEADERBOARD';

const TRADITIONS = [
    { id: 'yoruba', name: 'Adunni — Yoruba', desc: 'Petty thief seeking redemption. Vice: Greed (double points). Guide: Ijapa the tortoise.', color: '#1a237e', accent: '#d84315' },
    { id: 'igbo', name: 'Obi — Igbo', desc: 'Boastful "been-to" skeptic. Vice: Pride (combo builds faster, damage costs 2 drops). Guide: Mbe the tortoise.', color: '#bf360c', accent: '#ff7043' },
    { id: 'hausa', name: 'Ibro — Hausa', desc: 'Caravan porter carrying debt. Vice: Bargaining (shrines gamble for bonus). Guide: Gizo the spider.', color: '#0d47a1', accent: '#ffa000' },
];

const DIFFICULTIES = [
    { id: 'easy', label: 'Easy', drops: 6 },
    { id: 'medium', label: 'Medium', drops: 5 },
    { id: 'hard', label: 'Hard', drops: 3 },
];

const PACTS = [
    { id: null, label: 'No Pact' },
    { id: 'greed', label: 'Greed Pact (+points)' },
    { id: 'pride', label: 'Pride Pact (+combo risk)' },
    { id: 'bargaining', label: 'Bargaining Pact (+gamble)' },
];

// Load saved data from localStorage
function loadSave() {
    try {
        const raw = localStorage.getItem('red_earth_save');
        if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return null;
}

function saveHighScore(score: number) {
    try {
        const raw = localStorage.getItem('red_earth_scores');
        const scores: number[] = raw ? JSON.parse(raw) : [];
        scores.push(score);
        scores.sort((a, b) => b - a);
        localStorage.setItem('red_earth_scores', JSON.stringify(scores.slice(0, 10)));
    } catch { /* ignore */ }
}

function App() {
    const phaserRef = useRef<IRefPhaserGame | null>(null);
    const [phase, setPhase] = useState<GamePhase>('MENU');
    const [hud, setHud] = useState<HudData>({
        drops: 5, maxDrops: 5, score: 0, combo: 0,
        stage: 0, stageName: '', progress: 0,
        dashCooldown: 0, powerup: null, seed: '',
        runCount: 0, quip: '',
    });
    const [secretCard, setSecretCard] = useState<SecretCard | null>(null);
    const [activeQuip, setActiveQuip] = useState<QuipData | null>(null);
    const [selectedTradition, setSelectedTradition] = useState('yoruba');
    const [selectedDifficulty, setSelectedDifficulty] = useState('medium');
    const [selectedPact, setSelectedPact] = useState<string | null>(null);
    const [showSettings, setShowSettings] = useState(false);
    const [settings, setSettings] = useState({ highContrast: false, reducedMotion: false, sfxVol: 0.7, bgmVol: 0.4 });
    const [highScores, setHighScores] = useState<number[]>([]);
    const [showGlossary, setShowGlossary] = useState(false);
    const [bootError, setBootError] = useState(false);
    const [countdownVal, setCountdownVal] = useState(3);
    const countdownRef = useRef<number>(3);

    // Load saved data on mount
    useEffect(() => {
        const save = loadSave();
        if (save) {
            setSettings(save.settings || settings);
            audioEngine.setSfxVol(settings.sfxVol);
            audioEngine.setBgmVol(settings.bgmVol);
        }
        const scoresRaw = localStorage.getItem('red_earth_scores');
        if (scoresRaw) setHighScores(JSON.parse(scoresRaw));
    }, []);

    // Save settings when changed
    useEffect(() => {
        localStorage.setItem('red_earth_save', JSON.stringify({ settings }));
    }, [settings]);

    // Mount Phaser game
    useLayoutEffect(() => {
        if (phaserRef.current === null) {
            try {
                const game = StartGame('game-container');
                phaserRef.current = { game, scene: null };
                setBootError(false);
            } catch {
                setBootError(true);
            }
        }

        const handler = (scene: Phaser.Scene) => {
            if (phaserRef.current) phaserRef.current.scene = scene;
        };
        EventBus.on('current-scene-ready', handler);

        return () => {
            EventBus.removeListener('current-scene-ready', handler);
            if (phaserRef.current) {
                phaserRef.current.game?.destroy(true);
                phaserRef.current = null;
            }
        };
    }, []);

    // Phase changes from Phaser
    useEffect(() => {
        const onPhase = (p: string) => {
            setPhase(p as GamePhase);
            if (p === 'COUNTDOWN') {
                countdownRef.current = 3;
                setCountdownVal(3);
            }
        };
        EventBus.on(PHASE_CHANGED, onPhase);
        return () => { EventBus.off(PHASE_CHANGED, onPhase); };
    }, []);

    // HUD updates from Phaser
    useEffect(() => {
        const onHud = (data: HudData) => {
            setHud(data);
            if (data.quip) {
                setActiveQuip({ speaker: 'Road', text: data.quip, duration: 3000 });
            }
        };
        EventBus.on(HUD_UPDATED, onHud);
        return () => { EventBus.off(HUD_UPDATED, onHud); };
    }, []);

    // Drum secret found
    useEffect(() => {
        const onSecret = (card: SecretCard) => {
            setSecretCard(card);
            setTimeout(() => setSecretCard(null), 5000);
        };
        EventBus.on(DRUM_SECRET_FOUND, onSecret);
        return () => { EventBus.off(DRUM_SECRET_FOUND, onSecret); };
    }, []);

    // Quip triggered
    useEffect(() => {
        const onQuip = (q: QuipData) => {
            setActiveQuip(q);
            setTimeout(() => setActiveQuip(null), q.duration);
        };
        EventBus.on(QUIP_TRIGGERED, onQuip);
        return () => { EventBus.off(QUIP_TRIGGERED, onQuip); };
    }, []);

    // Countdown timer
    useEffect(() => {
        if (phase !== 'COUNTDOWN') return;
        const iv = setInterval(() => {
            countdownRef.current--;
            setCountdownVal(countdownRef.current);
            if (countdownRef.current <= 0) clearInterval(iv);
        }, 1000);
        return () => clearInterval(iv);
    }, [phase]);

    // Keyboard shortcuts
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' || e.key === 'p') {
                if (phase === 'PLAYING') EventBus.emit('pause-game');
                else if (phase === 'PAUSED') EventBus.emit('resume-game');
            }
            if ((e.key === 'Enter' || e.key === ' ') && phase === 'LEADERBOARD') {
                handleStartRun();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [phase]);

    const handleStartRun = () => {
        audioEngine.init();
        audioEngine.playButton();
        EventBus.emit('start-run', {
            tradition: selectedTradition,
            difficulty: selectedDifficulty,
            pact: selectedPact,
        });
        setPhase('COUNTDOWN');
    };

    const handlePause = () => { EventBus.emit('pause-game'); };
    const handleResume = () => { EventBus.emit('resume-game'); };
    const handleRestart = () => { EventBus.emit('restart-stage'); };
    const handleQuit = () => { EventBus.emit('quit-to-menu'); setPhase('MENU'); };

    const handleSettingsUpdate = (key: string, val: boolean | number) => {
        const newSettings = { ...settings, [key]: val };
        setSettings(newSettings);
        EventBus.emit('update-settings', newSettings);
    };

    const getStageColor = (stage: number) => {
        const colors = ['#1a237e', '#bf360c', '#ffe082', '#8b0000'];
        return colors[stage] || '#1a1a2e';
    };

    // ===========================================================================
    // RENDER OVERLAYS
    // ===========================================================================

    // Boot error state
    if (bootError) {
        return (
            <div style={{ width: '100%', height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#1a1a2e', color: '#fff', fontFamily: 'Arial, sans-serif' }}>
                <h2 style={{ color: '#ff5252' }}>Failed to boot game</h2>
                <p>Your browser may not support WebGL.</p>
                <button className="button" onClick={() => window.location.reload()} style={{ marginTop: 20 }}>Reload Page</button>
            </div>
        );
    }

    return (
        <div id="app">
            <div id="game-container"></div>

            {/* ==================== MENU SCREEN ==================== */}
            {phase === 'MENU' && (
                <div style={styles.overlay}>
                    <div style={{ ...styles.menuPanel, borderColor: getStageColor(0) }}>
                        <h1 style={{ fontSize: 42, margin: '0 0 4px', color: '#ffd54f', textShadow: '2px 2px 4px rgba(0,0,0,0.5)' }}>
                            THE RED EARTH ROAD
                        </h1>
                        <p style={{ fontSize: 14, color: '#aaa', margin: '0 0 24px' }}>A Nigerian Cultural Adventure Platformer</p>

                        {/* Tradition Selection */}
                        <div style={{ marginBottom: 16 }}>
                            <label style={styles.label}>Choose Your Story</label>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                {TRADITIONS.map(t => (
                                    <button
                                        key={t.id}
                                        className="button"
                                        onClick={() => { setSelectedTradition(t.id); }}
                                        style={{
                                            ...styles.traditionBtn,
                                            background: selectedTradition === t.id ? t.accent : `${t.color}33`,
                                            borderColor: selectedTradition === t.id ? t.accent : t.color,
                                            color: selectedTradition === t.id ? '#fff' : t.accent,
                                        }}
                                    >
                                        <strong>{t.name}</strong>
                                    </button>
                                ))}
                            </div>
                            <p style={{ fontSize: 12, color: '#ccc', marginTop: 8, maxWidth: 400 }}>
                                {TRADITIONS.find(t => t.id === selectedTradition)?.desc}
                            </p>
                        </div>

                        {/* Difficulty */}
                        <div style={{ marginBottom: 16 }}>
                            <label style={styles.label}>Difficulty</label>
                            <div style={{ display: 'flex', gap: 8 }}>
                                {DIFFICULTIES.map(d => (
                                    <button
                                        key={d.id}
                                        className="button"
                                        onClick={() => setSelectedDifficulty(d.id)}
                                        style={{
                                            ...styles.diffBtn,
                                            background: selectedDifficulty === d.id ? '#ffd54f' : '#333',
                                            color: selectedDifficulty === d.id ? '#000' : '#fff',
                                        }}
                                    >
                                        {d.label} ({d.drops} drops)
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Pact */}
                        <div style={{ marginBottom: 24 }}>
                            <label style={styles.label}>Vice Pact (optional)</label>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                {PACTS.map(p => (
                                    <button
                                        key={p.id ?? 'none'}
                                        className="button"
                                        onClick={() => setSelectedPact(p.id)}
                                        style={{
                                            ...styles.pactBtn,
                                            background: selectedPact === p.id ? '#9c27b0' : '#333',
                                            color: selectedPact === p.id ? '#fff' : '#ccc',
                                        }}
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Start Button */}
                        <button
                            className="button"
                            onClick={handleStartRun}
                            style={{ ...styles.startBtn, background: '#d84315', fontSize: 22, padding: '16px 48px' }}
                        >
                            BEGIN JOURNEY
                        </button>

                        {/* Settings toggle */}
                        <button
                            className="button"
                            onClick={() => setShowSettings(!showSettings)}
                            style={{ marginTop: 12, fontSize: 14 }}
                        >
                            ⚙ Settings
                        </button>

                        {/* Glossary toggle */}
                        <button
                            className="button"
                            onClick={() => setShowGlossary(!showGlossary)}
                            style={{ marginTop: 8, fontSize: 14 }}
                        >
                            📖 Cultural Glossary
                        </button>

                        {/* High Scores */}
                        {highScores.length > 0 && (
                            <div style={{ marginTop: 20, textAlign: 'center' }}>
                                <p style={{ color: '#ffd54f', fontSize: 14 }}>Best Scores</p>
                                {highScores.slice(0, 5).map((s, i) => (
                                    <p key={i} style={{ color: '#aaa', fontSize: 13, margin: '2px 0' }}>
                                        #{i + 1}: {s.toLocaleString()}
                                    </p>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Settings Panel */}
                    {showSettings && (
                        <div style={styles.settingsPanel}>
                            <h3 style={{ margin: '0 0 16px', color: '#ffd54f' }}>Settings</h3>
                            <div style={{ marginBottom: 12 }}>
                                <label style={styles.label}>Sound Effects Volume</label>
                                <input
                                    type="range" min="0" max="1" step="0.1" value={settings.sfxVol}
                                    onChange={e => handleSettingsUpdate('sfxVol', parseFloat(e.target.value))}
                                    style={{ width: 200 }}
                                />
                                <span style={{ color: '#aaa', marginLeft: 8 }}>{Math.round(settings.sfxVol * 100)}%</span>
                            </div>
                            <div style={{ marginBottom: 12 }}>
                                <label style={styles.label}>Music Volume</label>
                                <input
                                    type="range" min="0" max="1" step="0.1" value={settings.bgmVol}
                                    onChange={e => handleSettingsUpdate('bgmVol', parseFloat(e.target.value))}
                                    style={{ width: 200 }}
                                />
                                <span style={{ color: '#aaa', marginLeft: 8 }}>{Math.round(settings.bgmVol * 100)}%</span>
                            </div>
                            <div style={{ marginBottom: 12 }}>
                                <label style={{ ...styles.label, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                                    <input
                                        type="checkbox" checked={settings.highContrast}
                                        onChange={e => handleSettingsUpdate('highContrast', e.target.checked)}
                                    />
                                    High Contrast Mode
                                </label>
                            </div>
                            <div>
                                <label style={{ ...styles.label, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                                    <input
                                        type="checkbox" checked={settings.reducedMotion}
                                        onChange={e => handleSettingsUpdate('reducedMotion', e.target.checked)}
                                    />
                                    Reduced Motion
                                </label>
                            </div>
                        </div>
                    )}

                    {/* Glossary Panel */}
                    {showGlossary && (
                        <div style={styles.glossaryPanel}>
                            <h3 style={{ margin: '0 0 12px', color: '#ffd54f' }}>Cultural Glossary</h3>
                            <div style={{ fontSize: 13, color: '#ccc', lineHeight: 1.6 }}>
                                <p><strong>Ijapa / Mbe:</strong> The trickster tortoise of West African folklore, symbolizing wisdom through cunning.</p>
                                <p><strong>Gizo:</strong> A spider spirit, weaver of fate and connections between worlds.</p>
                                <p><strong>Egbere:</strong> Masquerade spirits that roam at night, guardians of sacred spaces.</p>
                                <p><strong>Mami Wata:</strong> The water spirit revered across West Africa, associated with rivers and abundance.</p>
                                <p><strong>Mmanwu:</strong> Traditional masquerade performances celebrating ancestors and community.</p>
                                <p><strong>Kano Birni:</strong> The ancient walled city of Kano, one of Nigeria's oldest urban centers.</p>
                                <p><strong>Aku Ala:</strong> Ogun's charm — protection through iron and determination.</p>
                                <p><strong>Dundun:</strong> Talking drum that mimics human speech patterns.</p>
                                <p><strong>Ekwe:</strong> Slit-drum used for communication across distances.</p>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ==================== COUNTDOWN ==================== */}
            {phase === 'COUNTDOWN' && (
                <div style={styles.overlay}>
                    <div style={{ textAlign: 'center' }}>
                        <h2 style={{ fontSize: 36, color: '#ffd54f', margin: '0 0 20px' }}>
                            Stage {hud.stage + 1}: {hud.stageName}
                        </h2>
                        <div style={{ fontSize: 120, fontWeight: 'bold', color: '#fff', textShadow: '0 0 30px rgba(255,213,79,0.5)' }}>
                            {countdownVal > 0 ? countdownVal : 'GO!'}
                        </div>
                        <p style={{ fontSize: 16, color: '#aaa', marginTop: 20 }}>
                            Collect 7 Spirit Drops • Reach the Shrine Gate
                        </p>
                    </div>
                </div>
            )}

            {/* ==================== HUD (during PLAYING) ==================== */}
            {phase === 'PLAYING' && (
                <div style={styles.hudContainer}>
                    {/* Top bar */}
                    <div style={styles.hudTop}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            {/* Vessel health */}
                            <div style={{ display: 'flex', gap: 3 }}>
                                {Array.from({ length: hud.maxDrops }).map((_, i) => (
                                    <div
                                        key={i}
                                        style={{
                                            width: 20, height: 20, borderRadius: '50%',
                                            background: i < hud.drops ? '#d84315' : '#333',
                                            border: `2px solid ${i < hud.drops ? '#ffd54f' : '#555'}`,
                                            transition: 'background 0.3s',
                                        }}
                                    />
                                ))}
                            </div>
                            {/* Score */}
                            <div style={{ color: '#ffd54f', fontSize: 18, fontWeight: 'bold' }}>
                                {hud.score.toLocaleString()}
                            </div>
                            {/* Combo */}
                            {hud.combo > 1 && (
                                <div style={{ color: '#ff7043', fontSize: 14, fontWeight: 'bold' }}>
                                    x{hud.combo} COMBO
                                </div>
                            )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            {/* Progress */}
                            <div style={{ color: '#aaa', fontSize: 13 }}>
                                {hud.progress}%
                            </div>
                            {/* Pause button */}
                            <button
                                className="button"
                                onClick={handlePause}
                                style={{ width: 44, height: 44, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}
                                aria-label="Pause"
                            >
                                ⏸
                            </button>
                        </div>
                    </div>

                    {/* Bottom bar */}
                    <div style={styles.hudBottom}>
                        {/* Spirit drop counter */}
                        <div style={{ color: '#ffd54f', fontSize: 14 }}>
                            💧 {hud.drops}/{hud.maxDrops}
                        </div>
                        {/* Dash cooldown */}
                        <div style={{ color: hud.dashCooldown > 0 ? '#ff9800' : '#4caf50', fontSize: 14 }}>
                            {hud.dashCooldown > 0 ? `⚡ ${Math.ceil(hud.dashCooldown / 1000)}s` : '⚡ READY'}
                        </div>
                        {/* Powerup indicator */}
                        {hud.powerup && (
                            <div style={{ color: '#2196f3', fontSize: 14 }}>
                                🛡 {hud.powerup.toUpperCase()}
                            </div>
                        )}
                        {/* Stage name */}
                        <div style={{ color: '#aaa', fontSize: 12 }}>
                            Stage {hud.stage + 1}: {hud.stageName}
                        </div>
                    </div>
                </div>
            )}

            {/* ==================== PAUSED ==================== */}
            {phase === 'PAUSED' && (
                <div style={styles.overlay}>
                    <div style={{ ...styles.menuPanel, textAlign: 'center' }}>
                        <h2 style={{ fontSize: 36, color: '#ffd54f', margin: '0 0 30px' }}>PAUSED</h2>
                        <button className="button" onClick={handleResume} style={{ ...styles.startBtn, marginBottom: 12 }}>
                            ▶ RESUME
                        </button>
                        <button className="button" onClick={handleRestart} style={{ marginBottom: 12 }}>
                            ↻ RESTART STAGE
                        </button>
                        <button className="button" onClick={handleQuit}>
                            ✕ QUIT TO MENU
                        </button>
                        <p style={{ fontSize: 12, color: '#666', marginTop: 20 }}>
                            Press P or ESC to resume
                        </p>
                    </div>
                </div>
            )}

            {/* ==================== GAME OVER / LEADERBOARD ==================== */}
            {phase === 'LEADERBOARD' && (
                <div style={styles.overlay}>
                    <div style={{ ...styles.menuPanel, textAlign: 'center', borderColor: '#ff5252' }}>
                        <h2 style={{ fontSize: 36, color: '#ff5252', margin: '0 0 8px' }}>RUN ENDED</h2>
                        {activeQuip && (
                            <p style={{ fontSize: 16, color: '#ffd54f', fontStyle: 'italic', margin: '0 0 20px' }}>
                                "{activeQuip.text}"
                            </p>
                        )}
                        <div style={{ margin: '16px 0' }}>
                            <p style={{ color: '#aaa', fontSize: 14 }}>Final Score</p>
                            <p style={{ color: '#ffd54f', fontSize: 48, fontWeight: 'bold', margin: '4px 0' }}>
                                {hud.score.toLocaleString()}
                            </p>
                            <p style={{ color: '#aaa', fontSize: 13 }}>
                                Seed: {hud.seed} • Run #{hud.runCount}
                            </p>
                        </div>

                        <button
                            className="button"
                            onClick={() => {
                                saveHighScore(hud.score);
                                handleStartRun();
                            }}
                            style={{ ...styles.startBtn, marginBottom: 12 }}
                        >
                            WALK AGAIN
                        </button>
                        <button className="button" onClick={handleQuit}>
                            RETURN TO MENU
                        </button>

                        {/* Proverb */}
                        <div style={{ marginTop: 24, padding: 16, background: '#1a1a2e', borderRadius: 8, border: '1px solid #333' }}>
                            <p style={{ color: '#ffd54f', fontSize: 13, margin: '0 0 4px' }}>
                                {PROVERBS[Math.floor(Math.abs(hud.score) % PROVERBS.length)].title}
                            </p>
                            <p style={{ color: '#ccc', fontSize: 12, margin: 0, fontStyle: 'italic' }}>
                                "{PROVERBS[Math.floor(Math.abs(hud.score) % PROVERBS.length)].proverb}"
                            </p>
                            <p style={{ color: '#888', fontSize: 11, margin: '4px 0 0' }}>
                                — {PROVERBS[Math.floor(Math.abs(hud.score) % PROVERBS.length)].attribution}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* ==================== STAGE CLEAR / FINISHED ==================== */}
            {phase === 'FINISHED' && (
                <div style={styles.overlay}>
                    <div style={{ ...styles.menuPanel, textAlign: 'center', borderColor: '#ffd54f' }}>
                        <h2 style={{ fontSize: 36, color: '#ffd54f', margin: '0 0 8px' }}>JOURNEY COMPLETE</h2>
                        <p style={{ color: '#aaa', fontSize: 16, margin: '0 0 20px' }}>
                            You have walked the Red Earth Road and reached the Great Iroko.
                        </p>
                        <div style={{ margin: '16px 0' }}>
                            <p style={{ color: '#aaa', fontSize: 14 }}>Final Score</p>
                            <p style={{ color: '#ffd54f', fontSize: 48, fontWeight: 'bold', margin: '4px 0' }}>
                                {hud.score.toLocaleString()}
                            </p>
                            <p style={{ color: '#aaa', fontSize: 13 }}>
                                Max Combo: x{hud.combo} • Runs: {hud.runCount}
                            </p>
                        </div>

                        <button
                            className="button"
                            onClick={() => {
                                saveHighScore(hud.score);
                                handleStartRun();
                            }}
                            style={{ ...styles.startBtn, marginBottom: 12 }}
                        >
                            NEW JOURNEY
                        </button>
                        <button className="button" onClick={handleQuit}>
                            RETURN TO MENU
                        </button>
                    </div>
                </div>
            )}

            {/* ==================== SECRET CARD POPUP ==================== */}
            {secretCard && (
                <div style={styles.secretOverlay}>
                    <div style={styles.secretCard}>
                        <h3 style={{ color: '#ffd54f', margin: '0 0 8px' }}>{secretCard.title}</h3>
                        <p style={{ color: '#fff', fontSize: 14, fontStyle: 'italic', margin: '0 0 8px' }}>
                            "{secretCard.proverb}"
                        </p>
                        <p style={{ color: '#aaa', fontSize: 12, margin: 0 }}>— {secretCard.attribution}</p>
                        <p style={{ color: '#ffd54f', fontSize: 13, marginTop: 12, fontWeight: 'bold' }}>
                            +500 Points!
                        </p>
                    </div>
                </div>
            )}

            {/* ==================== ACTIVE QUIP ==================== */}
            {activeQuip && phase === 'PLAYING' && (
                <div style={styles.quipOverlay}>
                    <p style={{ color: '#ffd54f', fontSize: 16, fontStyle: 'italic', margin: 0, textAlign: 'center' }}>
                        {activeQuip.text}
                    </p>
                </div>
            )}
        </div>
    );
}

// Proverbs array for the game over screen (mirrors game-side)
const PROVERBS = [
    { title: "The Tortoise's Wisdom", proverb: "If you want to go fast, go alone. If you want to go far, go together.", attribution: "Yoruba Proverb" },
    { title: "The Yam's Patience", proverb: "No matter how high the monkey climbs, it is still a monkey.", attribution: "Igbo Proverb" },
    { title: "The Baobab's Strength", proverb: "When nothing goes right, go left.", attribution: "Hausa Saying" },
    { title: "The River's Flow", proverb: "Water that is forgotten returns to the source.", attribution: "Nigerian Proverb" },
    { title: "The Drum's Voice", proverb: "The drum speaks before the mouth.", attribution: "West African Proverb" },
    { title: "The Mask's Truth", proverb: "What the eye does not see, the heart does not grieve.", attribution: "African Proverb" },
];

// ===========================================================================
// STYLES
// ===========================================================================
const styles: Record<string, React.CSSProperties> = {
    overlay: {
        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.75)', zIndex: 50,
        backdropFilter: 'blur(4px)',
    },
    menuPanel: {
        background: '#1a1a2e',
        border: '2px solid #333',
        borderRadius: 16,
        padding: '32px 40px',
        maxWidth: 520,
        width: '90%',
        textAlign: 'center',
        boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
    },
    label: {
        display: 'block',
        color: '#aaa',
        fontSize: 13,
        marginBottom: 6,
        textAlign: 'left',
    },
    traditionBtn: {
        padding: '8px 14px',
        borderRadius: 8,
        border: '2px solid',
        cursor: 'pointer',
        fontSize: 12,
        transition: 'all 0.2s',
        minWidth: 120,
    },
    diffBtn: {
        padding: '8px 16px',
        borderRadius: 8,
        border: 'none',
        cursor: 'pointer',
        fontSize: 13,
        fontWeight: 'bold',
        transition: 'all 0.2s',
    },
    pactBtn: {
        padding: '6px 12px',
        borderRadius: 8,
        border: '1px solid #555',
        cursor: 'pointer',
        fontSize: 12,
        transition: 'all 0.2s',
    },
    startBtn: {
        padding: '12px 32px',
        borderRadius: 12,
        border: 'none',
        cursor: 'pointer',
        fontSize: 16,
        fontWeight: 'bold',
        color: '#fff',
        background: '#d84315',
        transition: 'all 0.2s',
        width: '100%',
        maxWidth: 280,
    },
    settingsPanel: {
        position: 'absolute',
        top: 20, right: 20,
        background: '#1a1a2e',
        border: '1px solid #444',
        borderRadius: 12,
        padding: 20,
        zIndex: 60,
        minWidth: 260,
    },
    glossaryPanel: {
        position: 'absolute',
        top: 20, left: 20,
        background: '#1a1a2e',
        border: '1px solid #444',
        borderRadius: 12,
        padding: 20,
        zIndex: 60,
        maxWidth: 400,
        maxHeight: '80vh',
        overflowY: 'auto',
    },
    hudContainer: {
        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
        pointerEvents: 'none', zIndex: 40,
    },
    hudTop: {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '12px 16px',
        background: 'linear-gradient(to bottom, rgba(0,0,0,0.6), transparent)',
    },
    hudBottom: {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '8px 16px',
        background: 'linear-gradient(to top, rgba(0,0,0,0.6), transparent)',
        position: 'absolute', bottom: 0, left: 0, right: 0,
    },
    secretOverlay: {
        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.5)', zIndex: 55,
    },
    secretCard: {
        background: 'linear-gradient(135deg, #1a237e, #4a148c)',
        border: '2px solid #ffd54f',
        borderRadius: 16,
        padding: '24px 32px',
        maxWidth: 400,
        textAlign: 'center',
        boxShadow: '0 0 40px rgba(255,213,79,0.3)',
    },
    quipOverlay: {
        position: 'absolute', bottom: 80, left: 0, right: 0,
        zIndex: 45,
        animation: 'fadeInUp 0.5s ease-out',
    },
};

export default App;