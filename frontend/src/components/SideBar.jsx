import {
  Check,
  Coins,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftIcon,
  PanelRight,
  Pencil,
  PenSquare,
  Plus,
  Search,
  Trash2,
  User,
  X
} from "lucide-react"
import { useEffect, useState } from "react"
import { useDispatch, useSelector } from "react-redux"
import { getConversations } from "../features/getConversations";
import {
  removeConversation,
  setConversations,
  setConvTitle,
  setSelectedConversation
} from "../redux/conversationSlice";
import { setArtifactHistory, setMessages } from "../redux/messageSlice";
import { updateConversation } from "../features/updateConversation";
import { deleteConversation } from "../features/deleteConversation";
import logOut from "../features/logOut";
import { setUserdata } from "../redux/userSlice";
import BillingDrawer from "./BillingDrawer";
import { useToast } from "./useToast";

function SideBar() {
  const [collapsed, setCollapsed] = useState(false)
  const [imageError, setImageError] = useState(false)
  const [showBilling, setShowBilling] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [editingId, setEditingId] = useState(null)
  const [editingTitle, setEditingTitle] = useState("")
  const dispatch = useDispatch();
  const toast = useToast();
  const { conversations, selectedConversation } = useSelector(state => state.conversation)
  const { userData } = useSelector(state => state.user)
  const userId = userData?._id || userData?.userID;

  useEffect(() => {
    if (!userId) {
      dispatch(setConversations([]));
      return;
    }
    const getConv = async () => {
      const data = await getConversations();
      dispatch(setConversations(Array.isArray(data) ? data : []));
    }
    getConv();
  }, [userId, dispatch])

  const handleNewChat = () => {
    dispatch(setSelectedConversation(null));
    dispatch(setMessages([]));
    dispatch(setArtifactHistory([]));
    setMobileOpen(false);
  }

  const handleSelectConversation = (conv) => {
    if (editingId === conv?._id) return;
    dispatch(setSelectedConversation(conv));
    setMobileOpen(false);
  }

  const startRename = (e, conv) => {
    e.stopPropagation();
    setEditingId(conv._id);
    setEditingTitle(conv.title || "");
  }

  const submitRename = async (e, id) => {
    e.stopPropagation();
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    const updated = await updateConversation({ id, title: trimmed });
    if (updated?._id) {
      dispatch(setConvTitle({ conversationId: id, title: trimmed }));
      toast("Conversation renamed", "success");
    } else {
      toast("Failed to rename conversation", "error");
    }
    setEditingId(null);
  }

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    const res = await deleteConversation(id);
    if (res?.success) {
      dispatch(removeConversation(id));
      if (selectedConversation?._id === id) {
        dispatch(setMessages([]));
        dispatch(setArtifactHistory([]));
      }
      toast("Conversation deleted", "success");
    } else {
      toast("Failed to delete conversation", "error");
    }
  }

  const filteredConversations = conversations.filter((conv) =>
    (conv?.title || "New Chat").toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const planLabel = userData?.plan || "free";

  if (collapsed) {
    return (
      <div className="hidden lg:flex flex-col items-center w-[56px] h-screen bg-[#0d0f14] border-r border-white/6 py-4 gap-1 shrink-0">
        <button
          className="flex items-center justify-center w-9 h-9 rounded-xl text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors duration-150 bg-transparent border-none cursor-pointer mb-1"
          onClick={() => setCollapsed(false)}
          title="Expand sidebar"
        >
          <PanelRight />
        </button>
        <button
          className="flex items-center justify-center w-9 h-9 rounded-xl text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors duration-150 bg-transparent border-none cursor-pointer"
          onClick={handleNewChat}
          title="New chat"
        >
          <Plus size={17} />
        </button>
        <div className="flex-1 overflow-y-auto px-2.5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pt-5">
          {conversations.map((conv) => {
            const isActive = selectedConversation?._id == conv?._id
            return (
              <div
                key={conv?._id}
                onClick={() => handleSelectConversation(conv)}
                title={conv?.title || "New Chat"}
                className={`flex items-center gap-2.5 cursor-pointer mb-0.5 px-3 py-2.5 rounded-[10px] border transition-colors duration-150 ${isActive ? "bg-indigo-500/10 border-indigo-500/[0.18]" : "bg-transparent border-transparent"}`}
              >
                <div className={`flex items-center justify-center shrink-0 w-[28px] h-[28px] rounded-lg transition-colors duration-150 ${isActive ? "bg-indigo-500/15 text-indigo-400" : "bg-white/[0.05] text-slate-500"}`}>
                  <MessageSquare size={13} />
                </div>
              </div>
            )
          })}
        </div>

        <div className="relative shrink-0">
          {(userData?.avatar && !imageError) ? (
            <img
              className="w-9 h-9 rounded-[10px] object-cover border-2 border-indigo-500/25"
              src={userData?.avatar}
              alt="User avatar"
              onError={() => setImageError(true)}
            />
          ) : (
            <div className="w-9 h-9 rounded-[10px] bg-white/6 flex items-center justify-center">
              <User size={15} className="text-slate-400" />
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      <button
        className="lg:hidden fixed top-3.5 left-4 z-50 flex items-center justify-center w-8 h-8 rounded-lg bg-[#0d0f14] border border-white/6 text-slate-400 hover:text-slate-200 transition-colors duration-150 cursor-pointer"
        onClick={() => setMobileOpen(true)}
      >
        <Menu size={14} />
      </button>
      {mobileOpen && (
        <div onClick={() => setMobileOpen(false)} className="lg:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" />
      )}
      <div className={`fixed lg:static inset-y-0 left-0 z-50 w-67.5 h-screen shrink-0 bg-[#0d0f14] border-r border-white/6 transition-transform duration-250 ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        <div className='flex flex-col h-full'>
          <div className='flex items-center gap-2.5 px-4 py-4 border-b border-white/6'>
            <div
              className='hidden lg:flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors duration-150 bg-transparent border-none cursor-pointer'
              onClick={() => setCollapsed(true)}
            >
              <PanelLeftIcon />
            </div>
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden flex items-center justify-between w-7 h-7 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors duration-150 bg-transparent border-none cursor-pointer"
            >
              <X />
            </button>
            <span className="text-[16px] font-semibold text-slate-100 tracking-tight flex-1">
              oneAI
            </span>
            <span className="text-[10px] font-medium uppercase text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-full tracking-wide">
              {planLabel}
            </span>
            <button
              className="flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors duration-150 bg-transparent border-none cursor-pointer"
              onClick={handleNewChat}
              title="New chat"
            >
              <PenSquare size={14} />
            </button>
          </div>

          <div className="px-4 pt-4 pb-2 space-y-2">
            <button
              className="w-full flex items-center justify-center gap-2 text-sm font-medium text-white bg-linear-to-br from-indigo-500 to-violet-700 rounded-xl py-2.5 border-none cursor-pointer hover:opacity-90 transition-opacity duration-150"
              onClick={handleNewChat}
            >
              <Plus size={15} />
              New Chat
            </button>

            {conversations.length > 0 && (
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search chats..."
                  className="w-full bg-white/[0.04] border border-white/[0.06] rounded-lg pl-8 pr-3 py-1.5 text-[12px] text-slate-200 placeholder:text-slate-600 outline-none focus:border-indigo-500/40"
                />
              </div>
            )}
          </div>

          <div className="px-5 py-2 pb-1.5 text-[10.5px] font-semibold uppercase tracking-widest text-slate-600">
            {filteredConversations.length === 0
              ? (searchQuery ? "No matching chats" : "No recent conversations")
              : "RECENTS"}
          </div>

          <div className="flex-1 overflow-y-auto px-2.5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {filteredConversations.map((conv) => {
              const isActive = selectedConversation?._id == conv?._id
              const isEditing = editingId === conv?._id
              return (
                <div
                  key={conv?._id}
                  onClick={() => handleSelectConversation(conv)}
                  className={`group flex items-center gap-2.5 cursor-pointer mb-0.5 px-3 py-2 rounded-[10px] border transition-colors duration-150 ${isActive ? "bg-indigo-500/10 border-indigo-500/[0.18]" : "bg-transparent border-transparent hover:bg-white/[0.03]"}`}
                >
                  <div className={`flex items-center justify-center shrink-0 w-[26px] h-[26px] rounded-lg transition-colors duration-150 ${isActive ? "bg-indigo-500/15 text-indigo-400" : "bg-white/[0.05] text-slate-500"}`}>
                    <MessageSquare size={12} />
                  </div>

                  {isEditing ? (
                    <form
                      onSubmit={(e) => submitRename(e, conv._id)}
                      onClick={(e) => e.stopPropagation()}
                      className="flex-1 flex items-center gap-1 min-w-0"
                    >
                      <input
                        autoFocus
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        className="flex-1 min-w-0 bg-white/10 text-slate-100 text-[12px] px-2 py-0.5 rounded outline-none border border-indigo-500/40"
                      />
                      <button type="submit" className="text-emerald-400 hover:text-emerald-300 bg-transparent border-none cursor-pointer p-0.5">
                        <Check size={13} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <span className={`flex-1 text-[13px] font-medium truncate ${isActive ? "text-slate-100" : "text-slate-300"}`}>
                        {conv?.title || "New Chat"}
                      </span>
                      <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                        <button
                          onClick={(e) => startRename(e, conv)}
                          title="Rename"
                          className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-white/10 bg-transparent border-none cursor-pointer"
                        >
                          <Pencil size={11} />
                        </button>
                        <button
                          onClick={(e) => handleDelete(e, conv._id)}
                          title="Delete"
                          className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 bg-transparent border-none cursor-pointer"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>

          <div className="mx-2.5 h-px bg-white/[0.06]" />
          <div className="px-3.5 py-3.5">
            {userData ? (
              <div className="flex items-center gap-2.5 cursor-pointer rounded-xl px-3 py-2.5 hover:bg-white/[0.05] transition-colors duration-150">
                <div className="relative shrink-0">
                  {(userData?.avatar && !imageError) ? (
                    <img
                      className="w-9 h-9 rounded-[10px] object-cover border-2 border-indigo-500/25"
                      src={userData?.avatar}
                      alt="User avatar"
                      onError={() => setImageError(true)}
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-[10px] bg-white/6 flex items-center justify-center">
                      <User size={15} className="text-slate-400" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13.5px] font-semibold text-slate-100 truncate">
                    {userData?.name || "User"}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-px capitalize">
                    {planLabel} · {userData?.credits ?? 0} credits
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => setShowBilling(true)}
                    title="Credits & Billing"
                    className="flex items-center justify-center w-7 h-7 rounded-[7px] border-none bg-transparent text-amber-500 cursor-pointer hover:bg-white/8 hover:text-amber-300 transition-all duration-150"
                  >
                    <Coins size={16} />
                  </button>
                  <button
                    title="Log out"
                    className="flex items-center justify-center w-7 h-7 rounded-[7px] border-none bg-transparent text-slate-500 cursor-pointer hover:bg-white/8 hover:text-slate-200 transition-all duration-150"
                    onClick={async () => {
                      await logOut();
                      dispatch(setUserdata(null));
                      dispatch(setSelectedConversation(null));
                      dispatch(setMessages([]));
                      dispatch(setArtifactHistory([]));
                    }}
                  >
                    <LogOut size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <button className="w-full flex items-center justify-center gap-2 text-sm font-medium text-slate-200 bg-white/8 rounded-xl py-[11px] cursor-pointer hover:bg-white/10 transition-colors duration-150">
                Login
              </button>
            )}
          </div>
        </div>
      </div>
      <BillingDrawer open={showBilling} onClose={() => setShowBilling(false)} />
    </>
  )
}

export default SideBar
