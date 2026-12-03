import {
  Briefcase,
  Car,
  Dumbbell,
  Factory,
  GraduationCap,
  Hammer,
  HeartHandshake,
  Home,
  Landmark,
  Laptop,
  Megaphone,
  Scale,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Tag,
  Utensils,
  Wheat,
  Zap,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  stethoscope: Stethoscope,
  hammer: Hammer,
  car: Car,
  utensils: Utensils,
  "shopping-bag": ShoppingBag,
  laptop: Laptop,
  landmark: Landmark,
  home: Home,
  scale: Scale,
  megaphone: Megaphone,
  briefcase: Briefcase,
  sparkles: Sparkles,
  "graduation-cap": GraduationCap,
  dumbbell: Dumbbell,
  factory: Factory,
  zap: Zap,
  wheat: Wheat,
  "heart-handshake": HeartHandshake,
};

export function CategoryIcon({ name, className }: { name: string | null; className?: string }) {
  const Icon = (name && ICONS[name]) || Tag;
  return <Icon className={className} aria-hidden />;
}
