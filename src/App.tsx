import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ArrowLeft, ArrowUp, BatteryCharging, Box, Compass, Crosshair, Droplets, Fuel, Gamepad2, Heart, Info, Map, Menu, Package, Radio, Rocket, ScanLine, Shield, Sparkles, UserRound, Utensils, Wind, X, Zap } from 'lucide-react';
import { GameEngine, type Telemetry } from './game/engine';
import { MODEL_IDS } from './game/assets';
import { assetUrl } from './game/asset-url';
import { HOME_SYSTEM, PHENOMENA, PLANET_LABELS, resolvePlanet, sectorForSystem } from './game/galaxy';
import { mission, readSave, thermalDamageRate, type CrewId, type GameSave, type PackStyle, type SuitColor, type SuitFinish } from './game/state';
import { BIOMES } from './game/procedural';
import { GalaxyMap } from './components/GalaxyMap';
import { InventoryPanel } from './components/InventoryPanel';
import { CrewPanel } from './components/CrewPanel';
import { HelpPanel } from './components/HelpPanel';
import { Joystick } from './components/Joystick';

type Panel = 'map' | 'inventory' | 'crew' | 'help' | null;
type Toast = { id: number; text: string; tone: 'normal' | 'warning' | 'success' };

function initialTelemetry(save: GameSave): Telemetry {
  return { mode: 'foot', x: save.position.x, z: save.position.z, altitude: 0, heading: 0, speed: 0,
    time: '18:38', stats: { ...save.stats }, fuel: save.shipFuel, target: null, radar: [], scanActive: false,
    planetName: resolvePlanet(save.planetId, save.seed)?.planet.name || HOME_SYSTEM.planets[0].name, sheltered: false };
}

const toArabic = (value: number, digits = 0) => new Intl.NumberFormat('ar-DZ', { maximumFractionDigits: digits }).format(value);

