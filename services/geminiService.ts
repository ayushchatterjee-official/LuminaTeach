import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Slide } from '../types';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// 1. Generate Slide Structure (JSON)
export const generateSlideContent = async (topic: string): Promise<Slide[]> => {
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: `Create a structured educational presentation about: ${topic}. 
    The presentation should have 4-6 slides.
    The first slide MUST be a Welcome/Intro slide.
    Each slide needs a short title, a concise educational paragraph (approx 30-50 words), and a detailed prompt to generate a background image for that slide.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.INTEGER },
            title: { type: Type.STRING },
            content: { type: Type.STRING },
            imagePrompt: { type: Type.STRING, description: "A creative prompt for an AI image generator to create a background for this slide. Abstract or scenic is better than text." }
          },
          required: ["id", "title", "content", "imagePrompt"]
        }
      }
    }
  });

  let text = response.text || "[]";
  // Remove markdown code blocks if present
  text = text.replace(/```json\n?|```/g, '').trim();

  try {
    return JSON.parse(text) as Slide[];
  } catch (e) {
    console.error("JSON Parse Error:", text);
    throw new Error("Failed to parse slide content");
  }
};

// 2. Generate Background Image
export const generateSlideImage = async (prompt: string): Promise<string> => {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: {
      parts: [
        { text: `${prompt}. High quality, cinematic lighting, 4k resolution, no text, abstract or photorealistic style suitable for a presentation background.` }
      ]
    },
    config: {
      imageConfig: {
        aspectRatio: "16:9",
      }
    }
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  throw new Error("No image generated");
};

// 3. Text-to-Speech
export const generateSpeech = async (text: string): Promise<ArrayBuffer> => {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("No audio generated");

  // Decode base64 to ArrayBuffer
  const binaryString = atob(base64Audio);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
};

// 4. Audio Transcription (Audio-to-Text)
export const transcribeAudio = async (audioBlob: Blob): Promise<string> => {
  // Convert Blob to Base64
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onloadend = async () => {
      const base64data = (reader.result as string).split(',')[1]; // Remove "data:audio/..." prefix
      
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: audioBlob.type, 
                  data: base64data
                }
              },
              {
                text: "Transcribe this audio exactly as spoken. Ignore background noise."
              }
            ]
          }
        });
        resolve(response.text || "");
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(audioBlob);
  });
};