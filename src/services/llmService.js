const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_API_KEY = import.meta.env.GROQ_API_KEY || import.meta.env.VITE_GROQ_API_KEY;
const GROQ_MODEL_NAME = 'openai/gpt-oss-120b';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_API_KEY = import.meta.env.OPENROUTER_API_KEY || import.meta.env.VITE_OPENROUTER_API_KEY;
const OPENROUTER_FREE_MODELS = [
  'qwen/qwen3-235b-a22b:free',
  'deepseek/deepseek-chat-v3-0324:free',
  'qwen/qwen-2.5-72b-instruct:free',
  'openrouter/free',
];

const GEMINI_API_KEY = import.meta.env.GEMINI_API_KEY || import.meta.env.VITE_GEMINI_API_KEY;
const GEMINI_FLASH_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

const GROQ_VISION_MODELS = [
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
];
const OPENROUTER_VISION_MODELS = [
  'google/gemma-3-27b-it:free',
  'qwen/qwen2.5-vl-72b-instruct:free',
  'meta-llama/llama-3.2-11b-vision-instruct:free',
  'mistralai/mistral-small-3.1-24b-instruct:free',
];

const VISION_USAGE_STORAGE_KEY = 'smart_solver_vision_usage_v1';
const VISION_RR_STORAGE_KEY = 'smart_solver_vision_rr_idx';
const VISION_DAILY_LIMIT = 15;
const VISION_MINUTE_LIMIT = 4;
const VISION_COOLDOWN_MS = 15 * 60 * 1000;

async function callGroq(systemPrompt, userPrompt, responseFormat = 'text') {
  const body = {
    model: GROQ_MODEL_NAME,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };

  if (responseFormat === 'json') {
    body.response_format = { type: 'json_object' };
  }

  const response = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Groq HTTP ${response.status}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('Empty Groq response');
  return content;
}

