import { useCallback, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { ToastContext } from "./useToast";

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);

    const removeToast = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const pushToast = useCallback((message, type = "info", duration = 3500) => {
        const id = Date.now() + Math.random();
        setToasts((prev) => [...prev, { id, message, type }]);
        setTimeout(() => removeToast(id), duration);
    }, [removeToast]);

    return (
        <ToastContext.Provider value={pushToast}>
            {children}
            <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
                {toasts.map((t) => {
                    const styles =
                        t.type === "error"
                            ? "bg-red-500/15 border-red-500/30 text-red-200"
                            : t.type === "success"
                            ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-200"
                            : "bg-[#171a23] border-white/10 text-slate-200";
                    const Icon =
                        t.type === "error"
                            ? AlertCircle
                            : t.type === "success"
                            ? CheckCircle2
                            : Info;
                    return (
                        <div
                            key={t.id}
                            className={`pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border backdrop-blur-md shadow-xl text-[12.5px] max-w-sm ${styles}`}
                        >
                            <Icon size={15} className="shrink-0" />
                            <span className="flex-1 leading-snug">{t.message}</span>
                            <button
                                onClick={() => removeToast(t.id)}
                                className="opacity-70 hover:opacity-100 bg-transparent border-none cursor-pointer text-current p-0"
                            >
                                <X size={13} />
                            </button>
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
}
