import { useSelector } from 'react-redux'
import { Coins, FileText, MessageSquare } from "lucide-react"

function Nav() {
    const { selectedConversation } = useSelector(state => state.conversation)
    const { messages } = useSelector(state => state.message)
    const { userData } = useSelector(state => state.user)

    return (
        <div className='h-14 flex items-center gap-2.5 px-5 pl-14 lg:pl-5 border-b border-white/6 bg-[#0d0f14] shrink-0'>
            <div className='flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/20 shrink-0'>
                <MessageSquare size={13} className='text-indigo-400' />
            </div>
            <div className='text-[14px] font-semibold text-slate-100 tracking-tight truncate max-w-[40vw]'>
                {selectedConversation?.title || "New Chat"}
            </div>
            <div className='text-[10px] font-medium text-slate-500 bg-white/4 border border-white/6 px-2 py-0.5 rounded-full shrink-0'>
                {messages?.length || 0} Messages
            </div>

            {selectedConversation?.pdfContext?.fileName && (
                <div
                    title={`Active PDF context: ${selectedConversation.pdfContext.fileName}`}
                    className='hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-300 bg-rose-500/10 border border-rose-500/20 px-2.5 py-0.5 rounded-full max-w-[200px] truncate'
                >
                    <FileText size={11} className='shrink-0' />
                    <span className='truncate'>{selectedConversation.pdfContext.fileName}</span>
                </div>
            )}

            <div className='flex-1' />

            {userData && (
                <div
                    title='Remaining credits'
                    className='inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full shrink-0'
                >
                    <Coins size={12} />
                    <span>{userData.credits ?? 0}</span>
                </div>
            )}
        </div>
    )
}

export default Nav
