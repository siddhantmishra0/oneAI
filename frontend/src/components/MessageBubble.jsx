import { Check, Copy, ExternalLink, FileText, X } from "lucide-react"
import { useState } from "react"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter"
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism"

const SERVER_URL = (import.meta.env.VITE_SERVER_URL || "").replace(/\/$/, "")

const resolveAssetUrl = (url) => {
    if (typeof url === "string" && url.startsWith("/api/")) {
        return `${SERVER_URL}${url}`
    }
    return url
}

function MessageBubble({ role, content, images = [], citations = [], agent }) {
    const [lightBox, setLightBox] = useState(null)
    const [copiedCode, setCopiedCode] = useState("")
    const [activeCitation, setActiveCitation] = useState(null)
    const isUser = role === "user"

    const copyCode = async (code) => {
        await navigator.clipboard.writeText(code)
        setCopiedCode(code)
        setTimeout(() => setCopiedCode(""), 2000)
    }

    return (
        <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
            <div className={`w-fit max-w-[92vw] md:max-w-[74%] px-4 py-2.5 rounded-2xl break-words overflow-hidden leading-relaxed
                ${isUser
                    ? "bg-linear-to-br from-indigo-500 to-violet-700 text-white rounded-tr-sm"
                    : "text-slate-200 rounded-tl-sm"
                }`}>
                {!isUser && agent && (
                    <div className="mb-1.5">
                        <span className="inline-block text-[9.5px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/5 border border-white/8 text-slate-400">
                            {agent}
                        </span>
                    </div>
                )}

                {images.length > 0 && (
                    <div className="flex flex-wrap gap-3 mb-3">
                        {images.map((img, i) => (
                            <img
                                src={img}
                                onClick={() => setLightBox(img)}
                                key={i}
                                loading="lazy"
                                onError={(e) => e.currentTarget.remove()}
                                className="w-40 h-28 rounded-xl object-cover border border-white/10 cursor-zoom-in hover:opacity-90 transition"
                            />
                        ))}
                    </div>
                )}

                <Markdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                        h1: ({ children }) => <h1 className="text-2xl font-bold mt-5 mb-3">{children}</h1>,
                        h2: ({ children }) => <h2 className="text-xl font-semibold mt-4 mb-2">{children}</h2>,
                        h3: ({ children }) => <h3 className="text-lg font-semibold mt-3 mb-2">{children}</h3>,
                        p: ({ children }) => <p className="mb-3 whitespace-pre-wrap break-words last:mb-0">{children}</p>,
                        ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 my-2">{children}</ul>,
                        ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 my-2">{children}</ol>,
                        table: ({ children }) => (
                            <div className="overflow-x-auto my-4">
                                <table className="min-w-full border border-white/10">{children}</table>
                            </div>
                        ),
                        th: ({ children }) => <th className="border border-white/10 bg-white/5 px-3 py-2 text-left">{children}</th>,
                        td: ({ children }) => <td className="border border-white/10 px-3 py-2">{children}</td>,
                        a: ({ href, children }) => (
                            <a
                                href={resolveAssetUrl(href)}
                                target="_blank"
                                rel="noreferrer"
                                className="text-indigo-400 underline inline-flex items-center gap-1"
                            >
                                {children}
                                <ExternalLink size={14} />
                            </a>
                        ),
                        code: ({ className, children }) => {
                            const value = String(children).trim()
                            if (!className) {
                                return (
                                    <code className="px-1.5 py-0.5 rounded bg-white/10 text-indigo-200">
                                        {value}
                                    </code>
                                )
                            }
                            const language = className?.replace("language-", "")
                            return (
                                <div className="my-4 overflow-hidden rounded-xl border border-white/10 bg-[#111318]">
                                    <div className="flex items-center justify-between bg-[#1b1d24] border-b border-white/10 px-4 py-2">
                                        <span className="uppercase text-xs text-slate-400">{language}</span>
                                        <button
                                            className="flex items-center gap-1 text-xs text-slate-300 hover:text-white bg-transparent border-none cursor-pointer"
                                            onClick={() => copyCode(value)}
                                        >
                                            {copiedCode === value ? <><Check size={14} />Copied</> : <><Copy size={14} />Copy</>}
                                        </button>
                                    </div>
                                    <SyntaxHighlighter
                                        language={language}
                                        style={oneDark}
                                        wrapLongLines
                                        showLineNumbers
                                        customStyle={{
                                            margin: 0,
                                            padding: "16px",
                                            background: "#0d1117",
                                            fontSize: "13px"
                                        }}
                                    >
                                        {value}
                                    </SyntaxHighlighter>
                                </div>
                            )
                        },
                        img: ({ src }) => {
                            if (!src) return null
                            const resolved = resolveAssetUrl(src)
                            return (
                                <img
                                    src={resolved}
                                    onClick={() => setLightBox(resolved)}
                                    loading="lazy"
                                    className="w-40 h-28 rounded-xl object-cover border border-white/10 cursor-zoom-in hover:opacity-90 transition"
                                />
                            )
                        }
                    }}
                >
                    {content}
                </Markdown>

                {!isUser && citations.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-white/8">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] uppercase tracking-wider text-slate-500 mr-1">Sources</span>
                            {citations.map((c, idx) => {
                                const isOpen = activeCitation === idx
                                return (
                                    <button
                                        key={idx}
                                        onClick={() => setActiveCitation(isOpen ? null : idx)}
                                        className={`inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full border cursor-pointer transition-colors ${isOpen
                                            ? "bg-indigo-500/20 border-indigo-400/40 text-indigo-200"
                                            : "bg-white/[0.04] border-white/10 text-slate-400 hover:text-slate-200"
                                        }`}
                                    >
                                        <FileText size={10} />
                                        p. {c.page}
                                    </button>
                                )
                            })}
                        </div>
                        {activeCitation !== null && citations[activeCitation] && (
                            <div className="mt-2 p-2.5 rounded-lg bg-white/[0.03] border border-white/8 text-[11.5px] text-slate-300 leading-relaxed">
                                <span className="text-indigo-300 font-medium mr-1">Page {citations[activeCitation].page}:</span>
                                {citations[activeCitation].snippet}...
                            </div>
                        )}
                    </div>
                )}
            </div>

            {lightBox && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6">
                    <button
                        className="absolute top-5 right-5 text-white/80 hover:text-white bg-white/10 rounded-full p-2 border-none cursor-pointer"
                        onClick={() => setLightBox(null)}
                    >
                        <X />
                    </button>
                    <img
                        src={lightBox}
                        className="max-w-[90vw] max-h-[85vh] rounded-2xl border border-white/10 shadow-2xl object-contain"
                    />
                </div>
            )}
        </div>
    )
}

export default MessageBubble
