import { useState, useRef, useMemo, useEffect } from 'react';
import {
  X, Play, Users, Clock, Shield, AlertCircle,
  Copy, Check, Upload, FileJson, Sparkles, CheckCircle2,
  Layers, BookOpen, Hash, FolderOpen,
} from 'lucide-react';
import { syllabusData } from '../../data/syllabusData';
import { getJsonQuizLibrary } from '../../services/jsonQuizArchiveService';

export const JSON_TEMPLATE = {
  title: 'Quadratic Equations & Arithmetic Practice',
  subject: 'Maths',
  difficulty: 'Medium',
  questions: [
    {
      type: 'mcq',
      text: 'If the roots of $x^2 - 5x + k = 0$ are equal, what is the value of $k$?',
      options: ['25/4', '5/2', '25', '4/25'],
      correctOptionIndex: 0,
      time: 45,
      topic: 'Nature of Roots',
      difficulty: 'Medium',
    },
    {
      type: 'numeric',
      text: 'Find the discriminant of $x^2 - 11x + 5.5 = 0$? (Enter a number)',
      correctAnswer: 99,
      time: 120,
      topic: 'Discriminant',
      difficulty: 'Medium',
    },
    {
      type: 'subjective',
      text: 'State three properties of magnetic field lines.',
      marks: 3,
      answerPoints: [
        'They emerge from the north pole and merge at the south pole outside the magnet.',
        'They form closed continuous curves.',
        'Two magnetic field lines never intersect each other.',
      ],
      time: 180,
      topic: 'Magnetic Field Lines',
      difficulty: 'Medium',
    },
  ],
};

export const JSON_TEMPLATE_STR = JSON.stringify(JSON_TEMPLATE, null, 2);

export const AI_PROMPT_TEMPLATE = `Generate a set of 10 questions on [TOPIC / CHAPTER] for [CLASS / EXAM].
Return ONLY valid JSON (no markdown code fences, no extra text) matching this exact structure:

${JSON_TEMPLATE_STR}

Field-by-Field Explanation:
- "title" (string, optional): Title of the quiz shown on the lobby/start card.
- "subject" (string, optional): Subject name (e.g., "Maths", "Science", "Physics").
- "difficulty" (string, optional): Overall difficulty ("Easy", "Medium", "Hard", or "Mixed").
- "questions" (array, REQUIRED): List of question objects.
  Inside each question object:
  - "type" (string, optional, default "mcq"): "mcq" (4 options), "numeric" (number-only answer), or "subjective" (pointer-based written/voice answer checked by AI).
  - "text" (string, REQUIRED): The question text. Use $...$ for inline LaTeX math if needed.
  - "image" (string, optional): Public image URL (https://...) to display with the question (for diagrams, graphs, figures).
  - "time" (number, optional, default 30): Fixed time limit in SECONDS for this specific question (5 to 3600, e.g., 30, 60, 120, or 600 for long problems).
  - "topic" (string, optional): Sub-topic name.
  - "difficulty" (string, optional): "Easy", "Medium", "Hard", or "Super Hard".

  If "type" is "mcq":
  - "options" (array of strings, REQUIRED): Exactly 4 non-empty option strings.
  - "correctOptionIndex" (integer, REQUIRED): 0-based index (0, 1, 2, or 3) of the correct option.

  If "type" is "numeric":
  - "correctAnswer" (number, REQUIRED): The exact numeric answer (e.g., 99, -4, 3.5). Numbers only — no units or text.

  If "type" is "subjective":
  - "answerPoints" (array of strings, REQUIRED): Clear, concise marking-scheme pointers (e.g., 3 bullet points for a 3-mark question). Each string should represent one distinct gradable point.
  - "marks" (number, optional, defaults to answerPoints.length): Total marks for the question (e.g., 2, 3, or 5).`;

