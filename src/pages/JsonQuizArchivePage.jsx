import { useEffect, useState, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import {
  BookOpen, CheckCircle2, XCircle, HelpCircle, Eye, EyeOff,
  Sparkles, RefreshCw, ChevronDown, ChevronUp, Layers,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { getUserJsonQuizArchive } from '../services/jsonQuizArchiveService';
import { formatMath } from '../utils/formatMath';
import DiagramRenderer from '../components/DiagramRenderer';

function classifyQuestion(q, rawAnswer) {
  if (rawAnswer === undefined || rawAnswer === null || rawAnswer === '') {
    return 'unattempted';
  }
  const isNumeric = q.type === 'numeric';
  const isCorrect = isNumeric
    ? Number(String(rawAnswer).trim()) === Number(q.correctAnswer)
    : Number(rawAnswer) === Number(q.correctOptionIndex);
  return isCorrect ? 'correct' : 'incorrect';
}

const STATUS_META = {
  correct:     { label: 'Correct',     color: '#10b981', bg: 'rgba(16,185,129,0.12)',  border: 'rgba(16,185,129,0.3)',  Icon: CheckCircle2 },
  incorrect:   { label: 'Incorrect',   color: '#ef4444', bg: 'rgba(239,68,68,0.12)',   border: 'rgba(239,68,68,0.3)',   Icon: XCircle },
  unattempted: { label: 'Unattempted', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)',  border: 'rgba(245,158,11,0.3)',  Icon: HelpCircle },
};

export default function JsonQuizArchivePage() {
  const { currentUser, openModal } = useAuth();
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'correct' | 'incorrect' | 'unattempted'
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [revealedMap, setRevealedMap] = useState({}); // { `${quizId}_${qIdx}`: true }
  const [collapsedChapters, setCollapsedChapters] = useState({});

  useEffect(() => {
    if (!currentUser?.phone) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getUserJsonQuizArchive(currentUser.phone)
      .then(data => {
        setQuizzes(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [currentUser?.phone]);

  // Flatten all questions with status, category & latest flag
  const latestQuiz = quizzes[0] || null;

  const allItems = useMemo(() => {
    const items = [];
    quizzes.forEach((quiz, quizOrder) => {
      const isLatest = quizOrder === 0;
      (quiz.questions || []).forEach((q, qIdx) => {
        const userAnswer = quiz.userAnswers?.[String(qIdx)];
        const status = classifyQuestion(q, userAnswer);
        items.push({
          key: `${quiz.quizId}_${qIdx}`,
          quizId: quiz.quizId,
          qIdx,
          question: q,
          userAnswer,
          status,
          subject: quiz.subject || 'Custom',
          chapterTitle: quiz.chapterTitle || 'General',
          createdAt: quiz.createdAt || 0,
          isLatest,
        });
      });
    });
    return items;
  }, [quizzes]);

  const counts = useMemo(() => {
    const c = { all: allItems.length, correct: 0, incorrect: 0, unattempted: 0 };
    allItems.forEach(item => { c[item.status]++; });
    return c;
  }, [allItems]);

  const subjects = useMemo(() => {
    const set = new Set(allItems.map(i => i.subject));
    return Array.from(set);
  }, [allItems]);

  const filteredItems = useMemo(() => {
    return allItems.filter(item => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
      return true;
    });
  }, [allItems, statusFilter, subjectFilter]);

  // Group filtered items by Subject -> Chapter
  const groupedByCategory = useMemo(() => {
    const map = new Map();
    filteredItems.forEach(item => {
      const catKey = `${item.subject}|||${item.chapterTitle}`;
      if (!map.has(catKey)) {
        map.set(catKey, {
          key: catKey,
          subject: item.subject,
          chapterTitle: item.chapterTitle,
          hasLatest: item.isLatest,
          latestAt: item.createdAt,
          items: [],
        });
      }
      const group = map.get(catKey);
      if (item.isLatest) group.hasLatest = true;
      if (item.createdAt > group.latestAt) group.latestAt = item.createdAt;
      group.items.push(item);
    });
    return Array.from(map.values()).sort((a, b) => (b.latestAt || 0) - (a.latestAt || 0));
  }, [filteredItems]);

  const toggleReveal = (key) => {
    setRevealedMap(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleChapter = (key) => {
    setCollapsedChapters(prev => ({ ...prev, [key]: !prev[key] }));
  };

  if (!currentUser) {
    return (
      <div style={styles.emptyWrap}>
        <BookOpen size={40} color="var(--primary)" style={{ opacity: 0.7 }} />
        <h2 style={{ margin: '0.5rem 0 0.25rem', fontFamily: 'Outfit, sans-serif' }}>Quiz Bank</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Login to view your Study Room JSON quiz questions and review answers.
        </p>
        <button className="auth-btn primary" onClick={openModal}>Login to Continue</button>
      </div>
    );
  }

  return (
    <div style={styles.page} className="animate-fade-in">
      {/* Header */}
      <div style={styles.header}>
        <div>
          <h1 className="page-title text-gradient" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Layers size={24} color="var(--primary)" /> Quiz Bank
          </h1>
          <p style={styles.sub}>
            All questions from Study Room JSON quizzes, categorized by Subject &amp; Chapter. Click &quot;Reveal Answer&quot; to check any question.
          </p>
        </div>
      </div>

      {/* Latest Added Questions Banner */}
      {latestQuiz && (
        <div style={styles.latestBanner}>
          <div style={styles.latestLeft}>
            <span style={styles.newPill}>
              <Sparkles size={12} /> NEW
            </span>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#fff' }}>
                Latest Questions Added: {latestQuiz.subject} — {latestQuiz.chapterTitle}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.72)' }}>
                {(latestQuiz.questions || []).length} questions · Added {new Date(latestQuiz.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="auth-btn primary"
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.8rem', flexShrink: 0 }}
            onClick={() => {
              setSubjectFilter(latestQuiz.subject || 'all');
              setStatusFilter('all');
              const catKey = `${latestQuiz.subject || 'Custom'}|||${latestQuiz.chapterTitle || 'General'}`;
              setCollapsedChapters(prev => ({ ...prev, [catKey]: false }));
            }}
          >
            View Latest
          </button>
        </div>
      )}

      {/* Status Filter Pills */}
      <div style={styles.filterRow}>
        {[
          { id: 'all',         label: `All (${counts.all})`,                 color: 'var(--primary)' },
          { id: 'correct',     label: `Correct (${counts.correct})`,         color: '#10b981' },
          { id: 'incorrect',   label: `Incorrect (${counts.incorrect})`,     color: '#ef4444' },
          { id: 'unattempted', label: `Unattempted (${counts.unattempted})`, color: '#f59e0b' },
        ].map(f => {
          const active = statusFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              style={{
                ...styles.filterPill,
                borderColor: active ? f.color : 'var(--border)',
                background: active ? `${f.color}22` : 'var(--surface)',
                color: active ? f.color : 'var(--text-secondary)',
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Subject Category Pills */}
      {subjects.length > 1 && (
        <div style={{ ...styles.filterRow, marginTop: '-0.25rem' }}>
          <button
            type="button"
            onClick={() => setSubjectFilter('all')}
            style={{
              ...styles.subjectPill,
              ...(subjectFilter === 'all' ? styles.subjectPillActive : {}),
            }}
          >
            All Subjects
          </button>
          {subjects.map(sub => (
            <button
              key={sub}
              type="button"
              onClick={() => setSubjectFilter(sub)}
              style={{
                ...styles.subjectPill,
                ...(subjectFilter === sub ? styles.subjectPillActive : {}),
              }}
            >
              {sub}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div style={styles.emptyWrap}>
          <RefreshCw size={24} color="var(--text-muted)" style={{ animation: 'spin 1s linear infinite' }} />
          <p style={{ color: 'var(--text-muted)' }}>Loading your quiz questions…</p>
        </div>
      ) : groupedByCategory.length === 0 ? (
        <div style={styles.emptyCard}>
          <BookOpen size={36} color="var(--text-muted)" style={{ opacity: 0.45 }} />
          <h3 style={{ margin: '0.5rem 0 0.25rem' }}>No questions found</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: 0 }}>
            {allItems.length === 0
              ? 'Join a Study Room JSON quiz to have all its questions saved here by Subject & Chapter.'
              : 'No questions match the selected filter.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {groupedByCategory.map(group => {
            const isCollapsed = Boolean(collapsedChapters[group.key]);
            return (
              <div key={group.key} style={styles.categoryCard}>
                {/* Category Header */}
                <button
                  type="button"
                  onClick={() => toggleChapter(group.key)}
                  style={styles.categoryHeader}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', textAlign: 'left' }}>
                    <span style={styles.subjectTag}>{group.subject}</span>
                    <span style={styles.chapterTitle}>{group.chapterTitle}</span>
                    {group.hasLatest && (
                      <span style={styles.newPillSmall}>NEW</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {group.items.length} Q{group.items.length === 1 ? '' : 's'}
                    </span>
                    {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                  </div>
                </button>

                {/* Questions List */}
                {!isCollapsed && (
                  <div style={styles.questionsList}>
                    {group.items.map((item, idx) => {
                      const { key, question, userAnswer, status, isLatest } = item;
                      const meta = STATUS_META[status];
                      const StatusIcon = meta.Icon;
                      const isRevealed = Boolean(revealedMap[key]);
                      const isNumeric = question.type === 'numeric';

                      return (
                        <div key={key} style={styles.qCard}>
                          <div style={styles.qTopRow}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <span style={styles.qNum}>Q{idx + 1}</span>
                              <span style={{
                                ...styles.statusBadge,
                                color: meta.color,
                                background: meta.bg,
                                borderColor: meta.border,
                              }}>
                                <StatusIcon size={12} /> {meta.label}
                              </span>
                              {isLatest && <span style={styles.newPillSmall}>NEW</span>}
                              {question.difficulty && (
                                <span style={styles.diffTag}>{question.difficulty}</span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleReveal(key)}
                              style={{
                                ...styles.revealBtn,
                                ...(isRevealed ? styles.revealBtnActive : {}),
                              }}
                            >
                              {isRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                              <span>{isRevealed ? 'Hide Answer' : 'Reveal Answer'}</span>
                            </button>
                          </div>

                          {/* Question Text */}
                          <div className="markdown-body custom-md" style={{ color: 'var(--text-primary)', fontSize: '0.98rem' }}>
                            <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                              {formatMath(question.text)}
                            </ReactMarkdown>
                            {question.diagram && <DiagramRenderer diagram={question.diagram} />}
                          </div>

                          {/* Options (shown neutrally until Reveal Answer is clicked) */}
                          {!isNumeric && Array.isArray(question.options) && (
                            <div style={styles.optionsGrid}>
                              {question.options.map((opt, optIdx) => {
                                const isCorrectOpt = optIdx === question.correctOptionIndex;
                                const isUserPick = userAnswer !== undefined && userAnswer !== null && Number(userAnswer) === optIdx;
                                const highlightCorrect = isRevealed && isCorrectOpt;
                                return (
                                  <div
                                    key={optIdx}
                                    style={{
                                      ...styles.optBox,
                                      borderColor: highlightCorrect
                                        ? '#10b981'
                                        : isRevealed && isUserPick && !isCorrectOpt
                                          ? '#ef4444'
                                          : 'var(--border)',
                                      background: highlightCorrect
                                        ? 'rgba(16,185,129,0.12)'
                                        : isRevealed && isUserPick && !isCorrectOpt
                                          ? 'rgba(239,68,68,0.1)'
                                          : 'var(--surface)',
                                    }}
                                  >
                                    <span style={{
                                      ...styles.optLetter,
                                      color: highlightCorrect ? '#10b981' : 'var(--text-muted)',
                                    }}>
                                      {String.fromCharCode(65 + optIdx)}
                                    </span>
                                    <div className="markdown-body custom-md" style={{ flex: 1, margin: 0, fontSize: '0.9rem' }}>
                                      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                                        {formatMath(opt)}
                                      </ReactMarkdown>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Revealed Answer Panel */}
                          {isRevealed && (
                            <div style={styles.answerBox}>
                              <div style={{ fontWeight: 700, color: '#10b981', fontSize: '0.9rem' }}>
                                Correct Answer:{' '}
                                {isNumeric
                                  ? question.correctAnswer
                                  : `${String.fromCharCode(65 + question.correctOptionIndex)}) ${question.options?.[question.correctOptionIndex] ?? ''}`}
                              </div>
                              {status !== 'unattempted' && (
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                                  Your Attempt:{' '}
                                  <strong>
                                    {isNumeric
                                      ? userAnswer
                                      : `${String.fromCharCode(65 + Number(userAnswer))}) ${question.options?.[Number(userAnswer)] ?? userAnswer}`}
                                  </strong>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const styles = {
  page: {
    maxWidth: 960,
    margin: '0 auto',
    padding: '1.25rem 1rem 3rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '1rem',
    flexWrap: 'wrap',
  },
  sub: {
    color: 'var(--text-muted)',
    fontSize: '0.88rem',
    margin: '0.3rem 0 0',
  },
  latestBanner: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem',
    flexWrap: 'wrap',
    padding: '0.9rem 1.1rem',
    borderRadius: 'var(--radius-md)',
    background: 'linear-gradient(135deg, rgba(139,92,246,0.18), rgba(16,185,129,0.12))',
    border: '1px solid rgba(139,92,246,0.35)',
  },
  latestLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    flex: '1 1 260px',
  },
  newPill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.25rem',
    padding: '0.25rem 0.6rem',
    borderRadius: 999,
    background: '#8b5cf6',
    color: '#fff',
    fontSize: '0.72rem',
    fontWeight: 800,
    letterSpacing: '0.04em',
    flexShrink: 0,
  },
  newPillSmall: {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '0.12rem 0.45rem',
    borderRadius: 999,
    background: '#8b5cf6',
    color: '#fff',
    fontSize: '0.65rem',
    fontWeight: 800,
    letterSpacing: '0.04em',
  },
  filterRow: {
    display: 'flex',
    gap: '0.5rem',
    flexWrap: 'wrap',
  },
  filterPill: {
    padding: '0.45rem 0.9rem',
    borderRadius: 999,
    border: '1px solid var(--border)',
    fontSize: '0.82rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'all 0.15s',
  },
  subjectPill: {
    padding: '0.32rem 0.75rem',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--border)',
    background: 'var(--surface)',
    color: 'var(--text-muted)',
    fontSize: '0.78rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  subjectPillActive: {
    borderColor: 'var(--primary)',
    color: 'var(--primary)',
    background: 'rgba(139,92,246,0.1)',
  },
  categoryCard: {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-md)',
    overflow: 'hidden',
  },
  categoryHeader: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem',
    padding: '0.9rem 1.1rem',
    background: 'var(--surface-hover)',
    border: 'none',
    borderBottom: '1px solid var(--border)',
    color: 'var(--text-primary)',
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  subjectTag: {
    fontSize: '0.74rem',
    fontWeight: 700,
    padding: '0.2rem 0.55rem',
    borderRadius: '6px',
    background: 'rgba(59,130,246,0.14)',
    color: '#60a5fa',
  },
  chapterTitle: {
    fontWeight: 700,
    fontSize: '0.96rem',
    color: 'var(--text-primary)',
  },
  questionsList: {
    padding: '1rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.9rem',
  },
  qCard: {
    padding: '1rem',
    borderRadius: 'var(--radius-sm)',
    background: 'var(--surface-hover)',
    border: '1px solid var(--border)',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
  },
  qTopRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
    flexWrap: 'wrap',
  },
  qNum: {
    fontWeight: 700,
    fontSize: '0.85rem',
    color: 'var(--text-secondary)',
  },
  statusBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    padding: '0.18rem 0.55rem',
    borderRadius: 999,
    border: '1px solid',
    fontSize: '0.74rem',
    fontWeight: 700,
  },
  diffTag: {
    fontSize: '0.72rem',
    color: 'var(--text-muted)',
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    padding: '0.15rem 0.45rem',
    borderRadius: '6px',
  },
  revealBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.35rem 0.75rem',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--border)',
    background: 'var(--surface)',
    color: 'var(--text-primary)',
    fontSize: '0.78rem',
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  revealBtnActive: {
    borderColor: '#10b981',
    color: '#10b981',
    background: 'rgba(16,185,129,0.1)',
  },
  optionsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '0.5rem',
  },
  optBox: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.55rem 0.75rem',
    borderRadius: '8px',
    border: '1px solid var(--border)',
  },
  optLetter: {
    fontWeight: 700,
    fontSize: '0.82rem',
    flexShrink: 0,
  },
  answerBox: {
    padding: '0.7rem 0.9rem',
    borderRadius: '8px',
    background: 'rgba(16,185,129,0.1)',
    border: '1px solid rgba(16,185,129,0.3)',
  },
  emptyWrap: {
    minHeight: '55vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    padding: '2rem',
  },
  emptyCard: {
    padding: '2.5rem 1.5rem',
    borderRadius: 'var(--radius-md)',
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    gap: '0.4rem',
  },
};
