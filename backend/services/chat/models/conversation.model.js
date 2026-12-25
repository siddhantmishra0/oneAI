import mongoose from "mongoose";

const pdfContextSchema = new mongoose.Schema({
    namespace: String,
    fileName: String,
    uploadedAt: Date
}, {
    _id: false
})

const conversationSchema = new mongoose.Schema({
    title:{
        type:String,
        default: "New Chat"
    },
    userId:{
        type: String,
        index: true
    },
    pdfContext: pdfContextSchema
},{
    timestamps:true
})

const Conversation = mongoose.model("Conversation",conversationSchema)

export default Conversation;
