import { Code2, FileText, Globe, ImageIcon, MessageSquare, Mic, MicOff, Paperclip, Presentation, Send, X, Zap } from "lucide-react"
import { useRef, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import sendMessageStream from "../features/sendMessageStream"
import {
    addMessage,
    appendToLastMessage,
    pushArtifact,
    setActiveAgent,
    setDraftPrompt,
    setLoading,
    setStreamStep,
    updateLastMessage
} from "../redux/messageSlice"
import { createConversation } from "../features/createConversation"
import {
    addConversation,
    setConvPdfContext,
    setConvTitle,
    setSelectedConversation
} from "../redux/conversationSlice"
import { updateConversation } from "../features/updateConversation"
import { updateCredits } from "../redux/userSlice"
import { useToast } from "./useToast"

const AGENTS = [
    { id: "auto", icon: Zap, label: "Auto" },
    { id: "chat", icon: MessageSquare, label: "Chat" },
    { id: "coding", icon: Code2, label: "Coding" },
    { id: "pdf", icon: FileText, label: "PDF" },
    { id: "ppt", icon: Presentation, label: "PPT" },
    { id: "image", icon: ImageIcon, label: "Image" },
    { id: "search", icon: Globe, label: "Search" }
]

function ChatInput() {
    const [selectedAgent, setSelectedAgent] = useState("Auto")
    const [selectedFile, setSelectedFile] = useState(null)
    const [isListening, setIsListening] = useState(false)
    const fileRef = useRef(null)
    const recognitionRef = useRef(null)
    const { selectedConversation } = useSelector(state => state.conversation)
    const { isLoading, draftPrompt } = useSelector(state => state.message)
    const dispatch = useDispatch()
    const toast = useToast()

    const handleSendMessage = async () => {
        const promptText = draftPrompt.trim()
        if (!promptText || isLoading) return

        dispatch(setLoading(true))
        dispatch(setStreamStep({ stage: "starting", label: "Preparing request..." }))

        try {
            let conversation = selectedConversation
            if (!conversation) {
                const conv = await createConversation()
                if (!conv?._id) {
                    toast("Failed to start conversation", "error")
                    dispatch(setLoading(false))
                    return
                }
                dispatch(setSelectedConversation(conv))
                dispatch(addConversation(conv))
                conversation = conv
            }

            if (conversation.title === "New Chat") {
                const title = promptText.slice(0, 60)
                await updateConversation({ id: conversation._id, title })
                dispatch(setConvTitle({ conversationId: conversation._id, title }))
            }

            const formData = new FormData()
            formData.append("prompt", promptText)
            formData.append("conversationId", conversation._id)
            formData.append("agent", selectedAgent.toLowerCase())
            if (selectedFile) {
                formData.append("file", selectedFile)
            }

            dispatch(addMessage({ role: "user", content: promptText }))
            dispatch(addMessage({ role: "assistant", content: "", images: [], citations: [] }))
            dispatch(setDraftPrompt(""))
            setSelectedFile(null)
            if (fileRef.current) fileRef.current.value = ""

            let receivedAnyToken = false
            await sendMessageStream(formData, {
                onStep: (step) => dispatch(setStreamStep(step)),
                onAgent: ({ agent }) => {
                    dispatch(setActiveAgent(agent))
                    dispatch(updateLastMessage({ agent }))
                },
                onToken: (text) => {
                    receivedAnyToken = true
                    dispatch(appendToLastMessage(text))
                },
                onDone: (data) => {
                    dispatch(updateLastMessage({
                        ...(receivedAnyToken ? {} : { content: data?.answer || "" }),
                        agent: data?.agent,
                        images: data?.images || [],
                        citations: data?.citations || [],
                        artifacts: data?.artifacts || []
                    }))
                    if (Array.isArray(data?.artifacts) && data.artifacts.length > 0) {
                        for (const art of data.artifacts) {
                            dispatch(pushArtifact(art))
                        }
                    }
                    if (data?.pdfContext) {
                        dispatch(setConvPdfContext({
                            conversationId: conversation._id,
                            pdfContext: data.pdfContext
                        }))
                    }
                    if (typeof data?.credits === "number") {
                        dispatch(updateCredits(data.credits))
                    }
                },
                onError: (msg) => {
                    toast(msg, "error")
                    dispatch(updateLastMessage({ content: `⚠️ ${msg}` }))
                }
            })
        } catch (err) {
            toast(err?.message || "Failed to send message", "error")
            dispatch(updateLastMessage({ content: "⚠️ Something went wrong. Please try again." }))
        } finally {
            dispatch(setLoading(false))
        }
    }

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault()
            handleSendMessage()
        }
    }

    const toggleVoiceInput = () => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
        if (!SpeechRecognition) {
            toast("Voice input isn't supported in this browser", "info")
            return
        }
        if (isListening && recognitionRef.current) {
            recognitionRef.current.stop()
            setIsListening(false)
            return
        }
        const recognition = new SpeechRecognition()
        recognition.lang = "en-US"
        recognition.interimResults = false
        recognition.onresult = (event) => {
            const transcript = event.results?.[0]?.[0]?.transcript
            if (transcript) {
                dispatch(setDraftPrompt(draftPrompt ? `${draftPrompt} ${transcript}` : transcript))
            }
        }
        recognition.onerror = () => {
            setIsListening(false)
            toast("Could not capture voice input", "error")
        }
        recognition.onend = () => setIsListening(false)
        recognitionRef.current = recognition
        recognition.start()
        setIsListening(true)
    }

    return (
        <div className='w-full overflow-hidden px-3 md:px-5 py-4 border-t border-white/6 bg-[#0d0f14]'>
            <div className='flex flex-col gap-2 bg-white/3 border border-white/7 rounded-2xl px-4 pt-3.5 pb-3'>
                <div className="flex w-full gap-2 pr-2 flex-wrap">
                    {AGENTS.map((agent) => {
                        const isActive = selectedAgent === agent.label
                        const Icon = agent.icon
                        return (
                            <div
                                key={agent.id}
                                onClick={() => setSelectedAgent(agent.label)}
                                className={`flex-shrink-0 cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all
                                    ${isActive
                                        ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white border-transparent shadow-[0_1px_8px_rgba(99,102,241,.35)]"
                                        : "bg-white/3 text-slate-400 border-white/6 hover:border-white/15"
                                    }`}
                            >
                                <Icon size={13} className={isActive ? "text-white" : "text-slate-500"} />
                                {agent.label}
                            </div>
                        )
                    })}
                </div>

                {selectedFile && (
                    <div className="my-2">
                        <div className="inline-flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/4 px-3 py-2">
                            {selectedFile?.type === "application/pdf" ? (
                                <FileText size={16} className="text-rose-400" />
                            ) : (
                                selectedFile?.type.startsWith("image/") && (
                                    <img
                                        src={URL.createObjectURL(selectedFile)}
                                        alt="Preview"
                                        className="h-9 w-9 rounded-lg object-cover"
                                    />
                                )
                            )}
                            <div>
                                <p className="text-xs text-white">{selectedFile?.name}</p>
                                <p className="text-[10px] text-slate-500">{Math.ceil(selectedFile.size / 1024)} KB</p>
                            </div>
                            <button
                                className="ml-2 bg-transparent border-none cursor-pointer"
                                onClick={() => {
                                    setSelectedFile(null)
                                    if (fileRef.current) fileRef.current.value = ""
                                }}
                            >
                                <X size={14} className="text-slate-500 hover:text-white" />
                            </button>
                        </div>
                    </div>
                )}

                <textarea
                    placeholder="Ask anything... (Enter to send, Shift+Enter for new line)"
                    onChange={(e) => dispatch(setDraftPrompt(e.target.value))}
                    onKeyDown={handleKeyDown}
                    value={draftPrompt}
                    disabled={isLoading}
                    className="w-full bg-transparent outline-none resize-none text-[14px] text-slate-200 placeholder:text-slate-600 leading-relaxed [scrollbar-width:none] [&::-webkit-scrollbar]:hidden disabled:opacity-50"
                    rows={3}
                />

                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                        <input
                            type="file"
                            accept=".pdf,image/*"
                            hidden
                            ref={fileRef}
                            onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) setSelectedFile(file)
                            }}
                        />
                        <button
                            title="Attach PDF or image"
                            className="flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-all duration-150 bg-transparent border-none cursor-pointer"
                            onClick={() => fileRef.current?.click()}
                        >
                            <Paperclip size={16} />
                        </button>
                        <button
                            title={isListening ? "Stop voice input" : "Voice input"}
                            onClick={toggleVoiceInput}
                            className={`flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-150 bg-transparent border-none cursor-pointer ${isListening ? "text-rose-400 bg-rose-500/15 animate-pulse" : "text-slate-500 hover:text-slate-200 hover:bg-white/5"}`}
                        >
                            {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                        </button>
                    </div>
                    <button
                        disabled={!draftPrompt.trim() || isLoading}
                        onClick={handleSendMessage}
                        className={`flex items-center justify-center w-8 h-8 rounded-lg border-none transition-all duration-150 ${draftPrompt.trim() && !isLoading ? "bg-linear-to-br from-indigo-500 to-violet-700 hover:opacity-90 text-white cursor-pointer" : "bg-white/5 text-slate-600 cursor-not-allowed"}`}
                    >
                        <Send size={15} />
                    </button>
                </div>
            </div>
        </div>
    )
}

export default ChatInput
