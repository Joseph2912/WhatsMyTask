import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { EASE_OUT, STATUS_CONFIG } from "@/lib/constants";
import type { Task } from "@/lib/firebase";

export interface UndoEntry {
    taskId: string;
    task: Task;
    onUndo: () => void;
    onDeleteNow: () => void;
}

export interface ErrorEntry {
    id: string;
    title: string;
}

interface Props {
    undos: UndoEntry[];
    errors: ErrorEntry[];
    newTasks: Task[];
}

function TrashIcon() {
    return (
        <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1.5 3h10M4.5 3V2a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 .5.5v1M5 5.5v4M8 5.5v4M2.5 3l.65 7.5a.5.5 0 0 0 .5.5h5.7a.5.5 0 0 0 .5-.5L10.5 3" />
        </svg>
    );
}

function SparkIcon() {
    return (
        <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6.5 1v2M6.5 10v2M1 6.5h2M10 6.5h2M2.93 2.93l1.41 1.41M8.66 8.66l1.41 1.41M2.93 10.07l1.41-1.41M8.66 4.34l1.41-1.41" />
        </svg>
    );
}

export function UndoToaster({ undos, errors, newTasks }: Props) {
    return (
        <div className="fixed bottom-4 left-4 right-4 z-50 flex flex-col gap-2 sm:left-auto sm:right-6 sm:w-80">
            <AnimatePresence initial={false}>

                {/* New task notifications */}
                {newTasks.map(task => (
                    <motion.div
                        key={`new-${task.id}`}
                        layout
                        initial={{ opacity: 0, y: 12, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className="overflow-hidden rounded-xl border border-emerald-500/20 bg-emerald-500/5 shadow-xl"
                    >
                        <div className="flex items-center gap-3 px-4 py-3">
                            <span className="shrink-0 text-emerald-500">
                                <SparkIcon />
                            </span>
                            <p className="min-w-0 flex-1 text-sm">
                                <span className="text-muted-foreground">Nueva tarea · </span>
                                <span className="font-medium text-foreground">{task.title}</span>
                            </p>
                            <span className={cn(
                                "shrink-0 text-[10px] font-semibold",
                                STATUS_CONFIG[task.status]?.color ?? "text-muted-foreground"
                            )}>
                                {STATUS_CONFIG[task.status]?.label}
                            </span>
                        </div>
                        <motion.div
                            className="h-0.5 bg-emerald-500/40 origin-left"
                            initial={{ scaleX: 1 }}
                            animate={{ scaleX: 0 }}
                            transition={{ duration: 5, ease: "linear" }}
                        />
                    </motion.div>
                ))}

                {/* Undo delete toasts */}
                {undos.map(entry => (
                    <motion.div
                        key={entry.taskId}
                        layout
                        initial={{ opacity: 0, y: 12, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className="overflow-hidden rounded-xl border border-border bg-card shadow-xl"
                    >
                        <div className="flex items-center gap-3 px-4 py-3">
                            <button
                                onClick={entry.onDeleteNow}
                                aria-label="Eliminar ahora"
                                className="shrink-0 text-muted-foreground/50 transition-colors hover:text-destructive active:scale-[0.95]"
                            >
                                <TrashIcon />
                            </button>
                            <p className="min-w-0 flex-1 text-sm">
                                <span className="text-muted-foreground">Eliminada · </span>
                                <span className="font-medium text-foreground">{entry.task.title}</span>
                            </p>
                            <button
                                onClick={entry.onUndo}
                                className={cn(
                                    "shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold",
                                    "border border-primary/30 bg-primary/10 text-primary",
                                    "transition-colors hover:bg-primary/20 active:scale-[0.96]"
                                )}
                            >
                                Deshacer
                            </button>
                        </div>
                        <motion.div
                            className="h-0.5 bg-primary/40 origin-left"
                            initial={{ scaleX: 1 }}
                            animate={{ scaleX: 0 }}
                            transition={{ duration: 5, ease: "linear" }}
                        />
                    </motion.div>
                ))}

                {/* Error toasts */}
                {errors.map(err => (
                    <motion.div
                        key={err.id}
                        layout
                        initial={{ opacity: 0, y: 12, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className="flex items-center gap-2.5 overflow-hidden rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 shadow-xl"
                    >
                        <span className="size-2 shrink-0 rounded-full bg-destructive" />
                        <p className="min-w-0 flex-1 truncate text-sm text-destructive">
                            Error al eliminar · <span className="font-medium">{err.title}</span>
                        </p>
                    </motion.div>
                ))}

            </AnimatePresence>
        </div>
    );
}
