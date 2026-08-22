import { AUTO, Events, Game as PhaserGame, Scale, Scene } from 'phaser';

// ===========================================================================
// GAME CONSTANTS
// ===========================================================================
export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

export const COLORS = {
    YORUBA_BG: '#1a237e',
    YORUBA_ACCENT: '#d84315',
    YORUBA_GOLD: '#ffd54f',
    YORUBA_GREEN: '#2e7d32',
    IGBO_BG: '#bf360c',
    IGBO_WHITE: '#eceff1',
    IGBO_CORAL: '#ff7043',
    IGBO_OCHRE: '#8d6e63',
    HAUSA_BG: '#ffe082',
    HAUSA_SAFFRON: '#ffa000',
    HAUSA_INDIGO: '#0d47a1',
    HAUSA_CLAY: '#6d4c41',
    BACKGROUND: 0x1a1a2e,
    TEXT: '#ffffff',
} as const;

export const GRAVITY_Y = 1100;
export const PLAYER_SPEED = 200;
export const JUMP_FORCE = -480;
export const COYOTE_TIME = 120;
export const JUMP_BUFFER = 120;
export const DASH_SPEED = 600;
export const DASH_DURATION = 150;
export const DASH_COOLDOWN = 800;
export const NEAR_MISS_DIST = 60;
export const NEAR_MISS_POINTS = 25;

const STAGE_DATA = [
    { name: 'Sacred Grove', w: 3600, bg: COLORS.YORUBA_BG, accent: COLORS.YORUBA_ACCENT, gold: COLORS.YORUBA_GOLD },
    { name: 'Waka Market', w: 4000, bg: COLORS.IGBO_BG, accent: COLORS.IGBO_CORAL, gold: COLORS.IGBO_WHITE },
    { name: 'River of Mami Wata', w: 4400, bg: COLORS.HAUSA_BG, accent: COLORS.HAUSA_SAFFRON, gold: COLORS.HAUSA_INDIGO },
    { name: 'Red Earth Road', w: 4800, bg: '#8b0000', accent: '#ff6f00', gold: '#ffd54f' },
];

const DEATH_QUIPS = [
    'Hello again, old road. Shall we walk?',
    'The earth remembers every step.',
    'Even the tortoise stumbles on the long road.',
    'The ancestors watch, but do not judge.',
    'Rise — the drum calls again.',
    'A fallen vessel still holds water.',
    'The red earth does not forget its children.',
    'Walk slowly, but walk.',
];

const PROVERBS = [
    { title: "The Tortoise's Wisdom", proverb: "If you want to go fast, go alone. If you want to go far, go together.", attribution: "Yoruba Proverb" },
    { title: "The Yam's Patience", proverb: "No matter how high the monkey climbs, it is still a monkey.", attribution: "Igbo Proverb" },
    { title: "The Baobab's Strength", proverb: "When nothing goes right, go left.", attribution: "Hausa Saying" },
    { title: "The River's Flow", proverb: "Water that is forgotten returns to the source.", attribution: "Nigerian Proverb" },
    { title: "The Drum's Voice", proverb: "The drum speaks before the mouth.", attribution: "West African Proverb" },
    { title: "The Mask's Truth", proverb: "What the eye does not see, the heart does not grieve.", attribution: "African Proverb" },
];

export const PHASE_CHANGED = 'phase-changed';
export const HUD_UPDATED = 'hud-updated';
export const DRUM_SECRET_FOUND = 'drum-secret-found';
export const QUIP_TRIGGERED = 'quip-triggered';

export const EventBus = new Events.EventEmitter();

// ===========================================================================
// AUDIO ENGINE
// ===========================================================================
class AudioEngine {
    private ctx: AudioContext | null = null;
    private masterGain: GainNode | null = null;
    private sfxVol = 0.7;
    private bgmVol = 0.4;
    private muted = false;
    private _bgmInterval: number | null = null;

