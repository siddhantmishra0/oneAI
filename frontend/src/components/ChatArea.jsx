import Nav from './Nav'
import MessageList from './MessageList'
import ChatInput from './ChatInput'
import { useEffect, useRef } from 'react'
import { useDispatch, useSelector } from "react-redux"
import getMessages from '../features/getMessages'
import { setArtifactHistory, setMessages } from '../redux/messageSlice'

function ChatArea() {
  const { selectedConversation } = useSelector(state => state.conversation)
  const selectedId = selectedConversation?._id
  const selectedTitle = selectedConversation?.title
  const lastLoadedIdRef = useRef(null)
  const dispatch = useDispatch()

  useEffect(() => {
    if (!selectedId) {
      lastLoadedIdRef.current = null
      dispatch(setMessages([]))
      dispatch(setArtifactHistory([]))
      return
    }
    if (lastLoadedIdRef.current === selectedId) return
    lastLoadedIdRef.current = selectedId
    if (selectedTitle === "New Chat") return

    const getMesg = async () => {
      const data = await getMessages(selectedId)
      const list = Array.isArray(data) ? data : []
      dispatch(setMessages(list))
      const history = list.flatMap((msg) => (Array.isArray(msg.artifacts) ? msg.artifacts : []))
      dispatch(setArtifactHistory(history))
    }
    getMesg()
  }, [selectedId, selectedTitle, dispatch])

  return (
    <div className='flex-1 flex flex-col min-w-0'>
      <Nav />
      <MessageList />
      <ChatInput />
    </div>
  )
}

export default ChatArea
