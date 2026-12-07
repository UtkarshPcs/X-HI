import React, { useEffect, useState, useMemo, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import DiagramRenderer from '../DiagramRenderer';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { formatMath } from '../../utils/formatMath';
import { Clock, Trophy, ChevronRight, CheckCircle, XCircle, Zap, TrendingUp, TrendingDown, Minus, Crown, BookOpen, Hash, Users, ListOrdered, RefreshCw, Star, Bookmark, Sparkles, ChevronUp, ChevronDown, Download, Mic, Square, FlaskConical, Camera } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { addBookmark, removeBookmark, checkIsBookmarked } from '../../services/starBatchBookmarkService';
import { generateQuizExplanation, transcribeAudio, evaluateSubjectiveAnswer, evaluateSubjectiveImageAnswer, getVisionModeStatus } from '../../services/llmService';
import SubjectiveCameraModal from './SubjectiveCameraModal';

// ── Medal / rank helpers ─────────────────────────────────────────────────────
const RANK_MEDALS = ['🥇', '🥈', '🥉'];
const RANK_COLORS = ['#F5C542', '#cbd5e1', '#b45309'];
const RANK_GLOWS = [
  'rgba(245,197,66,0.2)',
  'rgba(203,213,225,0.1)',
  'rgba(180,83,9,0.1)'
];

function getInitials(name) {
  return (name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

function computeDenseRanks(scores) {
  const sorted = scores.map(s => ({ ...s })).sort((a, b) => b.score - a.score);
  let currentRank = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i].score < sorted[i - 1].score) {
      currentRank++;
    }
    sorted[i].rank = currentRank;
  }
  return sorted;
}

// ── Compact score strip (shown during active questions) ──────────────────────
function CompactScoreStrip({ scores, currentUserPhone }) {
  const sorted = useMemo(() => computeDenseRanks(scores), [scores]);
  const myIndex = sorted.findIndex(s => s.id === currentUserPhone);
  const myScore = sorted[myIndex];

  if (scores.length === 0) return null;

  const top3 = sorted.filter(s => s.rank < 3);
  const othersCount = sorted.length - top3.length;

  return (
    <div style={stripStyles.root}>
      {/* Top 3 mini avatars */}
      <div style={stripStyles.podium}>
        {top3.slice(0, 4).map((s, i) => (
          <div key={s.id} style={{
            ...stripStyles.miniAvatar,
            background: RANK_GLOWS[s.rank] || 'rgba(255,255,255,0.05)',
            border: `1.5px solid ${RANK_COLORS[s.rank] || 'rgba(255,255,255,0.1)'}`,
            ...(s.id === currentUserPhone ? { boxShadow: `0 0 0 2px ${RANK_COLORS[s.rank] || '#fff'}` } : {}),
          }} title={`#${s.rank + 1} ${s.name}: ${s.score}pts`}>
            <span style={{ fontSize: '0.55rem', fontWeight: 700, color: RANK_COLORS[s.rank] || '#fff' }}>
              {getInitials(s.name)}
            </span>
          </div>
        ))}
        {othersCount > 0 && (
          <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.4)', marginLeft: '0.15rem' }}>
            +{othersCount}
          </span>
        )}
      </div>

      {/* My rank + score */}
      {myScore && (
        <div style={stripStyles.myInfo}>
          <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.5)' }}>You</span>
          <span style={{
            fontSize: '0.75rem', fontWeight: 700,
            color: myScore.rank < 3 ? RANK_COLORS[myScore.rank] : '#fff',
          }}>
            #{myScore.rank + 1}
          </span>
          <span style={{
            fontSize: '0.75rem', fontWeight: 700,
            color: myScore.score > 0 ? '#10b981' : myScore.score < 0 ? '#ef4444' : 'rgba(255,255,255,0.6)',
          }}>
            {myScore.score}pts
          </span>
        </div>
      )}
    </div>
  );
}

const stripStyles = {
  root: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0.4rem 0.75rem',
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(255,255,255,0.06)',
    borderRadius: '10px',
    marginBottom: '1rem',
  },
  podium: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.3rem',
  },
  miniAvatar: {
    width: 26, height: 26, borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  myInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.4rem',
  },
};

// ── Full leaderboard panel (shown during reading/revealing) ──────────────────
function LeaderboardPanel({ scores, currentUserPhone, compact = false }) {
  const sorted = useMemo(() => computeDenseRanks(scores), [scores]);
  const maxScore = sorted.length > 0 ? Math.max(sorted[0]?.score || 1, 1) : 1;

  if (scores.length === 0) {
    return (
      <div style={lbStyles.empty}>
        <Trophy size={20} style={{ opacity: 0.3 }} />
        <span>Scores will appear here after the first question</span>
      </div>
    );
  }

  return (
    <div style={{ ...lbStyles.root, ...(compact ? { padding: '0.5rem' } : {}) }}>
      {/* Title */}
      <div style={lbStyles.titleRow}>
        <div style={lbStyles.titleLeft}>
          <Crown size={16} color="#fbbf24" />
          <span style={lbStyles.titleText}>Leaderboard</span>
        </div>
        <span style={lbStyles.playerCount}>{sorted.length} player{sorted.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Entries */}
      <div style={lbStyles.list}>
        {sorted.map((s, i) => {
          const isMe = s.id === currentUserPhone;
          const barWidth = Math.max(((s.score / maxScore) * 100), 8);
          const r = s.rank;
          const rankColor = RANK_COLORS[r] || 'rgba(255,255,255,0.3)';

          return (
            <div
              key={s.id}
              style={{
                ...lbStyles.entry,
                ...(isMe ? lbStyles.entryMe : {}),
                ...(r < 3 ? { borderLeft: `3px solid ${rankColor}` } : {}),
                animationDelay: `${i * 60}ms`,
              }}
              className="animate-fade-in"
            >
              {/* Rank */}
              <div style={{ ...lbStyles.rank, color: rankColor }}>
                {r < 3 ? (
                  <span style={{ fontSize: '1.1rem' }}>{RANK_MEDALS[r]}</span>
                ) : (
                  <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>#{r + 1}</span>
                )}
              </div>

              {/* Avatar + Name */}
              <div style={lbStyles.nameCol}>
                <div style={{
                  ...lbStyles.avatar,
                  background: r < 3 ? RANK_GLOWS[r] : 'rgba(255,255,255,0.05)',
                  border: `1.5px solid ${r < 3 ? rankColor : 'rgba(255,255,255,0.1)'}`,
                }}>
                  <span style={{ fontSize: '0.65rem', fontWeight: 700, color: r < 3 ? rankColor : 'rgba(255,255,255,0.5)' }}>
                    {getInitials(s.name)}
                  </span>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{
                    ...lbStyles.name,
                    ...(isMe ? { color: '#fff', fontWeight: 700 } : {}),
                  }}>
                    {s.name} {isMe && <span style={lbStyles.youBadge}>YOU</span>}
                  </div>
                  {/* Score bar */}
                  <div style={lbStyles.barTrack}>
                    <div style={{
                      ...lbStyles.barFill,
                      width: `${Math.max(barWidth, 0)}%`,
                      background: s.score > 0
                        ? `linear-gradient(90deg, ${r < 3 ? rankColor : '#7C5CFF'}, ${r < 3 ? rankColor + '88' : '#7C5CFF88'})`
                        : s.score < 0 ? 'rgba(239,68,68,0.4)' : 'rgba(255,255,255,0.1)',
                    }} />
                  </div>
                </div>
              </div>

              {/* Stats */}
              <div style={lbStyles.statsCol}>
                <div style={lbStyles.scoreValue}>
                  {s.score > 0 && <TrendingUp size={12} color="#22C55E" />}
                  {s.score < 0 && <TrendingDown size={12} color="#EF4444" />}
                  {s.score === 0 && <Minus size={12} color="rgba(255,255,255,0.3)" />}
                  <span style={{
                    fontWeight: 800, fontSize: '0.95rem',
                    color: s.score > 0 ? '#22C55E' : s.score < 0 ? '#EF4444' : 'rgba(255,255,255,0.5)',
                  }}>
                    {s.score}
                  </span>
                </div>
                <div style={lbStyles.statsMini}>
                  <span style={{ color: '#22C55E' }}>{s.correctCount || 0}✓</span>
                  <span style={{ color: '#EF4444' }}>{s.wrongCount || 0}✗</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const lbStyles = {
  root: {
    background: '#151B2E',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: '14px',
    padding: '0.75rem',
    overflow: 'hidden',
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 0.25rem 0.6rem',
    borderBottom: '1px solid rgba(255,255,255,0.06)',
    marginBottom: '0.5rem',
  },
  titleLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.4rem',
  },
  titleText: {
    fontSize: '0.85rem',
    fontWeight: 700,
    color: '#fff',
    letterSpacing: '0.02em',
    textTransform: 'uppercase',
  },
  playerCount: {
    fontSize: '0.72rem',
    color: 'rgba(255,255,255,0.35)',
    fontWeight: 500,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.35rem',
    maxHeight: '220px',
    overflowY: 'auto',
  },
  entry: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.6rem',
    padding: '0.55rem 0.6rem',
    borderRadius: '10px',
    background: 'rgba(255,255,255,0.02)',
    border: '1px solid rgba(255,255,255,0.04)',
    transition: 'background 0.2s',
    borderLeft: '3px solid transparent',
  },
  entryMe: {
    background: 'rgba(124,92,255,0.08)',
    border: '1px solid rgba(124,92,255,0.2)',
  },
  rank: {
    width: 28,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  nameCol: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    minWidth: 0,
  },
  avatar: {
    width: 30, height: 30, borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  name: {
    fontSize: '0.82rem',
    color: 'rgba(255,255,255,0.8)',
    fontWeight: 500,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    display: 'flex',
    alignItems: 'center',
    gap: '0.35rem',
  },
  youBadge: {
    fontSize: '0.55rem',
    fontWeight: 700,
    color: '#7C5CFF',
    background: 'rgba(124,92,255,0.15)',
    padding: '0.05rem 0.3rem',
    borderRadius: '4px',
    letterSpacing: '0.05em',
  },
  barTrack: {
    height: 3,
    background: 'rgba(255,255,255,0.05)',
    borderRadius: 2,
    marginTop: '0.2rem',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 2,
    transition: 'width 0.5s ease',
  },
  statsCol: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: '0.1rem',
    flexShrink: 0,
  },
  scoreValue: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.2rem',
  },
  statsMini: {
    display: 'flex',
    gap: '0.4rem',
    fontSize: '0.65rem',
    fontWeight: 600,
    opacity: 0.7,
  },
  empty: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    padding: '1.5rem',
    color: 'rgba(255,255,255,0.3)',
    fontSize: '0.85rem',
    background: 'rgba(255,255,255,0.02)',
    borderRadius: '14px',
    border: '1px dashed rgba(255,255,255,0.08)',
  },
};

// ── Smart Question Image (preloaded + skeleton + tap-to-zoom) ─────────────────
function QuestionImage({ src }) {
  const [status, setStatus] = useState('loading');
  const [zoomed, setZoomed] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    setStatus('loading');
    setZoomed(false);
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setStatus('loaded');
    }
  }, [src]);

  if (!src) return null;

  return (
    <>
      <div style={{
        marginTop: '0.85rem',
        width: '100%',
        maxWidth: '100%',
        borderRadius: '12px',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.1)',
        background: 'rgba(255,255,255,0.03)',
        position: 'relative',
        minHeight: status === 'loading' ? '140px' : 'auto',
      }}>
        {status === 'loading' && (
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'rgba(255,255,255,0.45)', fontSize: '0.82rem',
            background: 'linear-gradient(90deg, rgba(255,255,255,0.03) 25%, rgba(255,255,255,0.07) 50%, rgba(255,255,255,0.03) 75%)',
          }}>
            Loading image…
          </div>
        )}
        {status === 'error' ? (
          <div style={{
            padding: '0.85rem 1rem',
            color: 'rgba(255,255,255,0.55)',
            fontSize: '0.82rem',
            textAlign: 'center',
          }}>
            Could not load image.{' '}
            <a href={src} target="_blank" rel="noopener noreferrer" style={{ color: '#93c5fd', textDecoration: 'underline' }}>
              Open link
            </a>
          </div>
        ) : (
          <img
            ref={imgRef}
            src={src}
            alt="Question illustration"
            loading="eager"
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            onLoad={() => setStatus('loaded')}
            onError={() => setStatus('error')}
            onClick={() => setZoomed(true)}
            style={{
              display: 'block',
              width: '100%',
              maxWidth: '100%',
              maxHeight: '300px',
              objectFit: 'contain',
              cursor: 'zoom-in',
              opacity: status === 'loaded' ? 1 : 0,
              transition: 'opacity 0.18s ease',
            }}
          />
        )}
      </div>

      {zoomed && (
        <div
          onClick={() => setZoomed(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'rgba(0,0,0,0.88)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '1rem', cursor: 'zoom-out',
          }}
        >
          <img
            src={src}
            alt="Question illustration zoomed"
            referrerPolicy="no-referrer"
            style={{
              maxWidth: '96vw',
              maxHeight: '90vh',
              objectFit: 'contain',
              borderRadius: '10px',
            }}
          />
        </div>
      )}
    </>
  );
}

