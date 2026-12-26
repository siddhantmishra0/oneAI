import { PLANS } from "../config/PLANS.js"
import razorpay from "../config/razorpay.js"
import Payment from "../models/payment.model.js"
import axios from "axios"
import crypto from "crypto"

export const createOrder = async(req,res) =>{
    try {
        const {plan} = req.body
        const userId = req.headers["x-user-id"]
        const selectedPlan = PLANS[plan]
        if (!selectedPlan){
            return res.status(400).json({message:"Invalid plan"})
        }

        const order = await razorpay.orders.create({
            amount:selectedPlan.amount *100,
            currency:"INR",
            receipt:`receipt-${Date.now()}`
        })

        await Payment.create({
            userId,
            orderId:order.id,
            amount:selectedPlan.amount,
            credits:selectedPlan.credits,
            plan:selectedPlan.id,
            currency:order.currency,
            status:"created"
        })

        return res.status(200).json({
            order,
            plan:selectedPlan,
            keyId: process.env.RAZORPAY_KEY_ID
        })
    } catch (error) {
        return res.status(500).json({message:`Failed to create order ${error}`})
    }
}

export const verifyPayment = async (req,res) =>{
    try {
        const {razorpay_order_id,razorpay_payment_id,razorpay_signature} = req.body
        const userId = req.headers["x-user-id"]

        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({message:"Missing payment verification fields"})
        }

        const generatedSignature =  crypto
                                    .createHmac("sha256",process.env.RAZORPAY_KEY_SECRET)
                                    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
                                    .digest("hex")

        const expectedBuf = Buffer.from(generatedSignature, "hex")
        const actualBuf = Buffer.from(razorpay_signature, "hex")
        if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)){
            return res.status(400).json({message:"Payment verification failed"})
        }

        // Atomic transition prevents replay/double-crediting if verifyPayment is called twice
        const payment = await Payment.findOneAndUpdate(
            {
                orderId: razorpay_order_id,
                userId: String(userId),
                status: { $ne: "paid" }
            },
            {
                $set: {
                    status: "paid",
                    paymentId: razorpay_payment_id
                }
            },
            { new: true }
        )

        if(!payment){
            const existing = await Payment.findOne({ orderId: razorpay_order_id })
            if (!existing) {
                return res.status(404).json({message:"Payment not found"})
            }
            if (existing.userId !== String(userId)) {
                return res.status(403).json({message:"Forbidden"})
            }
            return res.status(200).json({message:"Payment already verified", alreadyVerified:true})
        }

        try {
            await axios.post(
                `${process.env.AUTH_SERVICE}/update-plan`,
                { userId: payment.userId, plan: payment.plan, credits: payment.credits },
                { timeout: 10000 }
            )
        } catch (creditError) {
            // Roll back payment status so the client can safely retry verification
            await Payment.updateOne(
                { _id: payment._id },
                { $set: { status: "created" }, $unset: { paymentId: "" } }
            )
            throw creditError
        }

        return res.status(200).json({message:"Payment verified"})
        
    } catch (error) {
        return res.status(500).json({message:`Payment verification failed ${error}`})
    }
}