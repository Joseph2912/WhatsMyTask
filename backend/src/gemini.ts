import { GoogleGenAI } from "@google/genai";
import { getFirestore, doc, getDoc, setDoc, updateDoc, increment } from "firebase/firestore";
import { getApps, initializeApp } from "firebase/app";
import { firebaseConfig, GEMINI_API_KEY } from "./config";
import { saveTasks, updateTask, getPendingTasksContext, type Priority, type TaskStatus } from "./firestore";
import { markProcessed } from "./firebase";

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const firestore = getFirestore(app);

const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

const LIMITS = { RPD: 25, RPM: 5, SAFE_RPD: 23, TPM: 250_000 };
const rpmTimestamps: number[] = [];
const tpmLog: { ts: number; tokens: number }[] = [];

// ── Rate limiter ─────────────────────────────────────────────────────────────

function todayKey() {
    return new Date().toISOString().slice(0, 10);
}

async function getRpdCount(): Promise<number> {
    const ref = doc(firestore, "usage", todayKey());
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data().count as number) : 0;
}

async function incrementRpd() {
    const ref = doc(firestore, "usage", todayKey());
    const snap = await getDoc(ref);
    if (snap.exists()) {
        await updateDoc(ref, { count: increment(1) });
    } else {
        await setDoc(ref, { count: 1 });
    }
}

function checkRpm(): boolean {
    const now = Date.now();
    const cutoff = now - 60_000;
    while (rpmTimestamps.length > 0 && rpmTimestamps[0] < cutoff) rpmTimestamps.shift();
    return rpmTimestamps.length < LIMITS.RPM;
}

export async function canCallAI(): Promise<{ ok: boolean; reason?: string }> {
    const rpd = await getRpdCount();
    if (rpd >= LIMITS.SAFE_RPD) return { ok: false, reason: `Límite diario (${rpd}/${LIMITS.RPD})` };
    if (!checkRpm()) return { ok: false, reason: "Límite por minuto (5 RPM)" };
    return { ok: true };
}

function getTpmUsed(): number {
    const cutoff = Date.now() - 60_000;
    while (tpmLog.length > 0 && tpmLog[0].ts < cutoff) tpmLog.shift();
    return tpmLog.reduce((acc, e) => acc + e.tokens, 0);
}

function getRpmUsed(): number {
    const cutoff = Date.now() - 60_000;
    return rpmTimestamps.filter((ts) => ts > cutoff).length;
}

export async function getUsage() {
    return {
        rpd_used: await getRpdCount(),
        rpd_limit: LIMITS.RPD,
        rpm_used: getRpmUsed(),
        rpm_limit: LIMITS.RPM,
        tpm_used: getTpmUsed(),
        tpm_limit: LIMITS.TPM,
    };
}

// ── AI result types ───────────────────────────────────────────────────────────

interface AITask {
    title: string;
    priority: Priority;
    status: TaskStatus;
    context: string;
    assignee?: string;
}

interface AIUpdate {
    action: "cancel" | "done" | "urgent" | "pause" | "reassign";
    id: string;
    assignee?: string; // solo para "reassign"
}

interface AIResult {
    type: "task" | "conversation" | "update";
    tasks: AITask[];
    updates: AIUpdate[];
}

// ── Prompt ────────────────────────────────────────────────────────────────────

function buildPrompt(block: string, pendingTasks: Array<{ id: string; title: string; sender: string }>) {
    const taskList =
        pendingTasks.length > 0
            ? `\nTareas activas actuales (para detección de actualizaciones):\n${pendingTasks.map((t) => `- [${t.id}] "${t.title}" (de ${t.sender})`).join("\n")}\n`
            : "";

    return `Analiza esta conversación de WhatsApp y detecta tareas nuevas o actualizaciones a tareas existentes.
${taskList}
Responde SOLO con JSON válido, sin markdown:
{
  "type": "task" | "conversation" | "update",
  "tasks": [
    {
      "title": "título corto",
      "priority": "low" | "medium" | "high",
      "status": "pending" | "urgent",
      "context": "contexto en una oración",
      "assignee": "nombre si se menciona explícitamente, si no omitir"
    }
  ],
  "updates": [
    {
      "action": "cancel" | "done" | "urgent" | "pause" | "reassign",
      "id": "id de la tarea activa afectada",
      "assignee": "solo para reassign: nuevo responsable"
    }
  ]
}

Reglas:
- status "urgent" SOLO si hay palabras como: urgente, ya, ahora, se cayó, critico, ASAP
- priority "high" si hay importancia alta pero no urgencia inmediata
- Si alguien dice "no hagas esa tarea" / "cancela X" → updates con action "cancel" + id
- Si dicen "cancela todas" / "cancela las demás" / "cancela las otras" / "olvida todo" → genera un update cancel por CADA tarea activa de la lista
- Si dicen "dásela a Juan" / "asígnale a X" → action "reassign" + assignee
- Si dicen "ya lo hice" / "listo" / "terminé" → action "done"
- Si dicen "pausa" / "espera" / "deja eso" / "deja para después" / "hold" → action "pause"
- IMPORTANTE: El patrón "[Nombre] + verbo + objeto" (ej: "Camilo añade un input", "Juan arregla el bug", "María revisa el diseño") es una ASIGNACIÓN DE TAREA, no una observación. Crea la tarea con assignee = ese nombre.
- Si no hay nada accionable → type "conversation", tasks y updates vacíos
- Responde SOLO JSON

Conversación:
${block}`;
}

