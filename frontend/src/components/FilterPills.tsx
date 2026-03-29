import { LayoutGroup, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { FILTERS, EASE_OUT, type FilterId } from "@/lib/constants";
import type { Task } from "@/lib/firebase";

interface Props {
    filter: FilterId;
    onChange: (f: FilterId) => void;
    tasks: Task[];
}

export function FilterPills({ filter, onChange, tasks }: Props) {
    const counts: Record<FilterId, number> = {
        all:         tasks.length,
        pending:     tasks.filter(t => t.status === "pending").length,
        urgent:      tasks.filter(t => t.status === "urgent").length,
        in_progress: tasks.filter(t => t.status === "in_progress").length,
        paused:      tasks.filter(t => t.status === "paused").length,
        done:        tasks.filter(t => t.status === "done").length,
        cancelled:   tasks.filter(t => t.status === "cancelled").length,
    };

    return (
        <LayoutGroup id="filter">
            <div
                role="group"
                aria-label="Filtrar tareas"
                className="flex gap-1 overflow-x-auto rounded-xl border border-white/8 bg-muted p-1 scrollbar-none"
            >
                {FILTERS.map((f) => (
                    <button
                        key={f.id}
                        onClick={() => onChange(f.id)}
                        aria-pressed={filter === f.id}
                        className="relative flex shrink-0 items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium cursor-pointer min-h-[32px]"
                    >
                        {filter === f.id && (
                            <motion.div
                                layoutId="pill-bg"
                                className="absolute inset-0 rounded-[8px] bg-card shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_1px_0_rgba(255,255,255,0.06)_inset,0_1px_3px_rgba(0,0,0,0.4)]"
                                transition={{ duration: 0.2, ease: EASE_OUT }}
                            />
                        )}
                        <span className={cn(
                            "relative z-10 transition-colors duration-150",
                            filter === f.id ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                        )}>
                            {f.label}
                        </span>
                        <span className={cn(
                            "relative z-10 min-w-[18px] rounded-md px-1 py-0.5 text-center text-[10px] font-semibold tabular-nums",
                            filter === f.id ? "bg-white/10 text-foreground" : "bg-white/5 text-muted-foreground"
                        )}>
                            {counts[f.id]}
                        </span>
                    </button>
                ))}
            </div>
        </LayoutGroup>
    );
}
