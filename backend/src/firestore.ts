import { initializeApp, getApps } from "firebase/app";
import { firebaseConfig } from "./config";
import {
    getFirestore,
    collection,
    addDoc,
    updateDoc,
    doc,
    serverTimestamp,
    Timestamp,
    getDocs,
    query,
    where,
    limit,
} from "firebase/firestore";

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const firestore = getFirestore(app);

export type Priority = "low" | "medium" | "high";
export type TaskStatus = "pending" | "urgent" | "in_progress" | "paused" | "done" | "cancelled";

export interface Task {
    title: string;
    priority: Priority;
    status: TaskStatus;
    context: string;
    sender: string;
    assignee?: string;
    source_ids: string[];
    created_at: Timestamp | ReturnType<typeof serverTimestamp>;
    updated_at?: Timestamp | ReturnType<typeof serverTimestamp>;
}

export async function saveTask(data: Omit<Task, "created_at" | "updated_at">) {
    const ref = await addDoc(collection(firestore, "tasks"), {
        ...data,
        created_at: serverTimestamp(),
    });
    return ref.id;
}

export async function saveTasks(tasks: Omit<Task, "created_at" | "updated_at">[]) {
    return Promise.all(tasks.map(saveTask));
}

export async function updateTask(
    id: string,
    fields: Partial<Pick<Task, "status" | "priority" | "assignee" | "title" | "context">>
) {
    await updateDoc(doc(firestore, "tasks", id), {
        ...fields,
        updated_at: serverTimestamp(),
    });
}

/** Devuelve todas las tareas para el reporte diario */
export async function getTasks(): Promise<Array<{ id: string } & Task>> {
    const snap = await getDocs(collection(firestore, "tasks"));
    return snap.docs.map(d => ({ id: d.id, ...(d.data() as Task) }));
}

/** Devuelve las tareas pendientes/urgentes recientes para darle contexto a la IA */
export async function getPendingTasksContext(): Promise<Array<{ id: string; title: string; sender: string }>> {
    const snap = await getDocs(
        query(
            collection(firestore, "tasks"),
            where("status", "in", ["pending", "urgent", "in_progress", "paused"]),
            limit(10)
        )
    );
    return snap.docs.map((d) => ({
        id: d.id,
        title: (d.data() as Task).title,
        sender: (d.data() as Task).sender,
    }));
}
