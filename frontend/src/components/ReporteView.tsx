import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { API_BASE } from "@/lib/constants";

interface TaskUpdate {
    id: string;
    status: string;
}

export function ReporteView() {
    const [report, setReport] = useState<string | null>(null);
    const [updates, setUpdates] = useState<TaskUpdate[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    async function handleGenerar() {
        setLoading(true);
        setError(null);
        setReport(null);
        setUpdates([]);
        try {
            const res = await fetch(`${API_BASE}/eod`, { method: "POST" });
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error((body as { error?: string }).error ?? `Error ${res.status}`);
            }
            const data = await res.json() as { report: string; updates: TaskUpdate[] };
            setReport(data.report);
            setUpdates(data.updates ?? []);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Error desconocido");
        } finally {
            setLoading(false);
        }
    }

    async function handleCopiar() {
        if (!report) return;
        await navigator.clipboard.writeText(report);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
                <p className="mb-1 text-sm font-medium">Reporte del día</p>
                <p className="mb-4 text-xs text-muted-foreground">
                    Analiza los commits de hoy y genera un resumen listo para WhatsApp.
                    También actualiza el estado de las tareas automáticamente.
                </p>

                <div className="flex gap-2">
                    <Button onClick={handleGenerar} size="sm" disabled={loading}>
                        {loading ? "Analizando…" : "Generar reporte"}
                    </Button>
                    {report && (
                        <Button onClick={handleCopiar} variant="outline" size="sm">
                            {copied ? "Copiado" : "Copiar"}
                        </Button>
                    )}
                </div>

                {error && (
                    <p className="mt-3 text-xs text-destructive">{error}</p>
                )}
            </div>

            {updates.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                        Tareas actualizadas ({updates.length})
                    </p>
                    <ul className="flex flex-col gap-1">
                        {updates.map(u => (
                            <li key={u.id} className="text-xs">
                                <span className="font-mono text-muted-foreground">{u.id.slice(0, 8)}…</span>
                                {" → "}
                                <span className="font-medium">{u.status}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {report && (
                <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
                    <Textarea
                        readOnly
                        value={report}
                        className="min-h-64 font-mono text-xs resize-none"
                        onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                    />
                </div>
            )}
        </div>
    );
}
