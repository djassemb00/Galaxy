import { Check, Paintbrush, Shield, UserRound, X } from 'lucide-react';
import { SUIT_COLORS, type CrewId, type GameSave, type SuitColor } from '../game/state';

type Props = { save: GameSave; onClose: () => void; onCrew: (crew: CrewId) => void; onColor: (color: SuitColor) => void };

export function CrewPanel({ save, onClose, onCrew, onColor }: Props) {
  return (
    <div className="modal-backdrop drawer-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="drawer-panel crew-drawer" role="dialog" aria-modal="true" aria-label="تخصيص الشخصية">
        <div className="panel-header drawer-header"><div className="panel-heading"><span className="eyebrow"><UserRound size={14} /> ملف المستكشف / 03</span><h2>تخصيص المستكشف</h2><p>اختر هيئة المستكشف ولون تفاصيل البدلة.</p></div><button className="icon-button close-button" onClick={onClose} aria-label="إغلاق"><X size={19} /></button></div>
        <div className="drawer-scroll">
          <div className="crew-hero"><div className="crew-orbit orbit-a" /><div className="crew-orbit orbit-b" /><UserRound size={92} strokeWidth={0.8} /><span className="crew-hero-label">EXPLORER / 07</span></div>
          <div className="section-heading"><span><Shield size={17} /> نموذج الشخصية</span><small>نماذج متحركة</small></div>
          <div className="crew-options">
            {([['explorer-m', 'المستكشف', 'بدلة فضائية مدرعة'], ['explorer-f', 'المستكشفة', 'بدلة استكشاف خفيفة']] as const).map(([id, name, description]) => (
              <button type="button" className={`crew-option ${save.crew === id ? 'active' : ''}`} onClick={() => onCrew(id)} key={id}>
                <span className="crew-figure"><UserRound size={27} strokeWidth={1.2} /></span><span><b>{name}</b><small>{description}</small></span>{save.crew === id && <Check size={17} />}
              </button>
            ))}
          </div>
          <div className="section-heading color-heading"><span><Paintbrush size={17} /> لون تفاصيل البدلة</span></div>
          <div className="suit-options">
            {(Object.keys(SUIT_COLORS) as SuitColor[]).map(id => (
              <button className={`suit-option ${save.suitColor === id ? 'active' : ''}`} type="button" onClick={() => onColor(id)} key={id}>
                <span className="suit-swatch" style={{ backgroundColor: SUIT_COLORS[id].hex }}>{save.suitColor === id && <Check size={15} />}</span>
                <b>{SUIT_COLORS[id].label}</b>
              </button>
            ))}
          </div>
          <div className="crew-note"><Shield size={16} /> تغيير الهيئة لا يؤثر في تقدمك أو مواردك. كل شخصية تحتوي على حركات المشي والجري والقفز والتفاعل.</div>
        </div>
        <div className="drawer-footer"><span className="footer-dot" /> التغييرات تظهر على الشخصية فورًا</div>
      </div>
    </div>
  );
}
