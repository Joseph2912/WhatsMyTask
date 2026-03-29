import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { EASE_OUT, API_BASE } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface Usage {
    rpd_used: number; rpd_limit: number;
    rpm_used: number; rpm_limit: number;
    tpm_used: number; tpm_limit: number;
}

function MiniBar({ used, limit, color }: { used: number; limit: number; color: string }) {
    const pct = limit > 0 ? Math.min((used / limit) * 100, 100) : 0;
    return (
        <div className="h-1 w-full overflow-hidden rounded-full bg-border">
            <motion.div
                className={cn("h-full rounded-full", color)}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.6, ease: EASE_OUT }}
            />
        </div>
    );
}

function fmt(n: number) {
    return n >= 1000 ? `${(n / 1000).toFixed(0)}k` : String(n);
}

export function UsageCounter() {
    const [u, setU] = useState<Usage | null>(null);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const load = () =>
            fetch(`${API_BASE}/usage`).then(r => r.json()).then(setU).catch(() => {});
        load();
        const id = setInterval(load, 15_000);
        return () => clearInterval(id);
    }, []);

    const rpdPct = u ? Math.round((u.rpd_used / u.rpd_limit) * 100) : 0;
    const barColor = rpdPct >= 90 ? "bg-destructive" : rpdPct >= 60 ? "bg-yellow-500" : "bg-primary";

    return (
        <div className="relative">
            <button
                onClick={() => setOpen(o => !o)}
                title="Ver uso de API"
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1 transition-colors hover:bg-muted"
            >
                <span className="shrink-0 text-[10px] text-muted-foreground">IA</span>
                <div className="flex flex-1 items-center gap-1.5">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-border">
                        <motion.div
                            className={cn("h-full rounded-full", barColor)}
                            initial={{ width: 0 }}
                            animate={{ width: `${rpdPct}%` }}
                            transition={{ duration: 0.6, ease: EASE_OUT }}
                        />
                    </div>
                    <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                        {u ? `${u.rpd_used}/${u.rpd_limit}` : "—"}
                    </span>
                </div>
            </button>

            {open && u && (
                <>
                    <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: -4 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ duration: 0.15, ease: EASE_OUT }}
                        className="absolute right-0 top-full z-20 mt-1 w-52 rounded-xl border border-border bg-card p-3 shadow-[0_4px_24px_rgba(0,0,0,0.4)]"
                    >
                        <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                            Uso de API Gemini
                        </p>

                        <div className="flex flex-col gap-2.5">
                            {/* RPD */}
                            <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs text-muted-foreground">Requests/día</span>
                                    <span className="text-xs font-medium tabular-nums text-foreground">
                                        {u.rpd_used} / {u.rpd_limit}
                                    </span>
                                </div>
                                <MiniBar used={u.rpd_used} limit={u.rpd_limit}
                                    color={rpdPct >= 90 ? "bg-destructive" : rpdPct >= 60 ? "bg-yellow-500" : "bg-primary"} />
                            </div>

                            {/* RPM */}
                            <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs text-muted-foreground">Requests/min</span>
                                    <span className="text-xs font-medium tabular-nums text-foreground">
                                        {u.rpm_used} / {u.rpm_limit}
                                    </span>
                                </div>
                                <MiniBar used={u.rpm_used} limit={u.rpm_limit}
                                    color={u.rpm_used >= u.rpm_limit ? "bg-destructive" : "bg-blue-500"} />
                            </div>

                            {/* TPM */}
                            <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs text-muted-foreground">Tokens/min</span>
                                    <span className="text-xs font-medium tabular-nums text-foreground">
                                        {fmt(u.tpm_used)} / {fmt(u.tpm_limit)}
                                    </span>
                                </div>
                                <MiniBar used={u.tpm_used} limit={u.tpm_limit}
                                    color={u.tpm_used / u.tpm_limit > 0.8 ? "bg-yellow-500" : "bg-emerald-500"} />
                            </div>
                        </div>

                        {u.rpd_used >= 18 && (
                            <p className="mt-2 rounded-lg bg-destructive/10 px-2 py-1 text-[10px] text-destructive">
                                Límite diario casi alcanzado
                            </p>
                        )}
                    </motion.div>
                </>
            )}
        </div>
    );
}
