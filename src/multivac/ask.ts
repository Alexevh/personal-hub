/** Qué se le puede preguntar a Multivac. Entiende palabras sueltas: no hay ningún modelo ni servicio detrás. */
export type Topic = 'status' | 'future' | 'log' | 'backups' | 'level' | 'unknown';
export type Reading = { topic: Topic } | { topic: 'app'; appId: string };

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const words = (text: string) => plain(text).match(/[a-z0-9]+/g) ?? [];

/** En orden: la primera que coincide gana. Se comparan con el comienzo de cada palabra. */
const TOPICS: [Topic, string[]][] = [
  ['backups', ['respald', 'backup', 'copia', 'cinta']],
  ['level', ['nivel', 'xp', 'experiencia', 'puntos']],
  ['future', ['vengo', 'voy', 'proye', 'predic', 'pronost', 'tendencia', 'futuro', 'ritmo']],
  ['log', ['hice', 'hecho', 'historial', 'actividad', 'ayer', 'registr', 'ultim']],
  ['status', ['falta', 'pendiente', 'mision', 'objetivo', 'meta', 'hacer', 'debo', 'tengo', 'hoy']],
];

export function interpret(question: string, apps: { appId: string; name: string }[]): Reading {
  const asked = words(question);
  // Una palabra del nombre alcanza si distingue a la app: «tracker» no sirve cuando hay dos.
  const names = apps.map((a) => ({ appId: a.appId, words: new Set(words(a.name).filter((w) => w.length > 3)) }));
  const named = names.find((a) => asked.some((w) => a.words.has(w) && names.filter((b) => b.words.has(w)).length === 1));
  if (named) return { topic: 'app', appId: named.appId };
  const topic = TOPICS.find(([, stems]) => asked.some((w) => stems.some((s) => w.startsWith(s))));
  return { topic: topic?.[0] ?? 'unknown' };
}
