import { useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpLeft, Compass, Crosshair, LockKeyhole, MapPin, Orbit, Radio, Rocket, Sparkles, Thermometer, X } from 'lucide-react';
import { AU_KM, GALAXY_RADIUS_LY, HOME_SYSTEM, PHENOMENA, PLANET_LABELS, SECTOR_SIZE_LY, STAR_COLORS, STAR_LABELS, WARP_RANGE_LY, chartSystems, distanceLy, generateSector, orbitPeriodYears, resolvePlanet, sectorForSystem, warpFuelCost, type Planet, type StarSystem } from '../game/galaxy';
import { thermalDamageRate, type GameSave } from '../game/state';

type Props = {
  save: GameSave;
  onClose: () => void;
  onTravel: (planetId: string) => boolean;
};

const round = (n: number) => new Intl.NumberFormat('ar-DZ', { maximumFractionDigits: 1 }).format(n);
const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`;

export function GalaxyMap({ save, onClose, onTravel }: Props) {
  const current = resolvePlanet(save.planetId, save.seed)?.system || HOME_SYSTEM;
  const currentSector = sectorForSystem(current.id) || { x: 0, z: 0 };
  const [sector, setSector] = useState(currentSector);
  const [selectedId, selectSystem] = useState(current.id);
  const [planetId, selectPlanet] = useState(save.planetId);
  const chart = useMemo(() => chartSystems(save.seed, sector.x, sector.z), [save.seed, sector.x, sector.z]);
  const selected = chart.find(system => system.id === selectedId) || chart[0] || current;
  const selectedSector = sectorForSystem(selected.id) || currentSector;
  const planet = selected.planets.find(item => item.id === planetId) || selected.planets[0];
  const distance = distanceLy(current, selected);
  const cost = warpFuelCost(current, selected);
  const canTravel = planet.landable && planet.id !== save.planetId && cost !== null && save.shipFuel >= cost;
  const displaySystems = chart.slice(0, 30);
  // Keep the current location visible when the chart is panned to a neighbouring sector.
  if (chart.some(system => system.id === current.id) && !displaySystems.some(system => system.id === current.id)) {
    displaySystems[displaySystems.length - 1] = current;
  }

  function chooseSystem(system: StarSystem) {
    selectSystem(system.id);
    selectPlanet(system.planets[0].id);
  }

  function available(dx: number, dz: number): boolean {
    return generateSector(save.seed, sector.x + dx, sector.z + dz).length > 0;
  }

  function moveSector(dx: number, dz: number) {
    const x = sector.x + dx, z = sector.z + dz;
    const next = generateSector(save.seed, x, z);
    if (!next.length) return; // The chart stops at the edge of the galactic disc.
    setSector({ x, z });
    chooseSystem(next[0]);
  }

  function locateSelf() {
    setSector(currentSector);
    selectSystem(current.id);
    selectPlanet(save.planetId);
  }

  function travel() {
    if (canTravel && onTravel(planet.id)) onClose();
  }

  return (
    <div className="modal-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="atlas-panel" role="dialog" aria-modal="true" aria-label="خريطة المجرة">
        <div className="panel-header atlas-header">
          <div className="panel-heading">
            <span className="eyebrow"><Orbit size={14} /> أطلس الاستكشاف / 01</span>
            <h2>خريطة المجرة</h2>
            <p>تصفّح القطاعات، ثم اختر عالمًا ضمن مدى قفز مركبتك.</p>
          </div>
          <div className="header-actions">
            <span className="atlas-scale">قطر المجرة التقريبي <b>{round(GALAXY_RADIUS_LY * 2)} سنة ضوئية</b></span>
            <button className="icon-button close-button" onClick={onClose} aria-label="إغلاق"><X size={19} /></button>
          </div>
        </div>
        <div className="atlas-content">
          <div className="star-map" aria-label="خريطة القطاعات النجمية">
            <div className="map-grid" />
            <div className="map-nebula nebula-one" />
            <div className="map-nebula nebula-two" />
            <div className="map-orbit orbit-one" />
            <div className="map-orbit orbit-two" />
            <div className="map-crosshair"><span>+</span></div>
            <div className="map-corner top-right">القطاع المرصود<br /><b>X {signed(sector.x)} · Z {signed(sector.z)}</b></div>
            <div className="map-corner bottom-left">خريطة جوار ٣ × ٣ قطاعات<br />القطاع الواحد: {SECTOR_SIZE_LY} سنة ضوئية</div>
            <div className="sector-navigation" aria-label="تصفّح قطاعات المجرة">
              <button type="button" aria-label="القطاع غربًا" title="القطاع غربًا" disabled={!available(-1, 0)} onClick={() => moveSector(-1, 0)}><ArrowLeft size={16} /></button>
              <button type="button" aria-label="القطاع شمالًا" title="القطاع شمالًا" disabled={!available(0, -1)} onClick={() => moveSector(0, -1)}><ArrowUp size={16} /></button>
              <span className="sector-readout" aria-live="polite">X {signed(sector.x)} / Z {signed(sector.z)}</span>
              <button type="button" aria-label="القطاع جنوبًا" title="القطاع جنوبًا" disabled={!available(0, 1)} onClick={() => moveSector(0, 1)}><ArrowDown size={16} /></button>
              <button type="button" aria-label="القطاع شرقًا" title="القطاع شرقًا" disabled={!available(1, 0)} onClick={() => moveSector(1, 0)}><ArrowRight size={16} /></button>
              <button type="button" className="sector-home" aria-label="العودة إلى قطاعي" title="العودة إلى موقعك" onClick={locateSelf}><Crosshair size={15} /><span>موقعي</span></button>
            </div>
            {displaySystems.map((system, index) => {
              const x = 50 + (system.xLy - sector.x * SECTOR_SIZE_LY) / 2.35;
              const y = 50 + (system.zLy - sector.z * SECTOR_SIZE_LY) / 2.35;
              const active = system.id === selected.id;
              const beyondRange = warpFuelCost(current, system) === null;
              return (
                <button
                  type="button" key={system.id}
                  className={`star-point ${active ? 'selected' : ''} ${system.id === current.id ? 'current' : ''} ${beyondRange ? 'beyond-range' : ''}`}
                  style={{ left: `${Math.max(7, Math.min(93, x))}%`, top: `${Math.max(9, Math.min(91, y))}%`, '--star-color': STAR_COLORS[system.class] } as React.CSSProperties}
                  onClick={() => chooseSystem(system)}
                  aria-label={`${system.name}، ${round(distanceLy(current, system))} سنة ضوئية${beyondRange ? '، خارج مدى القفز' : ''}`}
                >
                  <span className="star-halo" /><span className="star-core" />
                  {(active || system.id === current.id || (index < 8 && Math.hypot(system.xLy - sector.x * SECTOR_SIZE_LY, system.zLy - sector.z * SECTOR_SIZE_LY) > 18)) && <span className="star-label">{system.name}</span>}
                </button>
              );
            })}
            <div className="map-legend"><span className="legend-dot" /> موقعك <span className="legend-separator" /> النجوم الباهتة خارج مدى القفز</div>
          </div>
          <aside className="system-detail">
            <div className="system-topline"><span><Radio size={14} /> نظام مرصود · القطاع {signed(selectedSector.x)} / {signed(selectedSector.z)}</span><span className="signal-indicator" /> </div>
            <div className="system-title-row">
              <div><h3>{selected.name}</h3><p>{STAR_LABELS[selected.class]} · فئة {selected.class}</p></div>
              <div className="system-star" style={{ '--star-color': STAR_COLORS[selected.class] } as React.CSSProperties} />
            </div>
            <div className="system-stats">
              <div><small>البعد عن موقعك</small><strong>{round(distance)} <span>س.ض</span></strong></div>
              <div><small>حرارة النجم</small><strong>{round(selected.temperatureK)} <span>K</span></strong></div>
              <div><small>عدد الكواكب</small><strong>{selected.planets.length.toString().padStart(2, '0')}</strong></div>
            </div>
            <div className="phenomenon-strip"><Sparkles size={17} /><div><b>{PHENOMENA[selected.phenomenon].label}</b><span>{PHENOMENA[selected.phenomenon].description}</span></div></div>
            <div className="planet-list-heading"><span>كواكب النظام</span><span>{selected.planets.length} عوالم</span></div>
            <div className="planet-list">
              {selected.planets.map((world: Planet) => (
                <button className={`planet-row ${planet.id === world.id ? 'selected' : ''}`} type="button" key={world.id} onClick={() => selectPlanet(world.id)}>
                  <span className={`planet-thumbnail ${world.kind}`} />
                  <span className="planet-row-name"><b>{world.name}</b><small>{PLANET_LABELS[world.kind]} · {round(world.radiusKm)} كم</small></span>
                  {world.id === save.planetId ? <span className="current-planet-tag">موقعك</span> : !world.landable ? <LockKeyhole size={15} className="dim-icon" /> : <ArrowUpLeft size={16} className="dim-icon" />}
                </button>
              ))}
            </div>
            <div className="planet-readout">
              <span><Orbit size={13} /> مدار {round(planet.orbitAU)} AU</span>
              <span>السنة {round(orbitPeriodYears(planet.orbitAU, selected.massSolar))} سنة أرضية</span>
              <span>الحرارة ~{round(planet.temperatureC)}°</span>
              {planet.landable && thermalDamageRate(planet.temperatureC) > 0 && <span className="planet-hazard"><Thermometer size={13} /> خطر حراري عند الهبوط</span>}
            </div>
            <button type="button" className="primary-button travel-button" onClick={travel} disabled={!canTravel}>
              {planet.id === save.planetId ? <><MapPin size={18} /> أنت على هذا الكوكب</> : !planet.landable ? <><LockKeyhole size={17} /> لا يوجد سطح صالح للهبوط</> : cost === null ? <><LockKeyhole size={17} /> خارج مدى القفز — اختر نظامًا أقرب</> : save.shipFuel < cost ? <><LockKeyhole size={17} /> تحتاج {cost} وحدة وقود</> : <><Rocket size={18} /> الانتقال إلى {planet.name}<ArrowUpLeft size={17} /></>}
            </button>
            <div className="travel-footnote"><Compass size={13} /> مدى القفز {WARP_RANGE_LY} س.ض · {cost === null ? 'اختر محطة وسيطة' : `تكلفة الانتقال ${cost} وقود`} · رصيدك {round(save.shipFuel)} وقود<span className="au-note">· 1 AU = {Math.round(AU_KM).toLocaleString('en-US')} كم</span></div>
          </aside>
        </div>
      </div>
    </div>
  );
}
