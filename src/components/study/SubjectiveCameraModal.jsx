import React, { useEffect, useRef, useState, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  ChevronLeft,
  MoreVertical,
  RefreshCw,
  Check,
  RotateCcw,
  Upload,
  Eye,
  EyeOff,
  Camera,
} from 'lucide-react';
import { formatMath } from '../../utils/formatMath';
import DiagramRenderer from '../DiagramRenderer';

const MAX_IMAGE_DIM = 1280;
const JPEG_QUALITY = 0.82;

function compressImageSource(source, width, height) {
  const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(width || 1, height || 1));
  const targetW = Math.max(1, Math.round((width || MAX_IMAGE_DIM) * scale));
  const targetH = Math.max(1, Math.round((height || MAX_IMAGE_DIM) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

export default function SubjectiveCameraModal({
  isOpen,
  onClose,
  onSubmitPhoto,
  question,
  questionNumber,
  visionStatus,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  // Default to back camera ('environment')
  const [facingMode, setFacingMode] = useState('environment');
  const [capturedDataUrl, setCapturedDataUrl] = useState(null);
  const [cameraError, setCameraError] = useState('');
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [showQuestion, setShowQuestion] = useState(true);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async (mode) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera is not supported in this browser. Use the upload button below.');
      return;
    }
    stopStream();
    setCameraError('');
    setIsStartingCamera(true);

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { exact: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        // Fallback when exact facingMode is unavailable on some devices
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode },
          audio: false,
        });
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      console.error('Camera start failed:', err);
      setCameraError('Could not access camera. Allow camera permission or upload a photo.');
    } finally {
      setIsStartingCamera(false);
    }
  }, [stopStream]);

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCapturedDataUrl(null);
      setCameraError('');
      return;
    }
    if (!capturedDataUrl) {
      startCamera(facingMode);
    }
    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, capturedDataUrl, startCamera, stopStream]);

  if (!isOpen) return null;

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const dataUrl = compressImageSource(video, video.videoWidth, video.videoHeight);
    stopStream();
    setCapturedDataUrl(dataUrl);
  };

  const handleFlipCamera = () => {
    setCapturedDataUrl(null);
    setFacingMode(prev => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const compressed = compressImageSource(img, img.width, img.height);
        stopStream();
        setCapturedDataUrl(compressed);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRetake = () => {
    setCapturedDataUrl(null);
  };

  const handleConfirmSubmit = () => {
    if (!capturedDataUrl) return;
    stopStream();
    onSubmitPhoto(capturedDataUrl);
  };

  const marksLabel = question?.marks || question?.answerPoints?.length || 1;

  return (
    <div style={styles.overlay} role="dialog" aria-modal="true" aria-label="Capture handwritten answer">
      {/* Top Bar (ChatGPT style: dark circular buttons left & right) */}
      <div style={styles.topBar}>
        <button
          type="button"
          onClick={() => setShowQuestion(v => !v)}
          style={styles.topCircleBtn}
          title={showQuestion ? 'Hide question' : 'Show question'}
          aria-label={showQuestion ? 'Hide question' : 'Show question'}
        >
          {showQuestion ? <Eye size={18} /> : <EyeOff size={18} />}
          <span style={styles.blueDot} />
        </button>

        <div style={styles.topCenterPill}>
          <span>Q{questionNumber}</span>
          <span style={styles.pillDivider}>•</span>
          <span>{marksLabel}M</span>
          {typeof visionStatus?.remaining === 'number' && (
            <>
              <span style={styles.pillDivider}>•</span>
              <span style={{ color: '#93c5fd' }}>{visionStatus.remaining} left</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={handleFlipCamera}
          style={styles.topCircleBtn}
          title="Switch camera"
          aria-label="Switch camera"
        >
          <RefreshCw size={18} />
        </button>
      </div>

      {/* Question Card in the upper black space so student can read while writing on paper */}
      {showQuestion && question && (
        <div style={styles.questionArea}>
          <div style={styles.questionCard}>
            <div style={styles.questionText}>
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                {formatMath(question.text || '')}
              </ReactMarkdown>
            </div>
            {question.diagram && (
              <div style={{ marginTop: '0.45rem' }}>
                <DiagramRenderer diagram={question.diagram} />
              </div>
            )}
            {question.image && (
              <img
                src={question.image}
                alt="Question diagram"
                referrerPolicy="no-referrer"
                style={styles.questionImage}
              />
            )}
          </div>
        </div>
      )}

      {/* Rounded Camera Viewfinder (ChatGPT bottom-sheet style) */}
      <div style={styles.viewfinderWrap}>
        {capturedDataUrl ? (
          <img src={capturedDataUrl} alt="Captured answer" style={styles.mediaFill} />
        ) : cameraError ? (
          <div style={styles.errorBox}>
            <Camera size={36} color="rgba(255,255,255,0.45)" />
            <p style={styles.errorText}>{cameraError}</p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              style={styles.uploadFallbackBtn}
            >
              <Upload size={16} />
              <span>Take / Upload Photo</span>
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{
                ...styles.mediaFill,
                transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
              }}
            />
            {isStartingCamera && (
              <div style={styles.startingBadge}>Starting back camera…</div>
            )}
          </>
        )}

        {/* Hidden file input for native camera / gallery fallback */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />

        {/* Bottom Overlay Controls */}
        <div style={styles.bottomControls}>
          {capturedDataUrl ? (
            <div style={styles.confirmRow}>
              <button
                type="button"
                onClick={handleRetake}
                style={styles.retakeBtn}
              >
                <RotateCcw size={17} />
                <span>Retake</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                style={styles.submitPhotoBtn}
              >
                <Check size={18} />
                <span>Use Photo &amp; Submit</span>
              </button>
            </div>
          ) : (
            <div style={styles.shutterRow}>
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  onClose();
                }}
                style={styles.sideCircleBtn}
                aria-label="Back"
                title="Back"
              >
                <ChevronLeft size={22} />
              </button>

              <button
                type="button"
                onClick={handleCapture}
                disabled={Boolean(cameraError) || isStartingCamera}
                style={{
                  ...styles.shutterOuter,
                  opacity: cameraError || isStartingCamera ? 0.45 : 1,
                }}
                aria-label="Capture photo"
                title="Capture photo"
              >
                <span style={styles.shutterInner} />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                style={styles.sideCircleBtn}
                aria-label="Upload from gallery"
                title="Upload from gallery"
              >
                <MoreVertical size={20} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 9999,
    background: '#000',
    display: 'flex',
    flexDirection: 'column',
    height: '100dvh',
    width: '100vw',
    overflow: 'hidden',
    userSelect: 'none',
  },
  topBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 'max(0.75rem, env(safe-area-inset-top)) 1rem 0.5rem',
    flexShrink: 0,
  },
  topCircleBtn: {
    position: 'relative',
    width: 42,
    height: 42,
    borderRadius: '50%',
    border: '1px solid rgba(255,255,255,0.12)',
    background: 'rgba(255,255,255,0.14)',
    backdropFilter: 'blur(12px)',
    color: '#fff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  blueDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: '50%',
    background: '#3b82f6',
  },
  topCenterPill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    padding: '0.35rem 0.8rem',
    borderRadius: 999,
    background: 'rgba(255,255,255,0.1)',
    border: '1px solid rgba(255,255,255,0.12)',
    color: 'rgba(255,255,255,0.9)',
    fontSize: '0.78rem',
    fontWeight: 700,
  },
  pillDivider: {
    opacity: 0.45,
  },
  questionArea: {
    padding: '0.25rem 0.9rem 0.7rem',
    maxHeight: '30dvh',
    overflowY: 'auto',
    flexShrink: 0,
  },
  questionCard: {
    background: 'rgba(255,255,255,0.07)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 16,
    padding: '0.7rem 0.9rem',
    color: '#f8fafc',
  },
  questionText: {
    fontSize: '0.9rem',
    lineHeight: 1.48,
    color: '#f8fafc',
  },
  questionImage: {
    maxHeight: 110,
    maxWidth: '100%',
    borderRadius: 8,
    marginTop: '0.4rem',
    objectFit: 'contain',
  },
  viewfinderWrap: {
    position: 'relative',
    flex: 1,
    minHeight: 0,
    borderRadius: '28px 28px 0 0',
    overflow: 'hidden',
    background: '#0b0b0e',
    borderTop: '1px solid rgba(255,255,255,0.12)',
  },
  mediaFill: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  startingBadge: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    padding: '0.5rem 0.9rem',
    borderRadius: 999,
    background: 'rgba(0,0,0,0.65)',
    color: '#fff',
    fontSize: '0.82rem',
    fontWeight: 600,
  },
  errorBox: {
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '1.5rem',
    textAlign: 'center',
    gap: '0.85rem',
  },
  errorText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: '0.88rem',
    maxWidth: 280,
    margin: 0,
  },
  uploadFallbackBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.7rem 1.15rem',
    borderRadius: 999,
    border: 'none',
    background: '#fff',
    color: '#000',
    fontWeight: 700,
    fontSize: '0.86rem',
    cursor: 'pointer',
  },
  bottomControls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: '1.25rem 1.5rem max(1.5rem, env(safe-area-inset-bottom))',
    background: 'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0) 100%)',
  },
  shutterRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    maxWidth: 320,
    margin: '0 auto',
  },
  sideCircleBtn: {
    width: 46,
    height: 46,
    borderRadius: '50%',
    border: '1px solid rgba(255,255,255,0.16)',
    background: 'rgba(20,20,24,0.68)',
    backdropFilter: 'blur(10px)',
    color: '#fff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: '50%',
    border: '3px solid rgba(255,255,255,0.45)',
    background: 'rgba(0,0,0,0.28)',
    padding: 4,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  shutterInner: {
    width: '100%',
    height: '100%',
    borderRadius: '50%',
    background: '#fff',
    display: 'block',
  },
  confirmRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.85rem',
  },
  retakeBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.8rem 1.25rem',
    borderRadius: 999,
    border: '1px solid rgba(255,255,255,0.22)',
    background: 'rgba(20,20,24,0.82)',
    backdropFilter: 'blur(10px)',
    color: '#fff',
    fontWeight: 700,
    fontSize: '0.9rem',
    cursor: 'pointer',
  },
  submitPhotoBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.82rem 1.4rem',
    borderRadius: 999,
    border: 'none',
    background: '#fff',
    color: '#09090b',
    fontWeight: 800,
    fontSize: '0.9rem',
    cursor: 'pointer',
    boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
  },
};
