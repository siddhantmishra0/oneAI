import { Check, Code2, Copy, Download, Eye, PanelRightClose, PanelRightOpen, X } from "lucide-react"
import { useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { AnimatePresence, easeInOut, motion } from "motion/react"
import Editor from "@monaco-editor/react"
import JSZip from "jszip"
import { selectArtifactVersion, updateArtifactFile } from "../redux/messageSlice"
import { useToast } from "./useToast"

function Artifact() {
  const [collapsed, setCollapsed] = useState(false)
  const [tab, setTab] = useState("code")
  const [activeFile, setActiveFile] = useState(0)
  const [copied, setCopied] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const dispatch = useDispatch()
  const toast = useToast()
  const { artifacts, artifactHistory, selectedArtifactIndex } = useSelector(state => state.message)

  if (!artifacts || artifacts.length === 0) return null

  const currentArtifact = artifacts[0]
  const files = currentArtifact?.files || []
  const safeActiveFile = activeFile < files.length ? activeFile : 0
  const file = files[safeActiveFile] || files[0]
  const htmlFile =
    files.find(f => f?.name?.toLowerCase() === "index.html") ||
    files.find(f => f?.name?.toLowerCase().endsWith(".html"))
  const cssContent = files
    .filter(f => f?.name?.toLowerCase().endsWith(".css"))
    .map(f => f?.content || "")
    .join("\n\n")
  const jsContent = files
    .filter(f => /\.(mjs|js)$/i.test(f?.name || ""))
    .map(f => f?.content || "")
    .join("\n\n")
  const canPreview = Boolean(htmlFile)

  // Strip local stylesheet/script references that are inlined below so the sandboxed iframe doesn't log 404s
  const sanitizedHtml = (htmlFile?.content || "")
    .replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](?!https?:\/\/|\/\/)[^"']+["'][^>]*>/gi, "")
    .replace(/<script\b[^>]*src=["'](?!https?:\/\/|\/\/)[^"']+["'][^>]*>\s*<\/script>/gi, "")

  const previewDoc = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>${cssContent}</style>
</head>
<body>
  ${sanitizedHtml}
  <script>${jsContent}</script>
</body>
</html>`

  const handleCopy = async () => {
    await navigator.clipboard.writeText(file?.content || "")
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownloadZip = async () => {
    try {
      const zip = new JSZip()
      for (const f of files) {
        zip.file(f.name, f.content || "")
      }
      const blob = await zip.generateAsync({ type: "blob" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      const safeTitle = (currentArtifact?.title || "oneai-project")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 40) || "oneai-project"
      a.href = url
      a.download = `${safeTitle}.zip`
      a.click()
      URL.revokeObjectURL(url)
      toast("Downloaded project ZIP", "success")
    } catch {
      toast("Failed to create ZIP", "error")
    }
  }

  const detectLanguage = (fileName = "") => {
    const name = fileName.toLowerCase()
    if (name.endsWith(".html")) return "html"
    if (name.endsWith(".css")) return "css"
    if (name.endsWith(".js") || name.endsWith(".jsx")) return "javascript"
    if (name.endsWith(".ts") || name.endsWith(".tsx")) return "typescript"
    if (name.endsWith(".json")) return "json"
    if (name.endsWith(".py")) return "python"
    if (name.endsWith(".java")) return "java"
    if (name.endsWith(".cpp")) return "cpp"
    if (name.endsWith(".c")) return "c"
    return "plaintext"
  }

  const renderPanelContent = (onClose) => {
    if (collapsed) {
      return (
        <div className="hidden lg:flex h-full border border-white/6 bg-[#0d0f14] flex-col items-center py-4 gap-3 shrink-0">
          <button
            className="flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors duration-150 bg-transparent border-none cursor-pointer shrink-0"
            onClick={() => setCollapsed(false)}
          >
            <PanelRightOpen size={16} />
          </button>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div
              className="text-[10px] font-medium text-slate-600 tracking-widest uppercase whitespace-nowrap"
              style={{ writingMode: "vertical-lr", transform: "rotate(180deg)" }}
            >
              {currentArtifact?.title}
            </div>
          </div>
        </div>
      )
    }

    return (
      <div className="flex flex-col h-full bg-[#0d0f14]">
        <div className="h-14 px-3 border-b border-white/6 flex items-center gap-2 shrink-0">
          <button
            className="flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors duration-150 bg-transparent border-none cursor-pointer shrink-0"
            onClick={onClose ?? (() => setCollapsed(true))}
          >
            {onClose ? <X size={15} /> : <PanelRightClose size={16} />}
          </button>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <Code2 className="text-indigo-400 shrink-0" size={13} />
            <div className="text-[12.5px] font-medium text-slate-200 truncate">
              {currentArtifact?.title}
            </div>
          </div>

          {artifactHistory.length > 1 && (
            <select
              value={selectedArtifactIndex}
              onChange={(e) => {
                setActiveFile(0)
                dispatch(selectArtifactVersion(Number(e.target.value)))
              }}
              className="bg-white/5 border border-white/10 text-[11px] text-slate-300 rounded-md px-1.5 py-1 outline-none cursor-pointer"
              title="Switch artifact version"
            >
              {artifactHistory.map((_, idx) => (
                <option key={idx} value={idx} className="bg-[#13151c]">
                  v{idx + 1}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={handleDownloadZip}
            title="Download all files as ZIP"
            className="flex items-center justify-center w-7 h-7 text-slate-400 hover:text-slate-200 hover:bg-white/5 rounded-lg transition-colors duration-150 bg-transparent border-none cursor-pointer shrink-0"
          >
            <Download size={14} />
          </button>

          <button
            onClick={handleCopy}
            title="Copy current file"
            className="flex items-center justify-center w-7 h-7 text-slate-400 hover:text-slate-200 hover:bg-white/5 rounded-lg transition-colors duration-150 bg-transparent border-none cursor-pointer shrink-0"
          >
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </button>

          {canPreview && (
            <div className="flex items-center gap-1 bg-white/4 border border-white/6 p-0.5 rounded-lg shrink-0">
              <button
                className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border-none cursor-pointer transition-colors duration-150 ${tab === "code" ? "bg-indigo-500 text-white" : "bg-transparent text-slate-500 hover:text-slate-200"}`}
                onClick={() => setTab("code")}
              >
                <Code2 size={11} /> Code
              </button>
              <button
                className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border-none cursor-pointer transition-colors duration-150 ${tab === "preview" ? "bg-indigo-500 text-white" : "bg-transparent text-slate-500 hover:text-slate-200"}`}
                onClick={() => setTab("preview")}
              >
                <Eye size={11} /> Preview
              </button>
            </div>
          )}
        </div>

        {tab === "code" && (
          <div className="flex h-auto border-b border-white/6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shrink-0">
            {files.map((f, index) => (
              <button
                key={f?.name || index}
                onClick={() => setActiveFile(index)}
                className={`px-4 py-2.5 text-[11px] font-medium whitespace-nowrap transition-colors duration-150 border-r border-white/5 relative cursor-pointer bg-transparent border-t-0 border-l-0 border-b-0 ${safeActiveFile === index ? "text-indigo-400" : "text-slate-500 hover:text-slate-300"}`}
              >
                {f?.name}
                {safeActiveFile === index && (
                  <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-indigo-500 rounded-t-full" />
                )}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-hidden">
          {(tab === "preview" && canPreview) ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="w-full h-full"
            >
              {/* Sandboxed without allow-same-origin to prevent XSS from generated code */}
              <iframe
                title="preview"
                srcDoc={previewDoc}
                sandbox="allow-scripts"
                className="w-full h-full bg-white border-0"
              />
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="w-full h-full"
            >
              <Editor
                theme="vs-dark"
                language={detectLanguage(file?.name)}
                value={file?.content || ""}
                onChange={(val) => {
                  dispatch(updateArtifactFile({ fileIndex: safeActiveFile, content: val ?? "" }))
                }}
                options={{
                  readOnly: false,
                  minimap: { enabled: false },
                  fontSize: 13,
                  wordWrap: "on",
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                  padding: { top: 16 },
                  lineNumbers: "on",
                  renderLineHighlight: "line"
                }}
              />
            </motion.div>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed bottom-24 right-4 z-40 flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[12px] font-medium shadow-lg shadow-indigo-500/20 border-none cursor-pointer transition-colors duration-150"
      >
        <Code2 size={13} />
        View Code
      </button>
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileOpen(false)}
              className="lg:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              className='lg:hidden fixed inset-y-0 right-0 z-50 w-[88vw] max-w-[420px] border border-white/6 overflow-hidden'
            >
              {renderPanelContent(() => setMobileOpen(false))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <motion.div
        initial={{ width: 500 }}
        animate={{ width: collapsed ? 48 : 500 }}
        transition={{ duration: 0.25, ease: easeInOut }}
        className='hidden lg:flex h-full border border-white/6 flex-col overflow-hidden shrink-0'
      >
        {renderPanelContent()}
      </motion.div>
    </>
  )
}

export default Artifact
