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
            secure:false,
            sameSite:"strict",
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
        await redis.del(`session:${sessionId}`)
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

export const deductCredits = async (req,res) => {
    try {
        const {userId,agent} = req.body

        const COST = {
            chat:1,
            search:5,
            coding:10,
            pdf:10,
            ppt:10,
            image:10
        }
        const user = await User.findById(userId)
        if (!user){
            return res.status(404).json({message:"User not found"})
        }
        const requiredCredits = COST[agent] || 1;

        if (user.credits < requiredCredits) return res.status(400).json({message:"Insufficient credits"})

        user.credits -= requiredCredits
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
        return res.status(200).json({success:true, credits:user?.credits})
    } catch (error) {
        return res.status(500).json({message:`Deduction error ${error}`})
    }
}