function getLineColFromOffset(text, offset) {
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  const slice = text.slice(0, safeOffset);
  const lines = slice.split('\n');
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

function findQuestionFieldLine(text, questionIndex, fieldName) {
  // Locate the start of the questions array (either root `[` or `"questions": [`)
  let searchStart = 0;
  const qPropMatch = text.match(/"questions"\s*:\s*\[/);
  if (qPropMatch && qPropMatch.index !== undefined) {
    searchStart = qPropMatch.index + qPropMatch[0].length - 1;
  } else {
    const firstBracket = text.indexOf('[');
    if (firstBracket !== -1) searchStart = firstBracket;
  }

  // Walk character-by-character to find the i-th top-level object inside the array
  let inString = false;
  let escape = false;
  let braceDepth = 0;
  let currentIdx = -1;
  let objStart = -1;
  let objEnd = text.length;

  for (let i = searchStart; i < text.length; i++) {
    const ch = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === '{') {
      if (braceDepth === 0) {
        currentIdx++;
        if (currentIdx === questionIndex) objStart = i;
      }
      braceDepth++;
    } else if (ch === '}') {
      braceDepth--;
      if (braceDepth === 0 && currentIdx === questionIndex) {
        objEnd = i + 1;
        break;
      }
    }
  }

  if (objStart === -1) return null;

  if (fieldName) {
    const objSlice = text.slice(objStart, objEnd);
    const fieldMatch = objSlice.match(new RegExp(`"${fieldName}"\\s*:`));
    if (fieldMatch && fieldMatch.index !== undefined) {
      return getLineColFromOffset(text, objStart + fieldMatch.index).line;
    }
  }
  return getLineColFromOffset(text, objStart).line;
}

function formatLineError(text, questionIndex, fieldName, reason) {
  const line = findQuestionFieldLine(text, questionIndex, fieldName);
  const linePrefix = line ? `Line ${line} ` : '';
  return `${linePrefix}(Question #${questionIndex + 1}): ${reason}`;
}

export function parseAndValidateQuizJson(rawText) {
  const trimmed = rawText.trim();
  if (!trimmed) return { error: null, parsed: null };

  // Strip accidental ```json ... ``` wrappers if pasted from an AI chat
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let data;
  try {
    data = JSON.parse(cleaned);
  } catch (err) {
    const posMatch = err.message.match(/position\s+(\d+)/i);
    if (posMatch) {
      const { line, col } = getLineColFromOffset(cleaned, Number(posMatch[1]));
      return { error: `Line ${line}, Col ${col}: Invalid JSON syntax — ${err.message}`, parsed: null };
    }
    return { error: `Invalid JSON syntax: ${err.message}`, parsed: null };
  }

  const rawQuestions = Array.isArray(data) ? data : data?.questions;
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    return {
      error: 'Line 1: JSON must be an array of questions or an object with a non-empty "questions" array.',
      parsed: null,
    };
  }

  const normalizedQuestions = [];
  for (let i = 0; i < rawQuestions.length; i++) {
    const q = rawQuestions[i];
    if (!q || typeof q !== 'object' || Array.isArray(q)) {
      return { error: formatLineError(cleaned, i, null, 'Each question must be a JSON object.'), parsed: null };
    }

    const qType = q.type === undefined ? 'mcq' : String(q.type).trim().toLowerCase();
    if (qType !== 'mcq' && qType !== 'numeric' && qType !== 'subjective') {
      return {
        error: formatLineError(cleaned, i, 'type', `Invalid "type" ("${q.type}"). Must be "mcq", "numeric", or "subjective".`),
        parsed: null,
      };
    }

    const qText = typeof q.text === 'string' && q.text.trim()
      ? q.text.trim()
      : typeof q.question === 'string' && q.question.trim()
        ? q.question.trim()
        : null;

    if (!qText) {
      return {
        error: formatLineError(cleaned, i, 'text', 'Missing or empty "text" field.'),
        parsed: null,
      };
    }

    let qTime = null;
    if (q.time !== undefined && q.time !== null && q.time !== '') {
      const parsedTime = Number(q.time);
      if (!Number.isFinite(parsedTime) || parsedTime < 5 || parsedTime > 3600) {
        return {
          error: formatLineError(cleaned, i, 'time', `Invalid "time" (${q.time}). Must be a number of seconds between 5 and 3600.`),
          parsed: null,
        };
      }
      qTime = Math.round(parsedTime);
    }

    const rawImage = q.image ?? q.imageUrl ?? q.img;
    let qImage = null;
    if (rawImage !== undefined && rawImage !== null && String(rawImage).trim() !== '') {
      const imgStr = String(rawImage).trim();
      if (!/^https?:\/\/\S+$/i.test(imgStr) && !imgStr.startsWith('/')) {
        return {
          error: formatLineError(cleaned, i, 'image', `Invalid "image" URL ("${imgStr}"). Must be a public http(s):// URL.`),
          parsed: null,
        };
      }
      qImage = imgStr;
    }

    const baseFields = {
      text: qText,
      time: qTime,
      topic: typeof q.topic === 'string' ? q.topic.trim() : '',
      difficulty: typeof q.difficulty === 'string' && q.difficulty.trim() ? q.difficulty.trim() : 'Medium',
      originalIndex: i,
      ...(qImage ? { image: qImage } : {}),
    };

    if (qType === 'subjective') {
      const rawPoints = q.answerPoints ?? q.points ?? q.correctAnswer;
      let cleanPoints = [];
      if (Array.isArray(rawPoints)) {
        cleanPoints = rawPoints
          .map(p => (typeof p === 'string' || typeof p === 'number') ? String(p).trim() : '')
          .filter(Boolean);
      } else if (typeof rawPoints === 'string' && rawPoints.trim()) {
        cleanPoints = rawPoints
          .split(/\r?\n/)
          .map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
          .filter(Boolean);
      }

      if (cleanPoints.length === 0) {
        return {
          error: formatLineError(cleaned, i, 'answerPoints', 'Subjective question must have a non-empty "answerPoints" array of marking points.'),
          parsed: null,
        };
      }

      let qMarks = cleanPoints.length;
      if (q.marks !== undefined && q.marks !== null && q.marks !== '') {
        const parsedMarks = Number(q.marks);
        if (!Number.isFinite(parsedMarks) || parsedMarks <= 0 || parsedMarks > 20) {
          return {
            error: formatLineError(cleaned, i, 'marks', `Invalid "marks" (${q.marks}). Must be a positive number between 1 and 20.`),
            parsed: null,
          };
        }
        qMarks = parsedMarks;
      }

      normalizedQuestions.push({
        ...baseFields,
        type: 'subjective',
        answerPoints: cleanPoints,
        marks: qMarks,
      });
    } else if (qType === 'numeric') {
      const rawAns = q.correctAnswer;
      const ansStr = rawAns === undefined || rawAns === null ? '' : String(rawAns).trim();
      if (!ansStr || !/^-?\d+(\.\d+)?$/.test(ansStr)) {
        return {
          error: formatLineError(cleaned, i, 'correctAnswer', `Numeric question must have a valid number in "correctAnswer" (got "${rawAns}").`),
          parsed: null,
        };
      }

      normalizedQuestions.push({
        ...baseFields,
        type: 'numeric',
        correctAnswer: Number(ansStr),
      });
    } else {
      if (!Array.isArray(q.options) || q.options.length < 2) {
        return {
          error: formatLineError(cleaned, i, 'options', 'MCQ question must have an "options" array with at least 2 choices.'),
          parsed: null,
        };
      }

      const cleanOptions = q.options.map(o => (typeof o === 'string' || typeof o === 'number') ? String(o).trim() : '');
      if (cleanOptions.some(o => !o)) {
        return {
          error: formatLineError(cleaned, i, 'options', 'All entries in "options" must be non-empty strings or numbers.'),
          parsed: null,
        };
      }

      const correctIdx = Number(q.correctOptionIndex);
      if (!Number.isInteger(correctIdx) || correctIdx < 0 || correctIdx >= cleanOptions.length) {
        return {
          error: formatLineError(cleaned, i, 'correctOptionIndex', `Invalid "correctOptionIndex" (${q.correctOptionIndex}). Must be an integer from 0 to ${cleanOptions.length - 1}.`),
          parsed: null,
        };
      }

      normalizedQuestions.push({
        ...baseFields,
        type: 'mcq',
        options: cleanOptions,
        correctOptionIndex: correctIdx,
      });
    }
  }

  return {
    error: null,
    parsed: {
      title: (!Array.isArray(data) && typeof data.title === 'string' && data.title.trim())
        ? data.title.trim()
        : 'Custom JSON Quiz',
      subject: (!Array.isArray(data) && typeof data.subject === 'string' && data.subject.trim())
        ? data.subject.trim()
        : 'Custom',
      difficulty: (!Array.isArray(data) && typeof data.difficulty === 'string' && data.difficulty.trim())
        ? data.difficulty.trim()
        : 'Mixed',
      questions: normalizedQuestions,
    },
  };
}

