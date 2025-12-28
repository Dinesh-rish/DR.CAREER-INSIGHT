import { GoogleGenAI } from "@google/genai";
import { SYSTEM_INSTRUCTION, STAGE_SPECIFIC_QUESTIONS } from "../constants";
import { UserContext, Stage, CareerAnalysis } from "../types";

export const generateCareerAnalysis = async (userContext: UserContext): Promise<CareerAnalysis> => {
  const API_KEY = process.env.VITE_GEMINI_API_KEY || process.env.API_KEY;
  if (!API_KEY) {
    throw new Error("API Key is missing. Please check your environment configuration.");
  }

  const ai = new GoogleGenAI({ apiKey: API_KEY });

  // Format Phase 1 Answers
  const formattedPhase1 = userContext.answers
    .map((a, i) => `Q${i + 1} (1-5): ${a.score}/5`)
    .join("\n");

  // Format Phase 2 Answers
  let formattedPhase2 = "";
  if (userContext.stage) {
    const questions = STAGE_SPECIFIC_QUESTIONS[userContext.stage];
    formattedPhase2 = questions.map(q => {
      const ans = userContext.stageSpecificAnswers[q.id] || "Skipped";
      return `Q: ${q.text}\nA: ${ans}`;
    }).join("\n\n");
  }

  const prompt = `
    USER PROFILE DATA:
    
    CURRENT STAGE: ${userContext.stage}
    
    === PHASE 1: TALENT DIGGER SCORES (Likert 1-5) ===
    ${formattedPhase1}
    
    === PHASE 2: DECISION CONTEXT (Specific to Stage) ===
    ${formattedPhase2}
    
    Provide the output in strict JSON format as defined in the system instruction.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.3,
        responseMimeType: "application/json"
      },
    });

    // Try multiple possible response shapes for robustness
    const raw: any = response as any;
    const text = raw?.text || raw?.candidates?.[0]?.content || raw?.output?.[0]?.content || '';
    if (!text) {
      console.error('Empty response shape from AI:', raw);
      throw new Error("Empty response from AI");
    }

    try {
      const jsonResponse = JSON.parse(text) as CareerAnalysis;
      return jsonResponse;
    } catch (parseError) {
      console.error("JSON Parse Error:", parseError, text);
      throw new Error("Failed to parse analysis results.");
    }

  } catch (error) {
    console.error("Gemini API Error:", error);
    throw new Error("Failed to generate analysis. Please try again later.");
  }
};