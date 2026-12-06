import { useRef, useState } from 'react';

type Props = { onChange: (x: number, y: number) => void };

export function Joystick({ onChange }: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const active = useRef<number | null>(null);
  const [point, setPoint] = useState({ x: 0, y: 0 });

  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (active.current !== event.pointerId || !surface.current) return;
    const box = surface.current.getBoundingClientRect();
    const radius = box.width * 0.34;
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    const length = Math.max(1, Math.hypot(x, y));
    const factor = Math.min(1, radius / length);
    const position = { x: x * factor, y: y * factor };
    setPoint(position);
    onChange(position.x / radius, position.y / radius);
  }

  function release(event: React.PointerEvent<HTMLDivElement>) {
    if (active.current !== event.pointerId) return;
    active.current = null;
    setPoint({ x: 0, y: 0 });
    onChange(0, 0);
  }

  return (
    <div className="joystick" ref={surface} aria-label="عصا الحركة"
      onPointerDown={event => { active.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); move(event); }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release}>
      <span className="joystick-axis axis-x" /><span className="joystick-axis axis-y" />
      <span className="joystick-knob" style={{ transform: `translate(${point.x}px, ${point.y}px)` }}><span /></span>
    </div>
  );
}
