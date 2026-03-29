import { execSync } from "child_process";
import { GoogleGenAI } from "@google/genai";
import { GEMINI_API_KEY, EOD_GIT_PATHS } from "./config";
import { getTasks, updateTask } from "./firestore";

const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

// ── Git helpers ──────────────────────────────────────────────────────────────

function runGit(cwd: string, cmd: string): string {
    try {
        return execSync(`git ${cmd}`, { cwd, encoding: "utf-8", timeout: 10_000 }).trim();
    } catch {
        return "";
    }
}

function isGitRepo(path: string): boolean {
    return runGit(path, "rev-parse --is-inside-work-tree") === "true";
}

function getGitSummary(repoPath: string): string {
    const repoName = repoPath.split(/[\\/]/).pop() ?? repoPath;

    // Solo commits de hoy — ignora builds, dist, lock files, etc.
    const log = runGit(repoPath, `log --since="midnight" --oneline --no-merges`);
    if (!log) return ""; // Sin commits hoy → se omite este repo

    // Qué archivos reales cambiaron (excluye dist/, build/, lock files)
    const files = runGit(repoPath, `diff --name-only HEAD@{midnight}..HEAD -- . ":(exclude)dist" ":(exclude)build" ":(exclude)*.lock" ":(exclude)package-lock.json"`);

    const parts: string[] = [`[Repo: ${repoName}]`, `Commits:\n${log}`];
    if (files) parts.push(`Archivos modificados:\n${files}`);

    return parts.join("\n");
}

export async function getGitContext(): Promise<string> {
    if (EOD_GIT_PATHS.length === 0) {
        return "(No hay repos configurados — agrega EOD_GIT_PATHS en el .env)";
    }

    const summaries: string[] = [];
    for (const p of EOD_GIT_PATHS) {
        if (!isGitRepo(p)) {
            summaries.push(`[${p}] — No accesible o no es un repo git.`);
            continue;
        }
        const s = getGitSummary(p);
        summaries.push(s || `[${p.split(/[\\/]/).pop()}] — Sin cambios hoy.`);
    }

    return summaries.join("\n\n");
}

// ── Gemini call ──────────────────────────────────────────────────────────────

interface TaskUpdate {
    id: string;
    status: "done" | "in_progress" | "paused" | "cancelled" | "pending";
}

export interface EodResult {
    report: string;
    updates: TaskUpdate[];
}

export async function generateEodReport(): Promise<EodResult> {
    const [gitContext, tasks] = await Promise.all([
        getGitContext(),
        getTasks(),
    ]);

    const activeTasks = tasks.filter(t =>
        ["pending", "urgent", "in_progress", "paused"].includes(t.status)
    );

    const taskList = activeTasks.length > 0
        ? activeTasks.map(t =>
            `- [${t.id}] "${t.title}" (estado: ${t.status}, asignado: ${t.assignee ?? t.sender})`
        ).join("\n")
        : "(Sin tareas activas)";

    const today = new Date().toLocaleDateString("es-CO", {
        weekday: "long", day: "numeric", month: "long", year: "numeric",
    });

    const prompt = `Eres el asistente de productividad de un equipo de desarrollo. Hoy es ${today}.

Analiza el trabajo realizado hoy basándote en el historial de git y la lista de tareas activas.

=== CAMBIOS EN GIT HOY ===
${gitContext}

=== TAREAS ACTIVAS ===
${taskList}

Tu tarea:
1. Identifica qué tareas se trabajaron basándote en los commits y cambios de git.
2. Sugiere actualizaciones de estado para las tareas relevantes:
   - Si commits completan una tarea → "done"
   - Si hay cambios parciales → "in_progress"
   - Si no hay commits pero estaba in_progress → "paused"
3. Genera un reporte de fin de día en español listo para WhatsApp.
   Usa emojis y asteriscos para negritas (*texto*). Incluye qué se hizo, qué quedó pendiente.

Responde SOLO con JSON válido sin markdown:
{
  "report": "texto del reporte listo para WhatsApp",
  "updates": [
    { "id": "id-de-la-tarea", "status": "done" | "in_progress" | "paused" | "cancelled" | "pending" }
  ]
}

Solo incluye en "updates" tareas cuyo estado DEBE cambiar.`;

    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
    });

    const raw = (response.text ?? "")
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/```\s*$/, "");

    const result = JSON.parse(raw) as EodResult;

    // Aplicar actualizaciones a Firestore
    for (const upd of result.updates) {
        try {
            await updateTask(upd.id, { status: upd.status });
            console.log(`[eod] Tarea ${upd.id} → ${upd.status}`);
        } catch (e) {
            console.error(`[eod] Error actualizando ${upd.id}:`, e);
        }
    }

    return result;
}
