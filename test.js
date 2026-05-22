import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

console.log("Loaded key?", !!process.env.GEMINI_API_KEY);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

async function test() {
  try {
    console.log("Sending request to Gemini...");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: "Say hello in one short sentence.",
    });

    console.log("Full response:");
    console.dir(response, { depth: null });

    console.log("Text output:");
    console.log(response.text);
  } catch (err) {
    console.error("Gemini test failed:");
    console.error(err);
  }
}

await test();