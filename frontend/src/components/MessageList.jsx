import { useDispatch, useSelector } from 'react-redux'
import MessageBubble from './MessageBubble'
import LoadingAnimation from './LoadingAnimation'
import { useEffect, useRef } from 'react'
import { setDraftPrompt } from '../redux/messageSlice'
import { Sparkles } from 'lucide-react'

const STARTER_PROMPTS = [
    "Write a modern portfolio landing page",
    "Explain Redis caching with examples",
    "Build a Kanban dashboard in HTML/CSS/JS"
]

function MessageList() {
    const { selectedConversation } = useSelector(state => state.conversation)
    const { messages, isLoading, streamStep, activeAgent } = useSelector(state => state.message)
    const dispatch = useDispatch()
    const bottomRef = useRef(null)

    const lastMessageContent = messages[messages.length - 1]?.content

    useEffect(() => {
        requestAnimationFrame(() => {
            bottomRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "end"
            })
        })
    }, [messages?.length, lastMessageContent, isLoading, streamStep?.label])

    const showEmpty = messages.length === 0 || !selectedConversation

    return (
        <div className='flex-1 overflow-y-auto px-6 py-6 space-y-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
            {showEmpty ? (
                <div className='h-full flex flex-col items-center justify-center gap-4 text-center'>
                    <div className='flex flex-col gap-1.5'>
                        <h1 className='text-[20px] font-semibold text-slate-200 tracking-tight'>
                            oneAI
                        </h1>
                        <p className='text-[15px] font-semibold text-slate-400 tracking-tight'>
                            How can I help you?
                        </p>
                        <p className='text-[13px] text-slate-600 max-w-[280px] leading-relaxed'>
                            Ask me anything — code, web search, PDF Q&A with citations, slides, or images.
                        </p>
                    </div>
                    <div className='flex flex-wrap justify-center gap-2 mt-1'>
                        {STARTER_PROMPTS.map((s, idx) => (
                            <button
                                key={idx}
                                onClick={() => dispatch(setDraftPrompt(s))}
                                className='text-[12px] text-slate-400 bg-white/4 border border-white/7 px-3 py-1.5 rounded-lg hover:bg-white/8 hover:text-slate-200 transition-colors duration-150 cursor-pointer'
                            >
                                {s}
                            </button>
                        ))}
                    </div>
                </div>
            ) : (
                <div className='space-y-5'>
                    {messages.map((msg, idx) => (
                        <div key={msg?._id || idx}>
                            <MessageBubble
                                role={msg?.role}
                                content={msg?.content || ""}
                                images={msg?.images || []}
                                citations={msg?.citations || []}
                                agent={msg?.agent}
                            />
                        </div>
                    ))}

                    {isLoading && (
                        <div className='flex flex-col gap-2 items-start'>
                            {(streamStep?.label || activeAgent) && (
                                <div className='inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-[11px] font-medium text-indigo-300'>
                                    <Sparkles size={12} className='animate-pulse' />
                                    {activeAgent && (
                                        <span className='uppercase tracking-wider text-[9.5px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200'>
                                            {activeAgent}
                                        </span>
                                    )}
                                    <span>{streamStep?.label || "Working..."}</span>
                                </div>
                            )}
                            {!lastMessageContent && <LoadingAnimation />}
                        </div>
                    )}
                </div>
            )}
            <div ref={bottomRef} />
        </div>
    )
}

export default MessageList
