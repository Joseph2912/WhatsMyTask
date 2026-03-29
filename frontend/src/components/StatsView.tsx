import { useEffect, useState } from "react";
import { motion, animate, useMotionValue, useTransform } from "framer-motion";
import { EASE_OUT, STATUS_CONFIG, API_BASE } from "@/lib/constants";
import type { Task } from "@/lib/firebase";

interface UsageData {
    rpd_used: number; rpd_limit: number;
    rpm_used: number; rpm_limit: number;
    tpm_used: number; tpm_limit: number;
}

function AnimatedNumber({ value }: { value: number }) {
    const count = useMotionValue(0);
    const rounded = useTransform(count, v => Math.round(v));
    useEffect(() => {
        const c = animate(count, value, { duration: 0.8, ease: EASE_OUT });
        return c.stop;
    }, [value, count]);
    return <motion.span>{rounded}</motion.span>;
}

function DonutProgress({ pct, size = 64 }: { pct: number; size?: number }) {
    const sw = 6;
    const r  = (size - sw) / 2;
    const circ  = 2 * Math.PI * r;
    const offset = circ - (Math.min(pct, 100) / 100) * circ;
    return (
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <circle
                cx={size / 2} cy={size / 2} r={r}
                fill="none" stroke="hsl(var(--border))" strokeWidth={sw}
            />
            <motion.circle
                cx={size / 2} cy={size / 2} r={r}
                fill="none" stroke="hsl(var(--primary))" strokeWidth={sw} strokeLinecap="round"
                strokeDasharray={circ}
                initial={{ strokeDashoffset: circ }}
                animate={{ strokeDashoffset: offset }}
                transition={{ duration: 1.2, ease: EASE_OUT, delay: 0.2 }}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
        </svg>
    );
}

function StatCard({ label, value, index }: { label: string; value: number; index: number }) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT, delay: index * 0.05 }}
            className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-4 shadow-sm"
        >
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
            <p className="text-3xl font-bold tabular-nums text-foreground">
                <AnimatedNumber value={value} />
            </p>
        </motion.div>
    );
}

export function StatsView({ tasks }: { tasks: Task[] }) {
    const [usage, setUsage] = useState<UsageData | null>(null);

    useEffect(() => {
        fetch(`${API_BASE}/usage`)
            .then(r => r.json())
            .then(setUsage)
            .catch(() => {});
    }, []);

    const total       = tasks.length;
    const pending     = tasks.filter(t => t.status === "pending").length;
    const urgent      = tasks.filter(t => t.status === "urgent").length;
    const inProgress  = tasks.filter(t => t.status === "in_progress").length;
    const done        = tasks.filter(t => t.status === "done").length;
    const cancelled   = tasks.filter(t => t.status === "cancelled").length;
    const activeTasks = total - cancelled;
    const donePct     = activeTasks > 0 ? Math.round((done / activeTasks) * 100) : 0;

    const byStatus = (["pending", "urgent", "in_progress", "done", "cancelled"] as const).map(s => ({
        label: STATUS_CONFIG[s].label,
        dot:   STATUS_CONFIG[s].dot,
        count: tasks.filter(t => t.status === s).length,
        pct:   total > 0 ? Math.round((tasks.filter(t => t.status === s).length / total) * 100) : 0,
    }));

    const rpdPct = usage && usage.rpd_limit > 0
        ? Math.round((usage.rpd_used / usage.rpd_limit) * 100)
        : 0;

    return (
        <div className="flex flex-col gap-4">

            {/* Stat cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatCard label="Total"       value={total}      index={0} />
                <StatCard label="Pendientes"  value={pending}    index={1} />
                <StatCard label="Urgentes"    value={urgent}     index={2} />
                <StatCard label="En progreso" value={inProgress} index={3} />
            </div>

            {/* Progress donut + bars */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: EASE_OUT, delay: 0.2 }}
                className="flex items-center gap-5 rounded-xl border border-border bg-card p-5 shadow-sm"
            >
                <div className="relative flex shrink-0 items-center justify-center">
                    <DonutProgress pct={donePct} size={72} />
                    <span className="absolute text-sm font-bold tabular-nums">{donePct}%</span>
                </div>

                <div className="flex flex-1 flex-col gap-2.5 min-w-0">
                    <p className="text-xs font-semibold text-foreground">Completadas</p>
                    {byStatus.map((s, i) => (
                        <div key={i} className="flex items-center gap-2">
                            <span className={`size-1.5 shrink-0 rounded-full ${s.dot}`} />
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                <motion.div
                                    className={`h-full rounded-full ${s.dot}`}
                                    initial={{ width: 0 }}
                                    animate={{ width: `${s.pct}%` }}
                                    transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.1 + i * 0.06 }}
                                />
                            </div>
                            <span className="w-16 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                                <span className="font-medium text-foreground">{s.count}</span>
                                {" · "}{s.pct}%
                            </span>
                        </div>
                    ))}
                </div>
            </motion.div>

            {/* API usage */}
            {usage ? (
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: EASE_OUT, delay: 0.3 }}
                    className="flex items-center gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
                >
                    <div className="relative flex shrink-0 items-center justify-center">
                        <DonutProgress pct={rpdPct} size={56} />
                        <span className="absolute text-[10px] font-bold tabular-nums">{rpdPct}%</span>
                    </div>
                    <div className="flex flex-1 flex-col gap-1">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                            Requests IA hoy
                        </p>
                        <p className="text-2xl font-bold tabular-nums text-foreground">
                            <AnimatedNumber value={usage.rpd_used} />
                            <span className="text-sm font-normal text-muted-foreground"> / {usage.rpd_limit}</span>
                        </p>
                        {usage.rpd_used >= 18 && (
                            <p className="mt-1 text-[11px] text-destructive">
                                Límite diario casi alcanzado
                            </p>
                        )}
                    </div>
                </motion.div>
            ) : (
                <div className="flex items-center justify-center rounded-xl border border-border bg-card p-5">
                    <p className="text-xs text-muted-foreground">Cargando uso de API…</p>
                </div>
            )}

            {cancelled > 0 && (
                <p className="text-center text-xs text-muted-foreground">
                    {cancelled} tarea{cancelled !== 1 ? "s" : ""} cancelada{cancelled !== 1 ? "s" : ""} excluida{cancelled !== 1 ? "s" : ""} del progreso
                </p>
            )}
        </div>
    );
}
