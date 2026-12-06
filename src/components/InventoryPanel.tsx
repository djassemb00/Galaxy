import { BatteryCharging, Box, Droplets, FlaskConical, Fuel, Hammer, HeartPulse, Package, Sparkles, Utensils, X } from 'lucide-react';
import { ITEM_LABELS, RECIPES, canCraft, type GameSave, type ItemId } from '../game/state';

const ITEMS: ItemId[] = ['iron', 'crystal', 'ice', 'fiber', 'oxygen', 'battery', 'medkit', 'ration', 'fuel'];
const itemSymbol: Record<ItemId, string> = { iron: 'Fe', crystal: '◇', ice: 'H₂O', fiber: '✳', oxygen: 'O₂', battery: '⚡', medkit: '+', ration: '◈', fuel: 'F' };
const iconFor = {
  oxygen: Droplets, battery: BatteryCharging, health: HeartPulse,
  fuel: Fuel, ration: Utensils, habitat: Box, generator: Sparkles,
};

type Props = { save: GameSave; onClose: () => void; onCraft: (id: string) => void; onUse: (id: 'oxygen' | 'battery' | 'medkit' | 'fuel' | 'ration') => void };

export function InventoryPanel({ save, onClose, onCraft, onUse }: Props) {
  return (
    <div className="modal-backdrop drawer-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="drawer-panel inventory-drawer" role="dialog" aria-modal="true" aria-label="المخزون والصناعة">
        <div className="panel-header drawer-header">
          <div className="panel-heading"><span className="eyebrow"><Package size={14} /> حقيبة المستكشف / 02</span><h2>المخزون والصناعة</h2><p>حوّل ما تجده إلى أدوات تساعدك على البقاء.</p></div>
          <button className="icon-button close-button" onClick={onClose} aria-label="إغلاق"><X size={19} /></button>
        </div>
        <div className="drawer-scroll">
          <div className="section-heading"><span>الموارد والأدوات</span><small>{ITEMS.reduce((sum, id) => sum + save.inventory[id], 0)} عنصر</small></div>
          <div className="inventory-grid">
            {ITEMS.map(id => (
              <button type="button" className={`inventory-slot ${save.inventory[id] ? 'filled' : ''}`} key={id} title={ITEM_LABELS[id]}
                onClick={() => { if (id === 'oxygen' || id === 'battery' || id === 'medkit' || id === 'fuel' || id === 'ration') onUse(id); }}>
                <span className={`item-glyph ${id}`}>{itemSymbol[id]}</span>
                <span className="item-quantity">{save.inventory[id]}</span>
                <span className="item-name">{ITEM_LABELS[id]}</span>
              </button>
            ))}
          </div>
          <div className="inventory-tip"><FlaskConical size={15} /> اجمع الصخور والبلورات والنباتات بالتفاعل معها، ثم اصنع ما تحتاجه.</div>
          <div className="section-heading recipes-heading"><span><Hammer size={17} /> مخططات الصناعة</span><small>{RECIPES.length} وصفات</small></div>
          <div className="recipe-list">
            {RECIPES.map(recipe => {
              const Icon = iconFor[recipe.icon];
              const available = canCraft(save.inventory, recipe);
              return (
                <div className="recipe-card" key={recipe.id}>
                  <div className="recipe-icon"><Icon size={22} strokeWidth={1.7} /></div>
                  <div className="recipe-content"><div className="recipe-title"><b>{recipe.label}</b><span>{recipe.output}</span></div><p>{recipe.description}</p>
                    <div className="recipe-costs">{Object.entries(recipe.cost).map(([item, count]) => <span className={save.inventory[item as ItemId] >= count ? '' : 'missing'} key={item}>{itemSymbol[item as ItemId]} {count} <i> / {save.inventory[item as ItemId]}</i></span>)}</div>
                  </div>
                  <button type="button" className="recipe-make" disabled={!available} onClick={() => onCraft(recipe.id)} aria-label={`صناعة ${recipe.label}`}><Hammer size={16} /></button>
                </div>
              );
            })}
          </div>
        </div>
        <div className="drawer-footer"><span className="footer-dot" /> يتم حفظ التقدم تلقائيًا على هذا الجهاز</div>
      </div>
    </div>
  );
}
