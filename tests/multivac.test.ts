import { describe, expect, it } from 'vitest';
import { interpret } from '../src/multivac/ask';

const apps = [
  { appId: 'fit', name: 'Fitness Tracker' },
  { appId: 'port', name: 'Portfolio Tracker' },
  { appId: 'fin', name: 'Finanzas del Hogar' },
  { appId: 'jar', name: 'Mi jardín' },
];

describe('consultas a Multivac', () => {
  it.each([
    ['¿Qué me falta?', 'status'],
    ['misiones de hoy', 'status'],
    ['¿Cómo vengo?', 'future'],
    ['PREDICCIÓN', 'future'],
    ['¿Qué hice ayer?', 'log'],
    ['¿tengo que hacer un respaldo?', 'backups'],
    ['cuánta experiencia tengo', 'level'],
    ['¿Se puede revertir la entropía?', 'unknown'],
    ['', 'unknown'],
  ])('%s → %s', (question, topic) => expect(interpret(question, apps)).toEqual({ topic }));

  it('reconoce la app por una palabra propia de su nombre, con o sin tilde', () => {
    expect(interpret('¿qué hice en fitness?', apps)).toEqual({ topic: 'app', appId: 'fit' });
    expect(interpret('como va el jardin', apps)).toEqual({ topic: 'app', appId: 'jar' });
  });

  it('no elige una app por una palabra que comparten varias', () => {
    expect(interpret('tracker', apps)).toEqual({ topic: 'unknown' });
  });
});
