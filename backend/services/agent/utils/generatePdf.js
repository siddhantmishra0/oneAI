import PDFDocument from "pdfkit"

export const generatePdf = async (data) => {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: "A4",
            margin: 50,
            info: {
                Author: "oneAI",
                Title: data?.title || "Document",
                Creator: "oneAI"
            }
        })
        const chunks = []

        doc.on("data", (chunk) => chunks.push(chunk))
        doc.on("end", () => resolve(Buffer.concat(chunks)))
        doc.on("error", reject)

        // Set fillColor BEFORE text() — PDFKit applies colors to subsequent draws
        doc
            .fillColor("#111827")
            .fontSize(28)
            .text(data?.title || "Untitled Document", { align: "center" })

        if (data?.subtitle) {
            doc.moveDown(0.5)
            doc
                .fillColor("#6B7280")
                .fontSize(12)
                .text(data.subtitle, { align: "center" })
        }

        doc.moveDown(2)

        data?.sections?.forEach((section) => {
            doc
                .fillColor("#111827")
                .fontSize(18)
                .text(section?.heading || "")
            doc.moveDown(0.5)

            section?.points?.forEach((point) => {
                doc
                    .fillColor("#374151")
                    .fontSize(12)
                    .text("• " + point, { lineGap: 5 })
            })
            doc.moveDown(1)
        })

        doc.moveDown(1)
        doc
            .fillColor("#9CA3AF")
            .fontSize(10)
            .text("Generated using oneAI", { align: "center" })

        doc.end()
    })
}
