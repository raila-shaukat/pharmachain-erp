import {
  Bell, Boxes, Building2, CalendarDays, ClipboardList, FileText, HeartPulse, Microscope, Package, Pill,
  Receipt, ShieldCheck, Star, Stethoscope, Syringe, Tag, Thermometer, Truck, Users, Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

// Must match ICONS in Backend/controllers/moduleController.js
export const ICON_OPTIONS: Record<string, LucideIcon> = {
  Boxes, Package, Pill, Stethoscope, HeartPulse, Syringe, Truck, Users, ClipboardList, FileText,
  Wallet, Building2, CalendarDays, Tag, ShieldCheck, Thermometer, Microscope, Receipt, Star, Bell,
};

export function getModuleIcon(name: string | undefined): LucideIcon {
  return (name && ICON_OPTIONS[name]) || Boxes;
}