// ── Main call ─────────────────────────────────────────────────────────────────

/** Filtra bloques que claramente no contienen tareas para no gastar RPD */
function isLikelyActionable(block: string): boolean {
    const t = block.toLowerCase();

    // ── Capa 1: señales fuertes → SIEMPRE pasan, incluso si hay saludo casual ─
    // Van primero para que "como vas ve te cancelo las tareas" no sea bloqueado
    // por el saludo antes de ver "cancelo" y "tareas".
    const strongSignals = [
        // Vocabulario de tarea explícito
        "tarea",
        "urgente",
        "cancela ",
        "cancelo ",
        "cancelen",
        "tienes que",
        "debes ",
        "asap",
        "prioridad",
        "solucion",
        "asigna ",
        "asígnale",
        "dásela",
        "reasigna ",
        "pausa la tarea",
        // Verbos imperativos directos — uno solo es suficiente
        // (Gemini decide si realmente es tarea; el filtro solo elimina lo obvio)
        "agrega ",
        "añade ",
        "añadir",
        "crea ",
        "haz ",
        "arregla ",
        "revisa ",
        "implementa ",
        "actualiz",
        "sube ",
        "quita ",
        "elimina ",
        "cambia ",
        "modifica ",
    ];
    if (strongSignals.some((s) => t.includes(s))) return true;

    // ── Capa 2: marcadores de conversación → skip si no hubo señal fuerte ────
    const conversationMarkers = [
        // Risa / reacción emocional
        "jaja",
        "jeje",
        "jiji",
        "ajaja",
        "xd",
        "lol",
        "lmao",
        "haha",
        "hehe",
        "😂",
        "🤣",
        "😅",
        // Saludos y preguntas de cortesía
        "como vas",
        "como van",
        "como estas",
        "cómo vas",
        "cómo estás",
        "hablame pana",
        "hablame pan",
        "buenas",
        "melos días",
        "buen día",
        // Jerga colombiana de acuerdo/confirmación casual
        "sisas",
        "epa observ",
        // Opinión / discusión
        "me gusta",
        "que bueno",
        "que chevere",
        "genial",
        "gracioso",
        // Incertidumbre / análisis
        "creo que",
        "no sé qué",
        "no se que",
        "de pronto",
        "sería tipo",
        "sería bueno",
        "sería malo",
        "me parece que",
        "lo que vi es",
        // Relato / narración
        "pense que",
        "pensé que",
        "resulta que",
    ];
    if (conversationMarkers.some((m) => t.includes(m))) return false;

    // ── Capa 3: señales débiles → necesitan 2+ para pasar ───────────────────
    const weakSignals = [
        // Contexto técnico (solos pueden ser discusión: "hay un bug", "el fix quedó mal")
        "hay que",
        "deploy",
        "fix",
        "bug",
        // Peticiones informales (solas pueden ser triviales: "porfa mándame el link")
        "porfa",
        "por favor",
        "me ayudas",
        "ayúdame",
        "ayudame",
        "me haces",
        "me puedes",
        "dale y",
        // Sugerencias (solas son conversación: "tendrias que descansar")
        "necesito que",
        "puedes ",
        "podrías ",
        "tendrias que",
        "tendría que",
        "habría que",
    ];
    return weakSignals.filter((s) => t.includes(s)).length >= 2;
}

/** Trunca el bloque si es muy largo para no gastar tokens */
function truncateBlock(block: string, maxChars = 2000): string {
    if (block.length <= maxChars) return block;
    return block.slice(0, maxChars) + `\n[... truncado, ${block.length - maxChars} chars más]`;
}

export async function callGemini(
    block: string,
    pendingTasks: Array<{ id: string; title: string; sender: string }> = [],
): Promise<AIResult | null> {
    const check = await canCallAI();
    if (!check.ok) {
        console.log(`[gemini] Skipped: ${check.reason}`);
        return null;
    }

    try {
        rpmTimestamps.push(Date.now());
        await incrementRpd();

        const safeBlock = truncateBlock(block);
        const prompt = buildPrompt(safeBlock, pendingTasks);

        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
        });

        // Registra tokens usados en el último minuto
        const tokens = response.usageMetadata?.totalTokenCount ?? 0;
        if (tokens > 0) tpmLog.push({ ts: Date.now(), tokens });

        const raw = (response.text ?? "")
            .trim()
            .replace(/^```json\s*/i, "")
            .replace(/```\s*$/, "");
        return JSON.parse(raw) as AIResult;
    } catch (err) {
        console.error("[gemini] Error:", err);
        return null;
    }
}

