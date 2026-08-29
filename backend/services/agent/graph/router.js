import { getModel } from "../config/llmModels.js"

export const router = async(state) =>{

    if(state.agent && state.agent!=="auto"){
        return{
            ...state,
            agent:state.agent
        }
    }

    if(state.file){
        if(state.file.mimetype==="application/pdf"){
        return {
            ...state,
            agent:"pdfRag"
        }
    }

    if(state.file.mimetype.startsWith("image/")) {
        return {
            ...state,
            agent: "imageAnalyzer"
        }
    } 
    }

    const llm = await getModel("router")
    const prompt = `You are an agent router.
    Available agents:

    -chat
    -coding
    -image
    -pdf
    -ppt
    -search

    Rules:

    chat:
    General conversation,
    explainations,
    learning,
    questions.

    search:
    current events,
    latest information,
    news,
    recent developments,
    internet lookup.

    coding: 
    Generate code,
    debug code,
    build projects,
    architecture,
    API design.

    pdf:
    Questions about generate PDFs
    or document context.

    ppt:
    Questions about generate PPTs
    or ppt context.

    image:
    generate image,
    create image.

    RETURN ONLY one word:
    chat
    coding
    search
    pdf
    ppt
    image

    User Query:
    ${state.prompt}
    `
    const response = await llm.invoke(prompt)
    console.log(response);
    
    return {
        ...state,
        agent:response.content.trim().toLowerCase()
    }
}