import type { TaskStatus, Priority } from "./firebase";

export const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
export const EASE_IN: [number, number, number, number] = [0.55, 0, 1, 0.45];

export const API_BASE = import.meta.env.VITE_API_URL ?? "";

export const STATUS_CONFIG: Record<TaskStatus, { label: string; color: string; dot: string }> = {
    pending:    { label: "Pendiente",    color: "text-muted-foreground",         dot: "bg-muted-foreground/40" },
    urgent:     { label: "Urgente",      color: "text-destructive",              dot: "bg-destructive" },
    in_progress:{ label: "En progreso",  color: "text-blue-500 dark:text-blue-400",  dot: "bg-blue-500 dark:bg-blue-400" },
    paused:     { label: "Pausada",      color: "text-amber-600 dark:text-amber-400", dot: "bg-amber-500 dark:bg-amber-400" },
    done:       { label: "Listo",        color: "text-emerald-600 dark:text-emerald-400", dot: "bg-emerald-500 dark:bg-emerald-400" },
    cancelled:  { label: "Cancelada",    color: "text-muted-foreground/60",      dot: "bg-muted-foreground/20" },
};

export const PRIORITY_CONFIG: Record<Priority, { label: string; badge: string }> = {
    high:   { label: "Alta",   badge: "border-red-500/40 text-red-400 bg-red-500/10" },
    medium: { label: "Media",  badge: "border-yellow-500/40 text-yellow-400 bg-yellow-500/10" },
    low:    { label: "Baja",   badge: "border-white/10 text-muted-foreground bg-white/5" },
};

export type FilterId = "all" | TaskStatus;

export const FILTERS: { id: FilterId; label: string }[] = [
    { id: "all",         label: "Todas" },
    { id: "pending",     label: "Pendientes" },
    { id: "urgent",      label: "Urgentes" },
    { id: "in_progress", label: "En progreso" },
    { id: "paused",      label: "Pausadas" },
    { id: "done",        label: "Listas" },
    { id: "cancelled",   label: "Canceladas" },
];