    init() {
        if (this.ctx) return;
        this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.ctx.destination);
        this.masterGain.gain.value = this.muted ? 0 : 1;
    }

    setSfxVol(v: number) { this.sfxVol = v; }
    setBgmVol(v: number) { this.bgmVol = v; }
    toggleMute() {
        this.muted = !this.muted;
        if (this.masterGain) this.masterGain.gain.value = this.muted ? 0 : 1;
    }

    stopBGM() {
        if (this._bgmInterval !== null) { clearInterval(this._bgmInterval); this._bgmInterval = null; }
    }

    private playTone(freq: number, duration: number, type: OscillatorType = 'sine', vol = 0.3) {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        gain.gain.setValueAtTime(vol * this.sfxVol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    playJump() {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, this.ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(440, this.ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.15 * this.sfxVol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.15);
    }

    playCollect() {
        this.playTone(880, 0.1, 'sine', 0.2);
        setTimeout(() => this.playTone(1100, 0.15, 'sine', 0.15), 80);
    }

    playHit() {
        if (!this.ctx) return;
        const bufferSize = this.ctx.sampleRate * 0.2;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        const src = this.ctx.createBufferSource();
        const gain = this.ctx.createGain();
        src.buffer = buffer;
        gain.gain.setValueAtTime(0.3 * this.sfxVol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.2);
        src.connect(gain);
        gain.connect(this.masterGain!);
        src.start();
    }

    playDash() { this.playTone(150, 0.12, 'sawtooth', 0.1); }
    playNearMiss() {
        this.playTone(660, 0.08, 'triangle', 0.15);
        setTimeout(() => this.playTone(880, 0.08, 'triangle', 0.12), 50);
    }
    playSecretFound() {
        [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => this.playTone(n, 0.2, 'sine', 0.2), i * 100));
    }
    playWin() {
        [523, 587, 659, 784, 659, 784, 1047].forEach((n, i) => setTimeout(() => this.playTone(n, 0.25, 'sine', 0.2), i * 120));
    }
    playGameOver() {
        [440, 392, 349, 330, 294, 262].forEach((n, i) => setTimeout(() => this.playTone(n, 0.3, 'sawtooth', 0.12), i * 180));
    }
    playButton() { this.playTone(600, 0.05, 'square', 0.1); }

    startBGM(tradition: string) {
        if (!this.ctx || !this.masterGain) return;
        this.stopBGM();
        this._bgmInterval = setInterval(() => this._playMotif(tradition), 2000);
    }

    private _playMotif(t: string) {
        if (!this.ctx || this.muted) return;
        const ct = this.ctx.currentTime;
        if (t === 'yoruba') {
            [262, 330, 392].forEach((f, i) => {
                const o = this.ctx!.createOscillator(), g = this.ctx!.createGain();
                o.type = 'triangle'; o.frequency.setValueAtTime(f, ct);
                o.frequency.linearRampToValueAtTime(f * 1.15, ct + 0.15);
                g.gain.setValueAtTime(0.06 * this.bgmVol, ct);
                g.gain.exponentialRampToValueAtTime(0.001, ct + 0.3);
                o.connect(g); g.connect(this.masterGain!);
                o.start(ct + i * 0.2); o.stop(ct + i * 0.2 + 0.3);
            });
        } else if (t === 'igbo') {
            [180, 220, 180, 260].forEach((f, i) => {
                const o = this.ctx!.createOscillator(), g = this.ctx!.createGain();
                o.type = 'square'; o.frequency.setValueAtTime(f, ct);
                g.gain.setValueAtTime(0.05 * this.bgmVol, ct);
                g.gain.exponentialRampToValueAtTime(0.001, ct + 0.1);
                o.connect(g); g.connect(this.masterGain!);
                o.start(ct + i * 0.25); o.stop(ct + i * 0.25 + 0.12);
            });
        } else {
            [330, 392, 440, 392].forEach((f, i) => {
                const o = this.ctx!.createOscillator(), g = this.ctx!.createGain();
                o.type = 'sawtooth'; o.frequency.setValueAtTime(f, ct);
                o.frequency.linearRampToValueAtTime(f * 0.97, ct + 0.4);
                g.gain.setValueAtTime(0.03 * this.bgmVol, ct);
                g.gain.exponentialRampToValueAtTime(0.001, ct + 0.4);
                o.connect(g); g.connect(this.masterGain!);
                o.start(ct + i * 0.3); o.stop(ct + i * 0.3 + 0.4);
            });
        }
    }
}

export const audioEngine = new AudioEngine();

// ===========================================================================
// GAME SCENE
// ===========================================================================
export class Game extends Scene {
    private player!: Phaser.GameObjects.Sprite;
    private guide!: Phaser.GameObjects.Sprite;
    private platforms!: Phaser.Physics.Arcade.StaticGroup;
    private spiritDrops!: Phaser.Physics.Arcade.Group;
    private hazards!: Phaser.Physics.Arcade.Group;
    private drumShrines!: Phaser.GameObjects.Group;
    private shrineGate!: Phaser.GameObjects.Sprite;
    private particles!: Phaser.GameObjects.Particles.ParticleEmitter;

    private keys!: Record<string, Phaser.Input.Keyboard.Key>;
    private touchLeft = false;
    private touchRight = false;
    private touchJump = false;
    private touchDash = false;

    // Gameplay state
    private tradition = 'yoruba';
    private difficulty = 'medium';
    private pact: string | null = null;
    private currentStage = 0;
    private score = 0;
    private combo = 0;
    private maxCombo = 0;
    private drops = 5;
    private maxDrops = 5;
    private spiritCollected = 0;
    private dashCooldownTimer = 0;
    private dashActive = false;
    private dashTimer = 0;
    private coyoteTimer = 0;
    private jumpBufferTimer = 0;
    private lastHazardCheckX = 0;
    private secretsFound: string[] = [];
    private runCount = 0;
    private seed = '';
    private quipText = '';
    private settings = { highContrast: false, reducedMotion: false, sfxVol: 0.7, bgmVol: 0.4 };
    private phase = 'MENU';
    private countdownVal = 3;
    private countdownTimer: Phaser.Time.TimerEvent | null = null;
    private worldWidth = 3600;
    private parallaxLayers: Phaser.GameObjects.Container[] = [];
    private powerupType: string | null = null;
    private powerupTimer = 0;
    private shieldActive = false;
    private magnetActive = false;
    private invulnTimer = 0;
    private screenShakeTimer = 0;
    private gameOverTriggered = false;
    private stageClearTriggered = false;
    private hudDirty = true;
    private prevScore = -1;
    private prevCombo = -1;
    private prevDrops = -1;
    private prevDashCD = -1;
    private prevPowerup: string | null = null;

    private touchUI!: Phaser.GameObjects.Container;
    private dpadBtnL!: Phaser.GameObjects.Rectangle;
    private dpadBtnR!: Phaser.GameObjects.Rectangle;
    private jumpBtn!: Phaser.GameObjects.Shape;
    private dashBtn!: Phaser.GameObjects.Shape;
    private pauseBtn!: Phaser.GameObjects.Rectangle;

    constructor() { super('Game'); }

    preload() {
        this.load.audio('sfx_button', 'assets/audio/sfx_button.mp3');
        this.load.audio('sfx_jump', 'assets/audio/sfx_jump.mp3');
        this.load.audio('sfx_collect', 'assets/audio/sfx_collect.mp3');
        this.load.audio('sfx_hit', 'assets/audio/sfx_hit.mp3');
        this.load.audio('sfx_powerup', 'assets/audio/sfx_powerup.mp3');
        this.load.audio('sfx_win', 'assets/audio/sfx_win.mp3');
        this.load.audio('sfx_gameover', 'assets/audio/sfx_gameover.mp3');
    }