function Vital({ icon: Icon, label, value, color }: { icon: typeof Heart; label: string; value: number; color: string }) {
  return <div className="vital-row" style={{ '--vital-color': color } as React.CSSProperties}>
    <span className="vital-icon"><Icon size={15} strokeWidth={2} /></span>
    <span className="vital-name">{label}</span>
    <span className="vital-track"><span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></span>
    <b>{Math.round(value)}</b>
  </div>;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try { return localStorage.getItem('madar-sound') !== 'off'; } catch { return true; }
  });
  const soundRef = useRef(soundEnabled);
  const [save, setSave] = useState(readSave);
  const [telemetry, setTelemetry] = useState(() => initialTelemetry(save));
  const [panel, setPanel] = useState<Panel>(null);
  const [loadProgress, setLoadProgress] = useState<{ loaded: number; total: number }>({ loaded: 0, total: MODEL_IDS.length });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<Toast | null>(null);
  const [showHint, setShowHint] = useState(true);
  const [verticalHeld, setVerticalHeld] = useState<'up' | 'down' | null>(null);
  const createPreview = useCallback((crew: CrewId, color: SuitColor, finish: SuitFinish, pack: PackStyle) =>
    engineRef.current?.createCharacterPreview(crew, color, finish, pack) ?? null, []);

  function playSound(kind: 'scan' | 'pickup' | 'craft' | 'warp' | 'ui' | 'error') {
    if (!soundRef.current) return;
    try {
      const audio = new Audio(assetUrl(`/audio/${kind}.ogg`));
      audio.volume = kind === 'warp' ? 0.34 : 0.28;
      void audio.play().catch(() => { /* The platform may not have unlocked audio yet. */ });
    } catch { /* Sound is optional; the game remains playable. */ }
  }

  useEffect(() => {
    soundRef.current = soundEnabled;
    try { localStorage.setItem('madar-sound', soundEnabled ? 'on' : 'off'); } catch { /* Private mode. */ }
  }, [soundEnabled]);

  useEffect(() => {
    if (!canvasRef.current) return;
    try {
      const engine = new GameEngine(canvasRef.current, save, {
        onTelemetry: setTelemetry,
        onSave: setSave,
        onSound: playSound,
        onProgress: (loaded, total) => setLoadProgress({ loaded, total }),
        onReady: () => setReady(true),
        onToast: (text, tone = 'normal') => {
          if (tone === 'warning') playSound('error');
          setToast({ id: Date.now(), text, tone });
          if (toastTimer.current) clearTimeout(toastTimer.current);
          toastTimer.current = setTimeout(() => setToast(null), 3700);
        },
        onShortcut: target => setPanel(previous => previous === target ? null : target),
      });
      engineRef.current = engine;
      engine.initialize().catch(exception => {
        console.error(exception);
        setError('تعذر تحميل عالم اللعبة. جرّب تحديث الصفحة أو متصفحًا يدعم WebGL.');
      });
    } catch (exception) {
      console.error(exception);
      setError('لا يدعم المتصفح الحالي العرض ثلاثي الأبعاد WebGL.');
    }
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
    // The engine must be created only once for the canvas lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(panel !== null);
    if (panel && engineRef.current) setSave(engineRef.current.getSnapshot());
  }, [panel]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setPanel(null); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, []);
  useEffect(() => { if (verticalHeld === null) engineRef.current?.setVerticalInput(0); }, [verticalHeld]);

  const location = resolvePlanet(save.planetId, save.seed) || { planet: HOME_SYSTEM.planets[0], system: HOME_SYSTEM };
  const { planet, system } = location;
  const sector = sectorForSystem(system.id) || { x: 0, z: 0 };
  const planetOrdinal = system.planets.findIndex(item => item.id === planet.id) + 1;
  const task = mission(save);
  const theme = BIOMES[planet.kind];
  const formatCoord = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(Math.round(n)).toString().padStart(3, '0')}`;

  const open = (name: Exclude<Panel, null>) => { playSound('ui'); setShowHint(false); setPanel(name); };
  const close = () => setPanel(null);
  const act = () => { setShowHint(false); engineRef.current?.interact(); };
  const scan = () => { setShowHint(false); engineRef.current?.scan(); };
  const board = () => { setShowHint(false); engineRef.current?.board(); };

  return <div className="app-shell" style={{ '--accent': theme.accent } as React.CSSProperties}>
    <canvas ref={canvasRef} className="game-canvas" aria-label="عالم مدار ثلاثي الأبعاد، اسحب لتدوير الكاميرا" />
    <div className="screen-vignette" aria-hidden="true" />
    <div className="screen-grain" aria-hidden="true" />

    <div className="hud">
      <header className="topbar">
        <div className="brand-group">
          <button className="brand-mark" onClick={() => open('help')} aria-label="دليل اللعبة"><span className="brand-orbit"><i /></span></button>
          <div className="brand-words"><strong>MADAR <span>مدار</span></strong><small>BEYOND THE HORIZON</small></div>
          <span className="brand-divider" />
          <div className="expedition-label"><span>رحلة الاستكشاف</span><small>الإصدار التجريبي <b>0.3</b></small></div>
        </div>
        <div className="top-location"><span className="live-dot" /> <span>القطاع {sector.x} / {sector.z} · {system.name}</span><i /> <span>{telemetry.time} توقيت محلي</span></div>
        <div className="top-actions">
          <button onClick={() => open('map')} className="top-action" title="خريطة المجرة (M)"><Map size={18} /><span>المجرة</span></button>
          <button onClick={() => open('inventory')} className="top-action" title="المخزون (I)"><Package size={18} /><span>المخزون</span></button>
          <button onClick={() => open('crew')} className="top-action" title="المستكشف (P)"><UserRound size={18} /><span>الشخصية</span></button>
          <button onClick={() => open('help')} className="top-action icon-only" title="دليل التحكم (H)"><Menu size={20} /></button>
        </div>
      </header>

      <div className="planet-panel">
        <div className="panel-kicker"><span className="tiny-cross">✦</span> موقع الهبوط <span className="kicker-line" /> <span>{String(planetOrdinal).padStart(2, '0')} / {String(system.planets.length).padStart(2, '0')}</span></div>
        <div className="planet-heading"><h1>{planet.name}</h1><span className="planet-index">{planet.kind === 'desert' ? 'VII' : 'EXO'}</span></div>
        <div className="planet-class"><span className="type-dot" /> {PLANET_LABELS[planet.kind]} <span className="class-divider">/</span> {planet.atmosphere}</div>
        {thermalDamageRate(planet.temperatureC) > 0 && <div className={`thermal-warning ${telemetry.sheltered || telemetry.mode !== 'foot' ? 'protected' : ''}`} role="status">
          <Activity size={12} /> {telemetry.mode !== 'foot' ? 'داخل المركبة: محمي من الحرارة' : telemetry.sheltered ? 'في المأوى: الحماية الحرارية مفعّلة' : 'خطر حراري: الصحة تتراجع خارج المأوى'}
        </div>}
        <div className="planet-data"><div><small>درجة الحرارة</small><strong>{planet.temperatureC > 0 ? '+' : ''}{planet.temperatureC}° <span>C</span></strong></div><div><small>الجاذبية</small><strong>{planet.gravityG} <span>G</span></strong></div><div><small>نصف القطر</small><strong>{toArabic(planet.radiusKm)} <span>كم</span></strong></div></div>
        <div className="planet-divider" />
        <div className="environment-note"><Radio size={15} /><span>الظاهرة المرصودة: <b>{PHENOMENA[system.phenomenon].label}</b></span></div>
      </div>

      <div className="mission-panel">
        <div className="mission-top"><span><Crosshair size={15} /> المهمة الحالية</span><b>0{task.step} / 05</b></div>
        <h3>{task.title}</h3><p>{task.detail}</p>
        <div className="mission-progress"><span style={{ width: `${task.step === 5 ? 100 : task.step === 1 ? Math.min(100, save.progress.gathered / 3 * 100) : 18}%` }} /></div>
        <div className="mission-bottom"><span>رحلة البداية</span><strong>{task.progress}</strong></div>
      </div>

      <div className="radar-panel">
        <div className="radar-title"><span><Compass size={15} /> الرادار المحلي</span><span>72 M</span></div>
        <div className="radar-face"><div className="radar-circle ring-1" /><div className="radar-circle ring-2" /><div className="radar-cross horizontal" /><div className="radar-cross vertical" /><span className="north-label">N</span>
          {telemetry.radar.map(point => <i key={point.id} className={`radar-blip ${point.kind === 'ship' ? 'ship-blip' : ''}`} style={{ left: `${50 + point.x / 72 * 43}%`, top: `${50 + point.z / 72 * 43}%`, backgroundColor: point.color }} title={point.id} />)}
          <span className="radar-you" style={{ transform: `translate(-50%, -50%) rotate(${telemetry.heading}deg)` }}><ArrowUp size={18} fill="currentColor" /></span>
        </div>
        <div className="radar-caption"><span><i /> أنت</span><span><i /> موارد</span><span><i /> مركبة</span></div>
      </div>

      <div className="coords-panel"><div><span>إحداثيات السطح</span><b>LOC / {formatCoord(telemetry.x)} · {formatCoord(telemetry.z)}</b></div><div><span>الارتفاع</span><b>{toArabic(telemetry.altitude, 1)} M</b></div></div>

      <div className={`focus-reticle ${telemetry.target?.canInteract ? 'focus-active' : ''}`} aria-hidden="true"><span /><i /></div>
      {telemetry.scanActive && <div className="scan-overlay"><ScanLine size={17} /> جارٍ تحليل البيئة المحيطة...</div>}
      {telemetry.target && <button className={`target-prompt ${telemetry.target.canInteract ? 'actionable' : ''}`} onClick={act}><span className="target-beacon" style={{ background: telemetry.target.color }} /><span>{telemetry.target.label}</span><small>{Math.round(telemetry.target.distance)} م</small>{telemetry.target.canInteract && <kbd>E</kbd>}</button>}

      <div className="action-rail">
        <button className="rail-action" onClick={scan} title="امسح المنطقة (Q)"><ScanLine size={20} /><span>مسح</span></button>
        <button className="rail-action" onClick={act} title="اجمع أو تفاعل (E)"><Crosshair size={20} /><span>تفاعل</span></button>
        <button className="rail-action" onClick={() => open('inventory')} title="صناعة"><Box size={20} /><span>صناعة</span></button>
        <span className="rail-divider" />
        <button className="rail-action" onClick={board} title="مركبة (F)"><Rocket size={20} /><span>{telemetry.mode === 'foot' ? 'مركبة' : 'خروج'}</span></button>
      </div>

      <div className="bottom-hud">
        <div className="vitals-card"><div className="vitals-head"><span><Activity size={15} /> حالة المستكشف</span><span className="vitals-id">SUIT · 07</span></div>
          <Vital icon={Heart} label="الصحة" value={telemetry.stats.health} color="#f1ac9c" />
          <Vital icon={Wind} label="الأكسجين" value={telemetry.stats.oxygen} color="#96dadd" />
          <Vital icon={Utensils} label="الغذاء" value={telemetry.stats.food} color="#e4c58b" />
          <Vital icon={Zap} label="الطاقة" value={telemetry.stats.energy} color="#bedca1" />
        </div>
        <div className="center-bottom"><div className="hotbar">
          <button className="hotbar-slot selected" onClick={scan} title="ماسح المنطقة (Q)"><span className="hotbar-number">Q</span><ScanLine size={24} /><small>الماسح</small></button>
          <button className="hotbar-slot" onClick={() => engineRef.current?.use('oxygen')} title="عبوة أكسجين (1)"><span className="hotbar-number">1</span><Droplets size={23} /><small>أكسجين</small><b>{save.inventory.oxygen}</b></button>
          <button className="hotbar-slot" onClick={() => engineRef.current?.use('battery')} title="بطارية (2)"><span className="hotbar-number">2</span><BatteryCharging size={23} /><small>بطارية</small><b>{save.inventory.battery}</b></button>
          <button className="hotbar-slot" onClick={() => engineRef.current?.use('medkit')} title="إسعاف (3)"><span className="hotbar-number">3</span><Heart size={23} /><small>إسعاف</small><b>{save.inventory.medkit}</b></button>
          <button className="hotbar-slot" onClick={() => engineRef.current?.use('ration')} title="حصة غذائية (4)"><span className="hotbar-number">4</span><Utensils size={23} /><small>غذاء</small><b>{save.inventory.ration}</b></button>
        </div><span className="hotbar-tip"><span className="tip-line" /> أدوات البقاء السريعة <span className="tip-line" /></span></div>
        <div className="status-card"><div className="status-top"><span><Shield size={15} /> {telemetry.mode === 'ship' ? 'نظام الطيران' : telemetry.mode === 'rover' ? 'عربة الاستكشاف' : 'نظام الاستكشاف'}</span><span className="status-light" /></div><div className="status-stat"><span>{telemetry.mode === 'ship' ? <Fuel size={21} /> : <Compass size={21} />}</span><div><small>{telemetry.mode === 'ship' ? 'وقود المركبة' : 'الوجهة الحالية'}</small><b>{telemetry.mode === 'ship' ? `${Math.round(telemetry.fuel)}%` : planet.name}</b></div><strong>{telemetry.mode === 'foot' ? '●' : `${Math.round(telemetry.speed * 3.6)} km/h`}</strong></div><div className="status-footer">{telemetry.mode === 'ship' ? 'R صعود · V نزول · F مغادرة' : 'W A S D حركة · اسحب لتوجيه الكاميرا'}</div></div>
      </div>

      {showHint && ready && <div className="welcome-hint"><button onClick={() => setShowHint(false)} aria-label="إخفاء التعليمات"><X size={14} /></button><span className="hint-icon"><Gamepad2 size={20} /></span><div><b>رحلتك تبدأ الآن</b><small>تحرك باستخدام WASD، اسحب لتدوير الكاميرا، واجمع الموارد بالضغط على E. <a onClick={() => open('help')}>دليل اللعب ←</a></small></div></div>}

      <div className="mobile-controls"><div className="mobile-joystick-wrap"><Joystick onChange={(x, y) => engineRef.current?.setMobileInput(x, y)} /><span>حركة</span></div><div className="mobile-buttons">
        <div className="mobile-buttons-row"><button className="mobile-scan" onClick={scan} aria-label="مسح"><ScanLine size={22} /></button><button className="mobile-interact" onClick={act} aria-label="تفاعل"><Crosshair size={23} /><span>تفاعل</span></button></div>
        <div className="mobile-buttons-row"><button onClick={() => engineRef.current?.jump()} aria-label="قفز"><ArrowUp size={21} /></button><button onClick={board} aria-label="ركوب أو مغادرة المركبة"><Rocket size={20} /></button>{telemetry.mode === 'ship' && <><button onPointerDown={() => { setVerticalHeld('up'); engineRef.current?.setVerticalInput(1); }} onPointerUp={() => setVerticalHeld(null)} onPointerCancel={() => setVerticalHeld(null)} aria-label="صعود"><ArrowUp size={20} /></button><button onPointerDown={() => { setVerticalHeld('down'); engineRef.current?.setVerticalInput(-1); }} onPointerUp={() => setVerticalHeld(null)} onPointerCancel={() => setVerticalHeld(null)} aria-label="نزول"><ArrowLeft size={20} /></button></>}</div>
      </div></div>
    </div>

    {toast && <div className={`toast ${toast.tone}`} key={toast.id}><span>{toast.tone === 'success' ? <Sparkles size={17} /> : toast.tone === 'warning' ? <Info size={17} /> : <Radio size={17} />}</span>{toast.text}</div>}
    {!ready && !error && <div className="loading-screen"><div className="loading-brand"><span className="loading-symbol">✦</span><span>MADAR <b>مدار</b></span></div><div className="loading-message"><span className="eyebrow">EXPEDITION 01 / PREPARING WORLD</span><h2>كل رحلة تبدأ بخطوة.</h2><p>نجهّز المركبة والعالم من حولك...</p><div className="loading-bar"><span style={{ width: `${loadProgress.loaded / Math.max(1, loadProgress.total) * 100}%` }} /></div><small>{Math.round(loadProgress.loaded / Math.max(1, loadProgress.total) * 100)}% · تحميل النماذج ثلاثية الأبعاد</small></div><div className="loading-bottom">مجرة إجرائية · استكشاف · بقاء</div></div>}
    {error && <div className="error-screen"><Radio size={35} /><h2>فقدنا الاتصال بالعالم</h2><p>{error}</p><button onClick={() => window.location.reload()}>إعادة المحاولة</button></div>}

    {panel === 'map' && <GalaxyMap save={save} onClose={close} onTravel={planetId => engineRef.current?.travel(planetId) || false} />}
    {panel === 'inventory' && <InventoryPanel save={save} onClose={close} onCraft={id => engineRef.current?.makeById(id)} onUse={item => engineRef.current?.use(item)} />}
    {panel === 'crew' && <CrewPanel save={save} onClose={close} onCrew={crew => engineRef.current?.setCrew(crew)} onColor={color => engineRef.current?.setSuitColor(color)} onFinish={finish => engineRef.current?.setSuitFinish(finish)} onPack={pack => engineRef.current?.setPackStyle(pack)} createPreview={createPreview} />}
    {panel === 'help' && <HelpPanel onClose={close} onReset={() => engineRef.current?.reset()} soundEnabled={soundEnabled} onSoundToggle={() => setSoundEnabled(value => !value)} />}
  </div>;
}
