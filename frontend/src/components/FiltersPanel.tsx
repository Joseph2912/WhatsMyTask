import { useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { EASE_OUT, STATUS_CONFIG } from "@/lib/constants";
import type { TaskStatus, Priority } from "@/lib/firebase";

export type DateFilter = "all" | "today" | "week";
export type SortOrder  = "newest" | "oldest" | "priority" | "status";

export interface ActiveFilters {
    search:   string;
    status:   "all" | TaskStatus;
    priority: "all" | Priority;
    date:     DateFilter;
    sort:     SortOrder;
}

export const DEFAULT_FILTERS: ActiveFilters = {
    search: "", status: "all", priority: "all", date: "all", sort: "newest",
};

interface Props {
    filters:  ActiveFilters;
    onChange: (f: ActiveFilters) => void;
    counts:   Record<string, number>;
}

const STATUS_FILTERS: { id: "all" | TaskStatus; label: string }[] = [
    { id: "all",         label: "Todas"       },
    { id: "pending",     label: "Pendientes"  },
    { id: "urgent",      label: "Urgentes"    },
    { id: "in_progress", label: "En progreso" },
    { id: "paused",      label: "Pausadas"    },
    { id: "done",        label: "Listas"      },
    { id: "cancelled",   label: "Canceladas"  },
];

const PRIORITY_FILTERS: { id: "all" | Priority; label: string }[] = [
    { id: "all",    label: "Prioridad" },
    { id: "high",   label: "Alta"      },
    { id: "medium", label: "Media"     },
    { id: "low",    label: "Baja"      },
];

const DATE_FILTERS: { id: DateFilter; label: string }[] = [
    { id: "all",   label: "Siempre" },
    { id: "today", label: "Hoy"     },
    { id: "week",  label: "Semana"  },
];

const SORT_OPTIONS: { id: SortOrder; label: string }[] = [
    { id: "newest",   label: "Más recientes" },
    { id: "oldest",   label: "Más antiguas"  },
    { id: "priority", label: "Por prioridad" },
    { id: "status",   label: "Por estado"    },
];

// ── Small reusable pill (no AnimatePresence, safe for HMR) ─────────────────
function Chip({
    active, label, dot, badge, layoutId, onClick,
}: {
    active: boolean; label: string; dot?: string;
    badge?: string; layoutId: string; onClick: () => void;
}) {
    return (
        <button
            onClick={onClick}
            aria-pressed={active}
            className="relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors active:scale-[0.96]"
        >
            {active && (
                <motion.div
                    layoutId={layoutId}
                    className="absolute inset-0 rounded-lg bg-card border border-border shadow-sm"
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                />
            )}
            {dot && <span className={cn("relative z-10 size-1.5 shrink-0 rounded-full", dot)} />}
            <span className={cn(
                "relative z-10 transition-colors duration-150",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            )}>
                {label}
            </span>
            {badge !== undefined && (
                <span className={cn(
                    "relative z-10 min-w-[18px] rounded-md px-1 py-0.5 text-center text-[10px] font-semibold tabular-nums",
                    active ? "bg-primary/15 text-foreground" : "bg-background text-muted-foreground"
                )}>
                    {badge}
                </span>
            )}
        </button>
    );
}

// ── Main component ──────────────────────────────────────────────────────────
export function FiltersPanel({ filters, onChange, counts }: Props) {
    const [mobileOpen, setMobileOpen] = useState(false);

    const set = <K extends keyof ActiveFilters>(key: K, val: ActiveFilters[K]) =>
        onChange({ ...filters, [key]: val });

    const hasActiveFilters =
        filters.search !== "" || filters.status !== "all" ||
        filters.priority !== "all" || filters.date !== "all";

    const activeSecondaryCount = [
        filters.priority !== "all",
        filters.date !== "all",
    ].filter(Boolean).length;

    // Secondary filters JSX — rendered inline to avoid HMR scope issues
    const secondaryFilters = (
        <div className="flex flex-wrap items-center gap-2">

            {/* Priority */}
            <LayoutGroup id="priority-filter">
                <div className="flex gap-0.5 rounded-xl border border-border bg-muted p-1">
                    {PRIORITY_FILTERS.map(f => (
                        <Chip
                            key={f.id}
                            active={filters.priority === f.id}
                            label={f.label}
                            layoutId="priority-pill"
                            onClick={() => set("priority", f.id)}
                        />
                    ))}
                </div>
            </LayoutGroup>

            {/* Date */}
            <LayoutGroup id="date-filter">
                <div className="flex gap-0.5 rounded-xl border border-border bg-muted p-1">
                    {DATE_FILTERS.map(f => (
                        <Chip
                            key={f.id}
                            active={filters.date === f.id}
                            label={f.label}
                            layoutId="date-pill"
                            onClick={() => set("date", f.id)}
                        />
                    ))}
                </div>
            </LayoutGroup>

            {/* Sort */}
            <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground">Ordenar:</span>
                <select
                    value={filters.sort}
                    onChange={e => set("sort", e.target.value as SortOrder)}
                    className="cursor-pointer rounded-lg border border-border bg-card px-2 py-1.5 text-xs text-foreground outline-none transition-colors hover:bg-muted focus:border-ring"
                >
                    {SORT_OPTIONS.map(o => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                    ))}
                </select>
            </div>

            {/* Clear all */}
            <AnimatePresence>
                {hasActiveFilters && (
                    <motion.button
                        key="clear"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.15 }}
                        onClick={() => onChange(DEFAULT_FILTERS)}
                        className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    >
                        Limpiar filtros
                    </motion.button>
                )}
            </AnimatePresence>

        </div>
    );

    return (
        <div className="flex flex-col gap-2">

            {/* Row 1: Search + mobile Filtros toggle */}
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <svg
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50"
                        width="14" height="14" viewBox="0 0 14 14" fill="none"
                    >
                        <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
                        <path d="M10 10L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                    <Input
                        value={filters.search}
                        onChange={e => set("search", e.target.value)}
                        placeholder="Buscar por título, contexto o contacto…"
                        className="pl-8 bg-card border-border text-sm placeholder:text-muted-foreground/40"
                    />
                    {filters.search && (
                        <button
                            onClick={() => set("search", "")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                                <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                        </button>
                    )}
                </div>

                {/* Mobile toggle — hidden on lg+ */}
                <button
                    onClick={() => setMobileOpen(o => !o)}
                    aria-pressed={mobileOpen}
                    className={cn(
                        "lg:hidden flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all active:scale-[0.97]",
                        mobileOpen || activeSecondaryCount > 0
                            ? "border-primary/40 bg-primary/5 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                >
                    <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                        <path d="M1 3h11M3 6.5h7M5 10h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                    Filtros
                    {activeSecondaryCount > 0 && (
                        <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                            {activeSecondaryCount}
                        </span>
                    )}
                </button>
            </div>

            {/* Row 2: Status pills — always visible, full-width */}
            <LayoutGroup id="status-filter">
                <div className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-muted p-1 scrollbar-none">
                    {STATUS_FILTERS.map(f => (
                        <Chip
                            key={f.id}
                            active={filters.status === f.id}
                            label={f.label}
                            dot={f.id !== "all" ? STATUS_CONFIG[f.id as TaskStatus].dot : undefined}
                            badge={String(counts[f.id] ?? 0)}
                            layoutId="status-pill"
                            onClick={() => set("status", f.id)}
                        />
                    ))}
                </div>
            </LayoutGroup>

            {/* Row 3: Secondary filters — always visible on lg+, toggle on mobile */}

            {/* Desktop */}
            <div className="hidden lg:block">{secondaryFilters}</div>

            {/* Mobile animated reveal */}
            <AnimatePresence>
                {mobileOpen && (
                    <motion.div
                        key="mobile-filters"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className="overflow-hidden lg:hidden"
                    >
                        <div className="pt-1">{secondaryFilters}</div>
                    </motion.div>
                )}
            </AnimatePresence>

        </div>
    );
}
