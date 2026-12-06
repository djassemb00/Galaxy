import { Backpack, Check, Layers, Paintbrush, ScanLine, Shield, UserRound, X } from 'lucide-react';
import type { ModelInstance } from '../game/assets';
import { PACK_STYLES, SUIT_COLORS, SUIT_FINISHES, type CrewId, type GameSave, type PackStyle, type SuitColor, type SuitFinish } from '../game/state';
import { CharacterPreview } from './CharacterPreview';

type Props = {
  save: GameSave;
  onClose: () => void;
  onCrew: (crew: CrewId) => void;
  onColor: (color: SuitColor) => void;
  onFinish: (finish: SuitFinish) => void;
  onPack: (pack: PackStyle) => void;
  createPreview: (crew: CrewId, color: SuitColor, finish: SuitFinish, pack: PackStyle) => ModelInstance | null;
};

export function CrewPanel({ save, onClose, onCrew, onColor, onFinish, onPack, createPreview }: Props) {
  return (
    <div className="modal-backdrop drawer-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="drawer-panel crew-drawer" role="dialog" aria-modal="true" aria-label="تخصيص الشخصية">
        <div className="panel-header drawer-header"><div className="panel-heading"><span className="eyebrow"><UserRound size={14} /> ملف المستكشف / 03</span><h2>تخصيص المستكشف</h2><p>بدّل البدلة والتجهيزات وشاهدها مباشرة على الشخصية.</p></div><button className="icon-button close-button" onClick={onClose} aria-label="إغلاق"><X size={19} /></button></div>
        <div className="crew-preview-wrap">
          <div className="crew-hero" style={{ '--suit-accent': SUIT_COLORS[save.suitColor].hex } as React.CSSProperties}>
            <div className="crew-orbit orbit-a" /><div className="crew-orbit orbit-b" />
            <CharacterPreview crew={save.crew} color={save.suitColor} finish={save.suitFinish} pack={save.packStyle} createModel={createPreview} />
            <span className="crew-hero-label">{save.crew === 'explorer-m' ? 'EXPLORER / M' : 'EXPLORER / F'}</span>
            <span className="crew-hero-status"><i /> معاينة حية</span>
          </div>
        </div>
        <div className="drawer-scroll crew-scroll">
          <div className="section-heading"><span><Shield size={17} /> نموذج الشخصية</span><small>حركات أصلية ثلاثية الأبعاد</small></div>
          <div className="crew-options">
            {([['explorer-m', 'المستكشف', 'بدلة فضائية مدرعة'], ['explorer-f', 'المستكشفة', 'بدلة استكشاف خفيفة']] as const).map(([id, name, description]) => (
              <button type="button" className={`crew-option ${save.crew === id ? 'active' : ''}`} aria-pressed={save.crew === id} onClick={() => onCrew(id)} key={id}>
                <span className="crew-figure"><UserRound size={27} strokeWidth={1.2} /></span><span><b>{name}</b><small>{description}</small></span>{save.crew === id && <Check size={17} />}
              </button>
            ))}
          </div>
          <div className="section-heading color-heading"><span><Layers size={17} /> لون جسم البدلة</span><small>٣ أنماط</small></div>
          <div className="finish-options">
            {(Object.keys(SUIT_FINISHES) as SuitFinish[]).map(id => {
              const finish = SUIT_FINISHES[id];
              return <button type="button" key={id} className={`finish-option ${save.suitFinish === id ? 'active' : ''}`} aria-pressed={save.suitFinish === id} onClick={() => onFinish(id)}>
                <span className="finish-swatch" style={{ background: `linear-gradient(135deg, ${finish.primary} 0 55%, ${finish.dark} 56% 81%, ${finish.trim} 82%)` }}>{save.suitFinish === id && <Check size={14} />}</span>
                <b>{finish.label}</b>
              </button>;
            })}
          </div>
          <div className="section-heading color-heading"><span><Backpack size={17} /> تجهيزات الظهر</span><small>مظهر فقط</small></div>
          <div className="pack-options">
            {(Object.keys(PACK_STYLES) as PackStyle[]).map(id => (
              <button type="button" key={id} className={`pack-option ${save.packStyle === id ? 'active' : ''}`} aria-pressed={save.packStyle === id} onClick={() => onPack(id)}>
                <span className={`pack-figure ${id}`}>{id === 'survey' ? <ScanLine size={21} /> : <Backpack size={21} />}</span>
                <b>{PACK_STYLES[id].label}</b><small>{PACK_STYLES[id].description}</small>
                {save.packStyle === id && <Check size={13} className="pack-check" />}
              </button>
            ))}
          </div>
          <div className="section-heading color-heading"><span><Paintbrush size={17} /> لون تفاصيل البدلة</span><small>٦ ألوان</small></div>
          <div className="suit-options">
            {(Object.keys(SUIT_COLORS) as SuitColor[]).map(id => (
              <button className={`suit-option ${save.suitColor === id ? 'active' : ''}`} aria-pressed={save.suitColor === id} type="button" onClick={() => onColor(id)} key={id}>
                <span className="suit-swatch" style={{ backgroundColor: SUIT_COLORS[id].hex }}>{save.suitColor === id && <Check size={15} />}</span>
                <b>{SUIT_COLORS[id].label}</b>
              </button>
            ))}
          </div>
          <div className="crew-note"><Shield size={16} /> الحقيبة والتجهيزات شكلية ولا تزيد السعة أو الأكسجين. تبقى البشرة والشعر كما في النموذج الأصلي، وتُحفظ جميع الخيارات تلقائيًا.</div>
        </div>
        <div className="drawer-footer"><span className="footer-dot" /> يُحفظ المظهر والتجهيزات تلقائيًا داخل عالم اللعبة</div>
      </div>
    </div>
  );
}
