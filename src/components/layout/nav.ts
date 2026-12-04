import { LayoutDashboard, BookOpen, FlaskConical, Grid3x3, Target, LineChart, ListChecks, Settings, Download } from "lucide-react";

export const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, key: "1" },
  { href: "/courses", label: "My Classes", icon: BookOpen, key: "2" },
  { href: "/simulator", label: "What-If Simulator", icon: FlaskConical, key: "3" },
  { href: "/heatmap", label: "Grade Heatmap", icon: Grid3x3, key: "4" },
  { href: "/planner", label: "Target Planner", icon: Target, key: "5" },
  { href: "/history", label: "Grade History", icon: LineChart, key: "6" },
  { href: "/assignments", label: "Assignments", icon: ListChecks, key: "7" },
  { href: "/settings", label: "Settings", icon: Settings, key: "8" },
] as const;

export const IMPORT_NAV = { href: "/import", label: "Import & Sync", icon: Download };