// ── AI Explanation Card ──────────────────────────────────────────────────────
function ExplainCard({ explanationData }) {
  const [expanded, setExpanded] = useState(false);

  if (!explanationData) return null;

  return (
    <div style={{ 
      background: 'linear-gradient(145deg, #1A1F35 0%, #111526 100%)', 
      border: '1px solid rgba(167, 139, 250, 0.25)', 
      borderRadius: '16px', 
      overflow: 'hidden', 
      marginTop: '1rem',
      width: '100%',
      maxWidth: '100%',
      minWidth: 0,
      boxSizing: 'border-box',
      boxShadow: '0 4px 20px rgba(0,0,0,0.2)'
    }}>
       <button 
         onClick={() => setExpanded(!expanded)} 
         style={{ 
           width: '100%', 
           padding: '1.15rem 1.25rem', 
           display: 'flex', 
           justifyContent: 'space-between', 
           alignItems: 'center', 
           background: expanded ? 'rgba(167, 139, 250, 0.06)' : 'transparent', 
           border: 'none', 
           color: '#fff', 
           cursor: 'pointer',
           transition: 'background 0.2s ease'
         }}
       >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
             <div style={{ background: 'rgba(167, 139, 250, 0.15)', padding: '0.45rem', borderRadius: '8px', display: 'flex' }}>
               <Sparkles size={18} color="#a78bfa" />
             </div>
             <span style={{ fontWeight: 600, fontSize: '1.05rem', letterSpacing: '0.02em' }}>AI Explanation</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
             {explanationData.status === 'loading' && <RefreshCw size={15} className="spin" color="rgba(255,255,255,0.5)" />}
             {expanded ? <ChevronUp size={18} color="rgba(255,255,255,0.7)" /> : <ChevronDown size={18} color="rgba(255,255,255,0.7)" />}
          </div>
       </button>
       
       {expanded && (
          <div style={{ padding: '0 1rem 1.15rem 1rem', borderTop: '1px solid rgba(167,139,250,0.1)', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', overflowX: 'hidden' }}>
            <style>{`
              .ai-explanation-md {
                max-width: 100%;
                overflow-wrap: anywhere;
                word-break: break-word;
              }
              .ai-explanation-md ul, .ai-explanation-md ol {
                padding-left: 1.25rem !important;
                margin-bottom: 0.75rem;
              }
              .ai-explanation-md li {
                margin-bottom: 0.35rem;
              }
              .ai-explanation-md h1, .ai-explanation-md h2, .ai-explanation-md h3, .ai-explanation-md h4 {
                margin-top: 1rem;
                margin-bottom: 0.5rem;
                color: #fff;
                font-weight: 600;
              }
              .ai-explanation-md p {
                margin-bottom: 0.75rem;
                line-height: 1.55;
              }
              .ai-explanation-md .katex-display,
              .ai-explanation-md pre,
              .ai-explanation-md table {
                max-width: 100%;
                overflow-x: auto;
                overflow-y: hidden;
              }
              .ai-explanation-md code {
                word-break: break-word;
              }
            `}</style>
            {explanationData.status === 'loading' ? (
               <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'rgba(255,255,255,0.6)', fontSize: '0.95rem', padding: '1.5rem 0' }}>
                 <RefreshCw size={16} className="spin" /> Generating explanation...
               </div>
            ) : explanationData.status === 'error' ? (
               <div style={{ color: '#ef4444', fontSize: '0.95rem', padding: '1.5rem 0' }}>{explanationData.text}</div>
            ) : (
               <div className="markdown-body custom-md ai-explanation-md" style={{ color: 'rgba(255,255,255,0.9)', fontSize: '0.95rem', paddingTop: '1rem' }}>
                 <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                   {formatMath(explanationData.text || '')}
                 </ReactMarkdown>
               </div>
            )}
          </div>
       )}
    </div>
  );
}

// Module-level caches so mobile tab switches (unmount/remount) don't re-trigger AI calls
const persistedSubjEvalCache = {};
const persistedSubjImageCache = {};
const persistedExplanationCache = {};

