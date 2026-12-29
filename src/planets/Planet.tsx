import { useEffect, useMemo, useRef } from 'react';
import { createPlanet, drawPlanet, SIZE } from './render';

const FPS = 10;

/** Un solo reloj para todos los planetas: giran juntos y se detienen con la pestaña oculta. */
const drawers = new Set<(time: number) => void>();
let timer: ReturnType<typeof setInterval> | undefined;
function animate(draw: (time: number) => void): () => void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    draw(0);
    return () => undefined;
  }
  draw(performance.now() / 1000);
  drawers.add(draw);
  timer ??= setInterval(() => {
    if (!document.hidden) for (const d of drawers) d(performance.now() / 1000);
  }, 1000 / FPS);
  return () => {
    drawers.delete(draw);
    if (!drawers.size) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

export function Planet({ appId, color, stage, linked, quiet, className = '' }: { appId: string; color: number; stage: number; linked: boolean; quiet: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const model = useMemo(() => createPlanet(appId, color), [appId, color]);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    return animate((time) => drawPlanet(ctx, model, { stage, linked, quiet }, time));
  }, [model, stage, linked, quiet]);
  return <canvas ref={canvas} width={SIZE} height={SIZE} aria-hidden className={`[image-rendering:pixelated] ${className}`} />;
}
