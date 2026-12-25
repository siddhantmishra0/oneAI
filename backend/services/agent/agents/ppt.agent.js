import { checkAgentLimit } from "../config/agentLimit.js"
import { getModel } from "../config/llmModels.js"
import { refundCredits, reserveCredits } from "../utils/deductCredits.js"
import { generatePpt } from "../utils/generatePpt.js"
import { getFromS3 } from "../utils/getFromS3.js"
import { uploadToS3 } from "../utils/uploadToS3.js"
import { extractJson } from "../utils/extractJson.js"

export const pptAgent = async (state) => {
    let reserved = false
    let credits = state.credits
    try {
        await checkAgentLimit(state.userId, "ppt")
        const creditRes = await reserveCredits(state.userId, "ppt")
        reserved = true
        credits = creditRes?.credits

        state.emit?.("step", { stage: "generating", label: "Designing slide deck..." })
        const llm = await getModel("ppt")
        const prompt = `You are a professional presentation designer.
RETURN ONLY valid JSON. No markdown, no explanation, no code fences.

Format:
{
  "title": "",
  "subtitle": "",
  "slides": [
    {
      "title": "",
      "points": ["", "", "", ""]
    }
  ]
}

Rules:
- Generate exactly 6 content slides
- Each slide should have 4-6 concise bullet points

Topic:
${state.prompt}`

        const res = await llm.invoke(prompt)
        const data = extractJson(res.content)

        state.emit?.("step", { stage: "uploading", label: "Building & uploading PPTX..." })
        const ppt = await generatePpt(data)
        const buffer = await ppt.write({ outputType: "nodebuffer" })
        const filename = `ppt-${Date.now()}.pptx`
        await uploadToS3(
            filename,
            buffer,
            "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        )
        const downloadUrl = await getFromS3(filename, 24 * 60)

        return {
            ...state,
            aiResponse: `# Presentation Generated\n**${data.title}**\n[Download PPT](${downloadUrl})\nLink expires in 24 minutes.`,
            credits
        }
    } catch (error) {
        if (reserved) await refundCredits(state.userId, "ppt")
        console.log(error)
        return {
            ...state,
            aiResponse: error?.data?.message || error?.message || "Failed to generate PPT"
        }
    }
}