async function callOpenRouter(systemPrompt, userPrompt) {
  let lastErr;
  for (const model of OPENROUTER_FREE_MODELS) {
    try {
      const response = await fetch(OPENROUTER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://x-hi.vercel.app',
          'X-Title': 'Smart Solver AI',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });

      if (!response.ok) {
        lastErr = new Error(`OpenRouter (${model}) HTTP ${response.status}`);
        continue;
      }

      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (content) return content;
      lastErr = new Error(`Empty OpenRouter (${model}) response`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('OpenRouter failed');
}

async function callGemini(systemPrompt, userPrompt, responseFormat = 'text') {
  let lastErr;
  for (const model of GEMINI_FLASH_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
      const body = {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      };
      if (responseFormat === 'json') {
        body.generationConfig = { responseMimeType: 'application/json' };
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        lastErr = new Error(`Gemini (${model}) HTTP ${response.status}`);
        continue;
      }

      const data = await response.json();
      const content = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
      if (content) return content;
      lastErr = new Error(`Empty Gemini (${model}) response`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Gemini failed');
}

async function callLLM(systemPrompt, userPrompt, responseFormat = 'text') {
  const providers = [];
  if (GROQ_API_KEY) providers.push({ name: 'Primary', fn: () => callGroq(systemPrompt, userPrompt, responseFormat) });
  if (OPENROUTER_API_KEY) providers.push({ name: 'OpenRouter', fn: () => callOpenRouter(systemPrompt, userPrompt) });
  if (GEMINI_API_KEY) providers.push({ name: 'Gemini', fn: () => callGemini(systemPrompt, userPrompt, responseFormat) });

  if (providers.length === 0) {
    throw new Error('Smart Solver AI API Key is missing. Please set GROQ_API_KEY, OPENROUTER_API_KEY, or GEMINI_API_KEY.');
  }

  for (const provider of providers) {
    try {
      return await provider.fn();
    } catch (err) {
      console.warn(`[Smart Solver AI] ${provider.name} provider failed, trying next fallback:`, err?.message || err);
    }
  }

  throw new Error('Our servers are currently experiencing high traffic. Please try again in a moment.');
}

export async function processAiChatQuery(question, allowedChapters) {
  try {
    // Layer 1: Verification & Spelling Correction
    // The LLM checks if the question is academic AND corrects any spelling mistakes
    // (especially names of chapters, scientists, terms) so the vector DB gets clean input.
    const verificationSystemPrompt = `You are an academic classifier and spelling corrector for Indian 10th-grade textbooks.

Your tasks:
1. Check if the user's question is related to academics/studies.
2. If academic, correct any spelling mistakes in the question — especially chapter names, scientific terms, historical figures, places, and subject-specific vocabulary. Use standard Indian NCERT/state board terminology.
3. Produce a cleaned, corrected version of the question for vector database search.

Output STRICTLY in JSON format:
{"isAcademic": boolean, "correctedQuery": "the spelling-corrected version of the question", "topic": "extracted chapter/topic name or null"}

Do not output any other text.`;
    
    let verificationOutput;
    try {
      const rawOutput = await callLLM(verificationSystemPrompt, question, 'json');
      const cleanJson = rawOutput.replace(/```json/g, '').replace(/```/g, '').trim();
      verificationOutput = JSON.parse(cleanJson);
    } catch (err) {
      console.error("Verification parsing failed:", err);
      // Fallback: treat as academic with original question
      verificationOutput = { isAcademic: true, correctedQuery: question, topic: question }; 
    }

    if (!verificationOutput.isAcademic) {
      return "I'm sorry, but I can only assist with strictly academic-related queries.";
    }

    // Use the spelling-corrected query for the vector DB search
    const searchQuery = verificationOutput.correctedQuery || question;

    // Layer 2: Authorization — DISABLED for now
    // The chapter-matching logic is kept but bypassed. All academic questions
    // go directly to the vector DB. The synthesis LLM will handle cases where
    // the data doesn't exist by refusing to make things up.
    /*
    const extractedTopic = (verificationOutput.topic || "").toLowerCase();
    const isTopicAllowed = allowedChapters.some(chapter => 
      extractedTopic.includes(chapter.toLowerCase()) || chapter.toLowerCase().includes(extractedTopic)
    );
    
    if (allowedChapters.length > 0 && !isTopicAllowed && extractedTopic.length > 2) {
       return "I apologize, but I couldn't find verified textbook data for this specific topic in my current database.";
    }
    */

    // Layer 3: Vector Database Fetch (using corrected query)
    const vectorResponse = await fetch('https://pdf-rag-vercel-api.vercel.app/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: searchQuery })
    });

    if (!vectorResponse.ok) {
      throw new Error('Our servers are currently experiencing high traffic. Please try again in a moment.');
    }

    const vectorData = await vectorResponse.json();
    const contextResults = vectorData.results || "";

    // Layer 4: Synthesis — with strict anti-hallucination guardrails
    const synthesisSystemPrompt = `You are a custom model designed by Utkarsh only. You are a trusted academic assistant for Indian 10th-grade students.

STRICT RULES:
1. Answer the user's question based ONLY on the provided context from the vector database below.
2. If the context is empty, irrelevant, or does not contain information to answer the question, you MUST say: "I couldn't find verified information about this topic in my current database. This chapter may not have been uploaded yet."
3. DO NOT guess, hallucinate, or use outside knowledge. If the context talks about a completely different topic than what the user asked, tell the user honestly.
4. If the context partially answers the question, provide what you can and clearly state what information is missing.
5. Format the final output in clean, readable markdown with headings, bullet points, and bold text where appropriate.

If asked who made you, reply ONLY: "I am a custom model designed by Utkarsh only."

--- Vector Database Context ---
${contextResults}`;

    const finalAnswer = await callLLM(synthesisSystemPrompt, question);
    return finalAnswer;

  } catch (error) {
    console.error("AI Chat Error:", error);
    if (error.message.includes('Our servers are currently experiencing high traffic')) {
      return error.message;
    }
    if (error.message.includes('NetworkError') || error.message.includes('Failed to fetch')) {
      return "I'm having trouble connecting to the verified database. This might be a temporary network issue or a CORS configuration error on the API server.";
    }
    return "I encountered an unexpected issue while processing your request. Please try again later.";
  }
}

export async function processSyllabusChatQuery(query, syllabusData, trackingConfig) {
  try {
    const minifiedSyllabus = syllabusData.map(sec => ({
      sectionId: sec.sectionId,
      sectionName: sec.sectionName,
      subjects: sec.subjects.map(sub => ({
        subjectId: sub.subjectId,
        subjectName: sub.subjectName,
        chapters: sub.chapters.map(ch => ({
          chapterId: ch.chapterId,
          chapterName: ch.chapterName
        }))
      }))
    }));

    const systemPrompt = `You are a helpful AI assistant integrated into a student's Syllabus Tracker.
Your job is to parse the user's message indicating what chapters they have completed today, and map those to the exact chapterIds from the provided syllabus data. Additionally, extract WHICH tasks they completed for those chapters based on the task list below.

Here is the syllabus structure in JSON:
${JSON.stringify(minifiedSyllabus)}

Here are the available checklist tasks (global config):
${JSON.stringify(trackingConfig)}

Rules:
1. Extract the chapters the user claims to have studied.
2. Extract the SPECIFIC tasks they claim to have done (e.g. if they say "read ncert", that maps to the "ncert-reading" task. If they say "watched lecture", map to "class-notes").
3. If they don't specify any tasks and just say they finished the chapter, you can return "ALL". But if they specify tasks, ONLY return those exact taskIds.
4. If they just say "I read NCERT for chapter 3 History", only check "ncert-reading" for chapter 3 History.

Return a STRICT JSON object in this format:
{
  "updates": [
    {
      "chapterId": "chapterId-here",
      "taskIds": ["ncert-reading", "class-notes"] // or "ALL" if they completed the whole chapter
    }
  ],
  "message": "A friendly confirmation message to the user acknowledging exactly what was marked."
}
Do not output any other text besides the JSON.`;

    const rawOutput = await callLLM(systemPrompt, query, 'json');
    const cleanJson = rawOutput.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(cleanJson);
  } catch (error) {
    console.error("Syllabus Chat Error:", error);
    throw error;
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function transcribeWithGemini(audioBlob) {
  const base64Audio = await blobToBase64(audioBlob);
  const mimeType = (audioBlob.type || 'audio/webm').split(';')[0];
  let lastErr;

  for (const model of GEMINI_FLASH_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: 'Transcribe the exact spoken words from this audio accurately. Output ONLY the transcribed text, with no extra commentary.' },
              { inlineData: { mimeType, data: base64Audio } },
            ],
          }],
        }),
      });

      if (!response.ok) {
        lastErr = new Error(`Gemini (${model}) HTTP ${response.status}`);
        continue;
      }

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
      if (text) return text;
      lastErr = new Error(`Empty Gemini (${model}) transcription`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Failed to transcribe audio');
}