// ── Main Quiz Player ─────────────────────────────────────────────────────────
export default function LiveQuizPlayer({
  quizState, isActingAdmin, timeRemaining, answers, scores,
  submitAnswer, nextQuestion, startTimer, endQuiz, updateMyScore, replaceCurrentQuestion, currentUser
}) {
  const { status, currentQuestionIndex, questions, quizMode } = quizState;
  const quizIdKey = quizState?.quizId || 'default';
  const currentQuestion = questions[currentQuestionIndex];
  const isNumericQuestion = currentQuestion?.type === 'numeric';
  const isSubjectiveQuestion = currentQuestion?.type === 'subjective';
  const currentTimeLimit = Number(currentQuestion?.time) > 0
    ? Number(currentQuestion.time)
    : (quizState.timePerQuestion || 30);

  const formatTimer = (secs) => {
    const s = Math.max(0, Math.floor(secs || 0));
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  // Filter answers to only the CURRENT question
  const currentAnswers = answers.filter(a => {
    if (quizMode === 'fastest') {
      return a.id === `q_${currentQuestionIndex}`;
    }
    return a.id.startsWith(`q_${currentQuestionIndex}_`);
  });

  // Find if current user has answered THIS question
  const myAnswerRecord = currentAnswers.find(a => (a.winnerId || a.userId) === currentUser.phone);
  const mySelectedOption = myAnswerRecord ? myAnswerRecord.optionIndex : null;

  // Has ANYONE answered the CURRENT question in fastest mode?
  const fastestWinner = quizMode === 'fastest' ? currentAnswers[0] || null : null;

  // Optimistic local selection — shows instantly before Firestore confirms
  const [optimisticOption, setOptimisticOption] = useState(null);
  const [optimisticForQ, setOptimisticForQ] = useState(null);
  const [numericInput, setNumericInput] = useState('');
  const [numericError, setNumericError] = useState('');
  const [subjectiveInput, setSubjectiveInput] = useState('');
  const [subjectiveError, setSubjectiveError] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const mediaStreamRef = useRef(null);
  const [subjectiveEvalCache, setSubjectiveEvalCache] = useState(() => ({ ...persistedSubjEvalCache }));
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
  const [visionStatus, setVisionStatus] = useState(() => getVisionModeStatus());
  const [isPhoneDevice, setIsPhoneDevice] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) && window.innerWidth <= 768)
    );
  });

  useEffect(() => {
    const checkPhone = () => {
      setIsPhoneDevice(
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        (Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) && window.innerWidth <= 768)
      );
    };
    window.addEventListener('resize', checkPhone);
    return () => window.removeEventListener('resize', checkPhone);
  }, []);

  // Bookmark state
  const [bookmarking, setBookmarking] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);

  // AI Explanation state
  const [explanationCache, setExplanationCache] = useState(() => ({ ...(persistedExplanationCache[quizIdKey] || {}) }));

  useEffect(() => {
    if (status === 'active' && currentQuestion) {
      if (!explanationCache[currentQuestionIndex] && !persistedExplanationCache[quizIdKey]?.[currentQuestionIndex]) {
         const loadingEntry = { status: 'loading', text: '' };
         if (!persistedExplanationCache[quizIdKey]) persistedExplanationCache[quizIdKey] = {};
         persistedExplanationCache[quizIdKey][currentQuestionIndex] = loadingEntry;
         setExplanationCache(prev => ({ ...prev, [currentQuestionIndex]: loadingEntry }));
         
         const explainOptions = isSubjectiveQuestion
           ? [(currentQuestion.answerPoints || []).map((pt, i) => `${i + 1}. ${pt}`).join('\n')]
           : isNumericQuestion
             ? [`Correct Answer: ${currentQuestion.correctAnswer}`]
             : currentQuestion.options;

         generateQuizExplanation(
            currentQuestion.text, 
            explainOptions, 
            (isNumericQuestion || isSubjectiveQuestion) ? 0 : currentQuestion.correctOptionIndex
         ).then(explanation => {
            const doneEntry = { status: 'done', text: explanation };
            if (!persistedExplanationCache[quizIdKey]) persistedExplanationCache[quizIdKey] = {};
            persistedExplanationCache[quizIdKey][currentQuestionIndex] = doneEntry;
            setExplanationCache(prev => ({ 
               ...prev, 
               [currentQuestionIndex]: doneEntry 
            }));
         }).catch(err => {
            const errEntry = { status: 'error', text: 'Failed to generate explanation.' };
            if (!persistedExplanationCache[quizIdKey]) persistedExplanationCache[quizIdKey] = {};
            persistedExplanationCache[quizIdKey][currentQuestionIndex] = errEntry;
            setExplanationCache(prev => ({ 
               ...prev, 
               [currentQuestionIndex]: errEntry 
            }));
         });
      }
    }
  }, [status, currentQuestionIndex, currentQuestion, quizIdKey]);

  useEffect(() => {
    if (!currentQuestion || !currentUser || !quizState.testId) return;
    const docId = `${quizState.chapterId}_${currentQuestion.originalIndex}`;
    checkIsBookmarked(currentUser.id || currentUser.phone, docId)
      .then(setIsBookmarked)
      .catch(console.error);
  }, [currentQuestion, currentUser, quizState.testId, quizState.chapterId]);

  async function handleToggleBookmark() {
    if (!currentQuestion || !currentUser || bookmarking) return;
    setBookmarking(true);
    const userId = currentUser.id || currentUser.phone;
    const docId = `${quizState.chapterId}_${currentQuestion.originalIndex}`;
    
    try {
      if (isBookmarked) {
        await removeBookmark(userId, docId);
        setIsBookmarked(false);
      } else {
        await addBookmark(userId, {
          chapterId: quizState.chapterId,
          testId: quizState.testId,
          questionIndex: currentQuestion.originalIndex,
          questionText: currentQuestion.text,
          options: currentQuestion.options,
          correctOptionIndex: currentQuestion.correctOptionIndex,
          topic: currentQuestion.topic || '',
          difficulty: currentQuestion.difficulty || 'Medium',
          testTitle: quizState.chapterTitle || '',
          type: 'objective'
        });
        setIsBookmarked(true);
      }
    } catch(e) {
      console.error(e);
    }
    setBookmarking(false);
  }

  // Preload current & upcoming question images in the background for instant rendering
  useEffect(() => {
    if (!Array.isArray(questions) || questions.length === 0) return;
    const indicesToPreload = [currentQuestionIndex, currentQuestionIndex + 1, currentQuestionIndex + 2];
    const preloaded = [];
    indicesToPreload.forEach(idx => {
      const imgUrl = questions[idx]?.image;
      if (imgUrl) {
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.decoding = 'async';
        img.src = imgUrl;
        preloaded.push(img);
      }
    });
  }, [questions, currentQuestionIndex]);

  // Reset optimistic state when question or quiz changes
  useEffect(() => {
    const qKey = `${quizState.quizId}_${currentQuestionIndex}`;
    if (qKey !== optimisticForQ) {
      setOptimisticOption(null);
      setNumericInput('');
      setNumericError('');
      setSubjectiveInput('');
      setSubjectiveError('');
      setIsTranscribing(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        try { mediaRecorderRef.current.stop(); } catch (_) {}
      }
      setIsRecording(false);
      setOptimisticForQ(qKey);
    }
  }, [currentQuestionIndex, quizState.quizId, optimisticForQ]);

  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const startVoiceRecording = async () => {
    if (isRecording || isTranscribing || effectiveSelectedOption !== null) return;
    setSubjectiveError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        audioChunksRef.current = [];
        stream.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
        if (audioBlob.size === 0) return;

        setIsTranscribing(true);
        try {
          const text = await transcribeAudio(audioBlob);
          const cleanText = String(text || '').trim();
          if (cleanText) {
            setSubjectiveInput(prev => (prev.trim() ? `${prev.trim()} ${cleanText}` : cleanText));
          }
        } catch (err) {
          console.error('Voice transcription failed:', err);
          setSubjectiveError(err?.message || 'Failed to transcribe voice. Please try typing or record again.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('Microphone access error:', err);
      setSubjectiveError('Could not access microphone. Please grant microphone permission.');
    }
  };

  // Merge: use server-confirmed answer if available, otherwise use optimistic
  let effectiveSelectedOption = null;
  if (quizMode === 'fastest') {
    if (fastestWinner?.winnerId === currentUser.phone) {
      effectiveSelectedOption = fastestWinner.optionIndex;
    } else if (!fastestWinner && optimisticOption !== null) {
      effectiveSelectedOption = optimisticOption;
    }
  } else {
    effectiveSelectedOption = optimisticOption !== null ? optimisticOption : mySelectedOption;
  }

  // On reveal, evaluate subjective answers via Smart Solver
  const currentSubjEvalKey = `${quizState.quizId}_${currentQuestionIndex}`;
  const currentSubjEval = subjectiveEvalCache[currentSubjEvalKey] || null;

  useEffect(() => {
    if (status !== 'revealing' || !isSubjectiveQuestion || !currentQuestion) return;
    const trimmedAns = effectiveSelectedOption !== null && effectiveSelectedOption !== undefined
      ? String(effectiveSelectedOption).trim()
      : '';
    if (!trimmedAns) return;
    if (subjectiveEvalCache[currentSubjEvalKey] || persistedSubjEvalCache[currentSubjEvalKey]) return;

    const loadingEval = { status: 'loading' };
    persistedSubjEvalCache[currentSubjEvalKey] = loadingEval;
    setSubjectiveEvalCache(prev => ({
      ...prev,
      [currentSubjEvalKey]: loadingEval,
    }));

    const submittedImage = persistedSubjImageCache[currentSubjEvalKey];
    const evalPromise = submittedImage
      ? evaluateSubjectiveImageAnswer(
          currentQuestion.text,
          currentQuestion.answerPoints || [],
          currentQuestion.marks,
          submittedImage
        )
      : evaluateSubjectiveAnswer(
          currentQuestion.text,
          currentQuestion.answerPoints || [],
          currentQuestion.marks,
          trimmedAns
        );

    evalPromise
      .then(result => {
        const doneEval = { status: 'done', ...result };
        persistedSubjEvalCache[currentSubjEvalKey] = doneEval;
        setSubjectiveEvalCache(prev => ({
          ...prev,
          [currentSubjEvalKey]: doneEval,
        }));
      })
      .catch(err => {
        console.error('Subjective evaluation failed:', err);
        const errEval = {
          status: 'error',
          error: err?.message || 'Failed to evaluate answer with Smart Solver AI.',
        };
        persistedSubjEvalCache[currentSubjEvalKey] = errEval;
        setSubjectiveEvalCache(prev => ({
          ...prev,
          [currentSubjEvalKey]: errEval,
        }));
      })
      .finally(() => {
        setVisionStatus(getVisionModeStatus());
      });
  }, [status, isSubjectiveQuestion, currentQuestion, effectiveSelectedOption, currentSubjEvalKey, subjectiveEvalCache]);

  // On reveal, calculate scores if not calculated yet
  const [scoreCalculatedForQ, setScoreCalculatedForQ] = useState(-1);

  useEffect(() => {
    if (status === 'revealing' && currentQuestionIndex !== scoreCalculatedForQ) {
      if (effectiveSelectedOption !== null && effectiveSelectedOption !== undefined) {
        if (isSubjectiveQuestion) {
          if (!currentSubjEval || currentSubjEval.status === 'loading') return;
          if (currentSubjEval.status === 'error') {
            setScoreCalculatedForQ(currentQuestionIndex);
            return;
          }
        }

        const isCorrect = isSubjectiveQuestion
          ? Boolean(currentSubjEval?.isCorrect)
          : isNumericQuestion
            ? Number(String(effectiveSelectedOption).trim()) === Number(currentQuestion.correctAnswer)
            : effectiveSelectedOption === currentQuestion.correctOptionIndex;
        const myData = scores.find(s => s.id === currentUser.phone) || { score: 0, correctCount: 0, wrongCount: 0, totalTime: 0, scoredIndices: [] };
        
        if (!myData.scoredIndices?.includes(currentQuestionIndex)) {
          const newScoredIndices = [...(myData.scoredIndices || []), currentQuestionIndex];
          const scoreDelta = isSubjectiveQuestion
            ? (Number(currentSubjEval?.marksAwarded) || 0)
            : (isCorrect ? 2 : -1);
          updateMyScore(
            isCorrect ? myData.correctCount + 1 : myData.correctCount,
            !isCorrect ? myData.wrongCount + 1 : myData.wrongCount,
            myData.score + scoreDelta,
            myData.totalTime + Math.max(0, currentTimeLimit - timeRemaining),
            newScoredIndices
          );
        }
      }
      setScoreCalculatedForQ(currentQuestionIndex);
    }
  }, [status, currentQuestionIndex, effectiveSelectedOption, currentQuestion, isNumericQuestion, isSubjectiveQuestion, currentSubjEval, scores, currentUser, updateMyScore, scoreCalculatedForQ, currentTimeLimit, timeRemaining]);

  // Anti-cheating logic: Prevent screenshots by obscuring when tab loses focus, and block typical screenshot shortcuts
  const [isObscured, setIsObscured] = useState(false);
  
  useEffect(() => {
    const handleVisibility = () => setIsObscured(document.hidden);
    const handleBlur = () => setIsObscured(true);
    const handleFocus = () => setIsObscured(false);
    
    const handleKeyDown = (e) => {
      // Block PrintScreen or Cmd+Shift+S or Windows+Shift+S
      if (e.key === 'PrintScreen' || ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 's' || e.key === 'S' || e.key === '3' || e.key === '4'))) {
        try { navigator.clipboard.writeText(''); } catch(err) {}
        setIsObscured(true);
        setTimeout(() => setIsObscured(false), 3000);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Should the full leaderboard show? Only during reading/revealing (not during active answering)
  const showFullLeaderboard = status === 'reading' || status === 'revealing';

  if (status === 'finished') {
    return (
      <QuizReportCard
        scores={scores}
        onEndQuiz={endQuiz}
        isActingAdmin={isActingAdmin}
        currentUserPhone={currentUser.phone}
        currentUserName={currentUser.name}
        quizState={quizState}
        answers={answers}
        explanationCache={explanationCache}
        subjectiveEvalCache={subjectiveEvalCache}
      />
    );
  }

  return (
    <div 
      style={{
        ...styles.container, 
        userSelect: 'none', 
        WebkitUserSelect: 'none',
        filter: isObscured ? 'blur(20px) grayscale(100%)' : 'none',
        transition: 'filter 0.1s'
      }}
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => { e.preventDefault(); try { navigator.clipboard.writeText(''); } catch(err) {} }}
      onDragStart={(e) => e.preventDefault()}
    >
      {isObscured && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.8)', color: '#fff', fontSize: '1.2rem', fontWeight: 'bold' }}>
          Screenshots are disabled.
        </div>
      )}
      {/* Header Info */}
      <div style={styles.header}>
        <div style={styles.qIndex}>Question {currentQuestionIndex + 1} of {questions.length}</div>
        <div style={styles.timer(timeRemaining)}>
          <Clock size={18} /> 
          {quizMode === 'dynamic' && timeRemaining > 10 && status === 'active' ? (
             <span style={{ marginLeft: 4 }}>∞</span>
          ) : (
            <span style={{ marginLeft: 4 }}>{formatTimer(timeRemaining)}</span>
          )}
        </div>
      </div>

      {/* During active questions: compact score strip only */}
      {status === 'active' && (
        <CompactScoreStrip scores={scores} currentUserPhone={currentUser.phone} />
      )}

      {status === 'reading' ? (
        <div style={styles.readingLayout}>
          {/* Get Ready message */}
          <div style={styles.readyBox}>
            <div style={styles.readyIcon}>
              <Zap size={28} color="#fbbf24" />
            </div>
            <h2 style={styles.readyTitle}>
              {currentQuestionIndex === 0 ? "Quiz Starting!" : "Get Ready!"}
            </h2>
            <p style={styles.readySub}>Read the question carefully. Timer will start soon.</p>

            {currentQuestionIndex === 0 && (
              <div style={styles.metaCard}>
                <div style={styles.metaItem}>
                  <BookOpen size={16} color="var(--primary)" />
                  <div style={styles.metaText}>
                    <span style={styles.metaLabel}>Subject</span>
                    <span style={styles.metaValue}>{quizState.subject || 'N/A'}</span>
                  </div>
                </div>
                <div style={styles.metaItem}>
                  <Hash size={16} color="var(--primary)" />
                  <div style={styles.metaText}>
                    <span style={styles.metaLabel}>Chapter</span>
                    <span style={styles.metaValue} title={quizState.chapterTitle || 'N/A'}>{quizState.chapterTitle || 'N/A'}</span>
                  </div>
                </div>
                <div style={styles.metaItem}>
                  <Users size={16} color="var(--primary)" />
                  <div style={styles.metaText}>
                    <span style={styles.metaLabel}>Mode</span>
                    <span style={styles.metaValue}>{quizState.quizMode === 'fastest' ? 'Fastest Finger First' : quizState.quizMode === 'dynamic' ? 'Dynamic Pace' : 'All Players'}</span>
                  </div>
                </div>
                <div style={styles.metaItem}>
                  <Star size={16} color="var(--primary)" />
                  <div style={styles.metaText}>
                    <span style={styles.metaLabel}>Difficulty</span>
                    <span style={styles.metaValue}>{quizState.difficulty || 'Medium'}</span>
                  </div>
                </div>
                <div style={styles.metaItem}>
                  <ListOrdered size={16} color="var(--primary)" />
                  <div style={styles.metaText}>
                    <span style={styles.metaLabel}>Questions</span>
                    <span style={styles.metaValue}>{questions.length}</span>
                  </div>
                </div>
                <div style={styles.metaItem}>
                  <Clock size={16} color="var(--primary)" />
                  <div style={styles.metaText}>
                    <span style={styles.metaLabel}>Time Limit</span>
                    <span style={styles.metaValue}>
                      {currentTimeLimit}s {currentQuestion?.time ? '(This Q)' : '/ Q'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {isActingAdmin && (
              <button className="auth-btn primary" onClick={startTimer} style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Zap size={16} /> Start Timer
              </button>
            )}
          </div>

          {/* Full leaderboard alongside */}
          {scores.length > 0 && (
            <div style={{ marginTop: '1rem' }}>
              <LeaderboardPanel scores={scores} currentUserPhone={currentUser.phone} />
            </div>
          )}
        </div>
      ) : (
        <div style={styles.qCard}>
          {/* Question Header & Bookmark */}
          {isSubjectiveQuestion && (
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.3rem 0.7rem', borderRadius: '999px', marginBottom: '0.9rem',
              background: 'rgba(139,92,246,0.14)', border: '1px solid rgba(139,92,246,0.35)',
              color: '#c4b5fd', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.03em',
            }}>
              <FlaskConical size={13} color="#a78bfa" />
              <span>EXPERIMENTAL</span>
              <span style={{ opacity: 0.5 }}>•</span>
              <span>Subjective ({currentQuestion.marks || currentQuestion.answerPoints?.length || 1} Marks)</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', minWidth: 0 }}>
            <div className="markdown-body custom-md" style={{ flex: 1, minWidth: 0, maxWidth: '100%', color: '#fff', fontSize: '1.1rem', overflowWrap: 'anywhere' }}>
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                {formatMath(currentQuestion.text)}
              </ReactMarkdown>
              {currentQuestion.diagram && <DiagramRenderer diagram={currentQuestion.diagram} />}
              {currentQuestion.image && <QuestionImage src={currentQuestion.image} />}
            </div>
            
            <button 
              onClick={handleToggleBookmark} 
              disabled={bookmarking}
              style={{ 
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', 
                color: isBookmarked ? '#F5C542' : 'rgba(255,255,255,0.5)', 
                cursor: bookmarking ? 'default' : 'pointer', 
                padding: '0.4rem', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', 
                transition: 'all 0.2s', marginLeft: '1rem', flexShrink: 0
              }}
              title={isBookmarked ? "Remove Bookmark" : "Bookmark Question"}
            >
              <Bookmark size={18} fill={isBookmarked ? '#F5C542' : 'none'} />
            </button>
          </div>

          {/* Options OR Numeric / Subjective Input */}
          {isSubjectiveQuestion ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              {status === 'active' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (effectiveSelectedOption !== null) return;
                    const trimmed = subjectiveInput.trim();
                    if (!trimmed) {
                      setSubjectiveError('Please type or dictate your answer before submitting.');
                      return;
                    }
                    setSubjectiveError('');
                    if (isRecording) stopVoiceRecording();
                    setOptimisticOption(trimmed);
                    setOptimisticForQ(currentQuestionIndex);
                    submitAnswer(currentQuestionIndex, trimmed);
                  }}
                  style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
                >
                  <textarea
                    rows={5}
                    placeholder="Write your answer in points or paragraphs, or use Voice Mode below to dictate…"
                    value={effectiveSelectedOption !== null ? String(effectiveSelectedOption) : subjectiveInput}
                    disabled={effectiveSelectedOption !== null || isTranscribing}
                    onChange={(e) => {
                      setSubjectiveInput(e.target.value);
                      setSubjectiveError('');
                    }}
                    style={{
                      width: '100%', padding: '0.9rem 1rem', borderRadius: '12px',
                      border: '1px solid rgba(255,255,255,0.18)',
                      background: 'rgba(255,255,255,0.06)', color: '#fff',
                      fontSize: '0.98rem', lineHeight: 1.55, outline: 'none',
                      resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box',
                    }}
                  />

                  <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', alignItems: 'flex-start' }}>
                        <button
                          type="button"
                          disabled={effectiveSelectedOption !== null || isTranscribing}
                          onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
                            padding: '0.75rem 1.1rem', borderRadius: '10px', cursor: 'pointer',
                            fontWeight: 700, fontSize: '0.88rem', transition: 'all 0.2s ease',
                            background: isRecording ? 'rgba(239,68,68,0.22)' : 'rgba(139,92,246,0.16)',
                            border: `1px solid ${isRecording ? 'rgba(239,68,68,0.65)' : 'rgba(139,92,246,0.4)'}`,
                            color: isRecording ? '#fecaca' : '#c4b5fd',
                            boxShadow: isRecording ? '0 0 0 3px rgba(239,68,68,0.18)' : 'none',
                            animation: isRecording ? 'pulse 1.2s infinite' : 'none',
                            opacity: (effectiveSelectedOption !== null || isTranscribing) ? 0.5 : 1,
                          }}
                        >
                          {isTranscribing ? (
                            <>
                              <RefreshCw size={15} className="spin" />
                              <span>Transcribing...</span>
                            </>
                          ) : isRecording ? (
                            <>
                              <Square size={13} fill="#ef4444" color="#ef4444" />
                              <span>Recording...</span>
                            </>
                          ) : (
                            <>
                              <Mic size={15} />
                              <span>Voice mode</span>
                            </>
                          )}
                        </button>
                        <span style={{ fontSize: '0.74rem', color: isRecording ? '#fca5a5' : 'rgba(255,255,255,0.52)', paddingLeft: '0.15rem' }}>
                          {isTranscribing
                            ? 'Converting your speech to text…'
                            : isRecording
                              ? 'Listening… click to stop recording'
                              : 'Click to record your answer'}
                        </span>
                      </div>

                      {isPhoneDevice && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', alignItems: 'flex-start' }}>
                          <button
                            type="button"
                            disabled={effectiveSelectedOption !== null || isTranscribing || isRecording || !visionStatus.available}
                            onClick={() => {
                              const latest = getVisionModeStatus();
                              setVisionStatus(latest);
                              if (latest.available) {
                                setSubjectiveError('');
                                setIsCameraModalOpen(true);
                              }
                            }}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
                              padding: '0.75rem 1.05rem', borderRadius: '10px',
                              cursor: (effectiveSelectedOption !== null || !visionStatus.available) ? 'not-allowed' : 'pointer',
                              fontWeight: 700, fontSize: '0.88rem', transition: 'all 0.2s ease',
                              background: visionStatus.available ? 'rgba(59,130,246,0.16)' : 'rgba(255,255,255,0.06)',
                              border: `1px solid ${visionStatus.available ? 'rgba(59,130,246,0.45)' : 'rgba(255,255,255,0.14)'}`,
                              color: visionStatus.available ? '#93c5fd' : 'rgba(255,255,255,0.4)',
                              opacity: (effectiveSelectedOption !== null || isTranscribing || isRecording || !visionStatus.available) ? 0.55 : 1,
                            }}
                          >
                            <Camera size={15} />
                            <span>Image mode</span>
                          </button>
                          <span style={{ fontSize: '0.74rem', color: visionStatus.available ? 'rgba(147,197,253,0.75)' : '#fca5a5', paddingLeft: '0.15rem', maxWidth: '175px' }}>
                            {visionStatus.available
                              ? `Snap notebook (${visionStatus.remaining} left today)`
                              : visionStatus.reason}
                          </span>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="auth-btn primary"
                      disabled={effectiveSelectedOption !== null || isTranscribing || isRecording}
                      style={{ padding: '0.8rem 1.35rem', borderRadius: '10px', fontWeight: 700 }}
                    >
                      {effectiveSelectedOption !== null ? 'Locked ✓' : 'Submit Answer'}
                    </button>
                  </div>
                </form>
              )}

              {subjectiveError && (
                <div style={{ color: '#ef4444', fontSize: '0.84rem', fontWeight: 500 }}>
                  {subjectiveError}
                </div>
              )}

              {status === 'active' && effectiveSelectedOption !== null && (
                <div style={{
                  padding: '0.8rem 1rem', borderRadius: '10px',
                  background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)',
                  color: '#fbbf24', fontSize: '0.88rem', fontWeight: 600,
                  display: 'flex', flexDirection: 'column', gap: '0.6rem',
                }}>
                  <span>Answer submitted &amp; locked. Smart Solver AI will evaluate your points when the timer ends…</span>
                  {persistedSubjImageCache[currentSubjEvalKey] && (
                    <img
                      src={persistedSubjImageCache[currentSubjEvalKey]}
                      alt="Submitted handwritten answer"
                      style={{ maxHeight: '140px', maxWidth: '100%', borderRadius: '8px', objectFit: 'contain', alignSelf: 'flex-start', border: '1px solid rgba(255,255,255,0.15)' }}
                    />
                  )}
                </div>
              )}

              <SubjectiveCameraModal
                isOpen={isCameraModalOpen && status === 'active' && effectiveSelectedOption === null}
                onClose={() => {
                  setIsCameraModalOpen(false);
                  setVisionStatus(getVisionModeStatus());
                }}
                question={currentQuestion}
                questionNumber={currentQuestionIndex + 1}
                visionStatus={visionStatus}
                onSubmitPhoto={(dataUrl) => {
                  persistedSubjImageCache[currentSubjEvalKey] = dataUrl;
                  setIsCameraModalOpen(false);
                  setSubjectiveError('');
                  if (isRecording) stopVoiceRecording();
                  setOptimisticOption('[IMAGE_ANSWER]');
                  setOptimisticForQ(currentQuestionIndex);
                  submitAnswer(currentQuestionIndex, '[IMAGE_ANSWER]');
                }}
              />

              {status === 'revealing' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {/* AI Evaluation Result */}
                  {effectiveSelectedOption !== null && String(effectiveSelectedOption).trim() !== '' ? (
                    currentSubjEval?.status === 'loading' || !currentSubjEval ? (
                      <div style={{
                        padding: '0.95rem 1rem', borderRadius: '10px',
                        background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.3)',
                        color: '#c4b5fd', fontSize: '0.9rem', fontWeight: 600,
                        display: 'flex', alignItems: 'center', gap: '0.6rem',
                      }}>
                        <RefreshCw size={16} className="spin" />
                        <span>Smart Solver AI is checking your answer point-by-point…</span>
                      </div>
                    ) : currentSubjEval.status === 'error' ? (
                      <div style={{
                        padding: '0.9rem 1rem', borderRadius: '10px',
                        background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
                        color: '#fca5a5', fontSize: '0.88rem',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem',
                      }}>
                        <span>{currentSubjEval.error}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setScoreCalculatedForQ(-1);
                            delete persistedSubjEvalCache[currentSubjEvalKey];
                            setSubjectiveEvalCache(prev => {
                              const next = { ...prev };
                              delete next[currentSubjEvalKey];
                              return next;
                            });
                          }}
                          style={{
                            padding: '0.4rem 0.75rem', borderRadius: '8px', cursor: 'pointer',
                            background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)',
                            color: '#fff', fontSize: '0.8rem', fontWeight: 600,
                          }}
                        >
                          Retry
                        </button>
                      </div>
                    ) : (
                      <div style={{
                        padding: '1rem', borderRadius: '12px',
                        background: currentSubjEval.isCorrect ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                        border: `1px solid ${currentSubjEval.isCorrect ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`,
                        display: 'flex', flexDirection: 'column', gap: '0.75rem',
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div style={{
                            display: 'flex', alignItems: 'center', gap: '0.45rem',
                            color: currentSubjEval.isCorrect ? '#34d399' : '#f87171',
                            fontWeight: 700, fontSize: '0.98rem',
                          }}>
                            {currentSubjEval.isCorrect ? <CheckCircle size={18} /> : <XCircle size={18} />}
                            <span>{currentSubjEval.isCorrect ? 'Marked: True (Correct)' : 'Marked: False (Incorrect)'}</span>
                          </div>
                          <span style={{
                            padding: '0.25rem 0.65rem', borderRadius: '999px',
                            background: 'rgba(255,255,255,0.08)', color: '#fff',
                            fontSize: '0.84rem', fontWeight: 700,
                          }}>
                            Score: {currentSubjEval.marksAwarded} / {currentSubjEval.maxMarks} Marks
                          </span>
                        </div>

                        <div style={{
                          padding: '0.65rem 0.85rem', borderRadius: '8px',
                          background: 'rgba(0,0,0,0.22)', color: 'rgba(255,255,255,0.88)',
                          fontSize: '0.88rem', lineHeight: 1.5,
                          display: 'flex', flexDirection: 'column', gap: '0.5rem',
                        }}>
                          <div>
                            <strong style={{ color: 'rgba(255,255,255,0.65)' }}>Your Answer: </strong>
                            {String(effectiveSelectedOption) === '[IMAGE_ANSWER]'
                              ? (currentSubjEval.extractedText || 'Handwritten photo submitted')
                              : String(effectiveSelectedOption)}
                          </div>
                          {persistedSubjImageCache[currentSubjEvalKey] && (
                            <img
                              src={persistedSubjImageCache[currentSubjEvalKey]}
                              alt="Your handwritten answer"
                              style={{ maxHeight: '160px', maxWidth: '100%', borderRadius: '8px', objectFit: 'contain', alignSelf: 'flex-start', border: '1px solid rgba(255,255,255,0.15)' }}
                            />
                          )}
                        </div>

                        {Array.isArray(currentSubjEval.pointResults) && currentSubjEval.pointResults.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            {currentSubjEval.pointResults.map((pr, pIdx) => (
                              <div key={pIdx} style={{
                                display: 'flex', alignItems: 'flex-start', gap: '0.5rem',
                                padding: '0.5rem 0.7rem', borderRadius: '8px',
                                background: pr.matched ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.07)',
                                fontSize: '0.85rem', lineHeight: 1.45,
                              }}>
                                <span style={{ color: pr.matched ? '#34d399' : '#f87171', fontWeight: 700, flexShrink: 0 }}>
                                  {pr.matched ? '✓' : '✗'}
                                </span>
                                <div style={{ color: 'rgba(255,255,255,0.9)' }}>
                                  <div>{pr.point}</div>
                                  {pr.reason && (
                                    <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.55)', marginTop: '0.15rem' }}>
                                      {pr.reason}
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {currentSubjEval.feedback && (
                          <div style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.78)', fontStyle: 'italic' }}>
                            Smart Solver AI: {currentSubjEval.feedback}
                          </div>
                        )}
                      </div>
                    )
                  ) : (
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      You did not submit an answer for this question.
                    </div>
                  )}

                  {/* Official Marking Points */}
                  <div style={{
                    padding: '0.9rem 1rem', borderRadius: '10px',
                    background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.28)',
                    display: 'flex', flexDirection: 'column', gap: '0.45rem',
                  }}>
                    <div style={{ color: '#10b981', fontSize: '0.88rem', fontWeight: 700 }}>
                      Official Answer Points ({currentQuestion.marks || currentQuestion.answerPoints?.length || 1} Marks):
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '1.2rem', color: 'rgba(255,255,255,0.9)', fontSize: '0.88rem', lineHeight: 1.55 }}>
                      {(currentQuestion.answerPoints || []).map((pt, pIdx) => (
                        <li key={pIdx}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          ) : isNumericQuestion ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {status === 'active' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (effectiveSelectedOption !== null) return;
                    const trimmed = numericInput.trim();
                    if (!trimmed || !/^-?\d+(\.\d+)?$/.test(trimmed)) {
                      setNumericError('Please enter a valid number only (e.g. 99, -4, 3.5).');
                      return;
                    }
                    setNumericError('');
                    const numVal = Number(trimmed);
                    setOptimisticOption(numVal);
                    setOptimisticForQ(currentQuestionIndex);
                    submitAnswer(currentQuestionIndex, numVal);
                  }}
                  style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}
                >
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Type your numeric answer (numbers only)…"
                    value={effectiveSelectedOption !== null ? String(effectiveSelectedOption) : numericInput}
                    disabled={effectiveSelectedOption !== null}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (/^[0-9.\-\s]*$/.test(val)) {
                        setNumericInput(val);
                        setNumericError('');
                      } else {
                        setNumericError('Only numbers are allowed (no letters or symbols).');
                      }
                    }}
                    style={{
                      flex: 1, minWidth: '180px', padding: '0.85rem 1rem',
                      borderRadius: '10px', border: '1px solid rgba(255,255,255,0.18)',
                      background: 'rgba(255,255,255,0.06)', color: '#fff',
                      fontSize: '1.05rem', fontWeight: 600, outline: 'none',
                    }}
                  />
                  <button
                    type="submit"
                    className="auth-btn primary"
                    disabled={effectiveSelectedOption !== null}
                    style={{ padding: '0.85rem 1.35rem', borderRadius: '10px', fontWeight: 700 }}
                  >
                    {effectiveSelectedOption !== null ? 'Locked ✓' : 'Submit Answer'}
                  </button>
                </form>
              )}

              {numericError && (
                <div style={{ color: '#ef4444', fontSize: '0.84rem', fontWeight: 500 }}>
                  {numericError}
                </div>
              )}

              {status === 'active' && effectiveSelectedOption !== null && (
                <div style={{
                  padding: '0.75rem 1rem', borderRadius: '10px',
                  background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)',
                  color: '#fbbf24', fontSize: '0.88rem', fontWeight: 600,
                }}>
                  Answer submitted ({effectiveSelectedOption}). Waiting for timer to end to reveal result…
                </div>
              )}

              {status === 'revealing' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{
                    padding: '0.9rem 1rem', borderRadius: '10px',
                    background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.35)',
                    color: '#10b981', fontSize: '0.98rem', fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  }}>
                    <span>Correct Answer: {currentQuestion.correctAnswer}</span>
                    <CheckCircle color="#10b981" size={20} />
                  </div>
                  {effectiveSelectedOption !== null ? (
                    (() => {
                      const isNumCorrect = Number(String(effectiveSelectedOption).trim()) === Number(currentQuestion.correctAnswer);
                      return (
                        <div style={{
                          padding: '0.8rem 1rem', borderRadius: '10px',
                          background: isNumCorrect ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.1)',
                          border: `1px solid ${isNumCorrect ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.3)'}`,
                          color: isNumCorrect ? '#34d399' : '#f87171',
                          fontSize: '0.9rem', fontWeight: 600,
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        }}>
                          <span>Your Answer: {effectiveSelectedOption} ({isNumCorrect ? 'Correct!' : 'Incorrect'})</span>
                          {isNumCorrect ? <CheckCircle size={18} /> : <XCircle size={18} />}
                        </div>
                      );
                    })()
                  ) : (
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      You did not submit an answer for this question.
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div style={styles.optionsList}>
              {(currentQuestion.options || []).map((opt, idx) => {
                const isSelectedByMe = effectiveSelectedOption === idx;
                
                let optStateClass = '';
                let badgeText = '';

                if (status === 'revealing') {
                  if (idx === currentQuestion.correctOptionIndex) optStateClass = 'correct';
                  else if (isSelectedByMe) optStateClass = 'wrong';
                  
                  if (quizMode === 'fastest' && fastestWinner?.optionIndex === idx) {
                     badgeText = fastestWinner.winnerId === currentUser.phone ? 'You locked first!' : 'Someone locked first!';
                  }
                } else {
                  if (quizMode === 'fastest' && fastestWinner) {
                    if (fastestWinner.optionIndex === idx) {
                      optStateClass = fastestWinner.winnerId === currentUser.phone ? 'locked_mine' : 'locked_other';
                      badgeText = fastestWinner.winnerId === currentUser.phone ? 'You Locked!' : 'Locked!';
                    }
                  } else if (isSelectedByMe) {
                    optStateClass = 'selected';
                  }
                }

                const disabled = status === 'revealing' || (quizMode === 'fastest' && (fastestWinner || effectiveSelectedOption !== null));

                return (
                  <div 
                    key={idx} 
                    style={{ ...styles.option, ...styles[optStateClass] }} 
                    onClick={() => {
                      if (disabled) return;
                      const newOption = effectiveSelectedOption === idx ? null : idx;
                      setOptimisticOption(newOption);
                      setOptimisticForQ(currentQuestionIndex);
                      submitAnswer(currentQuestionIndex, newOption);
                    }}
                  >
                    <div style={{ ...styles.optCircle, ...styles[`circle_${optStateClass}`] }}>
                      {String.fromCharCode(65 + idx)}
                    </div>
                    <div className="markdown-body custom-md" style={{ flex: 1, margin: 0 }}>
                      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                        {formatMath(opt)}
                      </ReactMarkdown>
                    </div>
                    {badgeText && <span style={styles.badge}>{badgeText}</span>}
                    {status === 'revealing' && idx === currentQuestion.correctOptionIndex && <CheckCircle color="#10b981" size={20} />}
                    {status === 'revealing' && isSelectedByMe && idx !== currentQuestion.correctOptionIndex && <XCircle color="#ef4444" size={20} />}
                  </div>
                );
              })}
            </div>
          )}

          {/* Admin Replace Question Button */}
          {isActingAdmin && status === 'active' && Boolean(quizState.testId) && (
            <div style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'center' }}>
              <button 
                className="auth-btn secondary" 
                onClick={() => {
                  if (window.confirm("Replace this question with a new one?")) {
                    replaceCurrentQuestion();
                  }
                }} 
                style={{ 
                  background: 'rgba(239,68,68,0.08)', color: '#EF4444', 
                  border: '1px solid rgba(239,68,68,0.2)', padding: '0.6rem 1.2rem', 
                  fontSize: '0.85rem', display: 'flex', alignItems: 'center', borderRadius: '8px' 
                }}
              >
                <RefreshCw size={14} style={{ marginRight: '8px' }} />
                Replace Question
              </button>
            </div>
          )}

          {/* Reveal phase: show leaderboard + next button */}
          {status === 'revealing' && (
            <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <LeaderboardPanel scores={scores} currentUserPhone={currentUser.phone} />
              
              {/* AI Explain Card */}
              <ExplainCard explanationData={explanationCache[currentQuestionIndex]} />

              {isActingAdmin && (
                <button className="auth-btn primary" onClick={nextQuestion} style={{ width: '100%', padding: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                  {currentQuestionIndex >= questions.length - 1 ? 'See Results' : 'Next Question'} <ChevronRight size={18} />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Final Report Card ────────────────────────────────────────────────────────
import { recordGlobalQuizResult } from '../../services/globalQuizLeaderboardService';

function QuizReportCard({ scores, onEndQuiz, isActingAdmin, currentUserPhone, currentUserName, quizState, answers = [], explanationCache = {}, subjectiveEvalCache = {} }) {
  const sorted = computeDenseRanks(scores);
  const winner = sorted[0];

  const myIndex = sorted.findIndex(s => s.id === currentUserPhone);
  const myData = myIndex >= 0 ? sorted[myIndex] : null;
  const myRank = myIndex >= 0 ? sorted[myIndex].rank + 1 : '-';
  
  const totalAnswered = myData ? ((myData.correctCount || 0) + (myData.wrongCount || 0)) : 0;
  const avgTime = (myData && totalAnswered > 0 && myData.totalTime) ? (myData.totalTime / totalAnswered).toFixed(1) + 's' : '-';
  const accuracy = (myData && totalAnswered > 0) ? Math.round((myData.correctCount / totalAnswered) * 100) + '%' : '-';

  // Collect questions this user answered incorrectly
  const wrongQuestions = useMemo(() => {
    const qs = quizState?.questions || [];
    const mode = quizState?.quizMode;
    const list = [];
    qs.forEach((q, idx) => {
      const ans = mode === 'fastest'
        ? answers.find(a => a.id === `q_${idx}` && a.winnerId === currentUserPhone)
        : answers.find(a => a.id === `q_${idx}_${currentUserPhone}`);
      if (!ans || ans.optionIndex === null || ans.optionIndex === undefined) return;
      const isNumeric = q.type === 'numeric';
      const isSubjective = q.type === 'subjective';
      const subjEval = isSubjective ? subjectiveEvalCache?.[`${quizState?.quizId}_${idx}`] : null;
      const isCorrect = isSubjective
        ? Boolean(subjEval?.isCorrect)
        : isNumeric
          ? Number(String(ans.optionIndex).trim()) === Number(q.correctAnswer)
          : ans.optionIndex === q.correctOptionIndex;
      if (!isCorrect) {
        const displayUserAnswer = isSubjective && String(ans.optionIndex) === '[IMAGE_ANSWER]'
          ? (subjEval?.extractedText || 'Handwritten photo answer')
          : ans.optionIndex;
        list.push({
          qNumber: idx + 1,
          question: q,
          userAnswer: displayUserAnswer,
          explanation: explanationCache?.[idx]?.status === 'done' ? explanationCache[idx].text : '',
        });
      }
    });
    return list;
  }, [quizState, answers, currentUserPhone, explanationCache]);

  const handleDownloadWrongPdf = () => {
    if (wrongQuestions.length === 0) return;
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 15;
    const maxWidth = pageWidth - margin * 2;
    let y = 18;

    const ensureSpace = (needed = 12) => {
      if (y + needed > 280) {
        doc.addPage();
        y = 18;
      }
    };

    const writeWrapped = (text, fontSize = 10.5, style = 'normal', color = [30, 30, 30], lineHeight = 5.2) => {
      doc.setFont('helvetica', style);
      doc.setFontSize(fontSize);
      doc.setTextColor(...color);
      const lines = doc.splitTextToSize(String(text || ''), maxWidth);
      for (const line of lines) {
        ensureSpace(lineHeight + 2);
        doc.text(line, margin, y);
        y += lineHeight;
      }
    };

    // Header
    writeWrapped(quizState?.chapterTitle || 'Study Room Quiz — Wrong Questions Review', 15, 'bold', [15, 23, 42], 6.5);
    writeWrapped(
      `Student: ${currentUserName || currentUserPhone}   |   Subject: ${quizState?.subject || 'General'}   |   Wrong: ${wrongQuestions.length}   |   Accuracy: ${accuracy}`,
      9.5,
      'normal',
      [100, 116, 139],
      5
    );
    y += 2;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 7;

    wrongQuestions.forEach((item, i) => {
      const { qNumber, question, userAnswer, explanation } = item;
      ensureSpace(22);
      writeWrapped(`Q${qNumber}. ${question.text}`, 11, 'bold', [15, 23, 42], 5.4);
      y += 1;

      if (question.type === 'subjective') {
        writeWrapped(`Your Answer: ${userAnswer}`, 9.8, 'bold', [220, 38, 38], 5);
        writeWrapped(`Expected Answer Points:`, 9.8, 'bold', [16, 185, 129], 5);
        (question.answerPoints || []).forEach((pt, ptIdx) => {
          writeWrapped(`   ${ptIdx + 1}. ${pt}`, 9.4, 'normal', [51, 65, 85], 4.8);
        });
      } else if (question.type === 'numeric') {
        writeWrapped(`Your Answer: ${userAnswer}`, 10, 'bold', [220, 38, 38], 5);
        writeWrapped(`Correct Answer: ${question.correctAnswer}`, 10, 'bold', [16, 185, 129], 5);
      } else {
        const opts = question.options || [];
        opts.forEach((opt, optIdx) => {
          const letter = String.fromCharCode(65 + optIdx);
          writeWrapped(`   ${letter}) ${opt}`, 9.8, 'normal', [51, 65, 85], 4.8);
        });
        const yourLetter = typeof userAnswer === 'number' && opts[userAnswer] !== undefined
          ? `${String.fromCharCode(65 + userAnswer)}) ${opts[userAnswer]}`
          : String(userAnswer);
        const rightLetter = opts[question.correctOptionIndex] !== undefined
          ? `${String.fromCharCode(65 + question.correctOptionIndex)}) ${opts[question.correctOptionIndex]}`
          : String(question.correctOptionIndex);
        y += 1;
        writeWrapped(`Your Answer: ${yourLetter}`, 9.8, 'bold', [220, 38, 38], 5);
        writeWrapped(`Correct Answer: ${rightLetter}`, 9.8, 'bold', [16, 185, 129], 5);
      }

      if (explanation) {
        y += 1;
        writeWrapped(`Explanation: ${explanation}`, 9.2, 'italic', [71, 85, 105], 4.6);
      }

      if (i < wrongQuestions.length - 1) {
        y += 3;
        ensureSpace(6);
        doc.setDrawColor(226, 232, 240);
        doc.line(margin, y, pageWidth - margin, y);
        y += 6;
      }
    });

    const safeTitle = (quizState?.chapterTitle || 'quiz')
      .replace(/[^a-z0-9]+/gi, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
    doc.save(`${safeTitle || 'quiz'}_wrong_questions.pdf`);
  };

  // Admin records the result globally once when the quiz finishes
  useEffect(() => {
    if (isActingAdmin && quizState?.quizId) {
      recordGlobalQuizResult(quizState.quizId, quizState, scores).catch(console.error);
    }
  }, [isActingAdmin, quizState, scores]);

  return (
    <div style={styles.container}>
      <div style={styles.reportCard}>
        {/* Trophy + confetti vibes */}
        <div style={styles.reportHeader}>
          <div style={styles.trophyGlow}>
            <Trophy size={36} color="#fbbf24" strokeWidth={1.5} />
          </div>
          <h2 style={styles.reportTitle}>Quiz Complete!</h2>
        </div>
        
        {winner ? (
          <div style={styles.winnerBox}>
            <div style={styles.winnerMedal}>🏆</div>
            <h3 style={styles.winnerName}>{winner.name}</h3>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem' }}>
              {winner.score} points · {winner.correctCount || 0} correct
            </p>
          </div>
        ) : (
          <p style={{ textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>No scores recorded.</p>
        )}

        {/* YOUR STATS CARD */}
        {myData && (
          <div style={styles.myStatsCard}>
            <div style={styles.myStatsHeader}>Your Stats</div>
            <div style={styles.myStatsGrid}>
              <div style={styles.statBox}>
                <div style={styles.statValueRank}>#{myRank}</div>
                <div style={styles.statLabel}>Rank</div>
              </div>
              <div style={styles.statBox}>
                <div style={styles.statValueScore}>{myData.score}</div>
                <div style={styles.statLabel}>Score</div>
              </div>
              <div style={styles.statBox}>
                <div style={styles.statValueCorrect}>{myData.correctCount || 0}</div>
                <div style={styles.statLabel}>Correct</div>
              </div>
              <div style={styles.statBox}>
                <div style={styles.statValueAcc}>{accuracy}</div>
                <div style={styles.statLabel}>Accuracy</div>
              </div>
              <div style={styles.statBox}>
                <div style={styles.statValueTime}>{avgTime}</div>
                <div style={styles.statLabel}>Avg Time</div>
              </div>
            </div>
          </div>
        )}

        {/* Full leaderboard */}
        <LeaderboardPanel scores={scores} currentUserPhone={currentUserPhone} />

        {/* Download Wrong Questions PDF */}
        {wrongQuestions.length > 0 ? (
          <button
            type="button"
            className="auth-btn primary"
            onClick={handleDownloadWrongPdf}
            style={{
              marginTop: '0.75rem',
              width: '100%',
              padding: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              fontWeight: 700,
              borderRadius: '8px',
            }}
          >
            <Download size={16} />
            Download Wrong Questions PDF ({wrongQuestions.length})
          </button>
        ) : totalAnswered > 0 ? (
          <div style={{
            marginTop: '0.75rem',
            padding: '0.75rem',
            borderRadius: '8px',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            color: '#10b981',
            textAlign: 'center',
            fontSize: '0.88rem',
            fontWeight: 600,
          }}>
            🎯 0 wrong answers — nothing to download!
          </div>
        ) : null}

        {isActingAdmin && (
          <button className="auth-btn secondary" onClick={onEndQuiz} style={{ marginTop: '0.5rem', width: '100%', padding: '1rem', background: '#27272a', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600 }}>
            End Quiz & Return to Chat
          </button>
        )}
      </div>
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  container: {
    height: '100%', display: 'flex', flexDirection: 'column', 
    background: '#0B1220', padding: '1rem', borderRadius: '12px',
    overflowY: 'auto', overflowX: 'hidden', width: '100%', maxWidth: '100%',
    minWidth: 0, boxSizing: 'border-box'
  },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' },
  qIndex: { fontSize: '1rem', fontWeight: 600, color: 'var(--text-muted)' },
  timer: (rem) => ({
    display: 'flex', alignItems: 'center', gap: '0.4rem', 
    background: rem <= 5 ? 'rgba(239,68,68,0.1)' : 'rgba(255,255,255,0.1)',
    color: rem <= 5 ? '#EF4444' : '#fff',
    padding: '0.4rem 0.8rem', borderRadius: '20px', fontWeight: 700,
    animation: rem <= 5 ? 'pulse 1s infinite' : 'none'
  }),

  // Reading state
  readingLayout: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
  },
  readyBox: {
    textAlign: 'center',
    color: '#fff',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.5rem',
  },
  readyIcon: {
    width: 56, height: 56, borderRadius: '50%',
    background: 'rgba(245,197,66,0.1)',
    border: '1px solid rgba(245,197,66,0.25)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    marginBottom: '0.25rem',
  },
  readyTitle: {
    fontSize: '1.4rem',
    fontWeight: 800,
    margin: 0,
    fontFamily: 'Outfit, sans-serif',
  },
  readySub: {
    fontSize: '0.9rem',
    color: 'rgba(255,255,255,0.5)',
    margin: 0,
    maxWidth: 300,
  },
  metaCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
    background: '#151B2E',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 'var(--radius-lg)',
    padding: '1rem',
    marginTop: '0.75rem',
    width: '100%',
    maxWidth: 320,
    textAlign: 'left'
  },
  metaItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem'
  },
  metaText: {
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    flex: 1
  },
  metaLabel: {
    fontSize: '0.7rem',
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    marginBottom: '0.1rem'
  },
  metaValue: {
    fontSize: '0.9rem',
    fontWeight: 600,
    color: '#fff',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  },

  // Question card
  qCard: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, width: '100%', maxWidth: '100%', boxSizing: 'border-box' },
  optionsList: { display: 'flex', flexDirection: 'column', gap: '0.75rem' },
  option: {
    display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem',
    background: '#151B2E', border: '1px solid rgba(255,255,255,0.06)', 
    borderRadius: '12px', cursor: 'pointer', transition: 'all 0.2s'
  },
  optCircle: {
    width: 24, height: 24, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700, color: 'rgba(255,255,255,0.5)'
  },
  selected: { background: 'rgba(245,197,66,0.1)', borderColor: 'rgba(245,197,66,0.4)' },
  circle_selected: { borderColor: '#F5C542', color: '#F5C542' },
  locked_mine: { background: 'rgba(124,92,255,0.1)', borderColor: '#7C5CFF' },
  circle_locked_mine: { borderColor: '#7C5CFF', color: '#7C5CFF' },
  locked_other: { opacity: 0.5 },
  correct: { background: 'rgba(34,197,94,0.1)', borderColor: '#22C55E' },
  circle_correct: { borderColor: '#22C55E', color: '#22C55E', background: '#22C55E' },
  wrong: { background: 'rgba(239,68,68,0.1)', borderColor: '#EF4444' },
  circle_wrong: { borderColor: '#EF4444', color: '#EF4444', background: '#EF4444' },
  badge: { fontSize: '0.7rem', background: 'rgba(255,255,255,0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' },

  // Report card
  reportCard: {
    maxWidth: 500, margin: 'auto', width: '100%',
    background: '#151B2E',
    padding: '2rem', borderRadius: '16px',
    border: '1px solid rgba(255,255,255,0.1)',
    display: 'flex', flexDirection: 'column', gap: '1.25rem',
  },
  reportHeader: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem',
  },
  trophyGlow: {
    width: 64, height: 64, borderRadius: '50%',
    background: 'rgba(245,197,66,0.1)',
    border: '1px solid rgba(245,197,66,0.25)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  reportTitle: {
    textAlign: 'center', margin: 0, fontSize: '1.4rem', fontWeight: 800,
    fontFamily: 'Outfit, sans-serif', color: '#fff',
  },
  winnerBox: {
    textAlign: 'center',
    background: 'linear-gradient(135deg, rgba(245,197,66,0.08), rgba(245,197,66,0.02))',
    border: '1px solid rgba(245,197,66,0.2)',
    padding: '1.25rem', borderRadius: '14px',
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem',
  },
  winnerMedal: {
    fontSize: '2rem', lineHeight: 1, marginBottom: '0.25rem',
  },
  winnerName: {
    margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#F5C542',
  },
  
  // My Stats Card
  myStatsCard: {
    background: '#151B2E',
    border: '1px solid rgba(255,255,255,0.06)',
    borderRadius: '12px',
    padding: '1rem',
  },
  myStatsHeader: {
    fontSize: '0.75rem',
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.5)',
    fontWeight: 700,
    letterSpacing: '0.05em',
    marginBottom: '0.75rem',
    textAlign: 'center'
  },
  myStatsGrid: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: '1rem',
    textAlign: 'center'
  },
  statBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.2rem',
    minWidth: '60px'
  },
  statLabel: {
    fontSize: '0.65rem',
    color: 'rgba(255,255,255,0.4)',
    textTransform: 'uppercase'
  },
  statValueRank: { fontSize: '1.1rem', fontWeight: 700, color: '#F5C542' },
  statValueScore: { fontSize: '1.1rem', fontWeight: 700, color: '#7C5CFF' },
  statValueCorrect: { fontSize: '1.1rem', fontWeight: 700, color: '#22C55E' },
  statValueAcc: { fontSize: '1.1rem', fontWeight: 700, color: '#7C5CFF' },
  statValueTime: { fontSize: '1.1rem', fontWeight: 700, color: '#fff' },
};

