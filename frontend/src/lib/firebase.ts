import { initializeApp, getApps } from "firebase/app";
import {
    getFirestore,
    collection,
    query,
    orderBy,
    onSnapshot,
    doc,
    updateDoc,
    deleteDoc,
    serverTimestamp,
} from "firebase/firestore";

const firebaseConfig = {
    apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    databaseURL:       import.meta.env.VITE_FIREBASE_DATABASE_URL,
    projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId:             import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app);

export type Priority = "low" | "medium" | "high";
export type TaskStatus = "pending" | "urgent" | "in_progress" | "paused" | "done" | "cancelled";

export interface Task {
    id: string;
    title: string;
    priority: Priority;
    status: TaskStatus;
    context: string;
    sender: string;
    assignee?: string;
    source_ids: string[];
    created_at: { seconds: number } | null;
    updated_at?: { seconds: number } | null;
}

export function subscribeTasks(
    cb: (tasks: Task[]) => void,
    onError?: (err: Error) => void
) {
    const q = query(collection(db, "tasks"), orderBy("created_at", "desc"));
    return onSnapshot(
        q,
        (snap) => {
            const tasks = snap.docs.map((d) => ({
                id: d.id,
                status: "pending" as TaskStatus,
                ...d.data(),
            } as Task));
            cb(tasks);
        },
        (err) => {
            console.error("[Firestore] onSnapshot error:", err);
            onError?.(err);
        }
    );
}

export async function updateTaskStatus(id: string, status: TaskStatus) {
    await updateDoc(doc(db, "tasks", id), { status, updated_at: serverTimestamp() });
}

export async function deleteTask(id: string) {
    await deleteDoc(doc(db, "tasks", id));
}
