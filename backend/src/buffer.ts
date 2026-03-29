import { processBlock } from "./gemini";
import { sanitize, isValid } from "./filter";

const TIMEOUT_MS = 60_000; // 60s sin mensajes nuevos → procesa

interface BufferedMessage {
    text: string;
    timestamp: number;
    rtdbId: string;
}

interface SenderBuffer {
    messages: BufferedMessage[];
    timer: ReturnType<typeof setTimeout> | null;
}

// Buffer en memoria: se reinicia al arrancar el servidor
const buffers = new Map<string, SenderBuffer>();

function getOrCreate(sender: string): SenderBuffer {
    if (!buffers.has(sender)) {
        buffers.set(sender, { messages: [], timer: null });
    }
    return buffers.get(sender)!;
}

function resetTimer(sender: string) {
    const buf = getOrCreate(sender);

    if (buf.timer) clearTimeout(buf.timer);

    buf.timer = setTimeout(async () => {
        await flush(sender);
    }, TIMEOUT_MS);
}

async function flush(sender: string) {
    const buf = buffers.get(sender);
    if (!buf || buf.messages.length === 0) return;

    const messages = [...buf.messages];
    buf.messages = [];
    buf.timer = null;

    const rtdbIds = messages.map((m) => m.rtdbId).filter(Boolean);
    console.log(`\n[buffer] Procesando ${messages.length} msg(s) de "${sender}"`);
    await processBlock(sender, messages, rtdbIds);
}

/**
 * Agrega un mensaje al buffer del sender y reinicia su timer.
 * Si el mensaje no es válido lo ignora silenciosamente.
 */
export function addToBuffer(raw: { text: string; sender: string; timestamp: number; rtdbId: string }) {
    if (!isValid(raw.text)) return;

    const clean = sanitize(raw.text);
    const buf = getOrCreate(raw.sender);
    buf.messages.push({ text: clean, timestamp: raw.timestamp, rtdbId: raw.rtdbId });

    resetTimer(raw.sender);
}

/** Fuerza el procesamiento inmediato de todos los buffers (usado en /analyze manual) */
export async function flushAll() {
    const senders = [...buffers.keys()];
    await Promise.all(senders.map(flush));
}
