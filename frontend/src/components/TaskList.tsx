import { AnimatePresence, motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import type { Task } from "@/lib/firebase";
import type { ActiveFilters } from "./FiltersPanel";
import { TaskRow } from "./TaskRow";

interface Props {
    tasks: Task[] | null;
    filters: ActiveFilters;
    onDelete: (task: Task) => void;
}

const listVariants = {
    hidden: {},
    visible: { transition: { staggerChildren: 0.04 } },
};

export function TaskList({ tasks, filters, onDelete }: Props) {
    if (tasks === null) {
        return (
            <div className="flex flex-col divide-y divide-border">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex items-start gap-3 px-5 py-4">
                        <Skeleton className="mt-[5px] size-2 shrink-0 rounded-full" />
                        <div className="flex flex-1 flex-col gap-2">
                            <Skeleton className="h-3.5 rounded-md" style={{ width: `${50 + i * 12}%` }} />
                            <Skeleton className="h-3 rounded-md"   style={{ width: `${30 + i * 8}%`  }} />
                            <Skeleton className="h-3 w-20 rounded-md" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    const isEmpty   = tasks.length === 0;
    const hasSearch = filters.search.trim().length > 0;

    if (isEmpty) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center gap-2 py-14 px-6 text-center"
            >
                <p className="text-sm font-medium text-muted-foreground">
                    {hasSearch
                        ? `Sin resultados para "${filters.search}"`
                        : filters.status !== "all"
                            ? "Sin tareas en esta categoría"
                            : "Sin tareas aún"}
                </p>
                {!hasSearch && filters.status === "all" && (
                    <p className="text-xs text-muted-foreground/60">
                        WhatsMyTask analiza tus mensajes cada 60 s
                    </p>
                )}
            </motion.div>
        );
    }

    return (
        <motion.div
            key={filters.status + filters.sort}
            variants={listVariants}
            initial="hidden"
            animate="visible"
            className="flex flex-col"
        >
            <AnimatePresence mode="popLayout">
                {tasks.map((task) => (
                    <TaskRow key={task.id} task={task} onDelete={onDelete} />
                ))}
            </AnimatePresence>
        </motion.div>
    );
}
