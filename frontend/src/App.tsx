import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, LayoutGroup } from "framer-motion";
import { Separator } from "@/components/ui/separator";
import { FiltersPanel, DEFAULT_FILTERS, type ActiveFilters } from "./components/FiltersPanel";
import { TaskList } from "./components/TaskList";
import { StatsView } from "./components/StatsView";
import { ManualAnalyze } from "./components/ManualAnalyze";
import { ReporteView } from "./components/ReporteView";
import { UsageCounter } from "./components/UsageCounter";
import { ThemeToggle } from "./components/ThemeToggle";
import { subscribeTasks, deleteTask, type Task } from "./lib/firebase";
import { EASE_OUT } from "./lib/constants";
import { UndoToaster, type ErrorEntry } from "./components/UndoToaster";

type Tab = "tasks" | "stats" | "manual" | "reporte";
const TABS: { id: Tab; label: string }[] = [
    { id: "tasks",   label: "Tareas"   },
    { id: "stats",   label: "Stats"    },
    { id: "manual",  label: "Manual"   },
    { id: "reporte", label: "Reporte"  },
];

function applyFilters(tasks: Task[], f: ActiveFilters): Task[] {
    let out = [...tasks];

    if (f.status !== "all")   out = out.filter(t => t.status === f.status);
    if (f.priority !== "all") out = out.filter(t => t.priority === f.priority);

    if (f.search.trim()) {
        const q = f.search.toLowerCase();
        out = out.filter(t =>
            t.title.toLowerCase().includes(q) ||
            t.context?.toLowerCase().includes(q) ||
            t.sender?.toLowerCase().includes(q) ||
            t.assignee?.toLowerCase().includes(q)
        );
    }

    if (f.date !== "all") {
        const now = Date.now();
        const cutoff = f.date === "today"
            ? new Date().setHours(0, 0, 0, 0)
            : now - 7 * 24 * 60 * 60 * 1000;
        out = out.filter(t => !t.created_at || t.created_at.seconds * 1000 >= cutoff);
    }

    if (f.sort === "oldest")   out.reverse();
    if (f.sort === "priority") {
        const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
        out.sort((a, b) => (order[a.priority] ?? 3) - (order[b.priority] ?? 3));
    }
    if (f.sort === "status") {
        const order: Record<string, number> = { urgent: 0, in_progress: 1, pending: 2, paused: 3, done: 4, cancelled: 5 };
        out.sort((a, b) => (order[a.status] ?? 5) - (order[b.status] ?? 5));
    }

    return out;
}