// ── Sender filter ─────────────────────────────────────────────────────────────

/**
 * Solo procesa mensajes de remitentes permitidos O bloques que mencionen a joseph.
 * Esto evita gastar requests en conversaciones de otros que no son relevantes.
 */
const ALLOWED_SENDERS = [
    "Joseph", // número principal (sin +57 ni espacios para match flexible)
    "gabriel", // chats directos o grupos donde Gabriel es el remitente
    "whatsapp", // mensajes del sistema de WhatsApp
];

// Nombres/handles por los que se referencia a joseph en mensajes de grupo
const JOSEPH_MENTIONS = ["joseph", "@joseph", "pepe", "Joseph"];

function isPermittedBlock(sender: string, block: string): boolean {
    const s = sender.toLowerCase().replace(/[\s+\-()]/g, "");
    const b = block.toLowerCase();

    // Remitente en whitelist
    if (ALLOWED_SENDERS.some((a) => s.includes(a.toLowerCase()))) return true;

    // Cualquier bloque que mencione a joseph (para capturar asignaciones en grupos)
    if (JOSEPH_MENTIONS.some((m) => b.includes(m))) return true;

    return false;
}

// ── Process block ─────────────────────────────────────────────────────────────

export async function processBlock(
    sender: string,
    messages: Array<{ text: string; timestamp: number }>,
    rtdbIds: string[] = [],
) {
    if (messages.length === 0) return;

    const block = messages
        .map((m) => {
            const t = new Date(m.timestamp).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
            return `[${t}] ${m.text}`;
        })
        .join("\n");

    if (!isPermittedBlock(sender, block)) {
        console.log(`[gemini] Skipped (remitente no permitido): "${sender}"`);
        if (rtdbIds.length > 0) await markProcessed(rtdbIds);
        return;
    }

    if (!isLikelyActionable(block)) {
        console.log(`[gemini] Skipped (sin keywords): "${sender}"`);
        if (rtdbIds.length > 0) await markProcessed(rtdbIds);
        return;
    }

    console.log(`[gemini] Analizando bloque de "${sender}":\n${block}`);

    // Pasa las tareas activas como contexto (si falla el índice, continúa sin él)
    let pendingTasks: Array<{ id: string; title: string; sender: string }> = [];
    try {
        pendingTasks = await getPendingTasksContext();
        console.log(`[gemini] Contexto: ${pendingTasks.length} tarea(s) activa(s) cargada(s)`);
    } catch (e) {
        console.warn("[gemini] No se pudo cargar contexto de tareas:", (e as Error).message?.slice(0, 400));
    }
    const result = await callGemini(block, pendingTasks);
    if (!result) return;

    // Crear tareas nuevas
    if (result.tasks && result.tasks.length > 0) {
        const saved = await saveTasks(result.tasks.map((t) => ({ ...t, sender, source_ids: rtdbIds })));
        console.log(`[firestore] ${saved.length} tarea(s) creadas para "${sender}"`);
    }

    // Aplicar actualizaciones a tareas existentes
    if (result.updates && result.updates.length > 0) {
        for (const upd of result.updates) {
            try {
                if (upd.action === "cancel") {
                    await updateTask(upd.id, { status: "cancelled" });
                    console.log(`[firestore] Tarea ${upd.id} cancelada`);
                } else if (upd.action === "done") {
                    await updateTask(upd.id, { status: "done" });
                    console.log(`[firestore] Tarea ${upd.id} marcada como done`);
                } else if (upd.action === "urgent") {
                    await updateTask(upd.id, { status: "urgent" });
                    console.log(`[firestore] Tarea ${upd.id} marcada urgente`);
                } else if (upd.action === "pause") {
                    await updateTask(upd.id, { status: "paused" });
                    console.log(`[firestore] Tarea ${upd.id} pausada`);
                } else if (upd.action === "reassign" && upd.assignee) {
                    await updateTask(upd.id, { assignee: upd.assignee });
                    console.log(`[firestore] Tarea ${upd.id} reasignada a ${upd.assignee}`);
                }
            } catch (e) {
                console.error(`[firestore] Error actualizando ${upd.id}:`, e);
            }
        }
    }

    if (result.type === "conversation") {
        console.log(`[gemini] Solo conversación de "${sender}", sin cambios`);
    }

    if (rtdbIds.length > 0) {
        await markProcessed(rtdbIds);
    }
}
