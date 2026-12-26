import crypto from "crypto"
import { getAuth } from "firebase-admin/auth"
import { app } from "../config/firebase.js"
import User from "../models/user.model.js"
import redis from "../../../shared/redis/redis.js";

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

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

const buildSessionUser = (user) => ({
    _id: user._id,
    userID: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    plan: user.plan,
    credits: user.credits,
    totalCredits: user.totalCredits,
    planExpiresAt: user.planExpiresAt
})

const syncUserSession = async (user) => {
    const payload = JSON.stringify(buildSessionUser(user))
    const setKey = `user-sessions:${user._id}`
    const sessionIds = new Set(await redis.smembers(setKey))

    // Backwards compatibility with any legacy single-session key
    const legacyJson = await redis.get(`user-session-${user._id}`)
    if (legacyJson) {
        try {
            const legacyId = JSON.parse(legacyJson)
            if (legacyId) sessionIds.add(legacyId)
        } catch {
            // ignore malformed legacy entry
        }
    }

    for (const sessionId of sessionIds) {
        const exists = await redis.exists(`session:${sessionId}`)
        if (exists) {
            await redis.set(`session:${sessionId}`, payload, "EX", SESSION_TTL_SECONDS)
        } else {
            await redis.srem(setKey, sessionId)
        }
    }
    if (sessionIds.size > 0) {
        await redis.expire(setKey, SESSION_TTL_SECONDS)
    }
}

export const login = async (req, res) => {
    try {
        const { token } = req.body;
        const decoded = await getAuth(app).verifyIdToken(token);
        let user = await User.findOne({ firebaseUID: decoded.uid })
        if (!user) {
            user = await User.create({
                firebaseUID: decoded.uid,
                name: decoded.name,
                email: decoded.email,
                avatar: decoded.picture,
            })
        }

        const sessionId = crypto.randomUUID()
        const sessionUser = buildSessionUser(user)
        const setKey = `user-sessions:${user._id}`

        await redis.set(`session:${sessionId}`, JSON.stringify(sessionUser), "EX", SESSION_TTL_SECONDS)
        await redis.sadd(setKey, sessionId)
        await redis.expire(setKey, SESSION_TTL_SECONDS)

        res.cookie("session", sessionId, {
            httpOnly: true,
            secure: process.env.COOKIE_SECURE === "true",
            sameSite: process.env.COOKIE_SAMESITE || "strict",
            maxAge: SESSION_TTL_SECONDS * 1000
        })
        return res.status(200).json(sessionUser)
    } catch (err) {
        return res.status(500).json({ message: `login error ${err}` })
    }
}

export const logout = async (req, res) => {
    try {
        const sessionId = req.cookies?.session;
        if (sessionId) {
            const rawSession = await redis.get(`session:${sessionId}`);
            if (rawSession) {
                const parsed = JSON.parse(rawSession);
                const uid = parsed?.userID || parsed?._id;
                if (uid) {
                    await redis.srem(`user-sessions:${uid}`, sessionId);
                }
            }
            await redis.del(`session:${sessionId}`);
        }
        res.clearCookie("session")
        return res.status(200).json({ message: "logout success" })
    } catch (error) {
        return res.status(500).json({ message: `logout error ${error}` })
    }
}

export const updateUserPayment = async (req, res) => {
    try {
        const { plan, credits, userId } = req.body
        const user = await User.findById(userId)
        if (!user) {
            return res.status(404).json({ message: "User not found" })
        }
        user.plan = plan
        user.credits += credits
        user.totalCredits += credits
        user.planExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        await user.save()

        await syncUserSession(user)
        return res.status(200).json({ success: true })
    } catch (error) {
        return res.status(500).json({ message: `update user payment error ${error}` })
    }
}

export const deductCredits = async (req, res) => {
    try {
        const { userId, agent } = req.body
        const requiredCredits = AGENT_COST[agent] || 1;

        const user = await User.findOneAndUpdate(
            { _id: userId, credits: { $gte: requiredCredits } },
            { $inc: { credits: -requiredCredits } },
            { new: true }
        )

        if (!user) {
            const exists = await User.exists({ _id: userId })
            if (!exists) {
                return res.status(404).json({ message: "User not found" })
            }
            return res.status(402).json({
                message: `Insufficient credits for ${agent} (requires ${requiredCredits}). Please top up your plan.`
            })
        }

        await syncUserSession(user)
        return res.status(200).json({ success: true, credits: user.credits, cost: requiredCredits })
    } catch (error) {
        return res.status(500).json({ message: `Deduction error ${error}` })
    }
}

export const refundCredits = async (req, res) => {
    try {
        const { userId, agent } = req.body
        const refundAmount = AGENT_COST[agent] || 1;

        const user = await User.findByIdAndUpdate(
            userId,
            { $inc: { credits: refundAmount } },
            { new: true }
        )

        if (!user) {
            return res.status(404).json({ message: "User not found" })
        }

        await syncUserSession(user)
        return res.status(200).json({ success: true, credits: user.credits })
    } catch (error) {
        return res.status(500).json({ message: `Refund error ${error}` })
    }
}
