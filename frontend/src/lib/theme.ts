import { useEffect, useState } from "react";

type Theme = "dark" | "light";

function getStored(): Theme {
    try {
        const v = localStorage.getItem("theme");
        if (v === "dark" || v === "light") return v;
    } catch {}
    return "dark"; // default dark
}

function apply(theme: Theme) {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("light", theme === "light");
}

export function useTheme() {
    const [theme, setTheme] = useState<Theme>(getStored);

    useEffect(() => {
        apply(theme);
        try { localStorage.setItem("theme", theme); } catch {}
    }, [theme]);

    const toggle = () => setTheme(t => t === "dark" ? "light" : "dark");

    return { theme, toggle };
}
