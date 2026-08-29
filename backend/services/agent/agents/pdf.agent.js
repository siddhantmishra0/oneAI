import { getModel } from "../config/llmModels.js"
import { deductCredits } from "../utils/deductCredits.js"
import { generatePdf } from "../utils/generatePdf.js"
import { getFromS3 } from "../utils/getFromS3.js"
import { uploadToS3 } from "../utils/uploadToS3.js"
import { checkAgentLimit } from "../config/agentLimit.js"

export const pdfAgent = async(state) =>{
    try {
        await checkAgentLimit(state.userId,"pdf")
        const llm = await getModel("pdf")
        const prompt = `
You are an expert document writer.
        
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

Generate 4-8 sections.

Each section should have 3-6 concise bullet points.

Topic:

${state.prompt}
`

        const res = await llm.invoke(prompt)
        let rawContent = res.content.trim()
        const startIdx = rawContent.indexOf("{")
        const endIdx = rawContent.lastIndexOf("}")
        if (startIdx !== -1 && endIdx !== -1) {
            rawContent = rawContent.substring(startIdx, endIdx + 1)
        }
        const data = JSON.parse(rawContent)
        await deductCredits(state.userId,"pdf")
        const pdfBuffer = await generatePdf(data)

        const filename = `pdf-${Date.now()}.pdf`
        await uploadToS3(filename,pdfBuffer,"application/pdf")
        const downloadUrl = await getFromS3(filename,24*60)
        return {
            ...state,
            aiResponse: `# PDF Generated\n**${data.title}**\n📄 [Download PDF](${downloadUrl})\n⌛ Link expires in 10 minutes`
        }
    } catch (error) {
        console.log(error);
        return {
            ...state,
            aiResponse:error?.data?.message || "Failed to generate PDF"
        }
    }
}