    create(data?: { tradition?: string; difficulty?: string; pact?: string | null; seed?: string }) {
        if (data) {
            if (data.tradition) this.tradition = data.tradition;
            if (data.difficulty) this.difficulty = data.difficulty;
            if (data.pact !== undefined) this.pact = data.pact;
            if (data.seed) this.seed = data.seed;
        }

        switch (this.difficulty) {
            case 'easy': this.maxDrops = 6; this.drops = 6; break;
            case 'hard': this.maxDrops = 3; this.drops = 3; break;
            default: this.maxDrops = 5; this.drops = 5; break;
        }

        const stageCfg = STAGE_DATA[this.currentStage] || STAGE_DATA[0];
        this.worldWidth = stageCfg.w;

        this.cameras.main.setBackgroundColor(stageCfg.bg);
        this.generateTextures();

        this.physics.world.setBounds(0, 0, this.worldWidth, GAME_HEIGHT + 200);
        this.cameras.main.setBounds(0, 0, this.worldWidth, GAME_HEIGHT);

        this.createParallax(stageCfg);
        this.platforms = this.physics.add.staticGroup();
        this.generateLevel(stageCfg);

        const heroKey = `hero_${this.tradition}`;
        this.player = this.physics.add.sprite(100, GAME_HEIGHT - 120, heroKey);
        // World bounds handled by physics.world.setBounds + player body
        this.player.setDepth(10);
        this.player.setScale(1.2);

        const guideKey = `guide_${this.tradition}`;
        this.guide = this.add.sprite(100, GAME_HEIGHT - 140, guideKey);
        this.guide.setDepth(11);
        this.guide.setScale(0.8);

        this.spiritDrops = this.physics.add.group();
        this.generateSpiritDrops(stageCfg);

        this.hazards = this.physics.add.group();
        this.generateHazards(stageCfg);

        this.drumShrines = this.add.group();
        this.generateDrumShrines(stageCfg);

        this.shrineGate = this.add.sprite(this.worldWidth - 100, GAME_HEIGHT - 80, 'shrine_gate');
        this.shrineGate.setDepth(5);
        this.shrineGate.setScale(1.5);

        // Dust particles
        this.particles = this.add.particles(0, 0, 'spark', {
            speed: { min: 10, max: 30 },
            angle: { min: 0, max: 360 },
            scale: { start: 0.3, end: 0 },
            lifespan: 3000,
            gravityY: 0,
            emitting: true,
            quantity: 2,
            follow: this.cameras.main,
            tint: parseInt(stageCfg.gold.replace('#', '0x')),
        });

        this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
        this.cameras.main.setZoom(1);

        this.keys = this.input.keyboard!.addKeys('LEFT,RIGHT,UP,DOWN,SPACE,SHIFT,J,K,P,ESC,A,D,W,S') as Record<string, Phaser.Input.Keyboard.Key>;

        this.input.keyboard!.on('keydown-ESC', () => {
            if (this.phase === 'PLAYING') this.emitPhase('PAUSED');
            else if (this.phase === 'PAUSED') this.resumeGame();
        });
        this.input.keyboard!.on('keydown-P', () => {
            if (this.phase === 'PLAYING') this.emitPhase('PAUSED');
            else if (this.phase === 'PAUSED') this.resumeGame();
        });

        this.createTouchControls();

        this.physics.add.collider(this.player, this.platforms);
        this.physics.add.overlap(this.player, this.spiritDrops, this.onSpiritOverlap, undefined, this);
        this.physics.add.overlap(this.player, this.hazards, this.onHazardOverlap, undefined, this);
        this.physics.add.overlap(this.player, this.drumShrines, this.onDrumOverlap, undefined, this);
        this.physics.add.overlap(this.player, this.shrineGate, this.onGateOverlap, undefined, this);
        this.physics.add.overlap(this.player, this.spiritDrops, this.onMagnetPull, undefined, this);

        // Store listener refs for cleanup
        const _onPause = () => { if (this.phase === 'PLAYING') this.emitPhase('PAUSED'); };
        const _onResume = () => { if (this.phase === 'PAUSED') this.resumeGame(); };
        const _onRestart = () => { this.restartCurrentStage(); };
        const _onQuit = () => { this.quitToMenu(); };
        const _onSettings = (s: { highContrast?: boolean; reducedMotion?: boolean; sfxVol?: number; bgmVol?: number }) => {
            if (s.highContrast !== undefined) this.settings.highContrast = s.highContrast;
            if (s.reducedMotion !== undefined) this.settings.reducedMotion = s.reducedMotion;
            if (s.sfxVol !== undefined) { this.settings.sfxVol = s.sfxVol; audioEngine.setSfxVol(s.sfxVol); }
            if (s.bgmVol !== undefined) { this.settings.bgmVol = s.bgmVol; audioEngine.setBgmVol(s.bgmVol); }
        };

        EventBus.on('pause-game', _onPause, this);
        EventBus.on('resume-game', _onResume, this);
        EventBus.on('restart-stage', _onRestart, this);
        EventBus.on('quit-to-menu', _onQuit, this);
        EventBus.on('update-settings', _onSettings, this);

        this.emitPhase('MENU');
        EventBus.emit('current-scene-ready', this);

        this.events.once('shutdown', () => {
            this.time.removeAllEvents();
            this.tweens.killAll();
            this.input.keyboard?.removeAllListeners();
            this.sound.stopAll();
            EventBus.off('pause-game', _onPause, this);
            EventBus.off('resume-game', _onResume, this);
            EventBus.off('restart-stage', _onRestart, this);
            EventBus.off('quit-to-menu', _onQuit, this);
            EventBus.off('update-settings', _onSettings, this);
            audioEngine.stopBGM();
        });
    }

