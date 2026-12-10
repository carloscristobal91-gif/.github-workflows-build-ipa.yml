import { createPortal } from 'react-dom';
import { useApp } from '../store';

/** Renderiza el canvas de la herramienta activa dentro del reproductor superior. */
export default function LiveCanvas({ active, width, height, setRef, touch = false }: { active: boolean; width: number; height: number; setRef: (c: HTMLCanvasElement | null) => void; touch?: boolean }) {
  const { slot } = useApp();
  if (!active || !slot) return null;
  return createPortal(<canvas ref={setRef} width={width} height={height} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', touchAction: touch ? 'none' : 'auto' }} />, slot);
}
