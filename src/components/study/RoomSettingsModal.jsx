import { useState, useRef } from 'react';
import { X, Settings, Upload, Image as ImageIcon, Check, AlertCircle } from 'lucide-react';
import { uploadImageToCloudinary } from '../../services/starBatchSyllabusService';

async function compressImageForOg(file, target) {
  if (!file || !file.type?.startsWith('image/')) return file;
  const maxWidth = target === 'thumb' ? 1200 : 512;
  const maxHeight = target === 'thumb' ? 630 : 512;
  const maxBytes = 250 * 1024; // Keep under ~250 KB for reliable WhatsApp OG previews

  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const toBlob = (mime, quality) =>
      new Promise(resolve => canvas.toBlob(resolve, mime, quality));

    // Preserve PNG for logos if small enough; otherwise use JPEG for WhatsApp compatibility
    if (target === 'logo' && file.type === 'image/png') {
      const pngBlob = await toBlob('image/png');
      if (pngBlob && pngBlob.size <= maxBytes) {
        return new File([pngBlob], 'room_logo.png', { type: 'image/png' });
      }
    }

    // Fill dark background before JPEG encoding in case source has transparency
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);

    let quality = 0.82;
    let blob = await toBlob('image/jpeg', quality);
    while (blob && blob.size > maxBytes && quality > 0.5) {
      quality -= 0.12;
      blob = await toBlob('image/jpeg', quality);
    }

    if (!blob) return file;
    const extName = target === 'thumb' ? 'room_thumb.jpg' : 'room_logo.jpg';
    return new File([blob], extName, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export default function RoomSettingsModal({ room, onSave, onClose }) {
  const [name, setName] = useState(room?.name || '');
  const [description, setDescription] = useState(room?.description || '');
  const [thumbnailUrl, setThumbnailUrl] = useState(room?.thumbnailUrl || '');
  const [logoUrl, setLogoUrl] = useState(room?.logoUrl || '');
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const thumbInputRef = useRef(null);
  const logoInputRef = useRef(null);

  const handleUpload = async (file, target) => {
    if (!file) return;
    setError('');
    if (target === 'thumb') setUploadingThumb(true);
    else setUploadingLogo(true);
    try {
      const preparedFile = await compressImageForOg(file, target);
      const url = await uploadImageToCloudinary(preparedFile);
      if (target === 'thumb') setThumbnailUrl(url);
      else setLogoUrl(url);
    } catch (err) {
      setError(err?.message || 'Image upload failed. You can also paste an image URL directly.');
    } finally {
      if (target === 'thumb') setUploadingThumb(false);
      else setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Room name cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        thumbnailUrl: thumbnailUrl.trim(),
        logoUrl: logoUrl.trim(),
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to save room settings.');
      setSaving(false);
    }
  };

  return (
    <div style={styles.overlay} onClick={onClose} role="dialog" aria-modal="true" aria-label="Study Room Settings">
      <div style={styles.modal} onClick={e => e.stopPropagation()} className="spring-up">
        <div style={styles.header}>
          <div style={styles.headerIcon}>
            <Settings size={18} color="var(--primary)" />
          </div>
          <div>
            <h2 style={styles.title}>Study Room Settings</h2>
            <p style={styles.subtitle}>Customize description, thumbnail &amp; logo for WhatsApp/link previews.</p>
          </div>
          <button style={styles.closeBtn} onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>Room Name *</label>
            <input
              type="text"
              style={styles.input}
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={80}
              required
            />
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Description (shown in link preview &amp; lobby)</label>
            <textarea
              style={styles.textarea}
              rows={2}
              placeholder="e.g., Live Maths Quadratic Equations practice & doubt solving"
              value={description}
              onChange={e => setDescription(e.target.value)}
              maxLength={240}
            />
          </div>

          {/* Thumbnail */}
          <div style={styles.field}>
            <div style={styles.labelRow}>
              <label style={styles.label}>Thumbnail Image (OG Banner)</label>
              <input
                ref={thumbInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={e => { handleUpload(e.target.files?.[0], 'thumb'); e.target.value = ''; }}
              />
              <button
                type="button"
                style={styles.uploadBtn}
                onClick={() => thumbInputRef.current?.click()}
                disabled={uploadingThumb}
              >
                <Upload size={12} /> {uploadingThumb ? 'Uploading…' : 'Upload Image'}
              </button>
            </div>
            <input
              type="url"
              style={styles.input}
              placeholder="https://... (paste thumbnail URL or upload)"
              value={thumbnailUrl}
              onChange={e => setThumbnailUrl(e.target.value)}
            />
            {thumbnailUrl && (
              <img
                src={thumbnailUrl}
                alt="Room thumbnail preview"
                style={styles.thumbPreview}
              />
            )}
          </div>

          {/* Logo */}
          <div style={styles.field}>
            <div style={styles.labelRow}>
              <label style={styles.label}>Room Logo / Icon</label>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={e => { handleUpload(e.target.files?.[0], 'logo'); e.target.value = ''; }}
              />
              <button
                type="button"
                style={styles.uploadBtn}
                onClick={() => logoInputRef.current?.click()}
                disabled={uploadingLogo}
              >
                <ImageIcon size={12} /> {uploadingLogo ? 'Uploading…' : 'Upload Logo'}
              </button>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt="Room logo preview"
                  style={styles.logoPreview}
                />
              )}
              <input
                type="url"
                style={{ ...styles.input, flex: 1 }}
                placeholder="https://... (paste logo URL or upload)"
                value={logoUrl}
                onChange={e => setLogoUrl(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <div style={styles.errorBox}>
              <AlertCircle size={15} /> <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="auth-btn primary"
            disabled={saving || uploadingThumb || uploadingLogo}
            style={{ padding: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}
          >
            <Check size={16} /> {saving ? 'Saving…' : 'Save Settings'}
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
    borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: 500,
    boxShadow: '0 24px 60px rgba(0,0,0,0.5)', overflow: 'hidden',
    display: 'flex', flexDirection: 'column', maxHeight: '90vh',
  },
  header: {
    display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
    padding: '1.15rem 1.4rem 0.95rem', borderBottom: '1px solid var(--border)',
  },
  headerIcon: {
    flexShrink: 0, width: 38, height: 38, borderRadius: 'var(--radius-sm)',
    background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.25)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  title: {
    fontFamily: 'Outfit, sans-serif', fontSize: '1.02rem', fontWeight: 700,
    color: 'var(--text-primary)', margin: 0,
  },
  subtitle: {
    fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.15rem', marginBottom: 0,
  },
  closeBtn: {
    marginLeft: 'auto', flexShrink: 0, background: 'none', border: 'none',
    cursor: 'pointer', color: 'var(--text-muted)', padding: '0.2rem',
  },
  form: {
    padding: '1.15rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '0.9rem',
    overflowY: 'auto', flex: 1,
  },
  field: { display: 'flex', flexDirection: 'column', gap: '0.35rem' },
  labelRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' },
  input: {
    background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)',
    padding: '0.52rem 0.8rem', fontSize: '0.86rem', fontFamily: 'inherit', outline: 'none',
  },
  textarea: {
    background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)',
    padding: '0.52rem 0.8rem', fontSize: '0.86rem', fontFamily: 'inherit',
    outline: 'none', resize: 'vertical',
  },
  uploadBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
    background: 'var(--surface-hover)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)',
    padding: '0.25rem 0.6rem', fontSize: '0.74rem', fontWeight: 600,
    cursor: 'pointer', fontFamily: 'inherit',
  },
  thumbPreview: {
    width: '100%', maxHeight: 130, objectFit: 'cover',
    borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)',
    marginTop: '0.25rem',
  },
  logoPreview: {
    width: 38, height: 38, borderRadius: '8px', objectFit: 'cover',
    border: '1px solid var(--border)', flexShrink: 0,
  },
  errorBox: {
    display: 'flex', alignItems: 'center', gap: '0.5rem',
    background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)',
    color: '#ef4444', padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-sm)',
    fontSize: '0.8rem', fontWeight: 500,
  },
};
