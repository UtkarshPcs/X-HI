/**
 * RoomChat.jsx
 * Real-time chat panel for a study room.
 * Auto-scrolls to latest message, supports Enter-to-send.
 */

import { memo, useRef, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { Send, Pin, X, Smile, Reply } from 'lucide-react';

const QUICK_EMOJIS = ['👍', '🔥', '😂', '❤️', '👏', '🎉', '🤔', '💯', '✅', '🙏'];

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(' ');
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0][0]).toUpperCase();
}

const AVATAR_COLOURS = [
  '#8b5cf6', '#ec4899', '#10b981', '#f59e0b',
  '#3b82f6', '#ef4444', '#06b6d4', '#84cc16',
];
function avatarColour(phone) {
  let hash = 0;
  for (let i = 0; i < phone.length; i++) hash = phone.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLOURS[Math.abs(hash) % AVATAR_COLOURS.length];
}

// Single chat message bubble
const ChatMessage = memo(function ChatMessage({ msg, isOwn, isPrivileged, onPin, onReply, onJumpToMessage, isHighlighted }) {
  const [hover, setHover] = useState(false);
  
  return (
    <div 
      id={`msg-${msg.id}`}
      style={{
        ...styles.msgRow,
        justifyContent: isOwn ? 'flex-end' : 'flex-start',
        background: isHighlighted ? 'rgba(139,92,246,0.16)' : 'transparent',
        borderRadius: '10px',
        transition: 'background 0.4s ease',
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onDoubleClick={() => onReply?.(msg)}
    >
      {!isOwn && (
        <span
          style={{ ...styles.msgAvatar, background: avatarColour(msg.senderPhone) }}
          aria-hidden="true"
        >
          {getInitials(msg.senderName)}
        </span>
      )}
      <div style={{ maxWidth: '75%', position: 'relative' }}>
        {!isOwn && (
          <span style={styles.msgSender}>{msg.senderName}</span>
        )}
        <div style={{
          ...styles.msgBubble,
          background: isOwn ? 'var(--primary)' : 'var(--surface-hover)',
          borderRadius: isOwn
            ? '1rem 1rem 0.2rem 1rem'
            : '1rem 1rem 1rem 0.2rem',
          alignSelf: isOwn ? 'flex-end' : 'flex-start',
        }}>
          {msg.replyTo && (
            <button
              type="button"
              onClick={() => onJumpToMessage?.(msg.replyTo.id)}
              style={{
                ...styles.quotedBox,
                background: isOwn ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.06)',
                borderLeftColor: isOwn ? 'rgba(255,255,255,0.75)' : avatarColour(msg.replyTo.senderPhone || ''),
              }}
              title="Jump to original message"
            >
              <span style={{
                ...styles.quotedSender,
                color: isOwn ? '#fff' : avatarColour(msg.replyTo.senderPhone || ''),
              }}>
                {msg.replyTo.senderName}
              </span>
              <span style={{
                ...styles.quotedText,
                color: isOwn ? 'rgba(255,255,255,0.82)' : 'var(--text-muted)',
              }}>
                {msg.replyTo.text}
              </span>
            </button>
          )}
          <span style={styles.msgText}>{msg.text}</span>
          <span style={{ ...styles.msgTime, color: isOwn ? 'rgba(255,255,255,0.6)' : 'var(--text-muted)' }}>
            {formatTime(msg.createdAt)}
          </span>
        </div>
        {/* Action buttons (Reply + Pin) */}
        {hover && (
          <div style={{
            position: 'absolute',
            top: isOwn ? 0 : 20,
            [isOwn ? 'left' : 'right']: isPrivileged ? -56 : -30,
            display: 'flex',
            gap: 4,
          }}>
            <button
              type="button"
              onClick={() => onReply?.(msg)}
              style={styles.msgActionBtn}
              title="Reply to message"
              aria-label="Reply to message"
            >
              <Reply size={12} />
            </button>
            {isPrivileged && (
              <button 
                type="button"
                onClick={() => onPin(msg)}
                style={styles.msgActionBtn}
                title="Pin Message"
                aria-label="Pin Message"
              >
                <Pin size={12} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

/**
 * @param {{
 *   messages: object[],
 *   sending: boolean,
 *   onSend: (text: string) => void,
 *   currentUserPhone: string,
 *   disabled?: boolean,
 *   pinnedMessage?: object,
 *   onPin?: (msg: object) => void,
 *   onUnpin?: () => void,
 *   isPrivileged?: boolean
 * }} props
 */
// In-memory draft cache: persists across tab switches / unmounts, resets on page refresh
const draftCache = new Map();

const RoomChat = memo(function RoomChat({ roomId, messages, sending, onSend, currentUserPhone, disabled, pinnedMessage, onPin, onUnpin, isPrivileged, members = [], onTypingChange }) {
  const cacheKey = roomId || 'default';
  const [text, setText]         = useState(() => draftCache.get(cacheKey)?.text || '');
  const [showEmojis, setShowEmojis] = useState(false);
  const [replyingTo, setReplyingTo] = useState(() => draftCache.get(cacheKey)?.replyingTo || null);
  const [highlightedId, setHighlightedId] = useState(null);
  const [isFocused, setIsFocused] = useState(false);
  const [now, setNow]           = useState(() => Date.now());
  const bottomRef               = useRef(null);
  const chatBodyRef             = useRef(null);
  const inputRef                = useRef(null);
  const hasInitialScrolledRef   = useRef(false);
  const [autoScroll, setAutoScroll] = useState(true);

  // Persist draft message & reply state across tab switches until page refresh
  useEffect(() => {
    if (text || replyingTo) {
      draftCache.set(cacheKey, { text, replyingTo });
    } else {
      draftCache.delete(cacheKey);
    }
  }, [cacheKey, text, replyingTo]);

  // Refresh typing heartbeat every 4s while cursor is in the input box
  useEffect(() => {
    if (!isFocused || disabled || !onTypingChange) return;
    onTypingChange(true);
    const id = setInterval(() => onTypingChange(true), 4000);
    return () => {
      clearInterval(id);
      onTypingChange(false);
    };
  }, [isFocused, disabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tick every 2s while anyone is marked typing so stale indicators expire after 10s
  const hasAnyTypingFlag = members.some(m => m.phone !== currentUserPhone && m.isTyping);
  useEffect(() => {
    if (!hasAnyTypingFlag) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(id);
  }, [hasAnyTypingFlag]);

  const typingMembers = members.filter(
    m => m.phone !== currentUserPhone && m.isTyping && (now - (m.typingAt || 0)) < 10_000
  );

  // Jump straight to latest message on mount/initial load (no visible scroll animation),
  // and smoothly scroll only when subsequent messages arrive while near the bottom.
  useLayoutEffect(() => {
    if (!chatBodyRef.current) return;
    if (!hasInitialScrolledRef.current) {
      chatBodyRef.current.scrollTop = chatBodyRef.current.scrollHeight;
      if (messages.length > 0) {
        hasInitialScrolledRef.current = true;
      }
      return;
    }
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, autoScroll]);

  function handleScroll() {
    if (!chatBodyRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatBodyRef.current;
    // Re-enable auto-scroll if within 60px of bottom
    setAutoScroll(scrollHeight - scrollTop - clientHeight < 60);
  }

  const submit = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed || sending || disabled) return;
    onSend(trimmed, replyingTo);
    draftCache.delete(cacheKey);
    setText('');
    setReplyingTo(null);
    setShowEmojis(false);
    // Force-scroll after sending own message
    setAutoScroll(true);
    setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    }, 50);
  }, [cacheKey, text, sending, disabled, onSend, replyingTo]);

  const handleSelectReply = useCallback((msg) => {
    setReplyingTo(msg);
    setTimeout(() => inputRef.current?.focus(), 20);
  }, []);

  const handleJumpToMessage = useCallback((msgId) => {
    if (!msgId) return;
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedId(msgId);
      setTimeout(() => setHighlightedId(prev => (prev === msgId ? null : prev)), 1400);
    }
  }, []);

  const appendEmoji = useCallback((emoji) => {
    if (disabled) return;
    setText(prev => (prev + emoji).slice(0, 500));
    inputRef.current?.focus();
  }, [disabled]);

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    } else if (e.key === 'Escape' && replyingTo) {
      setReplyingTo(null);
    }
  }

  return (
    <div style={styles.root}>
      {/* Pinned Message Banner */}
      {pinnedMessage && (
        <div style={{
          background: 'rgba(245, 197, 66, 0.1)',
          borderBottom: '1px solid rgba(245, 197, 66, 0.2)',
          padding: '0.75rem',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.75rem'
        }}>
          <Pin size={16} color="#fbbf24" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#fbbf24', marginBottom: '2px' }}>
              Pinned by {pinnedMessage.senderName}
            </div>
            <div style={{ fontSize: '0.85rem', color: '#fff', wordBreak: 'break-word', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {pinnedMessage.text}
            </div>
          </div>
          {isPrivileged && (
            <button onClick={onUnpin} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.2rem' }}>
              <X size={16} />
            </button>
          )}
        </div>
      )}

      {/* Message list */}
      <div
        style={styles.body}
        ref={chatBodyRef}
        onScroll={handleScroll}
        aria-live="polite"
        aria-label="Chat messages"
      >
        {messages.length === 0 ? (
          <div style={styles.emptyState}>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center' }}>
              No messages yet.<br />Say hi! 👋
            </p>
          </div>
        ) : (
          messages.map(msg => (
            <ChatMessage
              key={msg.id}
              msg={msg}
              isOwn={msg.senderPhone === currentUserPhone}
              isPrivileged={isPrivileged}
              onPin={onPin}
              onReply={handleSelectReply}
              onJumpToMessage={handleJumpToMessage}
              isHighlighted={highlightedId === msg.id}
            />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Scroll-to-bottom nudge */}
      {!autoScroll && (
        <button
          style={styles.scrollBtn}
          onClick={() => {
            setAutoScroll(true);
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
          }}
          aria-label="Scroll to latest message"
        >
          ↓ New messages
        </button>
      )}

      {/* WhatsApp-style typing indicator */}
      {typingMembers.length > 0 && (
        <div style={styles.typingBar} aria-live="polite">
          <div style={styles.typingAvatars}>
            {typingMembers.slice(0, 4).map((m, idx) => (
              <span
                key={m.phone}
                title={m.name}
                style={{
                  ...styles.typingAvatar,
                  background: avatarColour(m.phone || ''),
                  marginLeft: idx === 0 ? 0 : -6,
                  zIndex: 10 - idx,
                }}
              >
                {getInitials(m.name)}
              </span>
            ))}
          </div>
          <div style={styles.typingBubble}>
            <span style={styles.typingDots}>
              <span style={{ ...styles.typingDot, animationDelay: '0s' }} />
              <span style={{ ...styles.typingDot, animationDelay: '0.18s' }} />
              <span style={{ ...styles.typingDot, animationDelay: '0.36s' }} />
            </span>
            <span style={styles.typingText}>
              {(() => {
                const firstNames = typingMembers.map(m => (m.name || 'Someone').trim().split(' ')[0]);
                if (firstNames.length === 1) return `${firstNames[0]} is typing`;
                if (firstNames.length === 2) return `${firstNames[0]} & ${firstNames[1]} are typing`;
                return `${firstNames[0]}, ${firstNames[1]} +${firstNames.length - 2} are typing`;
              })()}
            </span>
          </div>
        </div>
      )}

      {/* WhatsApp-style reply preview bar */}
      {replyingTo && (
        <div style={styles.replyPreviewBar}>
          <div style={{
            ...styles.replyPreviewInner,
            borderLeftColor: avatarColour(replyingTo.senderPhone || ''),
          }}>
            <span style={{
              ...styles.replyPreviewSender,
              color: avatarColour(replyingTo.senderPhone || ''),
            }}>
              Replying to {replyingTo.senderName}
            </span>
            <span style={styles.replyPreviewText}>{replyingTo.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            style={styles.replyCloseBtn}
            aria-label="Cancel reply"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Quick emoji picker */}
      {showEmojis && !disabled && (
        <div style={styles.emojiBar} role="toolbar" aria-label="Quick emojis">
          {QUICK_EMOJIS.map(emoji => (
            <button
              key={emoji}
              type="button"
              style={styles.emojiBtn}
              onClick={() => appendEmoji(emoji)}
              title={`Add ${emoji}`}
              aria-label={`Add ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Input bar */}
      <div style={styles.inputRow}>
        <button
          type="button"
          style={{
            ...styles.emojiToggleBtn,
            color: showEmojis ? 'var(--primary)' : 'var(--text-muted)',
            borderColor: showEmojis ? 'var(--primary)' : 'var(--border)',
          }}
          onClick={() => setShowEmojis(v => !v)}
          disabled={disabled}
          title="Emojis"
          aria-label="Toggle emojis"
        >
          <Smile size={17} />
        </button>
        <textarea
          ref={inputRef}
          style={styles.input}
          value={text}
          onChange={e => setText(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onKeyDown={handleKeyDown}
          placeholder={disabled ? 'Chat disabled' : 'Type a message…'}
          disabled={disabled}
          rows={1}
          maxLength={500}
          aria-label="Chat message input"
        />
        <button
          style={{
            ...styles.sendBtn,
            opacity: (!text.trim() || sending || disabled) ? 0.4 : 1,
          }}
          onClick={submit}
          disabled={!text.trim() || sending || disabled}
          aria-label="Send message"
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
});

const styles = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    position: 'relative',
    minHeight: 0,
  },
  body: {
    flex: 1,
    overflowY: 'auto',
    padding: '0.75rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.6rem',
    minHeight: 0,
    scrollbarWidth: 'thin',
    scrollbarColor: 'var(--border) transparent',
  },
  emptyState: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: '2rem',
  },
  msgRow: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: '0.4rem',
  },
  msgAvatar: {
    flexShrink: 0,
    width: 24,
    height: 24,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '0.6rem',
    fontWeight: 700,
    color: '#fff',
  },
  msgSender: {
    display: 'block',
    fontSize: '0.7rem',
    fontWeight: 600,
    color: 'var(--text-secondary)',
    marginBottom: '0.15rem',
    paddingLeft: '0.1rem',
  },
  msgBubble: {
    padding: '0.45rem 0.65rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.15rem',
  },
  msgText: {
    fontSize: '0.875rem',
    color: 'var(--text-primary)',
    lineHeight: 1.5,
    wordBreak: 'break-word',
    whiteSpace: 'pre-wrap',
  },
  msgTime: {
    fontSize: '0.65rem',
    alignSelf: 'flex-end',
  },
  scrollBtn: {
    position: 'absolute',
    bottom: 64,
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'var(--primary)',
    color: '#fff',
    border: 'none',
    borderRadius: 999,
    padding: '0.3rem 0.8rem',
    fontSize: '0.75rem',
    fontWeight: 600,
    cursor: 'pointer',
    zIndex: 10,
    boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
  },
  msgActionBtn: {
    background: 'var(--surface-light, rgba(255,255,255,0.1))',
    border: 'none',
    borderRadius: '50%',
    width: 24,
    height: 24,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    color: 'var(--text-muted)',
  },
  quotedBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: '0.1rem',
    border: 'none',
    borderLeft: '3px solid var(--primary)',
    borderRadius: '6px',
    padding: '0.3rem 0.5rem',
    marginBottom: '0.25rem',
    cursor: 'pointer',
    textAlign: 'left',
    width: '100%',
    fontFamily: 'inherit',
  },
  quotedSender: {
    fontSize: '0.7rem',
    fontWeight: 700,
  },
  quotedText: {
    fontSize: '0.76rem',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
    wordBreak: 'break-word',
  },
  replyPreviewBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
    padding: '0.45rem 0.65rem',
    borderTop: '1px solid var(--border)',
    background: 'var(--surface-hover)',
  },
  replyPreviewInner: {
    flex: 1,
    minWidth: 0,
    borderLeft: '3px solid var(--primary)',
    paddingLeft: '0.55rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.1rem',
  },
  replyPreviewSender: {
    fontSize: '0.72rem',
    fontWeight: 700,
  },
  replyPreviewText: {
    fontSize: '0.78rem',
    color: 'var(--text-muted)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  replyCloseBtn: {
    background: 'none',
    border: 'none',
    color: 'var(--text-muted)',
    cursor: 'pointer',
    padding: '0.2rem',
    display: 'flex',
    alignItems: 'center',
  },
  typingBar: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.35rem 0.75rem',
    borderTop: '1px solid var(--border)',
    background: 'rgba(255,255,255,0.02)',
  },
  typingAvatars: {
    display: 'flex',
    alignItems: 'center',
    flexShrink: 0,
  },
  typingAvatar: {
    width: 22,
    height: 22,
    borderRadius: '50%',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '0.62rem',
    fontWeight: 700,
    color: '#fff',
    border: '2px solid var(--surface)',
    boxSizing: 'border-box',
  },
  typingBubble: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    background: 'var(--surface-hover)',
    border: '1px solid var(--border)',
    borderRadius: 999,
    padding: '0.22rem 0.6rem',
  },
  typingDots: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 2.5,
  },
  typingDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: '50%',
    background: 'var(--primary)',
    display: 'inline-block',
    animation: 'studyTypingBounce 1.1s infinite ease-in-out',
  },
  typingText: {
    fontSize: '0.72rem',
    color: 'var(--text-muted)',
    fontWeight: 500,
  },
  emojiBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.25rem',
    padding: '0.4rem 0.6rem',
    borderTop: '1px solid var(--border)',
    background: 'var(--surface-hover)',
    flexWrap: 'wrap',
  },
  emojiBtn: {
    background: 'transparent',
    border: 'none',
    borderRadius: 'var(--radius-sm)',
    fontSize: '1.15rem',
    lineHeight: 1,
    padding: '0.3rem 0.4rem',
    cursor: 'pointer',
    transition: 'transform 0.1s, background 0.15s',
  },
  emojiToggleBtn: {
    flexShrink: 0,
    background: 'var(--surface-hover)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)',
    width: 36,
    height: 36,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'color 0.15s, border-color 0.15s',
  },
  inputRow: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: '0.5rem',
    padding: '0.6rem',
    borderTop: '1px solid var(--border)',
    background: 'var(--surface)',
  },
  input: {
    flex: 1,
    background: 'var(--surface-hover)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)',
    color: 'var(--text-primary)',
    padding: '0.5rem 0.75rem',
    fontSize: '0.875rem',
    resize: 'none',
    fontFamily: 'inherit',
    lineHeight: 1.5,
    outline: 'none',
    transition: 'border-color 0.2s',
    maxHeight: 100,
    overflowY: 'auto',
  },
  sendBtn: {
    flexShrink: 0,
    background: 'var(--primary)',
    border: 'none',
    borderRadius: 'var(--radius-sm)',
    color: '#fff',
    width: 36,
    height: 36,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'opacity 0.15s, transform 0.1s',
  },
};

export default RoomChat;
