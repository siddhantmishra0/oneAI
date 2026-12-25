import { createSlice } from "@reduxjs/toolkit";

const messageSlice = createSlice({
    name: "message",
    initialState: {
        messages: [],
        artifacts: [],
        artifactHistory: [],
        selectedArtifactIndex: -1,
        isLoading: false,
        streamStep: null,
        activeAgent: null,
        draftPrompt: ""
    },
    reducers: {
        setMessages: (state, action) => {
            state.messages = action.payload
        },
        addMessage: (state, action) => {
            state.messages.push(action.payload)
        },
        appendToLastMessage: (state, action) => {
            const last = state.messages[state.messages.length - 1]
            if (last && last.role === "assistant") {
                last.content = (last.content || "") + action.payload
            }
        },
        updateLastMessage: (state, action) => {
            const last = state.messages[state.messages.length - 1]
            if (last && last.role === "assistant") {
                Object.assign(last, action.payload)
            }
        },
        setArtifacts: (state, action) => {
            const list = action.payload || []
            state.artifacts = list
            if (list.length > 0) {
                state.artifactHistory = list
                state.selectedArtifactIndex = list.length - 1
            } else {
                state.artifactHistory = []
                state.selectedArtifactIndex = -1
            }
        },
        setArtifactHistory: (state, action) => {
            const history = action.payload || []
            state.artifactHistory = history
            if (history.length > 0) {
                state.selectedArtifactIndex = history.length - 1
                state.artifacts = [history[history.length - 1]]
            } else {
                state.selectedArtifactIndex = -1
                state.artifacts = []
            }
        },
        pushArtifact: (state, action) => {
            const item = action.payload
            if (!item) return
            state.artifactHistory.push(item)
            state.selectedArtifactIndex = state.artifactHistory.length - 1
            state.artifacts = [item]
        },
        selectArtifactVersion: (state, action) => {
            const idx = action.payload
            if (idx >= 0 && idx < state.artifactHistory.length) {
                state.selectedArtifactIndex = idx
                state.artifacts = [state.artifactHistory[idx]]
            }
        },
        updateArtifactFile: (state, action) => {
            const { fileIndex, content } = action.payload
            const active = state.artifacts[0]
            if (active?.files?.[fileIndex]) {
                active.files[fileIndex].content = content
            }
            const historyItem = state.artifactHistory[state.selectedArtifactIndex]
            if (historyItem?.files?.[fileIndex]) {
                historyItem.files[fileIndex].content = content
            }
        },
        setLoading: (state, action) => {
            state.isLoading = action.payload
            if (!action.payload) {
                state.streamStep = null
                state.activeAgent = null
            }
        },
        setStreamStep: (state, action) => {
            state.streamStep = action.payload
        },
        setActiveAgent: (state, action) => {
            state.activeAgent = action.payload
        },
        setDraftPrompt: (state, action) => {
            state.draftPrompt = action.payload
        }
    }
})

export const {
    setMessages,
    addMessage,
    appendToLastMessage,
    updateLastMessage,
    setArtifacts,
    setArtifactHistory,
    pushArtifact,
    selectArtifactVersion,
    updateArtifactFile,
    setLoading,
    setStreamStep,
    setActiveAgent,
    setDraftPrompt
} = messageSlice.actions
export default messageSlice.reducer
