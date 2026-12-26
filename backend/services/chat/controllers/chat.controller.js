import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";

export const createConversation = async(req,res) =>{
    try {
        const userId = req.headers["x-user-id"]
        if (!userId) {
            return res.status(401).json({message:"Unauthorized"})
        }
        const conversation = await Conversation.create({
            userId
        })
        return res.status(200).json(conversation)
    } catch (error) {
        return res.status(500).json({message:`create conversation error ${error}`})
    }
}

export const getConversations = async(req,res) =>{
    try {
        const userId = req.headers["x-user-id"]
        if (!userId) {
            return res.status(401).json({message:"Unauthorized"})
        }
        const conversations = await Conversation.find({
            userId
        }).sort({updatedAt:-1})
        return res.status(200).json(conversations)
    } catch (error) {
        return res.status(500).json({message:`get conversation error ${error}`})
    }
}

export const getConversation = async(req,res) =>{
    try {
        const userId = req.headers["x-user-id"]
        const conversation = await Conversation.findOne({
            _id: req.params.id,
            userId
        })
        if (!conversation) {
            return res.status(404).json({message:"Conversation not found"})
        }
        return res.status(200).json(conversation)
    } catch (error) {
        return res.status(500).json({message:`get conversation error ${error}`})
    }
}

export const updateConversation = async(req,res) =>{
    try {
        const userId = req.headers["x-user-id"]
        const {id,title,pdfContext} = req.body;
        if (!id) {
            return res.status(400).json({message:"Conversation id is required"})
        }
        const update = {}
        if (typeof title === "string" && title.trim()) {
            update.title = title.trim().slice(0, 120)
        }
        if (pdfContext !== undefined) {
            update.pdfContext = pdfContext
        }
        const conversation = await Conversation.findOneAndUpdate(
            { _id: id, userId },
            { $set: update },
            { new: true }
        )
        if (!conversation) {
            return res.status(404).json({message:"Conversation not found"})
        }
        return res.status(200).json(conversation)
    } catch (error) {
        return res.status(500).json({message:`update conversation error ${error}`})
    }
}

export const deleteConversation = async(req,res) =>{
    try {
        const userId = req.headers["x-user-id"]
        const conversation = await Conversation.findOneAndDelete({
            _id: req.params.id,
            userId
        })
        if (!conversation) {
            return res.status(404).json({message:"Conversation not found"})
        }
        await Message.deleteMany({ conversationId: conversation._id })

        const namespace = conversation.pdfContext?.namespace
        if (namespace && process.env.AGENT_SERVICE) {
            fetch(`${process.env.AGENT_SERVICE}/internal/cleanup-namespace`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ namespace })
            }).catch((err) => {
                console.log("Failed to clean up Pinecone namespace:", err.message)
            })
        }

        return res.status(200).json({ success: true, id: conversation._id })
    } catch (error) {
        return res.status(500).json({message:`delete conversation error ${error}`})
    }
}

export const saveMessage = async(req,res) => {
    try {
        const userId = req.headers["x-user-id"]
        const {conversationId,role,content,images,artifacts,citations,agent} = req.body;
        if (userId) {
            const owns = await Conversation.exists({ _id: conversationId, userId })
            if (!owns) {
                return res.status(404).json({message:"Conversation not found"})
            }
        }
        const message = await Message.create({
            conversationId,
            content,
            role,
            agent,
            images,
            artifacts,
            citations
        })
        await Conversation.updateOne({ _id: conversationId }, { $set: { updatedAt: new Date() } })
        return res.status(200).json(message)
    } catch (error) {
        return res.status(500).json({message:`save message error ${error}`})
    }
}

export const getMessages = async(req,res) =>{
    try {
        const userId = req.headers["x-user-id"]
        if (!userId) {
            return res.status(401).json({message:"Unauthorized"})
        }
        const owns = await Conversation.exists({ _id: req.params.conversationId, userId })
        if (!owns) {
            return res.status(404).json({message:"Conversation not found"})
        }
        const messages = await Message.find({
            conversationId:req.params.conversationId
        }).sort({ createdAt: 1 })
        return res.status(200).json(messages)
    } catch (error) {
        return res.status(500).json({message:`get message error ${error}`})
    }
}
