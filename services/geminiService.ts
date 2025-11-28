import { GoogleGenAI } from "@google/genai";

// FIX: Per @google/genai guidelines, the API key must be passed directly from process.env.API_KEY without a fallback.
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const getCoinAnalysis = async (coinName: string, currentPrice: number, change24h: number): Promise<string> => {
  // FIX: Per @google/genai guidelines, we should assume the API key is always configured and accessible.
  // The check for process.env.API_KEY has been removed.
  try {
    const prompt = `
      You are a senior crypto market analyst.
      Analyze the current sentiment for ${coinName}.
      Current Price: $${currentPrice}
      24h Change: ${change24h}%

      Provide a concise, 2-sentence summary of market sentiment (Bullish/Bearish/Neutral) and a key technical or fundamental reason why.
      Do not give financial advice. Keep it strictly analytical and professional.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    return response.text ?? "Analysis currently unavailable.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Could not fetch AI analysis at this time.";
  }
};
