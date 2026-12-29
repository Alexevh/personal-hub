import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

/** Los días se manejan como texto `YYYY-MM-DD` local: se comparan y ordenan sin errores de zona horaria. */
export const toDay = (date: Date): string => format(date, 'yyyy-MM-dd');
export const shiftDay = (day: string, amount: number): string => toDay(addDays(parseISO(day), amount));
export const daysBetween = (from: string, to: string): number => differenceInCalendarDays(parseISO(to), parseISO(from));
export const formatDay = (day: string, pattern = "EEEE d 'de' MMMM"): string => format(parseISO(day), pattern, { locale: es });

export function dayRange(from: string, to: string): string[] {
  return Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => shiftDay(from, i));
}

export function relativeDay(day: string, today: string): string {
  const diff = daysBetween(day, today);
  if (diff === 0) return 'hoy';
  if (diff === 1) return 'ayer';
  if (diff > 1 && diff < 30) return `hace ${diff} días`;
  return formatDay(day, 'd MMM yyyy');
}
