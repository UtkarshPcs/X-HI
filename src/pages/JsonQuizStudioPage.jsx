import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import {
  ArrowLeft, FileJson, Upload, Download, Copy, Check, Save, FolderOpen,
  Trash2, Plus, Edit3, Image as ImageIcon, X, Sparkles, AlertCircle,
  CheckCircle2, RefreshCw, Clock,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { ROLES } from '../auth/roles';
import { formatMath } from '../utils/formatMath';
import { uploadImageToCloudinary } from '../services/starBatchSyllabusService';
import {
  saveJsonQuizToLibrary,
  getJsonQuizLibrary,
  deleteJsonQuizFromLibrary,
} from '../services/jsonQuizArchiveService';
import {
  parseAndValidateQuizJson,
  JSON_TEMPLATE_STR,
  AI_PROMPT_TEMPLATE,
} from '../components/study/CustomJsonQuizModal';

function cleanQuestionForExport(q) {
  const base = {
    type: q.type || 'mcq',
    text: q.text || '',
  };
  if (q.image) base.image = q.image;
  if (q.time) base.time = Number(q.time);
  if (q.topic) base.topic = q.topic;
  if (q.difficulty) base.difficulty = q.difficulty;

  if (base.type === 'subjective') {
    base.marks = Number(q.marks) || (q.answerPoints?.length || 1);
    base.answerPoints = q.answerPoints || [];
  } else if (base.type === 'numeric') {
    base.correctAnswer = Number(q.correctAnswer ?? 0);
  } else {
    base.options = q.options || ['', '', '', ''];
    base.correctOptionIndex = Number(q.correctOptionIndex ?? 0);
  }
  return base;
}

function buildExportJson(quizObj) {
  return {
    title: quizObj.title || 'Custom JSON Quiz',
    subject: quizObj.subject || 'Custom',
    difficulty: quizObj.difficulty || 'Mixed',
    questions: (quizObj.questions || []).map(cleanQuestionForExport),
  };
}

export default function JsonQuizStudioPage() {
  const { currentUser, loading } = useAuth();
  const navigate = useNavigate();

  const [rawJson, setRawJson] = useState('');
  const [quizData, setQuizData] = useState({
    title: 'New Custom Quiz',
    subject: 'Science',
    difficulty: 'Medium',
    questions: [],
  });
  const [parseError, setParseError] = useState('');
  const [showRawPanel, setShowRawPanel] = useState(true);

  const [editingIndex, setEditingIndex] = useState(null);
  const [uploadingIdx, setUploadingIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [copiedType, setCopiedType] = useState(null);

  // Library state
  const [activeLibraryId, setActiveLibraryId] = useState(null);
  const [showLibraryModal, setShowLibraryModal] = useState(false);
  const [libraryItems, setLibraryItems] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [savingLibrary, setSavingLibrary] = useState(false);

  const jsonFileInputRef = useRef(null);

  useEffect(() => {
    if (!loading && (!currentUser || currentUser.role !== ROLES.ADMIN)) {
      navigate('/');
    }
  }, [currentUser, loading, navigate]);

  if (!currentUser || currentUser.role !== ROLES.ADMIN) return null;

  const showToast = (msg) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3200);
  };

  const syncRawFromQuizData = (nextData) => {
    setQuizData(nextData);
    setRawJson(JSON.stringify(buildExportJson(nextData), null, 2));
    setParseError('');
  };

  const handleRawJsonChange = (text) => {
    setRawJson(text);
    if (!text.trim()) {
      setParseError('');
      setQuizData({ title: 'New Custom Quiz', subject: 'Science', difficulty: 'Medium', questions: [] });
      return;
    }
    const { error, parsed } = parseAndValidateQuizJson(text);
    if (error) {
      setParseError(error);
    } else if (parsed) {
      setParseError('');
      setQuizData(parsed);
      setEditingIndex(null);
    }
  };

  const handleJsonFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      handleRawJsonChange(content);
      setActiveLibraryId(null);
      showToast('JSON file loaded!');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const updateQuestion = (idx, updater) => {
    const nextQuestions = quizData.questions.map((q, i) =>
      i === idx ? (typeof updater === 'function' ? updater(q) : { ...q, ...updater }) : q
    );
    syncRawFromQuizData({ ...quizData, questions: nextQuestions });
  };

  const handleDeleteQuestion = (idx) => {
    const nextQuestions = quizData.questions.filter((_, i) => i !== idx);
    if (editingIndex === idx) setEditingIndex(null);
    else if (editingIndex !== null && editingIndex > idx) setEditingIndex(editingIndex - 1);
    syncRawFromQuizData({ ...quizData, questions: nextQuestions });
  };

  const handleAddQuestion = (type = 'mcq') => {
    const newQ =
      type === 'subjective'
        ? {
            type: 'subjective',
            text: 'New subjective question…',
            marks: 3,
            answerPoints: ['Key point 1', 'Key point 2', 'Key point 3'],
            time: 180,
            topic: '',
            difficulty: 'Medium',
          }
        : type === 'numeric'
          ? {
              type: 'numeric',
              text: 'New numeric question…',
              correctAnswer: 0,
              time: 90,
              topic: '',
              difficulty: 'Medium',
            }
          : {
              type: 'mcq',
              text: 'New MCQ question…',
              options: ['Option A', 'Option B', 'Option C', 'Option D'],
              correctOptionIndex: 0,
              time: 45,
              topic: '',
              difficulty: 'Medium',
            };
    const nextQuestions = [...quizData.questions, newQ];
    syncRawFromQuizData({ ...quizData, questions: nextQuestions });
    setEditingIndex(nextQuestions.length - 1);
  };

  const uploadFileToQuestion = async (idx, file) => {
    if (!file) return;
    setUploadingIdx(idx);
    try {
      const url = await uploadImageToCloudinary(file);
      updateQuestion(idx, { image: url });
      showToast(`Image uploaded to Cloudinary for Q${idx + 1}!`);
    } catch (err) {
      alert(err?.message || 'Failed to upload image to Cloudinary.');
    } finally {
      setUploadingIdx(null);
    }
  };

  const handleQuestionPaste = async (e, idx) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) {
          await uploadFileToQuestion(idx, file);
        }
        return;
      }
    }
  };

  const handleDropOnQuestion = async (e, idx) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverIdx(null);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await uploadFileToQuestion(idx, file);
    }
  };

  const handleCopy = async (text, type) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      alert('Clipboard copy failed.');
    }
  };

  const handleDownloadJson = () => {
    if (quizData.questions.length === 0) {
      alert('Add or paste at least one question before downloading.');
      return;
    }
    const exportObj = buildExportJson(quizData);
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (exportObj.title || 'quiz')
      .replace(/[^a-z0-9]+/gi, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
    a.href = url;
    a.download = `${safeName || 'quiz'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openLibrary = async () => {
    setShowLibraryModal(true);
    setLibraryLoading(true);
    try {
      const list = await getJsonQuizLibrary();
      setLibraryItems(list);
    } catch (err) {
      console.error(err);
      alert('Failed to load JSON Library.');
    } finally {
      setLibraryLoading(false);
    }
  };

  const handleSaveToLibrary = async (asNew = false) => {
    if (quizData.questions.length === 0) {
      alert('Add or paste at least one question before saving to Library.');
      return;
    }
    const exportObj = buildExportJson(quizData);
    setSavingLibrary(true);
    try {
      const saved = await saveJsonQuizToLibrary({
        id: asNew ? null : activeLibraryId,
        title: exportObj.title,
        subject: exportObj.subject,
        difficulty: exportObj.difficulty,
        jsonData: exportObj,
        createdBy: currentUser.phone,
      });
      setActiveLibraryId(saved.id);
      showToast(`Saved "${saved.title}" to Library!`);
    } catch (err) {
      console.error(err);
      alert(err?.message || 'Failed to save to Library.');
    } finally {
      setSavingLibrary(false);
    }
  };

  const handleLoadFromLibrary = (item) => {
    const data = item.jsonData || {};
    const { parsed } = parseAndValidateQuizJson(JSON.stringify(data));
    if (parsed) {
      syncRawFromQuizData(parsed);
      setActiveLibraryId(item.id);
      setShowRawPanel(false);
      setShowLibraryModal(false);
      setEditingIndex(null);
      showToast(`Loaded "${item.title}" from Library`);
    } else {
      alert('Saved quiz JSON could not be parsed.');
    }
  };

  const handleDeleteLibraryItem = async (id) => {
    if (!window.confirm('Delete this saved quiz from Library?')) return;
    try {
      await deleteJsonQuizFromLibrary(id);
      setLibraryItems(prev => prev.filter(item => item.id !== id));
      if (activeLibraryId === id) setActiveLibraryId(null);
    } catch (err) {
      alert(err?.message || 'Failed to delete.');
    }
  };

  return (
    <div style={styles.page}>
      {/* Top Bar */}
      <div style={styles.topBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => navigate('/admin-services')} style={styles.backBtn}>
            <ArrowLeft size={16} /> Admin Services
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileJson size={22} color="#10b981" />
            <h1 style={styles.pageTitle}>JSON Quiz Studio</h1>
          </div>
        </div>

        <div style={styles.topActions}>
          <button type="button" onClick={openLibrary} style={styles.actionBtn}>
            <FolderOpen size={15} /> Library
          </button>
          <button
            type="button"
            onClick={() => handleCopy(JSON.stringify(buildExportJson(quizData), null, 2), 'json')}
            style={styles.actionBtn}
            disabled={quizData.questions.length === 0}
          >
            {copiedType === 'json' ? <Check size={15} color="#10b981" /> : <Copy size={15} />}
            <span>{copiedType === 'json' ? 'Copied JSON!' : 'Copy JSON'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            style={styles.actionBtn}
            disabled={quizData.questions.length === 0}
          >
            <Download size={15} /> Download .json
          </button>
          <button
            type="button"
            onClick={() => handleSaveToLibrary(false)}
            disabled={savingLibrary || quizData.questions.length === 0}
            style={{ ...styles.actionBtn, ...styles.primaryActionBtn }}
          >
            <Save size={15} />
            <span>{savingLibrary ? 'Saving…' : activeLibraryId ? 'Update Library' : 'Save to Library'}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div style={styles.toast}>
          <CheckCircle2 size={15} /> {statusMsg}
        </div>
      )}

      {/* Paste / Upload JSON Section */}
      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <strong style={{ color: '#fff', fontSize: '0.98rem' }}>1. Paste / Upload Quiz JSON</strong>
            <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)' }}>
              ({quizData.questions.length} questions loaded)
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <input
              ref={jsonFileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleJsonFileUpload}
              style={{ display: 'none' }}
            />
            <button type="button" onClick={() => jsonFileInputRef.current?.click()} style={styles.smallBtn}>
              <Upload size={13} /> Upload .json
            </button>
            <button type="button" onClick={() => handleCopy(AI_PROMPT_TEMPLATE, 'prompt')} style={styles.smallBtn}>
              {copiedType === 'prompt' ? <Check size={13} color="#10b981" /> : <Sparkles size={13} />}
              <span>{copiedType === 'prompt' ? 'Copied Prompt!' : 'Copy AI Prompt'}</span>
            </button>
            <button type="button" onClick={() => handleRawJsonChange(JSON_TEMPLATE_STR)} style={styles.smallBtn}>
              Load Sample
            </button>
            <button type="button" onClick={() => setShowRawPanel(v => !v)} style={styles.smallBtn}>
              {showRawPanel ? 'Hide Raw JSON' : 'Show Raw JSON'}
            </button>
          </div>
        </div>

        {showRawPanel && (
          <div style={{ marginTop: '0.75rem' }}>
            <textarea
              rows={6}
              value={rawJson}
              onChange={(e) => handleRawJsonChange(e.target.value)}
              placeholder='Paste your JSON here ({ "title": "...", "questions": [...] })…'
              spellCheck={false}
              style={styles.rawTextarea}
            />
            {parseError && (
              <div style={styles.errorBanner}>
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{parseError}</span>
              </div>
            )}
          </div>
        )}

        {/* Quiz Metadata Row */}
        <div style={styles.metaGrid}>
          <div>
            <label style={styles.fieldLabel}>Quiz / Library Title</label>
            <input
              type="text"
              value={quizData.title}
              onChange={(e) => syncRawFromQuizData({ ...quizData, title: e.target.value })}
              style={styles.input}
              placeholder="e.g. Magnetic Effects Ch-13"
            />
          </div>
          <div>
            <label style={styles.fieldLabel}>Subject</label>
            <input
              type="text"
              value={quizData.subject}
              onChange={(e) => syncRawFromQuizData({ ...quizData, subject: e.target.value })}
              style={styles.input}
              placeholder="e.g. Science"
            />
          </div>
          <div>
            <label style={styles.fieldLabel}>Difficulty</label>
            <select
              value={quizData.difficulty}
              onChange={(e) => syncRawFromQuizData({ ...quizData, difficulty: e.target.value })}
              style={styles.input}
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
              <option value="Mixed">Mixed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Rendered Questions List */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '1.25rem 0 0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.08rem', color: '#fff' }}>
          2. All Questions ({quizData.questions.length}) — Click any question to edit, or drag/paste images
        </h2>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => handleAddQuestion('mcq')} style={styles.smallBtn}>
            <Plus size={13} /> Add MCQ
          </button>
          <button type="button" onClick={() => handleAddQuestion('numeric')} style={styles.smallBtn}>
            <Plus size={13} /> Add Numeric
          </button>
          <button type="button" onClick={() => handleAddQuestion('subjective')} style={styles.smallBtn}>
            <Plus size={13} /> Add Subjective
          </button>
        </div>
      </div>

      {quizData.questions.length === 0 ? (
        <div style={styles.emptyState}>
          Paste a JSON above, load a sample, or open your <strong>Library</strong> to start editing questions.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {quizData.questions.map((q, idx) => {
            const isEditing = editingIndex === idx;
            const isUploading = uploadingIdx === idx;
            const isDragOver = dragOverIdx === idx;

            return (
              <div
                key={idx}
                onDragOver={(e) => { e.preventDefault(); setDragOverIdx(idx); }}
                onDragLeave={() => setDragOverIdx(null)}
                onDrop={(e) => handleDropOnQuestion(e, idx)}
                style={{
                  ...styles.qCard,
                  borderColor: isDragOver
                    ? '#10b981'
                    : isEditing
                      ? 'rgba(139,92,246,0.55)'
                      : 'rgba(255,255,255,0.1)',
                  boxShadow: isDragOver ? '0 0 0 2px rgba(16,185,129,0.25)' : 'none',
                }}
              >
                {/* Question Card Header */}
                <div style={styles.qCardHeader}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span style={styles.qBadge}>Q{idx + 1}</span>
                    <span style={{
                      ...styles.typeBadge,
                      background: q.type === 'subjective'
                        ? 'rgba(139,92,246,0.18)'
                        : q.type === 'numeric'
                          ? 'rgba(245,158,11,0.18)'
                          : 'rgba(16,185,129,0.16)',
                      color: q.type === 'subjective' ? '#c4b5fd' : q.type === 'numeric' ? '#fbbf24' : '#34d399',
                    }}>
                      {(q.type || 'mcq').toUpperCase()}
                    </span>
                    {q.type === 'subjective' && (
                      <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.6)' }}>
                        {q.marks || q.answerPoints?.length || 1} Marks
                      </span>
                    )}
                    {q.time && (
                      <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.55)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <Clock size={12} /> {q.time}s
                      </span>
                    )}
                    {q.topic && (
                      <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)' }}>• {q.topic}</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      onClick={() => setEditingIndex(isEditing ? null : idx)}
                      style={styles.smallBtn}
                    >
                      <Edit3 size={13} /> {isEditing ? 'Done Editing' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuestion(idx)}
                      style={{ ...styles.smallBtn, color: '#f87171', borderColor: 'rgba(239,68,68,0.28)' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Question Preview OR Inline Editor */}
                {!isEditing ? (
                  <div onClick={() => setEditingIndex(idx)} style={{ cursor: 'pointer' }}>
                    <div className="markdown-body custom-md" style={{ color: '#fff', fontSize: '0.98rem' }}>
                      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                        {formatMath(q.text || '')}
                      </ReactMarkdown>
                    </div>

                    {q.image && (
                      <div style={{ marginTop: '0.65rem' }}>
                        <img
                          src={q.image}
                          alt={`Q${idx + 1}`}
                          referrerPolicy="no-referrer"
                          style={{ maxHeight: '200px', maxWidth: '100%', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)' }}
                        />
                      </div>
                    )}

                    {q.type === 'mcq' && (
                      <div style={styles.previewOptions}>
                        {(q.options || []).map((opt, oIdx) => {
                          const isRight = oIdx === q.correctOptionIndex;
                          return (
                            <div key={oIdx} style={{
                              ...styles.previewOpt,
                              borderColor: isRight ? 'rgba(16,185,129,0.5)' : 'rgba(255,255,255,0.08)',
                              background: isRight ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.02)',
                              color: isRight ? '#34d399' : 'rgba(255,255,255,0.85)',
                            }}>
                              <strong>{String.fromCharCode(65 + oIdx)}.</strong> {opt}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'numeric' && (
                      <div style={styles.previewNumeric}>
                        Correct Answer: <strong>{q.correctAnswer}</strong>
                      </div>
                    )}

                    {q.type === 'subjective' && (
                      <div style={styles.previewSubjective}>
                        <div style={{ fontWeight: 700, color: '#c4b5fd', marginBottom: '0.3rem', fontSize: '0.82rem' }}>
                          Answer Points ({q.marks || q.answerPoints?.length || 1} Marks):
                        </div>
                        <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.86rem', color: 'rgba(255,255,255,0.85)' }}>
                          {(q.answerPoints || []).map((pt, pIdx) => <li key={pIdx}>{pt}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    {/* Question Text (supports Ctrl+V image paste!) */}
                    <div>
                      <label style={styles.fieldLabel}>
                        Question Text (tip: click here and press Ctrl+V to paste a copied image!)
                      </label>
                      <textarea
                        rows={3}
                        value={q.text}
                        onChange={(e) => updateQuestion(idx, { text: e.target.value })}
                        onPaste={(e) => handleQuestionPaste(e, idx)}
                        style={styles.editTextarea}
                      />
                    </div>

                    {/* Type, Time, Topic, Difficulty */}
                    <div style={styles.metaGrid}>
                      <div>
                        <label style={styles.fieldLabel}>Type</label>
                        <select
                          value={q.type}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            updateQuestion(idx, (prev) => ({
                              ...prev,
                              type: nextType,
                              ...(nextType === 'mcq' && !prev.options ? { options: ['A', 'B', 'C', 'D'], correctOptionIndex: 0 } : {}),
                              ...(nextType === 'numeric' && prev.correctAnswer === undefined ? { correctAnswer: 0 } : {}),
                              ...(nextType === 'subjective' && !prev.answerPoints ? { answerPoints: ['Point 1'], marks: 1 } : {}),
                            }));
                          }}
                          style={styles.input}
                        >
                          <option value="mcq">MCQ</option>
                          <option value="numeric">Numeric</option>
                          <option value="subjective">Subjective</option>
                        </select>
                      </div>
                      <div>
                        <label style={styles.fieldLabel}>Time (sec)</label>
                        <input
                          type="number"
                          min={5}
                          max={3600}
                          value={q.time || ''}
                          placeholder="Default"
                          onChange={(e) => updateQuestion(idx, { time: e.target.value ? Number(e.target.value) : null })}
                          style={styles.input}
                        />
                      </div>
                      <div>
                        <label style={styles.fieldLabel}>Topic</label>
                        <input
                          type="text"
                          value={q.topic || ''}
                          onChange={(e) => updateQuestion(idx, { topic: e.target.value })}
                          style={styles.input}
                        />
                      </div>
                    </div>

                    {/* Type-specific fields */}
                    {q.type === 'mcq' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        <label style={styles.fieldLabel}>Options (click radio to mark correct)</label>
                        {(q.options || []).map((opt, oIdx) => (
                          <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <input
                              type="radio"
                              name={`correct_${idx}`}
                              checked={q.correctOptionIndex === oIdx}
                              onChange={() => updateQuestion(idx, { correctOptionIndex: oIdx })}
                            />
                            <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.82rem', width: 18 }}>
                              {String.fromCharCode(65 + oIdx)}
                            </span>
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const nextOpts = [...(q.options || [])];
                                nextOpts[oIdx] = e.target.value;
                                updateQuestion(idx, { options: nextOpts });
                              }}
                              style={{ ...styles.input, flex: 1 }}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {q.type === 'numeric' && (
                      <div>
                        <label style={styles.fieldLabel}>Correct Numeric Answer</label>
                        <input
                          type="number"
                          step="any"
                          value={q.correctAnswer ?? ''}
                          onChange={(e) => updateQuestion(idx, { correctAnswer: Number(e.target.value) })}
                          style={{ ...styles.input, maxWidth: '220px' }}
                        />
                      </div>
                    )}

                    {q.type === 'subjective' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <div style={{ maxWidth: '160px' }}>
                          <label style={styles.fieldLabel}>Marks</label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={q.marks || (q.answerPoints?.length || 1)}
                            onChange={(e) => updateQuestion(idx, { marks: Number(e.target.value) || 1 })}
                            style={styles.input}
                          />
                        </div>
                        <label style={styles.fieldLabel}>Answer Points (one point per line)</label>
                        <textarea
                          rows={4}
                          value={(q.answerPoints || []).join('\n')}
                          onChange={(e) => {
                            const pts = e.target.value.split('\n');
                            updateQuestion(idx, { answerPoints: pts });
                          }}
                          style={styles.editTextarea}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Quick Image Bar (always accessible: URL, Upload, Drag-and-Drop, or Ctrl+V) */}
                <div style={styles.imageBar}>
                  <ImageIcon size={15} color="#93c5fd" style={{ flexShrink: 0 }} />
                  <input
                    type="text"
                    value={q.image || ''}
                    placeholder="Image URL (or drag & drop image here, upload, or Ctrl+V in question)…"
                    onChange={(e) => updateQuestion(idx, { image: e.target.value.trim() || undefined })}
                    onPaste={(e) => handleQuestionPaste(e, idx)}
                    style={styles.imageUrlInput}
                  />
                  <label style={{ ...styles.smallBtn, cursor: 'pointer' }}>
                    {isUploading ? (
                      <>
                        <RefreshCw size={13} className="spin" /> Uploading…
                      </>
                    ) : (
                      <>
                        <Upload size={13} /> Upload Image
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      style={{ display: 'none' }}
                      disabled={isUploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadFileToQuestion(idx, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {q.image && (
                    <button
                      type="button"
                      onClick={() => updateQuestion(idx, { image: undefined })}
                      style={{ ...styles.smallBtn, color: '#f87171' }}
                      title="Remove image"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Library Modal */}
      {showLibraryModal && (
        <div style={styles.modalOverlay} onClick={() => setShowLibraryModal(false)}>
          <div style={styles.modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, color: '#fff', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <FolderOpen size={18} color="#10b981" /> Saved JSON Quiz Library
              </h3>
              <button type="button" onClick={() => setShowLibraryModal(false)} style={styles.smallBtn}>
                <X size={15} />
              </button>
            </div>

            {libraryLoading ? (
              <div style={{ color: 'rgba(255,255,255,0.6)', padding: '2rem 0', textAlign: 'center' }}>
                Loading saved quizzes…
              </div>
            ) : libraryItems.length === 0 ? (
              <div style={{ color: 'rgba(255,255,255,0.55)', padding: '2rem 0', textAlign: 'center' }}>
                No quizzes saved yet. Click "Save to Library" after loading a JSON.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '60vh', overflowY: 'auto' }}>
                {libraryItems.map((item) => (
                  <div key={item.id} style={styles.libraryItem}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: '#fff', fontWeight: 700, fontSize: '0.95rem' }}>{item.title}</div>
                      <div style={{ color: 'rgba(255,255,255,0.55)', fontSize: '0.78rem' }}>
                        {item.subject} • {item.questionCount} questions • {item.difficulty}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLoadFromLibrary(item)}
                      style={{ ...styles.smallBtn, background: 'rgba(16,185,129,0.16)', borderColor: 'rgba(16,185,129,0.4)', color: '#34d399' }}
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLibraryItem(item.id)}
                      style={{ ...styles.smallBtn, color: '#f87171', borderColor: 'rgba(239,68,68,0.3)' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  page: {
    maxWidth: '1040px',
    margin: '0 auto',
    padding: '1.25rem 1rem 4rem',
    color: '#fff',
  },
  topBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '0.75rem',
    marginBottom: '1.25rem',
  },
  backBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
    background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
    color: '#fff', padding: '0.45rem 0.75rem', borderRadius: '8px', cursor: 'pointer', fontSize: '0.84rem',
  },
  pageTitle: {
    margin: 0, fontSize: '1.35rem', fontWeight: 800,
  },
  topActions: {
    display: 'flex', gap: '0.5rem', flexWrap: 'wrap',
  },
  actionBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
    padding: '0.55rem 0.9rem', borderRadius: '9px', cursor: 'pointer',
    background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.14)',
    color: '#fff', fontSize: '0.84rem', fontWeight: 600,
  },
  primaryActionBtn: {
    background: 'linear-gradient(135deg, #10b981, #059669)',
    border: 'none', color: '#fff',
  },
  toast: {
    display: 'flex', alignItems: 'center', gap: '0.45rem',
    padding: '0.65rem 1rem', borderRadius: '10px', marginBottom: '1rem',
    background: 'rgba(16,185,129,0.14)', border: '1px solid rgba(16,185,129,0.35)',
    color: '#34d399', fontSize: '0.88rem', fontWeight: 600,
  },
  card: {
    background: '#111827', border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '14px', padding: '1rem',
  },
  cardHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem',
  },
  smallBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
    padding: '0.4rem 0.7rem', borderRadius: '8px', cursor: 'pointer',
    background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.14)',
    color: '#e5e7eb', fontSize: '0.78rem', fontWeight: 600,
  },
  rawTextarea: {
    width: '100%', boxSizing: 'border-box', padding: '0.75rem',
    borderRadius: '10px', border: '1px solid rgba(255,255,255,0.14)',
    background: '#0b1220', color: '#a7f3d0', fontFamily: 'monospace', fontSize: '0.8rem',
    resize: 'vertical', outline: 'none',
  },
  errorBanner: {
    marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.45rem',
    padding: '0.6rem 0.85rem', borderRadius: '8px',
    background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)',
    color: '#fca5a5', fontSize: '0.82rem',
  },
  metaGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
    gap: '0.75rem', marginTop: '0.85rem',
  },
  fieldLabel: {
    display: 'block', fontSize: '0.75rem', color: 'rgba(255,255,255,0.6)',
    marginBottom: '0.3rem', fontWeight: 600,
  },
  input: {
    width: '100%', boxSizing: 'border-box', padding: '0.5rem 0.7rem',
    borderRadius: '8px', border: '1px solid rgba(255,255,255,0.15)',
    background: '#0b1220', color: '#fff', fontSize: '0.86rem', outline: 'none',
  },
  editTextarea: {
    width: '100%', boxSizing: 'border-box', padding: '0.65rem 0.75rem',
    borderRadius: '8px', border: '1px solid rgba(255,255,255,0.16)',
    background: '#0b1220', color: '#fff', fontSize: '0.88rem', lineHeight: 1.5,
    fontFamily: 'inherit', resize: 'vertical', outline: 'none',
  },
  emptyState: {
    padding: '2.5rem 1rem', textAlign: 'center',
    background: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(255,255,255,0.15)',
    borderRadius: '12px', color: 'rgba(255,255,255,0.6)', fontSize: '0.92rem',
  },
  qCard: {
    background: '#111827', border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '14px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem',
  },
  qCardHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem',
  },
  qBadge: {
    padding: '0.2rem 0.55rem', borderRadius: '6px',
    background: 'rgba(255,255,255,0.08)', color: '#fff', fontWeight: 800, fontSize: '0.8rem',
  },
  typeBadge: {
    padding: '0.2rem 0.55rem', borderRadius: '6px', fontWeight: 700, fontSize: '0.72rem',
  },
  previewOptions: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '0.5rem', marginTop: '0.75rem',
  },
  previewOpt: {
    padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)',
    fontSize: '0.86rem',
  },
  previewNumeric: {
    marginTop: '0.65rem', padding: '0.5rem 0.75rem', borderRadius: '8px',
    background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)',
    color: '#34d399', fontSize: '0.86rem', display: 'inline-block',
  },
  previewSubjective: {
    marginTop: '0.65rem', padding: '0.65rem 0.85rem', borderRadius: '8px',
    background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.25)',
  },
  imageBar: {
    display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap',
    padding: '0.5rem 0.65rem', borderRadius: '10px',
    background: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(255,255,255,0.14)',
  },
  imageUrlInput: {
    flex: 1, minWidth: '180px', background: 'transparent', border: 'none',
    color: '#93c5fd', fontSize: '0.82rem', outline: 'none',
  },
  modalOverlay: {
    position: 'fixed', inset: 0, zIndex: 1000,
    background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '1rem',
  },
  modalBox: {
    width: '100%', maxWidth: '580px', background: '#111827',
    border: '1px solid rgba(255,255,255,0.14)', borderRadius: '16px', padding: '1.25rem',
  },
  libraryItem: {
    display: 'flex', alignItems: 'center', gap: '0.65rem',
    padding: '0.75rem', borderRadius: '10px',
    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
  },
};
