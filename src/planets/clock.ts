const FPS = 10;

/** Un reloj por cadencia para todo lo que se mueve en el mapa: van juntos y se detienen con la pestaña oculta. */
const clocks = new Map<number, { drawers: Set<(time: number) => void>; timer: ReturnType<typeof setInterval> }>();

export const stillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function animate(draw: (time: number) => void, fps = FPS): () => void {
  if (stillness()) {
    draw(0);
    return () => undefined;
  }
  draw(performance.now() / 1000);
  let clock = clocks.get(fps);
  if (!clock) {
    const drawers = new Set<(time: number) => void>();
    clock = {
      drawers,
      timer: setInterval(() => {
        if (!document.hidden) for (const d of drawers) d(performance.now() / 1000);
      }, 1000 / fps),
    };
    clocks.set(fps, clock);
  }
  const { drawers, timer } = clock;
  drawers.add(draw);
  return () => {
    drawers.delete(draw);
    if (!drawers.size && clocks.get(fps)?.drawers === drawers) {
      clearInterval(timer);
      clocks.delete(fps);
    }
  };
}
