import { PointerEvent, useRef } from 'react';
import { t } from '@/utils/language';

/** On a phone, pulls the panel up to the top or down until it closes. A tap switches between the two heights. */
export default function SheetHandle({ tall, onTall, onClose }: { tall: boolean; onTall: (tall: boolean) => void; onClose: () => void }) {
  const from = useRef<{ y: number; height: number; moved: boolean } | null>(null);
  const start = (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    from.current = { y: event.clientY, height: event.currentTarget.closest('aside')!.offsetHeight, moved: false };
  };
  const pull = (event: PointerEvent<HTMLButtonElement>) => {
    const grip = from.current;
    if (!grip || (!grip.moved && Math.abs(event.clientY - grip.y) < 6)) return;
    grip.moved = true;
    Object.assign(event.currentTarget.closest('aside')!.style, { transition: 'none', height: `${Math.max(0, grip.height + grip.y - event.clientY)}px` });
  };
  const release = (event: PointerEvent<HTMLButtonElement>) => {
    const grip = from.current;
    if (!grip?.moved) return;
    const sheet = event.currentTarget.closest('aside')!;
    const height = sheet.offsetHeight / innerHeight;
    // The rest of the way is animated.
    Object.assign(sheet.style, { transition: '', height: '' });
    if (event.type === 'pointercancel') return;
    if (height < .45) onClose();
    else onTall(height > .75);
  };
  return (
    <button className="handle" aria-label={t(tall ? 'Make smaller' : 'Make larger')}
      onPointerDown={start} onPointerMove={pull} onPointerUp={release} onPointerCancel={release}
      onClick={() => { if (!from.current?.moved) onTall(!tall); from.current = null; }} />
  );
}
