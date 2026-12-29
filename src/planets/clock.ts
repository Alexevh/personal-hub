const FPS = 10;

/** Un solo reloj para planetas y naves: se mueven juntos y se detienen con la pestaña oculta. */
const drawers = new Set<(time: number) => void>();
let timer: ReturnType<typeof setInterval> | undefined;

export const stillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function animate(draw: (time: number) => void): () => void {
  if (stillness()) {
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
