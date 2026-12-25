import "../config/env.js"
import { router } from "../graph/router.js"

const CASES = [
    { prompt: "Hey, how are you?", expected: "chat" },
    { prompt: "Explain how Redis pub/sub works with an example", expected: "chat" },
    { prompt: "What happened in the latest Formula 1 race yesterday?", expected: "search" },
    { prompt: "Latest news on Node.js 24 release", expected: "search" },
    { prompt: "Build a responsive pricing page in HTML, CSS, and JS", expected: "coding" },
    { prompt: "Debug why my Express middleware returns 401", expected: "coding" },
    { prompt: "Generate a PDF report summarizing REST API best practices", expected: "pdf" },
    { prompt: "Create a 6-slide presentation on microservices architecture", expected: "ppt" },
    { prompt: "Generate an image of a cyberpunk Tokyo street in rain", expected: "image" },
    { prompt: "Summarize section 2 of the uploaded resume", expected: "pdfRag", pdfContext: { namespace: "demo", fileName: "resume.pdf" } }
]

const run = async () => {
    let passed = 0
    for (const c of CASES) {
        const res = await router({
            prompt: c.prompt,
            agent: "auto",
            pdfContext: c.pdfContext || null
        })
        const ok = res.agent === c.expected
        if (ok) passed++
        console.log(`${ok ? "PASS" : "FAIL"} | expected=${c.expected.padEnd(7)} got=${String(res.agent).padEnd(7)} | ${c.prompt}`)
    }
    const pct = Math.round((passed / CASES.length) * 100)
    console.log(`\nRouter accuracy: ${passed}/${CASES.length} (${pct}%)`)
    if (passed < CASES.length) process.exitCode = 1
}

run().catch((err) => {
    console.error("Eval failed:", err)
    process.exit(1)
})
