import { Question, QuestionType } from "../types";

export interface GeminiErrorDetails {
  status?: number;
  code?: string;
  model?: string;
  finishReason?: string;
  blockReason?: string;
  hint?: string;
  raw?: string;
  contentType?: string | null;
}

export class GeminiApiError extends Error {
  details?: GeminiErrorDetails;

  constructor(message: string, details?: GeminiErrorDetails) {
    super(message);
    this.name = "GeminiApiError";
    this.details = details;
  }
}

async function parseApiResponse(response: Response): Promise<any> {
  const rawBody = await response.text();
  const contentType = response.headers.get("content-type");

  let data: any = null;
  if (rawBody) {
    try {
      data = JSON.parse(rawBody);
    } catch {
      throw new GeminiApiError(
        `Unexpected non-JSON response from server (HTTP ${response.status} ${response.statusText}).`,
        {
          status: response.status,
          contentType,
          raw: rawBody.slice(0, 250),
          hint: "Check that the backend API server is running and reachable.",
        }
      );
    }
  }

  if (!response.ok) {
    const message =
      (data && typeof data.error === "string" && data.error) ||
      `Request failed with HTTP ${response.status} ${response.statusText}`;
    throw new GeminiApiError(message, {
      status: response.status,
      ...(data?.details && typeof data.details === "object" ? data.details : {}),
    });
  }

  return data;
}

export const generateQuizQuestions = async (
  content: string,
  config: {
    count: number;
    types: QuestionType[];
    difficulty: string;
    focus?: string;
    timeLimit: number;
    isTopicOnly?: boolean;
    userPrompt?: string;
    imagePart?: { data: string; mimeType: string };
    topics?: { name: string; count: number }[];
    apiKey?: string;
    model?: string;
  }
): Promise<{ title: string; description: string; questions: Question[] }> => {
  const response = await fetch("/api/gemini/generate-quiz", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, config }),
  });

  const data = await parseApiResponse(response);

  if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
    throw new GeminiApiError(
      "Server responded without any generated questions.",
      {
        status: response.status,
        model: config.model,
        raw: JSON.stringify(data || {}).slice(0, 250),
      }
    );
  }

  return data;
};

export const generateDiagram = async (
  questionText: string,
  apiKey?: string
): Promise<string> => {
  const response = await fetch("/api/gemini/generate-diagram", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ questionText, apiKey }),
  });

  const data = await parseApiResponse(response);

  if (!data?.imageUrl) {
    throw new GeminiApiError("Server responded without a generated diagram image.", {
      status: response.status,
    });
  }

  return data.imageUrl;
};
