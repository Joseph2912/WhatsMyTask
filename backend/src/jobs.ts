import cron from "node-cron";
import { deleteOldMessages } from "./firebase";

/** Arranca jobs de mantenimiento (el batch ya no usa cron — usa buffer.ts) */
export function startJobs() {
    // Limpieza RTDB los domingos a las 3am
    cron.schedule("0 3 * * 0", () => {
        deleteOldMessages().catch((err) => console.error("[cleanup] Error:", err));
    });

    console.log("[jobs] Cleanup RTDB domingos 3am");
}
