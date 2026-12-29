import { useEffect, useMemo, useRef } from 'react';
import { animate, stillness } from './clock';
import type { Monument } from './colony';
import { createPlanet, drawPlanet, SIZE } from './render';
import { tripsAt, type Partner } from './trade';

export function Planet({ appId, color, stage, linked, quiet, monuments, routes, className = '' }: { appId: string; color: number; stage: number; linked: boolean; quiet: boolean; monuments: Monument[]; routes: Map<string, Partner[]>; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const model = useMemo(() => createPlanet(appId, color), [appId, color]);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const travels = routes.has(appId) && !stillness();
    // La nave que está de viaje falta en la órbita de su planeta.
    return animate((time) => drawPlanet(ctx, model, { stage, linked, quiet, monuments, shipAway: travels && tripsAt(routes, time).some((t) => t.from === appId) }, time));
  }, [model, stage, linked, quiet, monuments, routes, appId]);
  return <canvas ref={canvas} width={SIZE} height={SIZE} aria-hidden className={`[image-rendering:pixelated] ${className}`} />;
}
