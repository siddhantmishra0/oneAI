import crypto from "crypto"
import {getAuth} from "firebase-admin/auth"
import {app} from "../config/firebase.js"
import User from "../models/user.model.js"
import redis from "../../../shared/redis/redis.js";

export const login = async (req, res) => {
    try{
        const {token} = req.body;
        const decoded = await getAuth(app).verifyIdToken(token);
        let user = await User.findOne({
            firebaseUID:decoded.uid
        })
        if(!user){
            user  = await User.create({
                firebaseUID:decoded.uid,
                name:decoded.name,
                email:decoded.email,
                avatar:decoded.picture,
            })
        }

        const sessionId = crypto.randomUUID()
        await redis.set(`user-session-${user?._id}`,JSON.stringify(sessionId))
        await redis.set(`session:${sessionId}`, JSON.stringify({
            userID:user._id,
            name:user.name,
            email:user.email,
            avatar:user.avatar,
            plan:user.plan,
            credits:user.credits,
            totalCredits:user.totalCredits,
            planExpiresAt:user.planExpiresAt
        }),"Ex",7*24*60*60)
        res.cookie("session", sessionId, {
            httpOnly:true,
            secure: process.env.COOKIE_SECURE === "true",
            sameSite: process.env.COOKIE_SAMESITE || "strict",
            maxAge:7*24*60*60*1000
        })
        return res.status(200).json(user)
    } catch(err){
        return res.status(500).json({message:`login error ${err}`})
    }
}

export const logout = async(req,res) =>{
    try {
        const sessionId = req.cookies?.session;
        if (sessionId) {
            const rawSession = await redis.get(`session:${sessionId}`);
            if (rawSession) {
                const parsed = JSON.parse(rawSession);
                if (parsed?.userID) {
                    await redis.del(`user-session-${parsed.userID}`);
                }
            }
            await redis.del(`session:${sessionId}`);
        }
        res.clearCookie("session")
        return res.status(200).json({message:"logout success"})
    } catch (error) {
        return res.status(500).json({message:`logout error ${error}`})
    }
}

export const updateUserPayment = async (req,res) => {
    try {
        const {plan,credits,userId} = req.body
        const user = await User.findById(userId)
        if (!user){
            return res.status(404).json({message:"User not found"})
        }
        user.plan = plan
        user.credits += credits
        user.totalCredits += credits
        user.planExpiresAt = new Date(Date.now() + 30*24*60*60*1000)
        await user.save()

        const sessionIdJson = await redis.get(`user-session-${user?._id}`)
        const sessionId = sessionIdJson ? JSON.parse(sessionIdJson) : null

        if (sessionId) {
            await redis.set(`session:${sessionId}`, JSON.stringify({
                userID:user._id,
                name:user.name,
                email:user.email,
                avatar:user.avatar,
                plan:user.plan,
                credits:user.credits,
                totalCredits:user.totalCredits,
                planExpiresAt:user.planExpiresAt
            }),"Ex",7*24*60*60)
        }
        
        return res.status(200).json({success:true})
    } catch (error) {
        return res.status(500).json({message:`update user payment error ${error}`})
    }
}

const AGENT_COST = {
    chat: 1,
    search: 5,
    coding: 10,
    pdf: 10,
    pdfRag: 5,
    ppt: 10,
    image: 10,
    imageAnalyzer: 5
}

const syncUserSession = async (user) => {
    const sessionIdJson = await redis.get(`user-session-${user?._id}`)
    const sessionId = sessionIdJson ? JSON.parse(sessionIdJson) : null

    if (sessionId) {
        await redis.set(`session:${sessionId}`, JSON.stringify({
            userID:user._id,
            name:user.name,
            email:user.email,
            avatar:user.avatar,
            plan:user.plan,
            credits:user.credits,
            totalCredits:user.totalCredits,
            planExpiresAt:user.planExpiresAt
        }),"Ex",7*24*60*60)
    }
}

export const deductCredits = async (req,res) => {
    try {
        const {userId,agent} = req.body
        const requiredCredits = AGENT_COST[agent] || 1;

        const user = await User.findOneAndUpdate(
            { _id: userId, credits: { $gte: requiredCredits } },
            { $inc: { credits: -requiredCredits } },
            { new: true }
        )

        if (!user){
            const exists = await User.exists({ _id: userId })
            if (!exists) {
                return res.status(404).json({message:"User not found"})
            }
            return res.status(402).json({
                message: `Insufficient credits for ${agent} (requires ${requiredCredits}). Please top up your plan.`
            })
        }

        await syncUserSession(user)
        return res.status(200).json({success:true, credits:user.credits, cost:requiredCredits})
    } catch (error) {
        return res.status(500).json({message:`Deduction error ${error}`})
    }
}

export const refundCredits = async (req,res) => {
    try {
        const {userId,agent} = req.body
        const refundAmount = AGENT_COST[agent] || 1;

        const user = await User.findByIdAndUpdate(
            userId,
            { $inc: { credits: refundAmount } },
            { new: true }
        )

        if (!user){
            return res.status(404).json({message:"User not found"})
        }

        await syncUserSession(user)
        return res.status(200).json({success:true, credits:user.credits})
    } catch (error) {
        return res.status(500).json({message:`Refund error ${error}`})
    }
}