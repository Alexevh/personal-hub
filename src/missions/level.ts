/** Nivel global del hub. Pasar del nivel n al n+1 cuesta n × 100 XP. No mira el XP de las apps. */
const RANKS = ['Caminante', 'Explorador', 'Cartógrafo', 'Navegante', 'Guardián', 'Capitán', 'Maestro', 'Leyenda'];

export interface GlobalLevel {
  level: number;
  rank: string;
  xp: number;
  /** XP dentro del nivel actual y total que pide. */
  into: number;
  needed: number;
}

export function globalLevel(xp: number): GlobalLevel {
  let level = 1;
  let into = xp;
  while (into >= level * 100) {
    into -= level * 100;
    level++;
  }
  // Un rango nuevo cada dos niveles.
  return { level, rank: RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 2))]!, xp, into, needed: level * 100 };
}
