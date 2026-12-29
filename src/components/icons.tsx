import {
  BookOpen, Brush, Calculator, Camera, ChartLine, ChefHat, Clapperboard, Coins, Compass, Dumbbell, Feather, Flame, Gamepad2,
  Gem, Globe, GraduationCap, HeartPulse, House, Languages, Leaf, ListChecks, Map, Moon, Mountain, Music, Palette, PawPrint,
  PiggyBank, Plane, Rocket, ScrollText, Shield, Sprout, Swords, Wrench, type LucideIcon,
} from 'lucide-react';

/** Iconos admitidos. Una app puede pedir uno por nombre o usar un emoji, pero nunca cargar una imagen externa. */
export const ICONS: Record<string, LucideIcon> = {
  compass: Compass, dumbbell: Dumbbell, 'book-open': BookOpen, coins: Coins, 'chart-line': ChartLine, palette: Palette,
  swords: Swords, shield: Shield, 'scroll-text': ScrollText, map: Map, gem: Gem, flame: Flame, 'heart-pulse': HeartPulse,
  'piggy-bank': PiggyBank, calculator: Calculator, brush: Brush, feather: Feather, music: Music, camera: Camera,
  clapperboard: Clapperboard, 'gamepad-2': Gamepad2, 'graduation-cap': GraduationCap, languages: Languages, 'chef-hat': ChefHat,
  leaf: Leaf, sprout: Sprout, 'paw-print': PawPrint, mountain: Mountain, plane: Plane, globe: Globe, house: House, moon: Moon,
  'list-checks': ListChecks, rocket: Rocket, wrench: Wrench,
};

export function AppGlyph({ icon, size = 20 }: { icon: string; size?: number }) {
  const Icon = ICONS[icon];
  if (Icon) return <Icon size={size} aria-hidden />;
  if (!icon || /^[\w-]+$/.test(icon)) return <Compass size={size} aria-hidden />;
  return <span aria-hidden style={{ fontSize: size, lineHeight: 1 }}>{[...icon].slice(0, 4).join('')}</span>;
}

export function AppBadge({ icon, color, size = 40 }: { icon: string; color: number; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full border-2 bg-raised text-ink shadow-[inset_0_0_0_2px_var(--surface)]"
      style={{ width: size, height: size, borderColor: `var(--c${color})` }}
    >
      <AppGlyph icon={icon} size={Math.round(size * 0.48)} />
    </span>
  );
}
