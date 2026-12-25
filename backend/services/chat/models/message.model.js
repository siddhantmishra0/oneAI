import mongoose from "mongoose";

const fileSchema = new mongoose.Schema({
    name:String,
    content:String
},{
    _id:false
})

const artifactSchema = new mongoose.Schema({
    id:Number,
    type:String,
    files:[fileSchema],
    title:String
},{
    _id:false
})

const citationSchema = new mongoose.Schema({
    page: Number,
    snippet: String
},{
    _id:false
})

const messageSchema = new mongoose.Schema({
    conversationId:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Conversation",
        index: true
    },
    role:{
        type: String,
        enum:["user","assistant"]
    },
    content:String,
    agent:String,
    images:[String],
    artifacts:[artifactSchema],
    citations:[citationSchema]
},{
    timestamps:true
})


const Message = mongoose.model("Message",messageSchema)

export default Message