    update(time: number, delta: number) {
        if (this.phase !== 'PLAYING') return;

        const dt = Math.min(delta / 1000, 0.05);

        // Movement
        let moveX = 0;
        if (this.keys.LEFT.isDown || this.keys.A.isDown || this.touchLeft) moveX -= 1;
        if (this.keys.RIGHT.isDown || this.keys.D.isDown || this.touchRight) moveX += 1;

        this.player.body!.velocity.x = moveX * PLAYER_SPEED;

        const pbody = this.player.body as Phaser.Physics.Arcade.Body;
        const grounded = pbody.touching!.down;
        const canJump = this.keys.UP.isDown || this.keys.SPACE.isDown || this.touchJump;

        if (grounded) this.coyoteTimer = COYOTE_TIME;
        else this.coyoteTimer -= delta;

        if (canJump) this.jumpBufferTimer = JUMP_BUFFER;
        else this.jumpBufferTimer -= delta;

        if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
            this.player.body!.velocity.y = JUMP_FORCE;
            this.coyoteTimer = 0;
            this.jumpBufferTimer = 0;
            this.squashStretch('jump');
            audioEngine.playJump();
        }

        if ((!canJump || this.touchJump === false) && this.player.body!.velocity.y < 0) {
            this.player.body!.velocity.y *= 0.85;
        }

        // Dash
        const wantDash = this.keys.SHIFT.isDown || this.keys.J.isDown || this.keys.K.isDown || this.touchDash;
        if (wantDash && this.dashCooldownTimer <= 0 && !this.dashActive) {
            this.dashActive = true;
            this.dashTimer = DASH_DURATION;
            this.dashCooldownTimer = DASH_COOLDOWN;
            this.invulnTimer = DASH_DURATION;
            this.player.setTint(0xffdd00);
            audioEngine.playDash();
        }

        if (this.dashActive) {
            this.dashTimer -= delta;
            if (this.dashTimer <= 0) {
                this.dashActive = false;
                this.player.clearTint();
            }
            if (moveX !== 0) this.player.body!.velocity.x = moveX * DASH_SPEED;
        }

        if (this.dashCooldownTimer > 0) this.dashCooldownTimer -= delta;
        if (this.invulnTimer > 0) this.invulnTimer -= delta;

        if (this.invulnTimer > 0) {
            this.player.alpha = Math.sin(time * 0.02) > 0 ? 1 : 0.3;
        } else {
            this.player.alpha = 1;
        }

        if (grounded && moveX === 0) {
            this.player.setScale(1.2 + Math.sin(time * 0.003) * 0.03);
        }

        this.checkNearMisses(time);
        this.updateHazards(dt, time);

        if (this.powerupTimer > 0) {
            this.powerupTimer -= delta * 1000;
            if (this.powerupTimer <= 0) {
                this.powerupType = null;
                this.shieldActive = false;
                this.magnetActive = false;
                this.player.clearTint();
            }
        }

        if (this.screenShakeTimer > 0) {
            this.screenShakeTimer -= delta;
            if (this.screenShakeTimer <= 0) { /* shake auto-stops */ }
        }

        const gx = this.player.x + Math.sin(time * 0.002) * 30;
        const gy = this.player.y - 25 + Math.cos(time * 0.003) * 8;
        this.guide.x += (gx - this.guide.x) * 0.05;
        this.guide.y += (gy - this.guide.y) * 0.05;

        if (this.spiritCollected >= 7 && !this.stageClearTriggered) {
            this.stageClearTriggered = true;
            this.score += 500;
            audioEngine.playWin();
            this.time.delayedCall(1500, () => {
                this.currentStage++;
                if (this.currentStage >= STAGE_DATA.length) {
                    this.emitPhase('FINISHED');
                } else {
                    this.restartCurrentStage();
                }
            });
        }

        if (this.prevScore !== this.score || this.prevCombo !== this.combo ||
            this.prevDrops !== this.drops || this.prevDashCD !== this.dashCooldownTimer ||
            this.prevPowerup !== this.powerupType) {
            this.prevScore = this.score;
            this.prevCombo = this.combo;
            this.prevDrops = this.drops;
            this.prevDashCD = this.dashCooldownTimer;
            this.prevPowerup = this.powerupType;
            this.hudDirty = true;
        }

        if (this.hudDirty) {
            this.hudDirty = false;
            const stageName = STAGE_DATA[this.currentStage]?.name || 'Unknown';
            const progress = Math.min(100, Math.round((this.player.x / this.worldWidth) * 100));
            EventBus.emit(HUD_UPDATED, {
                drops: this.drops, maxDrops: this.maxDrops, score: this.score,
                combo: this.combo, stage: this.currentStage, stageName, progress,
                dashCooldown: Math.max(0, this.dashCooldownTimer),
                powerup: this.powerupType, seed: this.seed, runCount: this.runCount,
                quip: this.quipText,
            });
        }