export function App() {
    const [tasks, setTasks]           = useState<Task[] | null>(null);
    const [firestoreError, setFirestoreError] = useState(false);
    const [loadSlow, setLoadSlow]     = useState(false);
    const [isOnline, setIsOnline]     = useState(() => navigator.onLine);
    const [tab, setTab]               = useState<Tab>("tasks");
    const [filters, setFilters]       = useState<ActiveFilters>(DEFAULT_FILTERS);
    const [pendingDeletes, setPendingDeletes] = useState<Map<string, { task: Task; timerId: ReturnType<typeof setTimeout> }>>(new Map());
    const [deleteErrors, setDeleteErrors] = useState<ErrorEntry[]>([]);
    const [newTaskNotifs, setNewTaskNotifs] = useState<Task[]>([]);
    const knownIds = useRef<Set<string> | null>(null);

    useEffect(() => subscribeTasks((incoming) => {
        setTasks(incoming);
        if (knownIds.current === null) {
            // First load — just record existing IDs, don't notify
            knownIds.current = new Set(incoming.map(t => t.id));
            return;
        }
        const added = incoming.filter(t => !knownIds.current!.has(t.id));
        if (added.length > 0) {
            added.forEach(t => knownIds.current!.add(t.id));
            setNewTaskNotifs(prev => [...prev, ...added]);
            added.forEach(t => {
                setTimeout(() => setNewTaskNotifs(prev => prev.filter(n => n.id !== t.id)), 5000);
            });
        }
    }, () => setFirestoreError(true)), []);

    // Offline / online detection
    useEffect(() => {
        const onOnline  = () => setIsOnline(true);
        const onOffline = () => setIsOnline(false);
        window.addEventListener("online",  onOnline);
        window.addEventListener("offline", onOffline);
        return () => {
            window.removeEventListener("online",  onOnline);
            window.removeEventListener("offline", onOffline);
        };
    }, []);

    // Loading timeout — if tasks haven't loaded after 8s, warn the user
    useEffect(() => {
        if (tasks !== null) { setLoadSlow(false); return; }
        const t = setTimeout(() => setLoadSlow(true), 8000);
        return () => clearTimeout(t);
    }, [tasks]);

    function handleDelete(task: Task) {
        const timerId = setTimeout(async () => {
            try {
                await deleteTask(task.id);
            } catch {
                // Restore task (still in Firestore) and show error
                setPendingDeletes(prev => { const n = new Map(prev); n.delete(task.id); return n; });
                const errId = `${task.id}-${Date.now()}`;
                setDeleteErrors(prev => [...prev, { id: errId, title: task.title }]);
                setTimeout(() => setDeleteErrors(prev => prev.filter(e => e.id !== errId)), 5000);
                return;
            }
            setPendingDeletes(prev => { const n = new Map(prev); n.delete(task.id); return n; });
        }, 5000);
        setPendingDeletes(prev => new Map(prev).set(task.id, { task, timerId }));
    }

    function handleDeleteNow(taskId: string) {
        setPendingDeletes(prev => {
            const entry = prev.get(taskId);
            if (entry) {
                clearTimeout(entry.timerId);
                deleteTask(taskId).catch(() => {
                    const errId = `${taskId}-${Date.now()}`;
                    setDeleteErrors(prev2 => [...prev2, { id: errId, title: entry.task.title }]);
                    setTimeout(() => setDeleteErrors(prev2 => prev2.filter(e => e.id !== errId)), 5000);
                });
            }
            const n = new Map(prev);
            n.delete(taskId);
            return n;
        });
    }

    function handleUndoDelete(taskId: string) {
        setPendingDeletes(prev => {
            const entry = prev.get(taskId);
            if (entry) clearTimeout(entry.timerId);
            const n = new Map(prev);
            n.delete(taskId);
            return n;
        });
    }

    const all      = tasks ?? [];
    const filtered = useMemo(() => applyFilters(all, filters), [all, filters]);
    const visible  = useMemo(() => filtered.filter(t => !pendingDeletes.has(t.id)), [filtered, pendingDeletes]);

    const counts = useMemo(() => ({
        all:         all.length,
        pending:     all.filter(t => t.status === "pending").length,
        urgent:      all.filter(t => t.status === "urgent").length,
        in_progress: all.filter(t => t.status === "in_progress").length,
        paused:      all.filter(t => t.status === "paused").length,
        done:        all.filter(t => t.status === "done").length,
        cancelled:   all.filter(t => t.status === "cancelled").length,
    }), [all]);

    const active = counts.pending + counts.urgent + counts.in_progress + counts.paused;

    return (
        <div className="min-h-screen bg-background text-foreground">

            {/* Sticky top header */}
            <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-sm">
                <div className="mx-auto flex w-full max-w-screen-xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-10">

                    {/* Title + pending */}
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <h1 className="text-lg font-bold tracking-tight leading-none">WhatsMyTask</h1>
                        {active > 0 && (
                            <p className="text-xs text-muted-foreground">
                                {active} activa{active !== 1 ? "s" : ""}
                                {counts.urgent > 0 && (
                                    <span className="ml-1 text-destructive">
                                        · {counts.urgent} urgente{counts.urgent !== 1 ? "s" : ""}
                                    </span>
                                )}
                            </p>
                        )}
                    </div>

                    {/* Tab bar */}
                    <LayoutGroup id="tabs">
                        <div className="hidden sm:flex rounded-xl border border-border bg-muted p-1">
                            {TABS.map((t) => (
                                <button
                                    key={t.id}
                                    onClick={() => setTab(t.id)}
                                    className="relative flex items-center justify-center rounded-[8px] px-4 py-1.5 text-sm font-medium cursor-pointer"
                                >
                                    {tab === t.id && (
                                        <motion.div
                                            layoutId="tab-bg"
                                            className="absolute inset-0 rounded-[8px] bg-card border border-border/50 shadow-sm"
                                            transition={{ duration: 0.18, ease: EASE_OUT }}
                                        />
                                    )}
                                    <span className={[
                                        "relative z-10 transition-colors duration-150",
                                        tab === t.id ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                                    ].join(" ")}>
                                        {t.label}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </LayoutGroup>

                    {/* Usage + theme */}
                    <div className="flex shrink-0 items-center gap-2">
                        <div className="w-40">
                            <UsageCounter />
                        </div>
                        <ThemeToggle />
                    </div>
                </div>

                {/* Mobile tab bar */}
                <LayoutGroup id="tabs-mobile">
                    <div className="flex sm:hidden border-t border-border bg-muted/50 px-4 py-1 gap-1">
                        {TABS.map((t) => (
                            <button
                                key={t.id}
                                onClick={() => setTab(t.id)}
                                className="relative flex flex-1 items-center justify-center rounded-lg px-3 py-1.5 text-sm font-medium cursor-pointer"
                            >
                                {tab === t.id && (
                                    <motion.div
                                        layoutId="tab-bg-mobile"
                                        className="absolute inset-0 rounded-lg bg-card border border-border/50 shadow-sm"
                                        transition={{ duration: 0.18, ease: EASE_OUT }}
                                    />
                                )}
                                <span className={[
                                    "relative z-10 transition-colors duration-150",
                                    tab === t.id ? "text-foreground" : "text-muted-foreground",
                                ].join(" ")}>
                                    {t.label}
                                </span>
                            </button>
                        ))}
                    </div>
                </LayoutGroup>
            </header>

            {/* Offline banner */}
            <AnimatePresence>
                {!isOnline && (
                    <motion.div
                        key="offline"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className="overflow-hidden border-b border-yellow-500/20 bg-yellow-500/10"
                    >
                        <p className="px-4 py-2 text-center text-xs font-medium text-yellow-600 dark:text-yellow-400">
                            Sin conexión · Los cambios no se guardarán hasta reconectarte
                        </p>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Main content */}
            <main className="mx-auto w-full max-w-screen-xl px-4 py-6 sm:px-6 lg:px-10">
                <AnimatePresence mode="wait">

                    {/* Tasks tab — single column, filters above list */}
                    {tab === "tasks" && (
                        <motion.div
                            key="tasks"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: EASE_OUT }}
                            className="flex flex-col gap-4"
                        >
                            {/* Filter bar — full width */}
                            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
                                <FiltersPanel filters={filters} onChange={setFilters} counts={counts} />
                            </div>

                            {/* Count header */}
                            <div className="flex items-center justify-between px-1">
                                <span className="text-sm font-medium text-foreground">
                                    {tasks === null
                                        ? loadSlow ? "Tardando más de lo usual…" : "Cargando…"
                                        : `${filtered.length} tarea${filtered.length !== 1 ? "s" : ""}`}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {tasks === null && loadSlow
                                        ? "Revisa tu conexión"
                                        : tasks !== null && filtered.length !== all.length
                                            ? `de ${all.length} en total`
                                            : null}
                                </span>
                            </div>

                            {/* Task list card */}
                            <div className="rounded-xl border border-border bg-card shadow-sm">
                                {firestoreError ? (
                                    <div className="flex flex-col items-center gap-2 py-12 text-center">
                                        <span className="size-2 rounded-full bg-destructive" />
                                        <p className="text-sm font-medium text-destructive">
                                            Error conectando con Firestore
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Revisa las reglas de seguridad o la conexión a internet
                                        </p>
                                    </div>
                                ) : (
                                    <TaskList
                                        tasks={tasks === null ? null : visible}
                                        filters={filters}
                                        onDelete={handleDelete}
                                    />
                                )}
                            </div>
                        </motion.div>
                    )}

                    {/* Stats tab */}
                    {tab === "stats" && (
                        <motion.div
                            key="stats"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: EASE_OUT }}
                        >
                            <StatsView tasks={all} />
                        </motion.div>
                    )}

                    {/* Manual tab */}
                    {tab === "manual" && (
                        <motion.div
                            key="manual"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: EASE_OUT }}
                            className="mx-auto max-w-2xl"
                        >
                            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
                                <p className="mb-1 text-sm font-medium">Análisis manual</p>
                                <p className="mb-4 text-xs text-muted-foreground">
                                    Pega mensajes que no se capturaron automáticamente.
                                </p>
                                <Separator className="mb-4" />
                                <ManualAnalyze />
                            </div>
                        </motion.div>
                    )}

                    {/* Reporte tab */}
                    {tab === "reporte" && (
                        <motion.div
                            key="reporte"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: EASE_OUT }}
                            className="mx-auto max-w-2xl"
                        >
                            <ReporteView />
                        </motion.div>
                    )}

                </AnimatePresence>
            </main>

            <UndoToaster
                undos={Array.from(pendingDeletes.entries()).map(([taskId, { task }]) => ({
                    taskId,
                    task,
                    onUndo: () => handleUndoDelete(taskId),
                    onDeleteNow: () => handleDeleteNow(taskId),
                }))}
                errors={deleteErrors}
                newTasks={newTaskNotifs}
            />
        </div>
    );
}

export default App;
