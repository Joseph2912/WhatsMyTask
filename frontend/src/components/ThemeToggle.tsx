import { motion } from "framer-motion";
import { useTheme } from "@/components/theme-provider";
import { EASE_OUT } from "@/lib/constants";

export function ThemeToggle() {
    const { theme, setTheme } = useTheme();
    const isDark = theme === "dark";

    return (
        <button
            onClick={() => setTheme(isDark ? "light" : "dark")}
            title={`Cambiar a modo ${isDark ? "claro" : "oscuro"} (D)`}
            className="flex size-8 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-border/80 hover:text-foreground active:scale-95"
        >
            <motion.div
                key={isDark ? "moon" : "sun"}
                initial={{ opacity: 0, rotate: -30, scale: 0.7 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
            >
                {isDark ? (
                    // Moon
                    <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
                        <path d="M2.9 8.3A5.5 5.5 0 0 0 9.7 2c.3 0 .5 0 .8.1A6.5 6.5 0 1 1 2.9 8.3z" fill="currentColor" />
                    </svg>
                ) : (
                    // Sun
                    <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
                        <circle cx="7.5" cy="7.5" r="2.5" fill="currentColor" />
                        <path d="M7.5 1v1.5M7.5 12.5V14M1 7.5h1.5M12.5 7.5H14M2.93 2.93l1.06 1.06M11.01 11.01l1.06 1.06M11.01 3.99l1.06-1.06M2.93 12.07l1.06-1.06" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                )}
            </motion.div>
        </button>
    );
}
