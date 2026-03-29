import { initializeApp } from "firebase/app";
import { firebaseConfig } from "./config";
import {
    getDatabase,
    ref,
    push,
    get,
    update,
    remove,
    query,
    orderByChild,
    startAt,
    endAt,
} from "firebase/database";

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

export interface Message {
    text: string;
    sender: string;
    timestamp: number;
    processed: boolean;
    created_at: number;
}

/** Guarda un mensaje en /messages */
export async function saveMessage(data: Omit<Message, "processed" | "created_at">) {
    const messagesRef = ref(db, "messages");
    const newRef = await push(messagesRef, {
        ...data,
        processed: false,
        created_at: Date.now(),
    });
    return newRef.key;
}

/** Devuelve mensajes no procesados de los últimos `windowMs` ms */
export async function getPending(windowMs: number): Promise<Array<Message & { id: string }>> {
    const since = Date.now() - windowMs;
    const messagesRef = ref(db, "messages");
    const q = query(messagesRef, orderByChild("timestamp"), startAt(since));
    const snap = await get(q);

    const result: Array<Message & { id: string }> = [];
    snap.forEach((child) => {
        const val = child.val() as Message;
        if (!val.processed) {
            result.push({ ...val, id: child.key! });
        }
    });
    return result;
}

/** Marca mensajes como procesados */
export async function markProcessed(ids: string[]) {
    const updates: Record<string, boolean> = {};
    for (const id of ids) {
        updates[`messages/${id}/processed`] = true;
    }
    await update(ref(db), updates);
}

/** Borra mensajes procesados con más de 7 días */
export async function deleteOldMessages() {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const messagesRef = ref(db, "messages");
    const q = query(messagesRef, orderByChild("created_at"), endAt(cutoff));
    const snap = await get(q);

    const removals: Promise<void>[] = [];
    snap.forEach((child) => {
        const val = child.val() as Message;
        if (val.processed) {
            removals.push(remove(child.ref));
        }
    });

    await Promise.all(removals);
    console.log(`[cleanup] Eliminados ${removals.length} mensajes antiguos`);
    return removals.length;
}
