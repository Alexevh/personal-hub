import { useEffect, useRef } from 'react';
import { BAYER, LIGHT, noise3, rgb, SHADES } from './render';

const R = 6;
const SIDE = R * 2 + 3;
const ROCK = ['#6e6a78', '#8f8b98', '#b4b0ba', '#d6d2d8', '#eeeaea'].map(rgb);

/** Luna de un planeta: mismo sombreado que los mundos, pero quieta, porque es un enlace y hay que poder tocarla. */
export function Moon({ name }: { name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    let seed = 2166136261;
    for (const c of name) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
    const noise = noise3(seed);
    const image = ctx.createImageData(SIDE, SIDE);
    for (let y = -R; y <= R; y++) {
      for (let x = -R; x <= R; x++) {
        if (x * x + y * y > R * R + R * 0.6) continue;
        const [nx, ny] = [x / (R + 0.5), y / (R + 0.5)];
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const [px, py] = [x + R + 1, y + R + 1];
        const light = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
        const shade = SHADES[Math.min(4, Math.max(0, Math.floor(light * 4.2 + BAYER[(py & 3) * 4 + (px & 3)]!)))]!;
        const height = Math.min(0.99, Math.max(0, (noise(nx * 2.2, ny * 2.2, nz * 2.2, 3) - 0.25) * 2));
        const color = ROCK[Math.floor(height * ROCK.length)]!;
        image.data.set([color[0] * shade, color[1] * shade, color[2] * shade, 255], (py * SIDE + px) * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
  }, [name]);
  return <canvas ref={canvas} width={SIDE} height={SIDE} aria-hidden />;
}