export async function transcribeAudio(audioBlob) {
  if (!GROQ_API_KEY && !GEMINI_API_KEY) {
    throw new Error('Smart Solver AI API Key is missing. Please set GROQ_API_KEY or GEMINI_API_KEY.');
  }

  if (GROQ_API_KEY) {
    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'audio.webm');
      formData.append('model', 'whisper-large-v3-turbo');
      formData.append('temperature', '0');

      const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${GROQ_API_KEY}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `HTTP ${response.status}`);
      }

      const data = await response.json();
      if (data?.text) return data.text;
      throw new Error('Empty transcription');
    } catch (err) {
      if (!GEMINI_API_KEY) {
        throw new Error(err?.message || 'Failed to transcribe audio');
      }
      console.warn('[Smart Solver AI] Primary voice transcription failed, falling back to Gemini:', err?.message || err);
    }
  }

  return transcribeWithGemini(audioBlob);
}

export async function parseDictatedHomework(transcript) {
  const systemPrompt = `You are an assistant that extracts homework tasks from a dictation.
Return a JSON object with a single key "tasks" which is an array of task objects.
Each task object must have:
- "subject": string (e.g., Math, Science)
- "description": string (the actual task)

CRITICAL INSTRUCTION:
1. Group all tasks by subject. There must be ONLY ONE object per subject.
2. If there are multiple tasks for the same subject, combine them into the same "description" string, separated by a line break (\\n).
3. Capitalization: Always capitalize the first letter of the first word in the description.
4. Voice: Write the task description in an active, imperative voice (e.g., "Revise Chapter 2", "Solve Page 12"). Do NOT use passive voice.
5. Hindi Translation: If the subject is "Hindi", you MUST translate the entire description into the Hindi language (Devanagari script), even if it was dictated in English.

For example, if you hear "Math do chapter 5 and also Math solve page 12", return:
{"tasks": [{"subject": "Math", "description": "Do chapter 5.\\nSolve page 12."}]}
If you hear "Hindi read chapter 2", return:
{"tasks": [{"subject": "Hindi", "description": "अध्याय 2 पढ़ें।"}]}

Return ONLY the JSON object.`;

  const rawOutput = await callLLM(systemPrompt, transcript);
  const jsonMatch = rawOutput.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      return parsed.tasks || [];
    } catch (e) {
      console.error("Failed to parse homework JSON:", e);
      return [];
    }
  }
  return [];
}

