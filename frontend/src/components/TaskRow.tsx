import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { EASE_OUT, STATUS_CONFIG, PRIORITY_CONFIG } from "@/lib/constants";
import { updateTaskStatus, type Task, type TaskStatus } from "@/lib/firebase";

const STATUS_ACTIONS: { status: TaskStatus; label: string }[] = [
    { status: "pending",     label: "Pendiente"   },
    { status: "urgent",      label: "Urgente"     },
    { status: "in_progress", label: "En progreso" },
    { status: "paused",      label: "Pausar"      },
    { status: "done",        label: "Listo ✓"     },
    { status: "cancelled",   label: "Cancelar"    },
];

export function TaskRow({ task, onDelete }: { task: Task; onDelete: (task: Task) => void }) {
    const [open, setOpen]           = useState(false);
    const [updating, setUpdating]   = useState(false);
    const [updateError, setUpdateError] = useState(false);

    const isDone      = task.status === "done";
    const isCancelled = task.status === "cancelled";
    const dimmed      = isDone || isCancelled;

    const status   = STATUS_CONFIG[task.status];
    const priority = PRIORITY_CONFIG[task.priority];

    // Auto-dismiss error after 4s
    useEffect(() => {
        if (!updateError) return;
        const t = setTimeout(() => setUpdateError(false), 4000);
        return () => clearTimeout(t);
    }, [updateError]);

    async function changeStatus(s: TaskStatus) {
        setUpdating(true);
        setOpen(false);
        setUpdateError(false);
        try {
            await updateTaskStatus(task.id, s);
        } catch {
            setUpdateError(true);
        } finally {
            setUpdating(false);
        }
    }

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 8, scale: 0.98, transition: { duration: 0.15 } }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className={cn(
                "group relative flex flex-col",
                "border-b border-border last:border-b-0",
                task.status === "urgent" && "bg-destructive/5",
                open && "z-10"
            )}
        >
            {/* Main row */}
            <div className={cn(
                "flex items-start gap-3 px-5 py-4 transition-colors duration-150",
                "hover:bg-muted/40",
                task.status === "urgent" && "hover:bg-destructive/10",
            )}>

                {/* Dimmed content — opacity only here, NOT on outer wrapper */}
                <div className={cn(
                    "flex flex-1 items-start gap-3 min-w-0 transition-opacity duration-200",
                    dimmed && "opacity-40"
                )}>
                    <span className={cn("mt-[5px] size-2 shrink-0 rounded-full", status.dot)} />

                    <div className="flex flex-1 flex-col gap-1.5 min-w-0">
                        <p className={cn(
                            "text-sm font-medium leading-snug [text-wrap:pretty]",
                            dimmed ? "line-through text-muted-foreground" : "text-foreground"
                        )}>
                            {task.title}
                        </p>

                        {task.context && (
                            <p className="text-xs leading-relaxed text-muted-foreground [text-wrap:pretty]">
                                {task.context}
                            </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <span className={cn(
                                "rounded-md border px-1.5 py-0.5 text-[10px] font-semibold",
                                priority.badge
                            )}>
                                {priority.label}
                            </span>
                            <span className={cn("text-[10px] font-medium", status.color)}>
                                {status.label}
                            </span>
                            <span className="text-[10px] text-muted-foreground truncate">
                                · {task.assignee ?? task.sender ?? "—"}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Delete button */}
                <button
                    onClick={() => onDelete(task)}
                    aria-label="Eliminar tarea"
                    className={cn(
                        "flex size-8 shrink-0 self-start items-center justify-center rounded-lg",
                        "text-muted-foreground/40 transition-all duration-150",
                        "hover:bg-destructive/8 hover:text-destructive",
                        "active:scale-[0.95]",
                        "sm:opacity-0 sm:group-hover:opacity-100"
                    )}
                >
                    <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1.5 3h10M4.5 3V2a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 .5.5v1M5 5.5v4M8 5.5v4M2.5 3l.65 7.5a.5.5 0 0 0 .5.5h5.7a.5.5 0 0 0 .5-.5L10.5 3" />
                    </svg>
                </button>

                {/* Status picker */}
                <div className="relative shrink-0 self-start">
                    <button
                        onClick={() => setOpen(!open)}
                        disabled={updating}
                        aria-label="Cambiar estado"
                        className={cn(
                            "flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card",
                            "px-2.5 text-xs font-medium text-muted-foreground",
                            "transition-all duration-150",
                            "hover:bg-muted hover:text-foreground",
                            "active:scale-[0.95]",
                            "sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100",
                            open && "!opacity-100 bg-muted text-foreground",
                            updateError && "!opacity-100 border-destructive/40 text-destructive",
                            updating && "cursor-wait !opacity-50 pointer-events-none"
                        )}
                    >
                        {updating ? "···" : updateError ? "Error ↺" : "Estado ↓"}
                    </button>

                    <AnimatePresence>
                        {open && (
                            <>
                                <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.95, y: -4 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.95, y: -4 }}
                                    transition={{ duration: 0.12, ease: EASE_OUT }}
                                    className="absolute right-0 top-full z-20 mt-1.5 w-40 overflow-hidden rounded-xl border border-border bg-popover p-1.5 shadow-xl"
                                >
                                    <p className="mb-1 px-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        Cambiar a
                                    </p>
                                    {STATUS_ACTIONS.map((a) => (
                                        <button
                                            key={a.status}
                                            onClick={() => changeStatus(a.status)}
                                            className={cn(
                                                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                                                task.status === a.status
                                                    ? "bg-accent text-accent-foreground font-medium"
                                                    : "text-popover-foreground hover:bg-accent hover:text-accent-foreground"
                                            )}
                                        >
                                            <span className={cn("size-2 shrink-0 rounded-full", STATUS_CONFIG[a.status].dot)} />
                                            {a.label}
                                        </button>
                                    ))}
                                </motion.div>
                            </>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            {/* Inline error feedback — appears below row, auto-dismisses */}
            <AnimatePresence>
                {updateError && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="overflow-hidden"
                    >
                        <p className="flex items-center gap-1.5 px-5 pb-3 text-xs text-destructive">
                            <span className="size-1.5 shrink-0 rounded-full bg-destructive" />
                            No se pudo actualizar el estado. Intenta de nuevo.
                        </p>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}
