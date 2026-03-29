// Evita que errores async de Firebase crasheen el proceso
process.on("unhandledRejection", (err: unknown, promise: Promise<unknown>) => {
    console.error("[unhandledRejection] Error:", err);
    console.error("[unhandledRejection] Promise:", promise);
});

import express, { Request, Response } from "express";
import cors from "cors";
import path from "path";
import os from "os";
import { isValid, sanitize } from "./filter";
import { saveMessage } from "./firebase";
import { addToBuffer } from "./buffer";
import { callGemini, getUsage } from "./gemini";
import { updateTask, getTasks, saveTasks, getPendingTasksContext } from "./firestore";
import { generateEodReport } from "./eod";
import { startJobs } from "./jobs";

const app = express();
const PORT = 3001;

app.use(cors({ origin: ["http://localhost:5173", "http://localhost:3001"] }));
app.use(express.json());

// Sirve el frontend en prod
app.use(express.static(path.join(__dirname, "../../frontend/dist")));

// ── Ingesta desde Automate ──────────────────────────────────────────────────
app.post("/messages", async (req: Request, res: Response) => {
    const { text, sender, timestamp } = req.body;

    if (!isValid(text)) {
        console.log(`[filter] Ignorado: "${text}"`);
        return res.json({ ignored: true });
    }

    const clean = sanitize(text);
    const ts = typeof timestamp === "number" ? timestamp : Date.now();

    try {
        const id = await saveMessage({ text: clean, sender: sender ?? "unknown", timestamp: ts });
        addToBuffer({ text: clean, sender: sender ?? "unknown", timestamp: ts, rtdbId: id ?? "" });

        const time = new Date().toLocaleTimeString();
        console.log(`[${time}] Guardado (${id}): "${clean}" de ${sender ?? "unknown"}`);
        res.json({ ok: true, id });
    } catch (err) {
        console.error("[error] No se pudo guardar:", err);
        res.status(500).json({ error: "Error guardando mensaje" });
    }
});

// ── Análisis manual desde el frontend ──────────────────────────────────────
app.post("/analyze", async (req: Request, res: Response) => {
    const { text } = req.body;

    if (!text || typeof text !== "string" || text.trim().length < 10) {
        return res.status(400).json({ error: "Texto muy corto o inválido" });
    }

    let pendingTasks: Array<{ id: string; title: string; sender: string }> = [];
    try {
        pendingTasks = await getPendingTasksContext();
    } catch {
        /* continúa sin contexto */
    }

    const result = await callGemini(sanitize(text), pendingTasks);

    if (!result) {
        return res.status(429).json({ error: "Límite de API alcanzado por hoy" });
    }

    // Guardar tareas nuevas
    if (result.tasks && result.tasks.length > 0) {
        await saveTasks(result.tasks.map((t) => ({ ...t, sender: "manual", source_ids: [] })));
    }

    // Aplicar actualizaciones
    if (result.updates && result.updates.length > 0) {
        for (const upd of result.updates) {
            try {
                if (upd.action === "cancel") await updateTask(upd.id, { status: "cancelled" });
                else if (upd.action === "done") await updateTask(upd.id, { status: "done" });
                else if (upd.action === "urgent") await updateTask(upd.id, { status: "urgent" });
                else if (upd.action === "pause") await updateTask(upd.id, { status: "paused" });
                else if (upd.action === "reassign" && upd.assignee)
                    await updateTask(upd.id, { assignee: upd.assignee });
            } catch (e) {
                console.error(`[analyze] Error actualizando ${upd.id}:`, e);
            }
        }
    }

    res.json(result);
});

// ── Actualizar tarea desde el frontend ─────────────────────────────────────
app.patch("/tasks/:id", async (req: Request, res: Response) => {
    const { id } = req.params;
    const { status, priority, assignee, title, context } = req.body;

    const allowed = ["pending", "urgent", "in_progress", "paused", "done", "cancelled"];
    if (status && !allowed.includes(status)) {
        return res.status(400).json({ error: "status inválido" });
    }

    try {
        const fields = Object.fromEntries(
            Object.entries({ status, priority, assignee, title, context }).filter(([, v]) => v !== undefined),
        ) as Parameters<typeof updateTask>[1];
        await updateTask(id, fields);
        res.json({ ok: true });
    } catch (err) {
        console.error("[tasks] Error actualizando:", err);
        res.status(500).json({ error: "Error actualizando tarea" });
    }
});

// ── Reporte EOD ─────────────────────────────────────────────────────────────
app.post("/eod", async (_req: Request, res: Response) => {
    try {
        const result = await generateEodReport();
        res.json(result);
    } catch (err) {
        console.error("[eod] Error:", err);
        res.status(500).json({ error: "Error generando reporte EOD" });
    }
});

// ── Listar tareas (para reporte diario desde Claude Code) ──────────────────
app.get("/tasks", async (_req: Request, res: Response) => {
    try {
        const tasks = await getTasks();
        res.json(tasks);
    } catch (err) {
        res.status(500).json({ error: "Error obteniendo tareas" });
    }
});

// ── Uso de la API ───────────────────────────────────────────────────────────
app.get("/usage", async (_req: Request, res: Response) => {
    const usage = await getUsage();
    res.json(usage);
});

// ── Health check ────────────────────────────────────────────────────────────
app.get("/ping", (_req: Request, res: Response) => {
    res.json({ ok: true });
});

// SPA fallback (React Router)
app.get("*", (_req: Request, res: Response) => {
    res.sendFile(path.join(__dirname, "../../frontend/dist/index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
    const ips = Object.values(os.networkInterfaces())
        .flat()
        .filter((iface) => iface?.family === "IPv4" && !iface.internal)
        .map((iface) => iface?.address);

    console.log(`\nServer running on port ${PORT}`);
    console.log("Automate URL:");
    ips.forEach((ip) => console.log(`  http://${ip}:${PORT}/messages`));
    console.log("");

    startJobs();
});
