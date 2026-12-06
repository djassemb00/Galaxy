import { Compass, Gamepad2, Info, MousePointer2, RotateCcw, ScanLine, ShieldCheck, Thermometer, Volume2, VolumeX, X } from 'lucide-react';

type Props = { onClose: () => void; onReset: () => void; soundEnabled: boolean; onSoundToggle: () => void };

export function HelpPanel({ onClose, onReset, soundEnabled, onSoundToggle }: Props) {
  return (
    <div className="modal-backdrop drawer-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="drawer-panel help-drawer" role="dialog" aria-modal="true" aria-label="دليل اللعب">
        <div className="panel-header drawer-header"><div className="panel-heading"><span className="eyebrow"><Info size={14} /> دليل المهمة / 04</span><h2>كيف تلعب؟</h2><p>خطواتك الأولى في مجرة مدار.</p></div><button className="icon-button close-button" onClick={onClose} aria-label="إغلاق"><X size={19} /></button></div>
        <div className="drawer-scroll help-content">
          <div className="help-highlight"><Compass size={22} /><div><b>هدفك الأول</b><p>تجول حول موقع الهبوط، اجمع ٣ موارد، امسح المنطقة، اصنع أداة، ثم انتقل إلى كوكب جديد.</p></div></div>
          <div className="section-heading"><span><Gamepad2 size={17} /> لوحة المفاتيح والفأرة</span></div>
          <div className="control-list">
            <div><span>الحركة</span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div>
            <div><span>توجيه الكاميرا</span><span className="control-icon"><MousePointer2 size={16} /> سحب بالفأرة</span></div>
            <div><span>الجري / القفز</span><kbd>Shift</kbd><kbd>Space</kbd></div>
            <div><span>جمع / تفاعل</span><kbd>E</kbd></div>
            <div><span>مسح المنطقة</span><kbd>Q</kbd></div>
            <div><span>ركوب / مغادرة مركبة</span><kbd>F</kbd></div>
            <div><span>صعود / نزول المركبة</span><kbd>R</kbd><kbd>V</kbd></div>
            <div><span>أكسجين / بطارية / إسعاف / طعام</span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd></div>
            <div><span>الخريطة / المخزون / الشخصية</span><kbd>M</kbd><kbd>I</kbd><kbd>P</kbd></div>
          </div>
          <div className="help-highlight muted"><ScanLine size={21} /><div><b>على الهاتف</b><p>استخدم عصا الحركة يسار الشاشة، واسحب يمين الشاشة لتدوير الكاميرا. أزرار المسح والتفاعل والقفز ظاهرة على الشاشة.</p></div></div>
          <div className="help-highlight muted"><Thermometer size={21} /><div><b>احتمِ من المناخ القاسي</b><p>في العوالم شديدة الحرارة أو البرودة، تفقد الصحة خارج المأوى. ابقَ قرب قباب القاعدة أو مآوي المستوطنات أو ابنِ مأوى جديدًا؛ وتحميك المركبات أثناء قيادتها.</p></div></div>
          <div className="help-highlight muted"><ShieldCheck size={21} /><div><b>تخصيص الشخصية</b><p>افتح لوحة الشخصية من الشريط العلوي أو بالمفتاح P. اسحب المعاينة لتدوير النموذج، واختر لون جسم البدلة وتفاصيلها. تظهر التغييرات في العالم وتُحفظ تلقائيًا.</p></div></div>
          <div className="section-heading"><span><ShieldCheck size={17} /> عن هذا الإصدار</span></div>
          <p className="help-paragraph">هذه نسخة أولية قابلة للعب، وليست محاكاة فلكية كاملة: مقاييس المجرة والمدارات محفوظة كبيانات فيزيائية تقريبية، بينما يُعرض محيط الهبوط محليًا بالأمتار لأداء مناسب على الهاتف. تصفّح قطاعات جديدة بأسهم الأطلس، ثم اضغط «موقعي» للعودة؛ القفزة الواحدة محدودة بـ١٢٠ سنة ضوئية ويزداد استهلاك الوقود مع المسافة. العوالم والموارد والمستوطنات تُولَّد من بذرة ثابتة.</p>
          <button className="sound-toggle" onClick={onSoundToggle}>{soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />} المؤثرات الصوتية <span>{soundEnabled ? 'مفعّلة' : 'معطّلة'}</span></button>
          <button className="reset-button" onClick={() => { if (window.confirm('هل تريد بدء رحلة جديدة؟ سيُحذف التقدم المحفوظ على هذا الجهاز.')) { onReset(); onClose(); } }}><RotateCcw size={16} /> ابدأ رحلة جديدة</button>
        </div>
        <div className="drawer-footer"><span className="footer-dot" /> مدار · نسخة استكشافية 0.3</div>
      </div>
    </div>
  );
}
