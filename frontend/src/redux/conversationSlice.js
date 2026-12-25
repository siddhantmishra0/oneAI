import { createSlice } from "@reduxjs/toolkit";

const conversationSlice = createSlice({
    name:"conversation",
    initialState:{
        conversations:[],
        selectedConversation:null
    },
    reducers:{
        setConversations:(state,action)=>{
            state.conversations = action.payload
        },
        addConversation:(state,action)=>{
            state.conversations.unshift(action.payload)
        },
        setSelectedConversation:(state,action)=>{
            state.selectedConversation=action.payload
        },
        setConvTitle:(state,action)=>{
            const {title,conversationId} = action.payload
            state.conversations = state.conversations.map((conv) =>
                conv._id == conversationId ? { ...conv, title } : conv
            )
            if(state.selectedConversation?._id==conversationId){
                state.selectedConversation={...state.selectedConversation,title}
            }
        },
        setConvPdfContext:(state,action)=>{
            const {conversationId, pdfContext} = action.payload
            state.conversations = state.conversations.map((conv) =>
                conv._id == conversationId ? { ...conv, pdfContext } : conv
            )
            if(state.selectedConversation?._id==conversationId){
                state.selectedConversation={...state.selectedConversation,pdfContext}
            }
        },
        removeConversation:(state,action)=>{
            const id = action.payload
            state.conversations = state.conversations.filter((conv) => conv._id !== id)
            if (state.selectedConversation?._id === id) {
                state.selectedConversation = null
            }
        }
    }
})

export const {
    setConversations,
    addConversation,
    setSelectedConversation,
    setConvTitle,
    setConvPdfContext,
    removeConversation
} = conversationSlice.actions
export default conversationSlice.reducer