export default function CustomJsonQuizModal({ onClose, onStart, onlineMembers, currentCoHosts }) {
  const [jsonInput, setJsonInput] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedChapter, setSelectedChapter] = useState('');
  const [timePerQuestion, setTimePerQuestion] = useState(30);
  const [quizMode, setQuizMode] = useState('all');
  const [selectedCoHosts, setSelectedCoHosts] = useState(currentCoHosts || []);
  const [copiedType, setCopiedType] = useState(null); // 'schema' | 'prompt' | null
  const [showSchemaPreview, setShowSchemaPreview] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryItems, setLibraryItems] = useState([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  const fileInputRef = useRef(null);

  const handleToggleLibrary = async () => {
    const next = !showLibrary;
    setShowLibrary(next);
    if (next) {
      setLoadingLibrary(true);
      try {
        const items = await getJsonQuizLibrary();
        setLibraryItems(items);
      } catch (err) {
        setSubmitError(err?.message || 'Failed to load quiz library.');
      } finally {
        setLoadingLibrary(false);
      }
    }
  };

  const handleImportFromLibrary = (item) => {
    setJsonInput(JSON.stringify(item.jsonData || {}, null, 2));
    setSubmitError('');
    setShowLibrary(false);
  };

  const subjectOptions = useMemo(() => {
    if (!selectedSection) return [];
    return syllabusData.find(s => s.sectionId === selectedSection)?.subjects || [];
  }, [selectedSection]);

  const chapterOptions = useMemo(() => {
    if (!selectedSubject) return [];
    return subjectOptions.find(s => s.subjectId === selectedSubject)?.chapters || [];
  }, [subjectOptions, selectedSubject]);

  useEffect(() => { setSelectedSubject(''); setSelectedChapter(''); }, [selectedSection]);
  useEffect(() => { setSelectedChapter(''); }, [selectedSubject]);

  const { error: parseError, parsed } = parseAndValidateQuizJson(jsonInput);

  const handleCopy = async (text, type) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setSubmitError('Clipboard access failed. Please copy manually from the schema preview.');
      setShowSchemaPreview(true);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setJsonInput(content);
      setSubmitError('');
    };
    reader.onerror = () => {
      setSubmitError('Failed to read the selected JSON file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!selectedSection || !selectedSubject || !selectedChapter) {
      setSubmitError('Please select Section, Subject, and Chapter before starting.');
      return;
    }

    if (!parsed || parseError) {
      setSubmitError(parseError || 'Please paste or upload a valid JSON question set first.');
      return;
    }

    const secObj = syllabusData.find(s => s.sectionId === selectedSection);
    const subObj = subjectOptions.find(s => s.subjectId === selectedSubject);
    const chObj = chapterOptions.find(c => c.chapterId === selectedChapter);

    setSubmitting(true);
    try {
      await onStart({
        quizId: Date.now().toString(),
        testId: null,
        sectionId: selectedSection,
        sectionName: secObj?.sectionName || selectedSection,
        subjectId: selectedSubject,
        subject: subObj?.subjectName || parsed.subject,
        chapterId: selectedChapter,
        chapterTitle: chObj?.chapterName || parsed.title,
        difficulty: parsed.difficulty,
        questions: parsed.questions,
        quizMode,
        timePerQuestion: quizMode === 'dynamic' ? 180 : timePerQuestion,
        currentQuestionIndex: 0,
        status: 'reading',
        questionStartedAt: null,
        coHostPhones: selectedCoHosts,
        isCustomJson: true,
        createdAt: Date.now(),
      });
    } catch (err) {
      setSubmitError(err?.message || 'Failed to launch quiz.');
      setSubmitting(false);
    }
  };

  return (
    <div style={styles.overlay} onClick={onClose} role="dialog" aria-modal="true" aria-label="Custom JSON Quiz">
      <div style={styles.modal} onClick={e => e.stopPropagation()} className="spring-up">
        {/* Header */}
        <div style={styles.header}>
          <div style={styles.headerIcon}>
            <FileJson size={20} color="#10b981" />
          </div>
          <div>
            <h2 style={styles.title}>JSON Quiz Studio</h2>
            <p style={styles.subtitle}>Copy the JSON format for AI, upload/paste questions, and launch live.</p>
          </div>
          <button style={styles.closeBtn} onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          {/* Step 1: Copy JSON Schema / AI Prompt */}
          <div style={styles.schemaCard}>
            <div style={styles.schemaTop}>
              <div>
                <div style={styles.schemaTitle}>1. Copy JSON Structure for AI</div>
                <div style={styles.schemaSub}>Give this schema to ChatGPT / Gemini / Claude to generate your quiz.</div>
              </div>
              <button
                type="button"
                style={styles.togglePreviewBtn}
                onClick={() => setShowSchemaPreview(v => !v)}
              >
                {showSchemaPreview ? 'Hide Schema' : 'View Schema'}
              </button>
            </div>

            <div style={styles.copyRow}>
              <button
                type="button"
                style={styles.copyBtn}
                onClick={() => handleCopy(JSON_TEMPLATE_STR, 'schema')}
              >
                {copiedType === 'schema' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                <span>{copiedType === 'schema' ? 'Copied JSON!' : 'Copy JSON Structure'}</span>
              </button>
              <button
                type="button"
                style={{ ...styles.copyBtn, borderColor: 'rgba(139,92,246,0.35)', color: '#c4b5fd' }}
                onClick={() => handleCopy(AI_PROMPT_TEMPLATE, 'prompt')}
              >
                {copiedType === 'prompt' ? <Check size={14} color="#10b981" /> : <Sparkles size={14} />}
                <span>{copiedType === 'prompt' ? 'Copied AI Prompt!' : 'Copy AI Prompt + JSON'}</span>
              </button>
            </div>

            {showSchemaPreview && (
              <pre style={styles.schemaPre}>{JSON_TEMPLATE_STR}</pre>
            )}
          </div>

          {/* Step 2: Upload or Paste JSON */}
          <div style={styles.field}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={styles.label}>2. Paste or Upload Quiz JSON</label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  style={{ ...styles.uploadBtn, borderColor: 'rgba(16,185,129,0.38)', color: '#6ee7b7' }}
                  onClick={handleToggleLibrary}
                >
                  <FolderOpen size={13} /> {showLibrary ? 'Hide Library' : 'Library'}
                </button>
                <button
                  type="button"
                  style={styles.uploadBtn}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={13} /> Upload .json
                </button>
              </div>
            </div>

            {showLibrary && (
              <div style={{
                padding: '0.65rem', borderRadius: '10px',
                background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.25)',
                display: 'flex', flexDirection: 'column', gap: '0.45rem',
                maxHeight: '190px', overflowY: 'auto', marginBottom: '0.4rem',
              }}>
                {loadingLibrary ? (
                  <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)', padding: '0.5rem', textAlign: 'center' }}>
                    Loading saved quizzes…
                  </div>
                ) : libraryItems.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.55)', padding: '0.5rem', textAlign: 'center' }}>
                    No saved quizzes in Library yet. Save quizzes from Admin → JSON Quiz Studio.
                  </div>
                ) : (
                  libraryItems.map(item => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem',
                        padding: '0.45rem 0.65rem', borderRadius: '8px',
                        background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.55)' }}>
                          {item.subject} • {item.questionCount} Qs • {item.difficulty}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleImportFromLibrary(item)}
                        style={{
                          padding: '0.32rem 0.65rem', borderRadius: '7px', cursor: 'pointer', flexShrink: 0,
                          background: 'rgba(16,185,129,0.2)', border: '1px solid rgba(16,185,129,0.45)',
                          color: '#34d399', fontSize: '0.76rem', fontWeight: 700,
                        }}
                      >
                        Import
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            <textarea
              style={styles.textarea}
              rows={7}
              placeholder={'Paste your JSON here (either { "title": "...", "questions": [...] } or [ ... ])'}
              value={jsonInput}
              onChange={e => { setJsonInput(e.target.value); setSubmitError(''); }}
              spellCheck={false}
            />

            {/* Live validation status */}
            {parseError && (
              <div style={styles.errorBox}>
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{parseError}</span>
              </div>
            )}
            {parsed && !parseError && (
              <div style={styles.validBox}>
                <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                <span>
                  Ready: <strong>{parsed.questions.length}</strong> question{parsed.questions.length === 1 ? '' : 's'} loaded
                  {parsed.title ? ` (${parsed.title})` : ''} —{' '}
                  {parsed.questions.filter(q => q.type === 'mcq').length} MCQ,{' '}
                  {parsed.questions.filter(q => q.type === 'numeric').length} Numeric,{' '}
                  {parsed.questions.filter(q => q.type === 'subjective').length} Subjective.
                </span>
              </div>
            )}
          </div>

          {/* Mandatory Section, Subject & Chapter */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
            <div style={styles.field}>
              <label style={styles.label}>
                <Layers size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Section *
              </label>
              <select
                style={styles.select}
                value={selectedSection}
                onChange={e => { setSelectedSection(e.target.value); setSubmitError(''); }}
                required
              >
                <option value="">-- Section --</option>
                {syllabusData.map(s => (
                  <option key={s.sectionId} value={s.sectionId}>{s.sectionName}</option>
                ))}
              </select>
            </div>

            <div style={styles.field}>
              <label style={styles.label}>
                <BookOpen size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Subject *
              </label>
              <select
                style={styles.select}
                value={selectedSubject}
                onChange={e => { setSelectedSubject(e.target.value); setSubmitError(''); }}
                disabled={!selectedSection}
                required
              >
                <option value="">-- Subject --</option>
                {subjectOptions.map(s => (
                  <option key={s.subjectId} value={s.subjectId}>{s.subjectName}</option>
                ))}
              </select>
            </div>

            <div style={styles.field}>
              <label style={styles.label}>
                <Hash size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Chapter *
              </label>
              <select
                style={styles.select}
                value={selectedChapter}
                onChange={e => { setSelectedChapter(e.target.value); setSubmitError(''); }}
                disabled={!selectedSubject}
                required
              >
                <option value="">-- Chapter --</option>
                {chapterOptions.map(c => (
                  <option key={c.chapterId} value={c.chapterId}>{c.chapterName}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Time Limit & Co-Hosts */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
            <div style={styles.field}>
              <label style={styles.label}>
                <Clock size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Default Time Limit (if &quot;time&quot; omitted)
              </label>
              <select
                style={styles.select}
                value={quizMode === 'dynamic' ? 180 : timePerQuestion}
                onChange={e => setTimePerQuestion(Number(e.target.value))}
                disabled={quizMode === 'dynamic'}
              >
                {quizMode === 'dynamic' && <option value={180}>180 Seconds (Dynamic)</option>}
                <option value={15}>15 Seconds</option>
                <option value={30}>30 Seconds</option>
                <option value={60}>60 Seconds</option>
                <option value={90}>90 Seconds</option>
                <option value={120}>120 Seconds</option>
              </select>
            </div>

            <div style={styles.field}>
              <label style={styles.label}>
                <Shield size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Co-Hosts
              </label>
              <div style={styles.checkboxGroup}>
                {onlineMembers.map(m => (
                  <label key={m.phone} style={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={selectedCoHosts.includes(m.phone)}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedCoHosts([...selectedCoHosts, m.phone]);
                        else setSelectedCoHosts(selectedCoHosts.filter(p => p !== m.phone));
                      }}
                    />
                    {m.name}
                  </label>
                ))}
                {onlineMembers.length === 0 && <span style={styles.hint}>No members online.</span>}
              </div>
            </div>
          </div>

          {/* Quiz Mode */}
          <div style={styles.field}>
            <label style={styles.label}>
              <Users size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />
              Quiz Mode
            </label>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setQuizMode('all')} style={{ ...styles.modeBtn, ...(quizMode === 'all' ? styles.modeBtnActive : {}) }}>
                All Players <span style={styles.modeDesc}>Everyone can answer.</span>
              </button>
              <button type="button" onClick={() => setQuizMode('fastest')} style={{ ...styles.modeBtn, ...(quizMode === 'fastest' ? styles.modeBtnActive : {}) }}>
                Fastest Finger First <span style={styles.modeDesc}>Only first answer locks.</span>
              </button>
              <button type="button" onClick={() => setQuizMode('dynamic')} style={{ ...styles.modeBtn, ...(quizMode === 'dynamic' ? styles.modeBtnActive : {}) }}>
                Dynamic Pace <span style={styles.modeDesc}>Adapts to majority speed.</span>
              </button>
            </div>
          </div>

          {submitError && (
            <div style={styles.errorBox}>
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{submitError}</span>
            </div>
          )}

          <button
            type="submit"
            className="auth-btn primary"
            style={{ padding: '0.8rem', marginTop: '0.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
            disabled={!parsed || Boolean(parseError) || submitting}
          >
            <Play size={16} />
            {submitting ? 'Starting Quiz…' : `Launch Live Quiz${parsed ? ` (${parsed.questions.length} Qs)` : ''}`}
          </button>
        </form>
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)',
    backdropFilter: 'blur(4px)', zIndex: 1000,
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
  },
  modal: {
    background: 'var(--surface)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: 600,
    boxShadow: '0 24px 60px rgba(0,0,0,0.5)', overflow: 'hidden',
    display: 'flex', flexDirection: 'column', maxHeight: '92vh',
  },
  header: {
    display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
    padding: '1.15rem 1.4rem 0.95rem', borderBottom: '1px solid var(--border)',
    flexShrink: 0,
  },
  headerIcon: {
    flexShrink: 0, width: 40, height: 40, borderRadius: 'var(--radius-sm)',
    background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.25)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  title: {
    fontFamily: 'Outfit, sans-serif', fontSize: '1.05rem', fontWeight: 700,
    color: 'var(--text-primary)', margin: 0,
  },
  subtitle: {
    fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem', marginBottom: 0,
  },
  closeBtn: {
    marginLeft: 'auto', flexShrink: 0, background: 'none', border: 'none',
    cursor: 'pointer', color: 'var(--text-muted)', padding: '0.2rem',
  },
  form: {
    padding: '1.15rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '0.95rem',
    overflowY: 'auto', flex: 1,
  },
  schemaCard: {
    background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', padding: '0.8rem 0.9rem',
    display: 'flex', flexDirection: 'column', gap: '0.6rem',
  },
  schemaTop: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem',
  },
  schemaTitle: { fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' },
  schemaSub: { fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.1rem' },
  togglePreviewBtn: {
    background: 'none', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
    color: 'var(--text-secondary)', fontSize: '0.74rem', padding: '0.25rem 0.55rem',
    cursor: 'pointer', flexShrink: 0, fontFamily: 'inherit',
  },
  copyRow: { display: 'flex', gap: '0.5rem', flexWrap: 'wrap' },
  copyBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
    background: 'var(--surface)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)',
    padding: '0.45rem 0.75rem', fontSize: '0.78rem', fontWeight: 600,
    cursor: 'pointer', fontFamily: 'inherit',
  },
  schemaPre: {
    margin: 0, padding: '0.7rem', borderRadius: 'var(--radius-sm)',
    background: 'rgba(0,0,0,0.35)', border: '1px solid var(--border)',
    color: '#cbd5e1', fontSize: '0.72rem', lineHeight: 1.45,
    overflowX: 'auto', maxHeight: '190px', fontFamily: 'monospace',
  },
  field: { display: 'flex', flexDirection: 'column', gap: '0.35rem' },
  label: { fontSize: '0.83rem', fontWeight: 600, color: 'var(--text-secondary)' },
  uploadBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
    background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)',
    padding: '0.28rem 0.65rem', fontSize: '0.76rem', fontWeight: 600,
    cursor: 'pointer', fontFamily: 'inherit',
  },
  textarea: {
    background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)',
    padding: '0.65rem 0.8rem', fontSize: '0.78rem', fontFamily: 'monospace',
    outline: 'none', resize: 'vertical', minHeight: '130px', lineHeight: 1.45,
  },
  select: {
    background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)',
    padding: '0.55rem 0.85rem', fontSize: '0.88rem', fontFamily: 'inherit', outline: 'none',
    cursor: 'pointer', minWidth: 0,
  },
  input: {
    background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)',
    padding: '0.55rem 0.85rem', fontSize: '0.88rem', fontFamily: 'inherit', outline: 'none',
    minWidth: 0,
  },
  hint: { fontSize: '0.75rem', color: 'var(--text-muted)' },
  modeBtn: {
    flex: 1, minWidth: '140px', background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', padding: '0.65rem', color: 'var(--text-primary)',
    cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem',
    textAlign: 'center', transition: 'all 0.2s', fontSize: '0.82rem', fontWeight: 600,
  },
  modeBtnActive: {
    background: 'rgba(251,191,36,0.1)', borderColor: '#fbbf24', color: '#fbbf24',
  },
  modeDesc: { fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 400 },
  checkboxGroup: {
    display: 'flex', flexDirection: 'column', gap: '0.35rem',
    background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', padding: '0.45rem 0.75rem',
    maxHeight: '96px', overflowY: 'auto',
  },
  checkboxLabel: {
    display: 'flex', alignItems: 'center', gap: '0.45rem',
    fontSize: '0.82rem', color: 'var(--text-primary)', cursor: 'pointer',
  },
  errorBox: {
    display: 'flex', alignItems: 'center', gap: '0.5rem',
    background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)',
    color: '#ef4444', padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-sm)',
    fontSize: '0.8rem', fontWeight: 500,
  },
  validBox: {
    display: 'flex', alignItems: 'center', gap: '0.5rem',
    background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)',
    color: '#10b981', padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-sm)',
    fontSize: '0.8rem', fontWeight: 500,
  },
};
