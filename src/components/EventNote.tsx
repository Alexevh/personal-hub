import { typeOf } from '../cosmos/catalog';
import type { Occurrence } from '../cosmos/schedule';
import { STORIES } from '../cosmos/stories';

/** Qué está pasando en el mapa. Aparece y se va con el acontecimiento. */
export function EventNote({ occurrence, origin }: { occurrence: Occurrence | null; origin?: string }) {
  const type = occurrence && typeOf(occurrence.type);
  return (
    <div aria-live="polite">
      {type && (
        <article key={occurrence.start + type.id} aria-label="Acontecimiento en curso" className="event-note py-3.5">
          <p className="font-math text-[0.95rem] text-muted italic">
            {type.legendary ? 'Acontecimiento legendario' : 'En el mapa'}
            {occurrence.start > 0 && `, desde las ${new Date(occurrence.start).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', hour12: false })}`}
          </p>
          <h3 className="text-lg leading-tight text-brass">{type.name}</h3>
          <p className="mt-1.5 text-muted">{STORIES[type.id]}</p>
          {origin && <p className="mt-1.5 font-math text-[0.95rem] italic">Salió de {origin} para celebrar un logro reciente.</p>}
        </article>
      )}
    </div>
  );
}