export async function parseDictatedClasswork(transcript, scheduleList) {
  const systemPrompt = `You are an assistant that extracts classwork notes for specific subjects or periods from a dictation.
Here is the current schedule for the day:
${JSON.stringify(scheduleList)}
Based on the dictated text, fill in the "note" for the corresponding subjects or periods.
Return a JSON object with a single key "notes" where keys inside it are the exact period labels from the schedule (e.g., "1st", "2nd", "3rd") and values are the notes.

CRITICAL INSTRUCTION:
1. Capitalization: Always capitalize the first letter of the first word in the note.
2. Voice: Write the note in an active, past-tense voice (e.g., "Completed Chapter 5", "Read Page 20"). Do NOT use passive voice.
3. Hindi Translation: If the subject for that period is "Hindi", you MUST translate the entire note into the Hindi language (Devanagari script), even if it was dictated in English.

Example: {"notes": {"1st": "Completed Chapter 5.", "3rd": "Read Page 20."}}
If the 2nd period is Hindi and dictation says "taught grammar", return:
{"notes": {"2nd": "व्याकरण पढ़ाया।"}}

Return ONLY the JSON object. Do not output anything else.`;

  const rawOutput = await callLLM(systemPrompt, transcript);
  const jsonMatch = rawOutput.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      return parsed.notes || {};
    } catch (e) {
      console.error("Failed to parse classwork JSON:", e);
      return {};
    }
  }
  return {};
}

export async function generateTermPracticeReport(test, result, questions, userAnswers) {
  const systemPrompt = `You are an expert AI coach for 10th-grade Indian students (CBSE pattern).
Your goal is to analyze a student's performance on a Term Practice Test and generate a highly personalized, actionable diagnostic report.

You will receive JSON containing:
- The questions, their topics, types (objective/subjective), difficulty, and max marks.
- The student's score for each question.
- The total score.

Output MUST be a valid JSON matching this schema exactly:
{
  "diagnosis": {
    "summary": "Short punchy sentence summarizing the biggest issue (e.g., 'Your biggest issue isn't knowledge — it's answer execution.')",
    "strong": ["List of strong areas"],
    "needs_work": ["Areas needing work"],
    "weak": ["Weak areas"],
    "major_issue": "The main reason they are losing marks",
    "advice": "1-2 sentences of specific advice."
  },
  "chapterHealth": [
    {
      "topic": "Topic Name",
      "score": 10,
      "max": 15,
      "accuracy": 66,
      "status": "Needs Work",
      "insight": "1 sentence insight on what went wrong here"
    }
  ],
  "difficulty": {
    "easy": { "score": 10, "max": 10, "accuracy": 100 },
    "medium": { "score": 15, "max": 20, "accuracy": 75 },
    "hard": { "score": 5, "max": 10, "accuracy": 50 },
    "insight": "1 sentence summarizing difficulty performance"
  },
  "objSubj": {
    "objective": { "accuracy": 90, "insight": "Your conceptual recognition is strong." },
    "subjective": { "accuracy": 60, "insight": "You understand the concepts but lose marks while expressing them." },
    "recommendation": "Focus Area: Practice 3–5 mark answers rather than doing more MCQs."
  },
  "recovery": {
    "easy": 4,
    "moderate": 3,
    "deep": 5,
    "roi": ["Improve subjective answers → +3 marks", "Revise Excretion → +2 marks"],
    "potentialScore": "72-74/80"
  },
  "actionPlan": [
    {
      "priority": 1,
      "topic": "Topic Name",
      "time": "30 min",
      "actions": ["Revise concept", "Solve 5 questions"]
    }
  ]
}

CRITICAL: Return ONLY valid JSON. No markdown formatting, no comments.`;

  const userPrompt = JSON.stringify({
    title: test.title,
    subject: test.subjectId,
    totalScore: result.score,
    maxScore: result.total,
    performance: questions.map((q, idx) => ({
      qIdx: idx + 1,
      topic: q.topic || 'General',
      type: q.type || (q.marks === 1 ? 'objective' : 'subjective'),
      difficulty: q.difficulty || 'Medium',
      marksAvailable: q.marks || 1,
      marksObtained: userAnswers[idx] || 0
    }))
  });

  const rawOutput = await callLLM(systemPrompt, userPrompt, 'json');
  try {
    const parsed = JSON.parse(rawOutput.match(/\{[\s\S]*\}/)[0]);
    return parsed;
  } catch (e) {
    console.error("Failed to parse report JSON:", e);
    return null;
  }
}