        if (this.player.y > GAME_HEIGHT + 50) {
            this.takeDamage(1);
            this.player.setPosition(100, GAME_HEIGHT - 120);
            this.player.body!.velocity.x = 0;
            this.player.body!.velocity.y = 0;
        }
    }

    // ===========================================================================
    // TEXTURE GENERATION
    // ===========================================================================
    private generateTextures() {
        const g = this.add.graphics();

        this.genHero(g, 'hero_adunni', '#d84315', '#1a237e', '#ffd54f');
        this.genHero(g, 'hero_obi', '#8d6e63', '#bf360c', '#eceff1');
        this.genHero(g, 'hero_ibro', '#ffe082', '#0d47a1', '#ffa000');
        this.genGuide(g, 'guide_ijapa', '#6d4c41', '#a1887f');
        this.genGuide(g, 'guide_mbe', '#5d4037', '#8d6e63');
        this.genGuide(g, 'guide_gizo', '#455a64', '#78909c');

        g.clear();
        g.fillStyle(0xffd54f, 1);
        g.fillCircle(12, 12, 12);
        g.fillStyle(0xffffff, 0.6);
        g.fillCircle(10, 10, 5);
        g.generateTexture('spirit_drop', 24, 24);

        g.clear();
        g.fillStyle(0x8d6e63, 1);
        g.fillEllipse(10, 12, 16, 14);
        g.fillStyle(0xd84315, 1);
        g.fillEllipse(10, 10, 12, 8);
        g.generateTexture('vessel_icon', 20, 20);

        g.clear();
        g.fillStyle(0x6d4c41, 1);
        g.fillRect(0, 0, 80, 120);
        g.fillStyle(0xffd54f, 1);
        g.fillCircle(40, 30, 15);
        g.fillStyle(0x4e342e, 1);
        g.fillRect(25, 50, 30, 70);
        g.fillStyle(0xffd54f, 0.5);
        g.fillCircle(40, 30, 20);
        g.generateTexture('shrine_gate', 80, 120);

        g.clear();
        g.fillStyle(0x8d6e63, 1);
        g.fillEllipse(24, 24, 40, 44);
        g.fillStyle(0xffd54f, 1);
        g.fillEllipse(24, 24, 30, 34);
        g.fillStyle(0x4e342e, 1);
        g.fillEllipse(24, 24, 18, 20);
        g.generateTexture('drum_shrine', 48, 48);

        this.genHazard(g, 'hazard_egbere', 0x9c27b0, 0x4a148c, 16);
        this.genHazard(g, 'hazard_cart', 0x795548, 0x3e2723, 20);
        this.genHazard(g, 'hazard_sand_devil', 0xffa000, 0xe65100, 14);
        this.genHazard(g, 'hazard_spike', 0x616161, 0x212121, 12);

        g.clear();
        g.fillStyle(0x2196f3, 1);
        g.fillCircle(12, 12, 12);
        g.fillStyle(0xffffff, 1);
        g.fillRect(10, 4, 4, 16);
        g.fillRect(4, 10, 16, 4);
        g.generateTexture('powerup_shield', 24, 24);

        g.clear();
        g.fillStyle(0x4caf50, 1);
        g.fillCircle(12, 12, 12);
        g.fillStyle(0xffffff, 0.8);
        g.fillCircle(12, 12, 6);
        g.generateTexture('powerup_magnet', 24, 24);

        g.clear();
        g.fillStyle(0xffd54f, 1);
        g.fillCircle(4, 4, 4);
        g.generateTexture('spark', 8, 8);

        g.destroy();
    }

    private genHero(g: Phaser.GameObjects.Graphics, key: string, skinColor: string, wrapColor: string, headColor: string) {
        g.clear();
        g.fillStyle(parseInt(wrapColor.replace('#', '0x')), 1);
        g.fillRoundedRect(8, 16, 24, 36, 4);
        g.fillStyle(parseInt(skinColor.replace('#', '0x')), 1);
        g.fillCircle(20, 12, 10);
        g.fillStyle(0x000000, 1);
        g.fillCircle(26, 10, 2);
        g.fillStyle(0xffffff, 1);
        g.fillCircle(26.5, 9.5, 0.8);
        g.fillStyle(parseInt(headColor.replace('#', '0x')), 1);
        g.fillEllipse(20, 6, 18, 8);
        g.fillStyle(parseInt(skinColor.replace('#', '0x')), 1);
        g.fillRect(12, 48, 6, 8);
        g.fillRect(22, 48, 6, 8);
        g.fillStyle(parseInt(wrapColor.replace('#', '0x')), 1);
        g.fillRect(2, 20, 8, 16);
        g.fillRect(30, 20, 8, 16);
        g.generateTexture(key, 40, 56);
    }

    private genGuide(g: Phaser.GameObjects.Graphics, key: string, shellColor: string, bodyColor: string) {
        g.clear();
        g.fillStyle(parseInt(shellColor.replace('#', '0x')), 1);
        g.fillEllipse(16, 14, 28, 18);
        g.fillStyle(parseInt(bodyColor.replace('#', '0x')), 1);
        g.fillEllipse(16, 14, 20, 12);
        g.fillStyle(parseInt(bodyColor.replace('#', '0x')), 1);
        g.fillCircle(28, 10, 6);
        g.fillStyle(0x000000, 1);
        g.fillCircle(31, 9, 1.5);
        g.fillStyle(parseInt(bodyColor.replace('#', '0x')), 1);
        g.fillRect(8, 22, 4, 4);
        g.fillRect(20, 22, 4, 4);
        g.generateTexture(key, 32, 24);
    }

    private genHazard(g: Phaser.GameObjects.Graphics, key: string, color1: number, color2: number, size: number) {
        g.clear();
        g.fillStyle(color1, 1);
        g.fillCircle(size, size, size);
        g.fillStyle(color2, 1);
        g.fillCircle(size, size, size * 0.6);
        g.fillStyle(0xffffff, 1);
        g.fillCircle(size - 4, size - 3, 3);
        g.fillCircle(size + 4, size - 3, 3);
        g.fillStyle(0x000000, 1);
        g.fillCircle(size - 4, size - 3, 1.5);
        g.fillCircle(size + 4, size - 3, 1.5);
        g.generateTexture(key, size * 2, size * 2);
    }

    // ===========================================================================
    // LEVEL GENERATION
    // ===========================================================================
    private createParallax(cfg: typeof STAGE_DATA[0]) {
        this.parallaxLayers.forEach(l => l.destroy());
        this.parallaxLayers = [];

        const farG = this.add.graphics();
        farG.fillStyle(0x000000, 0.15);
        for (let x = 0; x < this.worldWidth; x += 120) {
            const h = 60 + Math.sin(x * 0.005) * 40 + Math.cos(x * 0.01) * 20;
            farG.fillTriangle(x, GAME_HEIGHT, x + 60, GAME_HEIGHT - h, x + 120, GAME_HEIGHT);
        }
        farG.setAlpha(0.5);
        const fc = this.add.container(0, 0);
        fc.add(farG);
        fc.setScrollFactor(0.3);
        this.parallaxLayers.push(fc);

        const midG = this.add.graphics();
        midG.fillStyle(0x000000, 0.1);
        for (let x = 0; x < this.worldWidth; x += 200) {
            const treeH = 80 + Math.sin(x * 0.008) * 30;
            midG.fillRect(x + 15, GAME_HEIGHT - treeH, 10, treeH);
            midG.fillCircle(x + 20, GAME_HEIGHT - treeH, 25);
        }
        midG.setAlpha(0.4);
        const mc = this.add.container(0, 0);
        mc.add(midG);
        mc.setScrollFactor(0.5);
        this.parallaxLayers.push(mc);
    }

    private generateLevel(cfg: typeof STAGE_DATA[0]) {
        const groundY = GAME_HEIGHT - 40;
        let gx = 0;
        while (gx < this.worldWidth) {
            const segLen = 150 + Math.random() * 250;
            if (gx > 300 && Math.random() < 0.2) {
                gx += 80 + Math.random() * 60;
                continue;
            }
            this.platforms.create(gx + segLen / 2, groundY, '').setScale(segLen / 64, 20 / 16).refreshBody();
            gx += segLen;
        }

        for (let i = 0; i < 15 + Math.floor(Math.random() * 10); i++) {
            const px = 200 + Math.random() * (this.worldWidth - 400);
            const py = 150 + Math.random() * (GAME_HEIGHT - 250);
            const pw = 80 + Math.random() * 120;
            this.platforms.create(px, py, '').setScale(pw / 64, 16 / 16).refreshBody();
        }

        for (let i = 0; i < 4; i++) {
            const mx = 400 + i * (this.worldWidth / 5);
            const my = 200 + Math.random() * 150;
            const plat = this.platforms.create(mx, my, '').setScale(100 / 64, 16 / 16).refreshBody();
            this.tweens.add({
                targets: plat, y: my + 40, duration: 2000 + Math.random() * 1000,
                yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
            });
        }
    }

    private generateSpiritDrops(cfg: typeof STAGE_DATA[0]) {
        this.spiritDrops.clear(true, true);
        for (let i = 0; i < 7; i++) {
            const x = 300 + (i / 6) * (this.worldWidth - 500) + (Math.random() - 0.5) * 100;
            const y = 100 + Math.random() * (GAME_HEIGHT - 250);
            const drop = this.spiritDrops.create(x, y, 'spirit_drop');
            drop.setDepth(8);
            drop.setData('collected', false);
            this.tweens.add({
                targets: drop, y: y - 8, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
            });
        }
    }

    private generateHazards(cfg: typeof STAGE_DATA[0]) {
        this.hazards.clear(true, true);
        const types = ['hazard_egbere', 'hazard_cart', 'hazard_sand_devil', 'hazard_spike'];
        const count = 10 + Math.floor(Math.random() * 8);

        for (let i = 0; i < count; i++) {
            const hx = 300 + Math.random() * (this.worldWidth - 500);
            const type = types[Math.floor(Math.random() * types.length)];
            const hazard = this.hazards.create(hx, GAME_HEIGHT - 60, type);
            hazard.setDepth(7);
            hazard.body!.allowGravity = type !== 'hazard_egbere';

            if (type === 'hazard_cart') {
                hazard.body!.velocity.x = -(80 + Math.random() * 60);
            } else if (type === 'hazard_egbere') {
                const minY = GAME_HEIGHT - 100;
                const maxY = GAME_HEIGHT - 40;
                this.tweens.add({
                    targets: hazard, y: hx % 2 === 0 ? minY : maxY,
                    duration: 2000 + Math.random() * 1000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
                });
            } else if (type === 'hazard_sand_devil') {
                this.tweens.add({
                    targets: hazard, angle: 360, duration: 1000, repeat: -1,
                });
            }
        }
    }

    private generateDrumShrines(cfg: typeof STAGE_DATA[0]) {
        this.drumShrines.clear(true);
        const count = 1 + Math.floor(Math.random() * 2);
        for (let i = 0; i < count; i++) {
            const sx = 500 + Math.random() * (this.worldWidth - 800);
            const sy = GAME_HEIGHT - 88;
            const shrine = this.add.sprite(sx, sy, 'drum_shrine');
            shrine.setDepth(6);
            shrine.setData('secret', true);
            shrine.setData('found', false);
            this.tweens.add({
                targets: shrine, scaleX: 1.1, scaleY: 1.1,
                duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
            });
            this.drumShrines.add(shrine);
        }
    }

    // ===========================================================================
    // TOUCH CONTROLS
    // ===========================================================================
    private createTouchControls() {
        this.touchUI = this.add.container(GAME_WIDTH - 120, GAME_HEIGHT - 100);
        this.touchUI.setDepth(100);
        this.touchUI.setVisible(false);
        this.touchUI.setInteractive();

        this.dpadBtnL = this.add.rectangle(-40, 0, 56, 56, 0xffffff, 0.2);
        this.dpadBtnL.setInteractive();
        this.dpadBtnL.setStrokeStyle(2, 0xffffff, 0.5);
        this.touchUI.add(this.dpadBtnL);

        this.dpadBtnR = this.add.rectangle(40, 0, 56, 56, 0xffffff, 0.2);
        this.dpadBtnR.setInteractive();
        this.dpadBtnR.setStrokeStyle(2, 0xffffff, 0.5);
        this.touchUI.add(this.dpadBtnR);

        this.jumpBtn = this.add.circle(0, -80, 32);
        this.jumpBtn.setFillStyle(0x4caf50, 0.3);
        this.jumpBtn.setStrokeStyle(2, 0x4caf50, 0.7);
        this.jumpBtn.setInteractive();
        this.touchUI.add(this.jumpBtn);

        this.dashBtn = this.add.circle(80, -60, 28);
        this.dashBtn.setFillStyle(0xff9800, 0.3);
        this.dashBtn.setStrokeStyle(2, 0xff9800, 0.7);
        this.dashBtn.setInteractive();
        this.touchUI.add(this.dashBtn);

        this.pauseBtn = this.add.rectangle(GAME_WIDTH - 30, 30, 48, 48, 0xffffff, 0.2);
        this.pauseBtn.setInteractive();
        this.pauseBtn.setStrokeStyle(2, 0xffffff, 0.5);
        this.pauseBtn.setDepth(100);
        this.touchUI.add(this.pauseBtn);

        this.dpadBtnL.on('pointerdown', () => { this.touchLeft = true; });
        this.dpadBtnL.on('pointerup', () => { this.touchLeft = false; });
        this.dpadBtnL.on('pointerout', () => { this.touchLeft = false; });
        this.dpadBtnR.on('pointerdown', () => { this.touchRight = true; });
        this.dpadBtnR.on('pointerup', () => { this.touchRight = false; });
        this.dpadBtnR.on('pointerout', () => { this.touchRight = false; });
        this.jumpBtn.on('pointerdown', () => { this.touchJump = true; });
        this.jumpBtn.on('pointerup', () => { this.touchJump = false; });
        this.jumpBtn.on('pointerout', () => { this.touchJump = false; });
        this.dashBtn.on('pointerdown', () => { this.touchDash = true; });
        this.dashBtn.on('pointerup', () => { this.touchDash = false; });
        this.dashBtn.on('pointerout', () => { this.touchDash = false; });
        this.pauseBtn.on('pointerdown', () => {
            if (this.phase === 'PLAYING') this.emitPhase('PAUSED');
            else if (this.phase === 'PAUSED') this.resumeGame();
        });

        if (this.sys.game.device.input.touch) {
            this.touchUI.setVisible(true);
        }
    }

    // ===========================================================================
    // OVERLAP CALLBACKS (Phaser 4: callback receives GameObjectWithBody)
    // ===========================================================================
    private onSpiritOverlap(object1: any, object2: any) {
        const drop = object2 as unknown as Phaser.GameObjects.Sprite;
        if (drop.getData('collected')) return;
        drop.setData('collected', true);
        drop.setVisible(false);
        drop.setActive(false);
        this.spiritCollected++;
        this.score += 100;
        audioEngine.playCollect();

        const spark = this.add.particles(drop.x, drop.y, 'spark', {
            speed: { min: 50, max: 150 }, scale: { start: 0.5, end: 0 },
            lifespan: 500, quantity: 8, emitting: false, tint: 0xffd54f,
        });
        spark.explode();

        if (this.tradition === 'yoruba' && this.pact === 'greed') this.score += 100;
    }

    private onHazardOverlap(object1: any, object2: any) {
        const h = object2 as unknown as Phaser.GameObjects.Sprite;
        if (this.invulnTimer > 0 || this.dashActive) return;
        if (this.shieldActive) {
            this.shieldActive = false;
            this.powerupType = null;
            (object1 as unknown as Phaser.GameObjects.Sprite).clearTint();
            h.setVisible(false);
            h.setActive(false);
            audioEngine.playHit();
            return;
        }
        this.takeDamage(this.tradition === 'igbo' && this.pact === 'pride' ? 2 : 1);
        audioEngine.playHit();
        this.cameras.main.shake(150, 0.01);
        this.screenShakeTimer = 0.15;
        h.setVisible(false);
        h.setActive(false);
    }

    private onDrumOverlap(object1: any, object2: any) {
        const s = object2 as unknown as Phaser.GameObjects.Sprite;
        if (s.getData('found')) return;
        s.setData('found', true);
        s.setVisible(false);
        s.setActive(false);
        this.score += 500;
        audioEngine.playSecretFound();
        const proverb = PROVERBS[Math.floor(Math.random() * PROVERBS.length)];
        EventBus.emit(DRUM_SECRET_FOUND, { ...proverb });
        if (this.tradition === 'hausa' && this.pact === 'bargaining' && Math.random() < 0.5) this.score += 250;
    }

    private onGateOverlap(_object1: any, _object2: any) {
        // Handled by spiritCollected check in update()
    }

    private onMagnetPull(object1: any, object2: any) {
        const drop = object2 as unknown as Phaser.GameObjects.Sprite;
        if (!this.magnetActive || drop.getData('collected')) return;
        const player = object1 as unknown as Phaser.GameObjects.Sprite;
        const dx = player.x - drop.x;
        const dy = player.y - drop.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 200) {
            drop.x += dx * 0.05;
            drop.y += dy * 0.05;
        }
    }

    // ===========================================================================
    // HELPERS
    // ===========================================================================
    private takeDamage(amount: number) {
        this.drops -= amount;
        if (this.tradition === 'igbo' && this.pact === 'pride') this.combo = Math.max(0, this.combo - 2);
        if (this.drops <= 0) {
            this.drops = 0;
            this.triggerGameOver();
        }
    }

    private triggerGameOver() {
        if (this.gameOverTriggered) return;
        this.gameOverTriggered = true;
        audioEngine.playGameOver();
        const quipIdx = this.runCount % DEATH_QUIPS.length;
        this.quipText = DEATH_QUIPS[quipIdx];
        EventBus.emit(QUIP_TRIGGERED, { speaker: 'Road', text: this.quipText, duration: 3000 });
        this.time.delayedCall(2000, () => this.emitPhase('LEADERBOARD'));
    }

    private checkNearMisses(time: number) {
        const hazardsArr = this.hazards.getChildren() as Phaser.GameObjects.Sprite[];
        for (const h of hazardsArr) {
            if (!h.active || h.getData('checked')) continue;
            const dx = Math.abs((this.player as Phaser.GameObjects.Sprite).x - h.x);
            const dy = Math.abs((this.player as Phaser.GameObjects.Sprite).y - h.y);
            if (dx < NEAR_MISS_DIST && dy < NEAR_MISS_DIST && dx > 20) {
                const multiplier = Math.min(5, 1 + Math.floor(this.combo / 3));
                this.score += NEAR_MISS_POINTS * multiplier;
                this.combo++;
                this.maxCombo = Math.max(this.maxCombo, this.combo);
                audioEngine.playNearMiss();
                h.setData('checked', true);
                const spark = this.add.particles(h.x, h.y, 'spark', {
                    speed: { min: 30, max: 100 }, scale: { start: 0.3, end: 0 },
                    lifespan: 300, quantity: 5, emitting: false, tint: 0xffeb3b,
                });
                spark.explode();
            }
        }
    }

    private updateHazards(dt: number, time: number) {
        const hazardsArr = this.hazards.getChildren() as Phaser.GameObjects.Sprite[];
        for (const h of hazardsArr) {
            if (!h.active) continue;
            if (h.x < -50) h.setX(this.worldWidth + 50);
            if (h.x > this.worldWidth + 50) h.setX(-50);
            if (Math.abs(h.x - this.lastHazardCheckX) > 200) {
                h.setData('checked', false);
                this.lastHazardCheckX = h.x;
            }
        }
    }

    private squashStretch(type: 'jump' | 'land' | 'dash') {
        if (this.settings.reducedMotion) return;
        if (type === 'jump') {
            this.tweens.add({ targets: this.player, scaleX: 0.8, scaleY: 1.4, duration: 80, yoyo: true, ease: 'Quad.easeOut' });
        } else if (type === 'land') {
            this.tweens.add({ targets: this.player, scaleX: 1.3, scaleY: 0.7, duration: 80, yoyo: true, ease: 'Quad.easeOut' });
        }
    }

    // ===========================================================================
    // PHASE MANAGEMENT
    // ===========================================================================
    private emitPhase(phase: string) {
        this.phase = phase;
        EventBus.emit(PHASE_CHANGED, phase);

        if (phase === 'COUNTDOWN') {
            this.countdownVal = 3;
            this.countdownTimer = this.time.addEvent({
                delay: 1000, callback: () => {
                    this.countdownVal--;
                    if (this.countdownVal <= 0) {
                        this.countdownTimer?.remove();
                        this.countdownTimer = null;
                        this.startPlaying();
                    }
                }, loop: true,
            });
        } else if (phase === 'PLAYING') {
            this.startPlaying();
        } else if (phase === 'PAUSED') {
            this.physics.world.pause();
            this.tweens.pauseAll();
        } else if (phase === 'MENU' || phase === 'FINISHED' || phase === 'LEADERBOARD') {
            this.physics.world.resume();
            this.tweens.resumeAll();
            audioEngine.stopBGM();
        }
    }

    private startPlaying() {
        this.physics.world.resume();
        this.tweens.resumeAll();
        audioEngine.startBGM(this.tradition);
        this.runCount++;
        this.seed = this.seed || Math.random().toString(36).substring(2, 10);
    }

    // ===========================================================================
    // STATE TRANSITIONS
    // ===========================================================================
    startNewRun(data: { tradition: string; difficulty: string; pact: string | null; seed?: string }) {
        this.tradition = data.tradition;
        this.difficulty = data.difficulty;
        this.pact = data.pact;
        if (data.seed) this.seed = data.seed;

        this.score = 0; this.combo = 0; this.maxCombo = 0;
        this.spiritCollected = 0; this.currentStage = 0;
        this.dashCooldownTimer = 0; this.dashActive = false;
        this.coyoteTimer = 0; this.jumpBufferTimer = 0;
        this.powerupType = null; this.powerupTimer = 0;
        this.shieldActive = false; this.magnetActive = false;
        this.invulnTimer = 0; this.gameOverTriggered = false;
        this.stageClearTriggered = false; this.secretsFound = [];
        this.quipText = '';
        this.prevScore = -1; this.prevCombo = -1; this.prevDrops = -1;
        this.prevDashCD = -1; this.prevPowerup = null;

        switch (this.difficulty) {
            case 'easy': this.maxDrops = 6; this.drops = 6; break;
            case 'hard': this.maxDrops = 3; this.drops = 3; break;
            default: this.maxDrops = 5; this.drops = 5; break;
        }

        this.scene.start('Game', { tradition: this.tradition, difficulty: this.difficulty, pact: this.pact, seed: this.seed });
    }

    pauseGame() { if (this.phase === 'PLAYING') this.emitPhase('PAUSED'); }
    resumeGame() { if (this.phase === 'PAUSED') this.emitPhase('PLAYING'); }

    restartCurrentStage() {
        this.spiritCollected = 0;
        this.score = Math.max(0, this.score - 200);
        this.combo = 0;
        this.gameOverTriggered = false;
        this.stageClearTriggered = false;
        this.player.setPosition(100, GAME_HEIGHT - 120);
        this.player.body!.velocity.x = 0;
        this.player.body!.velocity.y = 0;
        this.player.clearTint();
        this.player.alpha = 1;
        this.dashCooldownTimer = 0;
        this.invulnTimer = 0;
        this.powerupType = null;
        this.shieldActive = false;
        this.magnetActive = false;

        const cfg = STAGE_DATA[this.currentStage] || STAGE_DATA[0];
        this.platforms.clear(true, true);
        this.generateLevel(cfg);
        this.spiritDrops.clear(true, true);
        this.generateSpiritDrops(cfg);
        this.hazards.clear(true, true);
        this.generateHazards(cfg);
        this.drumShrines.clear(true);
        this.generateDrumShrines(cfg);

        this.physics.world.resume();
        this.tweens.resumeAll();
        this.emitPhase('PLAYING');
    }

    quitToMenu() {
        this.scene.start('Game');
        this.emitPhase('MENU');
    }

    applySettings(s: { highContrast: boolean; reducedMotion: boolean; sfxVol: number; bgmVol: number }) {
        this.settings = { ...this.settings, ...s };
        audioEngine.setSfxVol(s.sfxVol);
        audioEngine.setBgmVol(s.bgmVol);
    }

    triggerQuip(text: string) {
        this.quipText = text;
        EventBus.emit(QUIP_TRIGGERED, { speaker: 'Road', text, duration: 3000 });
    }
}

const StartGame = (parent: string) => {
    const config: Phaser.Types.Core.GameConfig = {
        type: AUTO, width: GAME_WIDTH, height: GAME_HEIGHT, parent,
        backgroundColor: '#028af8',
        scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
        physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 } } },
        scene: [Game],
    };
    return new PhaserGame(config);
};

export default StartGame;