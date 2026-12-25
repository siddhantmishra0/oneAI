export const extractJson = (raw = "") => {
    const text = String(raw)
        .replace(/```(?:json)?/gi, "")
        .replace(/```/g, "")
        .trim()
    const startIdx = text.indexOf("{")
    const endIdx = text.lastIndexOf("}")
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        return JSON.parse(text.slice(startIdx, endIdx + 1))
    }
    return JSON.parse(text)
}