function getTodayDateKey() {
  return new Date().toISOString().slice(0, 10);
}

function loadVisionUsageState() {
  const today = getTodayDateKey();
  const empty = {
    date: today,
    count: 0,
    perProvider: { google: 0, groq: 0, openrouter: 0 },
    recentTimestamps: [],
    cooldownUntil: 0,
  };
  if (typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(VISION_USAGE_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (parsed?.date !== today) return empty;
    const now = Date.now();
    return {
      date: today,
      count: Number(parsed.count) || 0,
      perProvider: {
        google: Number(parsed?.perProvider?.google) || 0,
        groq: Number(parsed?.perProvider?.groq) || 0,
        openrouter: Number(parsed?.perProvider?.openrouter) || 0,
      },
      recentTimestamps: Array.isArray(parsed.recentTimestamps)
        ? parsed.recentTimestamps.filter(ts => now - ts < 60_000)
        : [],
      cooldownUntil: Number(parsed.cooldownUntil) > now ? Number(parsed.cooldownUntil) : 0,
    };
  } catch {
    return empty;
  }
}

function saveVisionUsageState(state) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(VISION_USAGE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Returns whether Image Mode (vision grading) is currently safe to use
 * without risking shared API limits for Voice Mode and Text Paper Checking.
 */
export function getVisionModeStatus() {
  const hasAnyKey = Boolean(GEMINI_API_KEY || GROQ_API_KEY || OPENROUTER_API_KEY);
  if (!hasAnyKey) {
    return {
      available: false,
      remaining: 0,
      limit: VISION_DAILY_LIMIT,
      used: 0,
      reason: 'No AI vision API keys configured.',
    };
  }

  const state = loadVisionUsageState();
  const now = Date.now();

  if (state.cooldownUntil > now) {
    const mins = Math.max(1, Math.ceil((state.cooldownUntil - now) / 60_000));
    return {
      available: false,
      remaining: Math.max(0, VISION_DAILY_LIMIT - state.count),
      limit: VISION_DAILY_LIMIT,
      used: state.count,
      cooldownMinutes: mins,
      reason: `Image Mode paused for ${mins}m to protect Voice & Paper Checking API limits.`,
    };
  }

  if (state.count >= VISION_DAILY_LIMIT) {
    return {
      available: false,
      remaining: 0,
      limit: VISION_DAILY_LIMIT,
      used: state.count,
      reason: `Daily Image Mode limit reached (${VISION_DAILY_LIMIT}/${VISION_DAILY_LIMIT}) to keep Voice & Paper Checking safe.`,
    };
  }

  if (state.recentTimestamps.length >= VISION_MINUTE_LIMIT) {
    return {
      available: false,
      remaining: Math.max(0, VISION_DAILY_LIMIT - state.count),
      limit: VISION_DAILY_LIMIT,
      used: state.count,
      reason: 'Image Mode rate guard active — wait a few seconds or use Voice / Text.',
    };
  }

  return {
    available: true,
    remaining: Math.max(0, VISION_DAILY_LIMIT - state.count),
    limit: VISION_DAILY_LIMIT,
    used: state.count,
    perProvider: state.perProvider,
    reason: null,
  };
}

function isRateLimitOrQuotaError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('429') || msg.includes('rate') || msg.includes('quota') || msg.includes('limit') || msg.includes('exhausted');
}

async function callGeminiVision(systemPrompt, userPrompt, base64Data, mimeType) {
  let lastErr;
  for (const model of GEMINI_FLASH_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{
            role: 'user',
            parts: [
              { text: userPrompt },
              { inline_data: { mime_type: mimeType, data: base64Data } },
            ],
          }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      if (!response.ok) {
        lastErr = new Error(`Gemini Vision (${model}) HTTP ${response.status}`);
        continue;
      }
      const data = await response.json();
      const content = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
      if (content) return content;
      lastErr = new Error(`Empty Gemini Vision (${model}) response`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Gemini Vision failed');
}

async function callGroqVision(systemPrompt, userPrompt, imageDataUrl) {
  let lastErr;
  for (const model of GROQ_VISION_MODELS) {
    try {
      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: [
                { type: 'text', text: userPrompt },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
      });
      if (!response.ok) {
        lastErr = new Error(`Groq Vision (${model}) HTTP ${response.status}`);
        continue;
      }
      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (content) return content;
      lastErr = new Error(`Empty Groq Vision (${model}) response`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Groq Vision failed');
}

async function callOpenRouterVision(systemPrompt, userPrompt, imageDataUrl) {
  let lastErr;
  for (const model of OPENROUTER_VISION_MODELS) {
    try {
      const response = await fetch(OPENROUTER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://x-hi.vercel.app',
          'X-Title': 'Smart Solver AI Vision',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: [
                { type: 'text', text: userPrompt },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
      });
      if (!response.ok) {
        lastErr = new Error(`OpenRouter Vision (${model}) HTTP ${response.status}`);
        continue;
      }
      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (content) return content;
      lastErr = new Error(`Empty OpenRouter Vision (${model}) response`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('OpenRouter Vision failed');
}

/**
 * Routes vision requests across Google, Groq, and OpenRouter in round-robin
 * order so no single provider's quota is exhausted, with automatic circuit-breaker
 * cooldown if providers hit rate limits.
 */
async function callVisionLLM(systemPrompt, userPrompt, imageDataUrl) {
  const status = getVisionModeStatus();
  if (!status.available) {
    throw new Error(status.reason || 'Image Mode is currently disabled to protect API limits.');
  }

  const match = String(imageDataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid captured image format.');
  }
  const mimeType = match[1] || 'image/jpeg';
  const base64Data = match[2];

  const providers = [];
  if (GEMINI_API_KEY) providers.push({ id: 'google', fn: () => callGeminiVision(systemPrompt, userPrompt, base64Data, mimeType) });
  if (GROQ_API_KEY) providers.push({ id: 'groq', fn: () => callGroqVision(systemPrompt, userPrompt, imageDataUrl) });
  if (OPENROUTER_API_KEY) providers.push({ id: 'openrouter', fn: () => callOpenRouterVision(systemPrompt, userPrompt, imageDataUrl) });

  if (providers.length === 0) {
    throw new Error('No vision-capable AI provider is configured.');
  }

  let rrIdx = 0;
  try {
    rrIdx = Number(localStorage.getItem(VISION_RR_STORAGE_KEY)) || 0;
  } catch {
    rrIdx = 0;
  }
  const startIdx = rrIdx % providers.length;
  const rotated = [...providers.slice(startIdx), ...providers.slice(0, startIdx)];
  try {
    localStorage.setItem(VISION_RR_STORAGE_KEY, String((startIdx + 1) % providers.length));
  } catch {
    // Ignore storage errors
  }

  let sawRateLimit = false;
  for (const provider of rotated) {
    try {
      const result = await provider.fn();
      const usage = loadVisionUsageState();
      usage.count += 1;
      usage.perProvider[provider.id] = (usage.perProvider[provider.id] || 0) + 1;
      usage.recentTimestamps = [...usage.recentTimestamps, Date.now()];
      saveVisionUsageState(usage);
      return { content: result, provider: provider.id };
    } catch (err) {
      if (isRateLimitOrQuotaError(err)) sawRateLimit = true;
      console.warn(`[Smart Solver Vision] ${provider.id} failed, rotating to next:`, err?.message || err);
    }
  }

  if (sawRateLimit) {
    const usage = loadVisionUsageState();
    usage.cooldownUntil = Date.now() + VISION_COOLDOWN_MS;
    saveVisionUsageState(usage);
    throw new Error('Vision APIs hit rate limits. Image Mode paused for 15 minutes to protect Voice & Paper Checking.');
  }

  throw new Error('All vision providers are temporarily busy. Please use Voice or Text mode.');
}

function normalizeSubjectiveEval(parsed, cleanPoints, maxMarks) {
  const rawResults = Array.isArray(parsed?.pointResults) ? parsed.pointResults : [];
  const pointResults = cleanPoints.map((pt, idx) => {
    const r = rawResults[idx] || {};
    return {
      point: pt,
      matched: Boolean(r.matched),
      reason: typeof r.reason === 'string' ? r.reason.trim() : '',
    };
  });

  const matchedCount = pointResults.filter(p => p.matched).length;
  const computedMarks = cleanPoints.length > 0
    ? Math.round(((matchedCount / cleanPoints.length) * maxMarks) * 2) / 2
    : 0;
  const marksAwarded = Math.min(maxMarks, Math.max(0, computedMarks));

  // Marks-giving rule: if even a single point is present in the user's answer, mark as true; otherwise false.
  const isCorrect = matchedCount >= 1;

  return {
    pointResults,
    marksAwarded,
    maxMarks,
    isCorrect,
    extractedText: typeof parsed?.extractedText === 'string' ? parsed.extractedText.trim() : '',
    feedback: typeof parsed?.feedback === 'string' && parsed.feedback.trim()
      ? parsed.feedback.trim()
      : (isCorrect ? 'Good effort! At least one key point was covered.' : 'None of the key marking points were covered.'),
  };
}

export async function evaluateSubjectiveAnswer(questionText, answerPoints = [], marks = null, userAnswer = '') {
  const cleanPoints = Array.isArray(answerPoints)
    ? answerPoints.map(p => String(p).trim()).filter(Boolean)
    : [];
  const maxMarks = Number(marks) > 0 ? Number(marks) : Math.max(1, cleanPoints.length);
  const trimmedAnswer = String(userAnswer || '').trim();

  if (!trimmedAnswer) {
    return {
      pointResults: cleanPoints.map(point => ({ point, matched: false, reason: 'No answer submitted.' })),
      marksAwarded: 0,
      maxMarks,
      isCorrect: false,
      feedback: 'No answer was submitted.',
    };
  }

  const numberedPoints = cleanPoints.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');

  const systemPrompt = `You are a genuine, fair, and student-friendly academic examiner grading a subjective answer.

Your job is to compare the student's answer against the official marking points.

GRADING RULES (VERY IMPORTANT):
1. Check each expected marking point individually against the student's answer.
2. Judge by conceptual accuracy and meaning — NOT exact wording, grammar, or voice-transcription quirks (e.g., minor spelling/punctuation errors from speech-to-text should be forgiven if the concept is clearly right).
3. Be genuine and marks-giving: if the student's answer accurately conveys a marking point (even in their own words or concisely), mark that point as matched: true.
4. Do NOT award a point if the student's answer is completely off-topic, factually wrong on that point, or does not mention that concept at all.
5. "marksAwarded" should reflect how many points were accurately covered, scaled out of ${maxMarks} marks (if ${cleanPoints.length} points = ${maxMarks} marks, 1 mark per matched point; otherwise proportional, rounded to nearest 0.5).
6. Return STRICT JSON only in this exact format:
{
  "pointResults": [
    { "point": "exact point text", "matched": true, "reason": "short 1-sentence reason" }
  ],
  "marksAwarded": 2,
  "maxMarks": ${maxMarks},
  "feedback": "1-2 sentences of genuine, encouraging examiner feedback."
}`;

  const userPrompt = `Question (${maxMarks} Marks):
${questionText}

Official Answer Points (${cleanPoints.length} points):
${numberedPoints}

Student's Answer:
${trimmedAnswer}`;

  const rawOutput = await callLLM(systemPrompt, userPrompt, 'json');
  const cleanJson = rawOutput.replace(/```json/gi, '').replace(/```/g, '').trim();
  const parsed = JSON.parse(cleanJson);

  return normalizeSubjectiveEval(parsed, cleanPoints, maxMarks);
}

export async function evaluateSubjectiveImageAnswer(questionText, answerPoints = [], marks = null, imageDataUrl = '') {
  const cleanPoints = Array.isArray(answerPoints)
    ? answerPoints.map(p => String(p).trim()).filter(Boolean)
    : [];
  const maxMarks = Number(marks) > 0 ? Number(marks) : Math.max(1, cleanPoints.length);

  if (!imageDataUrl) {
    return {
      pointResults: cleanPoints.map(point => ({ point, matched: false, reason: 'No answer image submitted.' })),
      marksAwarded: 0,
      maxMarks,
      isCorrect: false,
      extractedText: '',
      feedback: 'No answer image was submitted.',
    };
  }

  const numberedPoints = cleanPoints.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');

  const systemPrompt = `You are a genuine, fair, and student-friendly academic examiner grading a handwritten student answer from a notebook photo.

Your job is to read the handwritten answer in the image and compare it against the official marking points.

GRADING RULES (VERY IMPORTANT):
1. Carefully read the handwriting, equations, and diagrams in the photo. If the photo is blurry or unreadable, say so honestly in extractedText and feedback.
2. Check each expected marking point individually against what the student wrote on the page.
3. Judge by conceptual accuracy and meaning — forgive minor handwriting/spelling slips if the concept is clearly right.
4. Be genuine and marks-giving: if the student's written answer accurately conveys a marking point, mark that point as matched: true.
5. "marksAwarded" should reflect how many points were accurately covered, scaled out of ${maxMarks} marks.
6. Return STRICT JSON only in this exact format:
{
  "extractedText": "concise summary/transcription of what the student wrote in the photo",
  "pointResults": [
    { "point": "exact point text", "matched": true, "reason": "short 1-sentence reason" }
  ],
  "marksAwarded": 2,
  "maxMarks": ${maxMarks},
  "feedback": "1-2 sentences of genuine, encouraging examiner feedback."
}`;

  const userPrompt = `Question (${maxMarks} Marks):
${questionText}

Official Answer Points (${cleanPoints.length} points):
${numberedPoints}

Please read the student's handwritten answer in the attached image and grade it against the official points.`;

  const { content, provider } = await callVisionLLM(systemPrompt, userPrompt, imageDataUrl);
  const cleanJson = content.replace(/```json/gi, '').replace(/```/g, '').trim();
  const jsonMatch = cleanJson.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleanJson);

  return {
    ...normalizeSubjectiveEval(parsed, cleanPoints, maxMarks),
    visionProvider: provider,
  };
}

export async function generateQuizExplanation(question, options, correctOptionIndex) {
  try {
    const vectorResponse = await fetch('https://pdf-rag-vercel-api.vercel.app/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: question })
    });
    
    let contextResults = "";
    if (vectorResponse.ok) {
      const vectorData = await vectorResponse.json();
      contextResults = vectorData.results || "";
    }

    const correctOptionText = options[correctOptionIndex];
    let optionsText = options.map((opt, i) => `${String.fromCharCode(65 + i)}. ${opt}`).join('\n');

    const synthesisSystemPrompt = `You are an expert AI tutor. A student just completed a quiz question.
Your task is to explain WHY the correct answer is correct.

Question: ${question}
Options:
${optionsText}

Correct Answer: ${String.fromCharCode(65 + correctOptionIndex)}. ${correctOptionText}

STRICT RULES:
1. Keep the explanation VERY SHORT, SIMPLE, and EASY TO UNDERSTAND (around 2 to 4 short sentences or 3 brief bullet points max, under ~60 words).
2. State clearly why the correct answer is right in plain, student-friendly language. Do NOT write long essays or big headings.
3. Use the provided context below if it helps, otherwise use general academic knowledge.
4. Use simple markdown and inline $...$ LaTeX only when needed.

--- Context ---
${contextResults}`;

    const finalAnswer = await callLLM(synthesisSystemPrompt, question);
    return finalAnswer;
  } catch (error) {
    console.error("Quiz Explanation Error:", error);
    return "Failed to generate explanation. Please try again.";
  }
}
