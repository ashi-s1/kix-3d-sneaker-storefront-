import React from "react";
import {
  Search,
  User,
  ShoppingBag,
  Heart,
  Menu,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Plus,
  Minus,
  X,
  Share,
  Lock,
  Truck,
  ShieldCheck,
  RefreshCw,
  Gift,
  Star,
  Bookmark,
  Eye,
  EyeOff,
  Check,
  AlertCircle,
  Loader2,
  Maximize2,
  Box,
  Layers,
  SlidersHorizontal,
  Trash2,
  Tag,
  Package,
} from "lucide-react";

export type IconName =
  | "search"
  | "user"
  | "bag"
  | "heart"
  | "menu"
  | "grid"
  | "chevron-left"
  | "chevron-right"
  | "chevron-up"
  | "chevron-down"
  | "plus"
  | "minus"
  | "close"
  | "share"
  | "lock"
  | "truck"
  | "shield"
  | "refresh"
  | "gift"
  | "star"
  | "bookmark"
  | "eye"
  | "eye-off"
  | "check"
  | "alert-circle"
  | "loader"
  | "maximize"
  | "box"
  | "layers"
  | "sliders"
  | "trash"
  | "tag"
  | "package";

const ICON_MAP = {
  search: Search,
  user: User,
  bag: ShoppingBag,
  heart: Heart,
  menu: Menu,
  grid: LayoutGrid,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  "chevron-up": ChevronUp,
  "chevron-down": ChevronDown,
  plus: Plus,
  minus: Minus,
  close: X,
  share: Share,
  lock: Lock,
  truck: Truck,
  shield: ShieldCheck,
  refresh: RefreshCw,
  gift: Gift,
  star: Star,
  bookmark: Bookmark,
  eye: Eye,
  "eye-off": EyeOff,
  check: Check,
  "alert-circle": AlertCircle,
  loader: Loader2,
  maximize: Maximize2,
  box: Box,
  layers: Layers,
  sliders: SlidersHorizontal,
  trash: Trash2,
  tag: Tag,
  package: Package,
} as const;

export interface IconProps {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  fill?: string;
  className?: string;
}

/** Minimal line icon mapped to Lucide icons. */
export function Icon({
  name,
  size = 20,
  strokeWidth = 1.6,
  fill = "none",
  className,
}: IconProps) {
  const Component = ICON_MAP[name];
  return (
    <Component
      size={size}
      strokeWidth={strokeWidth}
      fill={fill}
      className={className}
      aria-hidden="true"
    />
  );
}
