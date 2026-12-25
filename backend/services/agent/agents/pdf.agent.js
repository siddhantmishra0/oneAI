import { getModel } from "../config/llmModels.js"
import { refundCredits, reserveCredits } from "../utils/deductCredits.js"
import { generatePdf } from "../utils/generatePdf.js"
import { getFromS3 } from "../utils/getFromS3.js"
import { uploadToS3 } from "../utils/uploadToS3.js"
import { checkAgentLimit } from "../config/agentLimit.js"
import { extractJson } from "../utils/extractJson.js"

export const pdfAgent = async (state) => {
    let reserved = false
    let credits = state.credits
    try {
        await checkAgentLimit(state.userId, "pdf")
        const creditRes = await reserveCredits(state.userId, "pdf")
        reserved = true
        credits = creditRes?.credits

        state.emit?.("step", { stage: "generating", label: "Drafting PDF content..." })
        const llm = await getModel("pdf")
        const prompt = `You are an expert document writer.
RETURN ONLY valid JSON. No markdown, no explanation, no code fences.

Structure:
{
  "title": "",
  "subtitle": "",
  "sections": [
    {
      "heading": "",
      "points": []
    }
  ]
}

Generate 4-8 sections. Each section should have 3-6 concise bullet points.

Topic:
${state.prompt}`

        const res = await llm.invoke(prompt)
        const data = extractJson(res.content)

        state.emit?.("step", { stage: "uploading", label: "Rendering & uploading PDF..." })
        const pdfBuffer = await generatePdf(data)
        const filename = `pdf-${Date.now()}.pdf`
        await uploadToS3(filename, pdfBuffer, "application/pdf")
        const downloadUrl = await getFromS3(filename, 24 * 60)

        return {
            ...state,
            aiResponse: `# PDF Generated\n**${data.title}**\n[Download PDF](${downloadUrl})\nLink expires in 24 minutes.`,
            credits
        }
    } catch (error) {
        if (reserved) await refundCredits(state.userId, "pdf")
        console.log(error)
        return {
            ...state,
            aiResponse: error?.data?.message || error?.message || "Failed to generate PDF"
        }
    }
}
