import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { EASE_OUT, API_BASE } from "@/lib/constants";
import { cn } from "@/lib/utils";

type FeedbackType = "success-task" | "success-update" | "no-task" | "rate-limit" | "offline" | "server" | "error";

interface Feedback { type: FeedbackType; count?: number }

function sanitize(text: string) {
    return text.replace(/\s+/g, " ").trim().slice(0, 2000);
}

function shouldAnalyze(text: string) {
    if (text.trim().length < 10) return false;
    const t = text.toLowerCase();
    return (
        t.includes("joseph") || t.includes("revisa") || t.includes("haz") ||
        t.includes("arregla") || t.includes("tarea") || t.includes("asign") ||
        t.includes("urgente") || t.includes("mira") || t.length > 60
    );
}

const FEEDBACK_CONFIG: Record<FeedbackType, { text: (count?: number) => string; color: string }> = {
    "success-task":   { text: (n = 0) => `${n} tarea${n !== 1 ? "s" : ""} guardada${n !== 1 ? "s" : ""} ✓`, color: "text-emerald-500" },
    "success-update": { text: () => "Tareas existentes actualizadas ✓",                                       color: "text-blue-500"    },
    "no-task":        { text: () => "Sin tareas detectadas en este bloque.",                                   color: "text-muted-foreground" },
    "rate-limit":     { text: () => "Límite diario de IA alcanzado. Vuelve mañana.",                          color: "text-destructive" },
    "offline":        { text: () => "Sin conexión a internet. Revisa tu red e intenta de nuevo.",              color: "text-destructive" },
    "server":         { text: () => "El servidor no respondió. ¿Está el backend corriendo?",                  color: "text-destructive" },
    "error":          { text: () => "Error al analizar. Intenta de nuevo.",                                    color: "text-destructive" },
};

export function ManualAnalyze() {
    const [text, setText]       = useState("");
    const [loading, setLoading] = useState(false);
    const [feedback, setFeedback] = useState<Feedback | null>(null);

    const clean      = sanitize(text);
    const canAnalyze = shouldAnalyze(clean) && !loading;

    async function analyze() {
        setLoading(true);
        setFeedback(null);
        try {
            const res = await fetch(`${API_BASE}/analyze`, {
                method:  "POST",
                headers: { "Content-Type": "application/json" },
                body:    JSON.stringify({ text: clean }),
            });

            if (res.status === 429) {
                setFeedback({ type: "rate-limit" });
                return;
            }
            if (res.status >= 500) {
                setFeedback({ type: "server" });
                return;
            }
            if (!res.ok) {
                setFeedback({ type: "error" });
                return;
            }

            const data = await res.json();

            if (data.type === "task") {
                setFeedback({ type: "success-task", count: data.tasks?.length ?? 0 });
                setText("");
            } else if (data.type === "update") {
                setFeedback({ type: "success-update" });
            } else {
                setFeedback({ type: "no-task" });
            }
        } catch (err) {
            if (!navigator.onLine) {
                setFeedback({ type: "offline" });
            } else {
                setFeedback({ type: "server" });
            }
        } finally {
            setLoading(false);
        }
    }

    const cfg = feedback ? FEEDBACK_CONFIG[feedback.type] : null;

    return (
        <div className="flex flex-col gap-3">
            <div className="relative">
                <Textarea
                    placeholder="Pega mensajes que no se capturaron automáticamente…"
                    value={text}
                    onChange={e => { setText(e.target.value); setFeedback(null); }}
                    rows={5}
                    className="resize-none bg-card border-border text-sm placeholder:text-muted-foreground/40 pr-14"
                />
                <span className="absolute bottom-2 right-3 text-[10px] tabular-nums text-muted-foreground/40">
                    {clean.length}/2000
                </span>
            </div>

            {!canAnalyze && text.trim().length > 0 && !loading && !feedback && (
                <p className="text-xs text-muted-foreground/60">
                    El texto necesita más contexto (menciona una tarea, acción, o escribe más de 60 caracteres).
                </p>
            )}

            <Button
                onClick={analyze}
                disabled={!canAnalyze}
                className={cn("w-full transition-all", loading && "opacity-70")}
            >
                {loading ? "Analizando con IA…" : "Analizar con IA"}
            </Button>

            <AnimatePresence>
                {cfg && (
                    <motion.div
                        key={feedback?.type}
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15, ease: EASE_OUT }}
                        className={cn(
                            "flex items-start gap-2 rounded-xl border p-3 text-sm",
                            feedback?.type?.startsWith("success")
                                ? "border-emerald-500/20 bg-emerald-500/5"
                                : feedback?.type === "no-task"
                                    ? "border-border bg-muted/50"
                                    : "border-destructive/20 bg-destructive/5"
                        )}
                    >
                        <span className={cn(
                            "mt-0.5 size-2 shrink-0 rounded-full",
                            feedback?.type?.startsWith("success") ? "bg-emerald-500" :
                            feedback?.type === "no-task" ? "bg-muted-foreground/40" :
                            "bg-destructive"
                        )} />
                        <span className={cn("leading-snug", cfg.color)}>
                            {cfg.text(feedback?.count)}
                        </span>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
