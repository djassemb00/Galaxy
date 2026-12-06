import { ArrowUpLeft, Compass, LockKeyhole, MapPin, Orbit, Radio, Rocket, Sparkles, Thermometer, X } from 'lucide-react';
import { AU_KM, GALAXY_RADIUS_LY, HOME_SYSTEM, PHENOMENA, PLANET_LABELS, STAR_COLORS, STAR_LABELS, distanceLy, orbitPeriodYears, type Planet, type StarSystem } from '../game/galaxy';
import { thermalDamageRate, type GameSave } from '../game/state';
import { useState } from 'react';

type Props = {
  systems: StarSystem[];
  save: GameSave;
  onClose: () => void;
  onTravel: (planetId: string) => boolean;
};

const round = (n: number) => new Intl.NumberFormat('ar-DZ', { maximumFractionDigits: 1 }).format(n);

export function GalaxyMap({ systems, save, onClose, onTravel }: Props) {
  const current = systems.find(system => system.planets.some(planet => planet.id === save.planetId)) || HOME_SYSTEM;
  const [selectedId, selectSystem] = useState(current.id);
  const [planetId, selectPlanet] = useState(save.planetId);
  const selected = systems.find(system => system.id === selectedId) || current;
  const planet = selected.planets.find(item => item.id === planetId) || selected.planets[0];
  const cost = selected.id === current.id ? 8 : 22;
  const canTravel = planet.landable && planet.id !== save.planetId && save.shipFuel >= cost;
  const displaySystems = systems.slice(0, 21);

  function chooseSystem(system: StarSystem) {
    selectSystem(system.id);
    selectPlanet(system.planets[0].id);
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
            <p>اختر نظامًا نجميًا، ثم كوكبًا لاستكمال رحلتك.</p>
          </div>
          <div className="header-actions">
            <span className="atlas-scale">قطر المجرة التقريبي <b>{round(GALAXY_RADIUS_LY * 2)} سنة ضوئية</b></span>
            <button className="icon-button close-button" onClick={onClose} aria-label="إغلاق"><X size={19} /></button>
          </div>
        </div>
        <div className="atlas-content">
          <div className="star-map" aria-label="خريطة الأنظمة النجمية القريبة">
            <div className="map-grid" />
            <div className="map-nebula nebula-one" />
            <div className="map-nebula nebula-two" />
            <div className="map-orbit orbit-one" />
            <div className="map-orbit orbit-two" />
            <div className="map-crosshair"><span>+</span></div>
            <div className="map-corner top-right">القطاع المحلي<br /><b>± ١٠٠ سنة ضوئية</b></div>
            <div className="map-corner bottom-left">SCALE / 1 : 100 LY<br />تصوّر ثنائي الأبعاد للجوار النجمي</div>
            {displaySystems.map((system, index) => {
              const x = 50 + system.xLy / 2.15;
              const y = 50 + system.zLy / 2.15;
              const active = system.id === selected.id;
              return (
                <button
                  type="button" key={system.id}
                  className={`star-point ${active ? 'selected' : ''} ${system.id === current.id ? 'current' : ''}`}
                  style={{ left: `${Math.max(7, Math.min(93, x))}%`, top: `${Math.max(9, Math.min(91, y))}%`, '--star-color': STAR_COLORS[system.class] } as React.CSSProperties}
                  onClick={() => chooseSystem(system)}
                  aria-label={`${system.name}، ${round(distanceLy(current, system))} سنة ضوئية`}
                >
                  <span className="star-halo" /><span className="star-core" />
                  {(active || system.id === HOME_SYSTEM.id || (index < 9 && Math.hypot(system.xLy, system.zLy) > 18)) && <span className="star-label">{system.name}</span>}
                </button>
              );
            })}
            <div className="map-legend"><span className="legend-dot" /> نظامك الحالي <span className="legend-separator" /> انقر على نجم لاستكشافه</div>
          </div>
          <aside className="system-detail">
            <div className="system-topline"><span><Radio size={14} /> نظام مرصود</span><span className="signal-indicator" /> </div>
            <div className="system-title-row">
              <div><h3>{selected.name}</h3><p>{STAR_LABELS[selected.class]} · فئة {selected.class}</p></div>
              <div className="system-star" style={{ '--star-color': STAR_COLORS[selected.class] } as React.CSSProperties} />
            </div>
            <div className="system-stats">
              <div><small>البعد عن موقعك</small><strong>{round(distanceLy(current, selected))} <span>س.ض</span></strong></div>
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
              {planet.id === save.planetId ? <><MapPin size={18} /> أنت على هذا الكوكب</> : !planet.landable ? <><LockKeyhole size={17} /> لا يوجد سطح صالح للهبوط</> : save.shipFuel < cost ? <><LockKeyhole size={17} /> تحتاج {cost} وحدة وقود</> : <><Rocket size={18} /> الانتقال إلى {planet.name}<ArrowUpLeft size={17} /></>}
            </button>
            <div className="travel-footnote"><Compass size={13} /> تكلفة الانتقال {cost} وقود · الوحدة الفلكية = {Math.round(AU_KM).toLocaleString('en-US')} كم</div>
          </aside>
        </div>
      </div>
    </div>
  );
}
