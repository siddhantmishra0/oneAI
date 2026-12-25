import { getModel } from "../config/llmModels.js"
import axios from "axios"
import { uploadToS3 } from "../utils/uploadToS3.js"
import { getFromS3 } from "../utils/getFromS3.js"
import { refundCredits, reserveCredits } from "../utils/deductCredits.js"
import { checkAgentLimit } from "../config/agentLimit.js"

export const imageAgent = async (state) => {
    let reserved = false
    let credits = state.credits
    try {
        await checkAgentLimit(state.userId, "image")
        const creditRes = await reserveCredits(state.userId, "image")
        reserved = true
        credits = creditRes?.credits

        state.emit?.("step", { stage: "prompting", label: "Refining image prompt..." })
        const llm = await getModel("image")
        const res = await llm.invoke(`You are an elite AI image prompt engineer.
Convert the user request into a highly detailed image generation prompt (cinematic lighting, realistic composition, high detail, sharp focus).
Return only the image prompt.

User request: ${state.prompt}`)

        const prompt = String(res.content || "").trim()
        state.emit?.("step", { stage: "generating", label: "Generating image..." })
        const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}`
        const imageRes = await axios.get(imageUrl, { responseType: "arraybuffer", timeout: 60000 })

        state.emit?.("step", { stage: "uploading", label: "Uploading image..." })
        const buffer = Buffer.from(imageRes.data)
        const filename = `image-${Date.now()}.png`
        await uploadToS3(filename, buffer, "image/png")
        const downloadUrl = await getFromS3(filename, 24 * 60)

        return {
            ...state,
            aiResponse: `![Generated Image](${downloadUrl})\n[Download Image](${downloadUrl})\nLink expires in 24 minutes.`,
            credits
        }
    } catch (error) {
        if (reserved) await refundCredits(state.userId, "image")
        console.log(error)
        return {
            ...state,
            aiResponse: error?.data?.message || error?.message || "Failed to generate image"
        }
    }
}
