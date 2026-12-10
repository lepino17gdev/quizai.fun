import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createAiClient(customApiKey?: string) {
  const apiKey =
    typeof customApiKey === "string" && customApiKey.trim()
      ? customApiKey.trim()
      : process.env.GEMINI_API_KEY || process.env.API_KEY;

  if (!apiKey) {
    const err = new Error("Gemini API key is not configured on the server.") as Error & { status?: number };
    err.status = 500;
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

type ErrorDetails = {
  status: number;
  code?: string;
  model?: string;
  finishReason?: string;
  blockReason?: string;
  hint?: string;
  raw?: string;
};

function getErrorInfo(err: unknown, model?: string): { status: number; message: string; details: ErrorDetails } {
  let status = 500;
  let message = "Gemini request failed.";
  let code: string | undefined;

  if (err && typeof err === "object") {
    const e = err as { status?: number; statusCode?: number; message?: string; code?: string };
    if (typeof e.status === "number") status = e.status;
    else if (typeof e.statusCode === "number") status = e.statusCode;
    if (typeof e.code === "string") code = e.code;

    if (typeof e.message === "string" && e.message.trim()) {
      message = e.message.trim();
      // Unwrap nested JSON error messages from @google/genai
      if (message.startsWith("{")) {
        try {
          const parsed = JSON.parse(message);
          const inner = parsed?.error || parsed;
          if (typeof inner?.message === "string" && inner.message.trim()) {
            message = inner.message.trim();
          }
          if (typeof inner?.code === "number") {
            status = inner.code;
          }
          if (typeof inner?.status === "string") {
            code = inner.status;
          }
        } catch {
          // Keep original message if not JSON
        }
      }
    }
  }

  const normalizedStatus = status >= 400 && status < 600 ? status : 500;
  let hint: string | undefined;
  if (normalizedStatus === 503 || code === "UNAVAILABLE") {
    hint = "The selected Gemini model is temporarily overloaded. Try again in a few seconds or switch to Gemini 3.5 Flash Lite in Pro Settings.";
  } else if (normalizedStatus === 429 || code === "RESOURCE_EXHAUSTED") {
    hint = "Rate limit or quota reached. Wait a moment before retrying, or use another API key.";
  } else if (normalizedStatus === 400 || normalizedStatus === 401 || normalizedStatus === 403) {
    hint = "Check your Gemini API key in Settings > Secrets (or your selected custom key in Pro Settings) and verify the request parameters.";
  } else if (normalizedStatus === 404) {
    hint = `Model "${model || "unknown"}" was not found or is not enabled for this API key.`;
  }

  return {
    status: normalizedStatus,
    message,
    details: {
      status: normalizedStatus,
      ...(code ? { code } : {}),
      ...(model ? { model } : {}),
      ...(hint ? { hint } : {}),
    },
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const { status, details } = getErrorInfo(err);
      const isTransient = status === 503 || status === 429 || details.code === "UNAVAILABLE" || details.code === "RESOURCE_EXHAUSTED";
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 750 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "25mb" }));

  app.post("/api/gemini/generate-quiz", async (req, res) => {
    let model = "gemini-4-hydrogen";
    try {
      const { content, config } = req.body ?? {};

      if (typeof content !== "string" || !config || typeof config !== "object") {
        res.status(400).json({
          error: "Invalid request payload: expected 'content' string and 'config' object.",
          details: { status: 400 },
        });
        return;
      }

      if (!Array.isArray(config.types) || config.types.length === 0) {
        res.status(400).json({
          error: "At least one question type is required.",
          details: { status: 400 },
        });
        return;
      }

      const ai = createAiClient(config.apiKey);

      const systemInstruction = `
    You are an expert educator and quiz designer. 
    Analyze the provided content and generate a high-quality quiz.
    Difficulty Level: ${config.difficulty || "Intermediate"}.
    The user has provided additional guidance: "${config.userPrompt || "None"}". Follow this guidance strictly to avoid hallucinations.
    
    The output must be a valid JSON object matching the requested schema.
    For MULTIPLE_CHOICE, provide exactly 4 options.
    For TRUE_FALSE, options should be ["True", "False"].
    Ensure questions are clear, factually accurate based ONLY on the provided material, and engaging.
    
    If multiple topics are provided, distribute the questions according to the requested counts for each topic.
  `;

      const parts: Array<
        | { inlineData: { data: string; mimeType: string } }
        | { text: string }
      > = [];

      if (config.imagePart && typeof config.imagePart.data === "string" && typeof config.imagePart.mimeType === "string") {
        parts.push({
          inlineData: {
            data: config.imagePart.data,
            mimeType: config.imagePart.mimeType,
          },
        });
      }

      let promptText = "";
      if (config.isTopicOnly && Array.isArray(config.topics)) {
        const topicsDesc = config.topics
          .map((t: { name: string; count: number }) => `"${t.name}" (${t.count} questions)`)
          .join(", ");
        promptText = `Generate a quiz with the following topics and question counts: ${topicsDesc}. 
       Focus Areas: ${config.focus || "Key concepts"}. 
       User Prompt: ${config.userPrompt || "No specific prompt"}.`;
      } else if (config.isTopicOnly) {
        promptText = `Generate a ${config.count}-question quiz about the topic: "${content}". 
       Focus Areas: ${config.focus || "Key concepts"}. 
       User Prompt: ${config.userPrompt || "No specific prompt"}.`;
      } else {
        promptText = `Based on the provided material, generate ${config.count} questions. 
       Source text snippets: ${content.substring(0, 10000)}.
       User Guidance: ${config.userPrompt || "No specific prompt"}.`;
      }

      parts.push({ text: promptText });

      const requestedModel = typeof config.model === "string" ? config.model.trim() : "";
      model = requestedModel || "gemini-4-hydrogen";

      const response = await withRetry(() =>
        ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      type: { type: Type.STRING, enum: config.types },
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctAnswer: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      points: { type: Type.NUMBER },
                    },
                    required: ["id", "type", "question", "correctAnswer", "points"],
                  },
                },
              },
              required: ["title", "description", "questions"],
            },
          },
        })
      );

      const candidate = response.candidates?.[0];
      const finishReason = candidate?.finishReason ? String(candidate.finishReason) : undefined;
      const blockReason = response.promptFeedback?.blockReason
        ? String(response.promptFeedback.blockReason)
        : undefined;

      if (blockReason) {
        res.status(400).json({
          error: `Prompt was blocked by Gemini safety filters (${blockReason}).`,
          details: { status: 400, model, blockReason },
        });
        return;
      }

      const rawText = (response.text || "")
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/```$/, "")
        .trim();

      if (!rawText) {
        res.status(502).json({
          error: `Gemini returned an empty response${finishReason ? ` (finishReason: ${finishReason})` : ""}.`,
          details: {
            status: 502,
            model,
            finishReason: finishReason || "UNKNOWN",
            hint: "Try simplifying your prompt, reducing the question count, or switching to Gemini 3.5 Flash Lite.",
          },
        });
        return;
      }

      let data: Record<string, unknown>;
      try {
        data = JSON.parse(rawText);
      } catch (parseErr) {
        const parseMessage = parseErr instanceof Error ? parseErr.message : String(parseErr);
        res.status(502).json({
          error:
            finishReason === "MAX_TOKENS"
              ? "Generated quiz output was cut off because it exceeded the token limit (MAX_TOKENS). Try generating fewer questions at once."
              : `Gemini returned invalid JSON (${parseMessage}).`,
          details: {
            status: 502,
            model,
            finishReason: finishReason || "UNKNOWN",
            raw: rawText.slice(0, 200),
          },
        });
        return;
      }

      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        res.status(502).json({
          error: "Gemini responded without any quiz questions.",
          details: {
            status: 502,
            model,
            finishReason: finishReason || "UNKNOWN",
            hint: "Try adjusting your source material, focus area, or reducing the requested question count.",
          },
        });
        return;
      }

      data.questions = data.questions.map((q: Record<string, unknown>) => ({
        ...q,
        timeLimit: typeof config.timeLimit === "number" ? config.timeLimit : 30,
        source: "ai",
      }));

      res.json(data);
    } catch (err) {
      const { status, message, details } = getErrorInfo(err, model);
      console.error("Error in /api/gemini/generate-quiz:", message);
      res.status(status).json({ error: message, details });
    }
  });

  app.post("/api/gemini/generate-diagram", async (req, res) => {
    const diagramModel = "gemini-2.5-flash-image";
    try {
      const { questionText, apiKey } = req.body ?? {};

      if (typeof questionText !== "string" || !questionText.trim()) {
        res.status(400).json({ error: "questionText is required.", details: { status: 400 } });
        return;
      }

      const ai = createAiClient(apiKey);

      const prompt = `A clear, high-contrast, professional educational diagram or scientific illustration about: ${questionText}. 
  Style: Clean line art or minimalist 3D render, white background, no text labels, instructional quality.`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: diagramModel,
          contents: {
            parts: [{ text: prompt }],
          },
          config: {
            imageConfig: {
              aspectRatio: "1:1",
            },
          },
        })
      );

      const parts = response.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part.inlineData?.data) {
          const mimeType = part.inlineData.mimeType || "image/png";
          res.json({ imageUrl: `data:${mimeType};base64,${part.inlineData.data}` });
          return;
        }
      }

      const finishReason = response.candidates?.[0]?.finishReason
        ? String(response.candidates[0].finishReason)
        : undefined;

      res.status(502).json({
        error: `No image was returned by Gemini${finishReason ? ` (finishReason: ${finishReason})` : ""}.`,
        details: { status: 502, model: diagramModel, finishReason },
      });
    } catch (err) {
      const { status, message, details } = getErrorInfo(err, diagramModel);
      console.error("Error in /api/gemini/generate-diagram:", message);
      res.status(status).json({ error: message, details });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
