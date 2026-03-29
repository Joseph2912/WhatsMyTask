// Patrones de ruido típicos de WhatsApp / notificaciones del sistema
const NOISE_PATTERNS = [
    /\d+\s+mensajes?\s+nuevos?/i,
    /\d+\s+new\s+messages?/i,
    /mensajes?\s+no\s+le[íi]dos?/i,
    /notification/i,
    /^(ok|k|👍|✅|🙏)+$/i,
];

/**
 * Devuelve true si el mensaje vale la pena guardar.
 */
export function isValid(text: unknown): text is string {
    if (typeof text !== "string" || text.trim().length < 3) return false;

    const t = text.trim();
    return !NOISE_PATTERNS.some((re) => re.test(t));
}

/**
 * Limpia el texto antes de mandarlo a la IA:
 * - Elimina caracteres de control y null bytes
 * - Colapsa espacios múltiples
 * - Elimina emojis (conserva ASCII + acentos)
 * - Trunca a 500 chars por mensaje (evita token waste)
 */
export function sanitize(text: string): string {
    return text
        .replace(/[\u0000-\u001F\u007F]/g, " ")          // control chars
        .replace(/[\uD800-\uDFFF]/g, "")                  // surrogate pairs (emojis)
        .replace(/[\u2000-\u206F\u2E00-\u2E7F]/g, " ")   // puntuación especial
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 500);
}

/** Agrupa mensajes por sender para mandar bloques a la IA */
export function groupBySender(
    messages: Array<{ text: string; sender: string | null; timestamp: number }>
): Map<string, Array<{ text: string; timestamp: number }>> {
    const groups = new Map<string, Array<{ text: string; timestamp: number }>>();

    for (const msg of messages) {
        const key = msg.sender ?? "unknown";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push({ text: sanitize(msg.text), timestamp: msg.timestamp });
    }

    return groups;
}

/** Formatea un grupo de mensajes como bloque legible para la IA */
export function formatBlock(
    sender: string,
    msgs: Array<{ text: string; timestamp: number }>
): string {
    const lines = msgs.map((m) => {
        const t = new Date(m.timestamp).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
        return `[${t}] ${m.text}`;
    });
    return `De: ${sender}\n${lines.join("\n")}`;
}
