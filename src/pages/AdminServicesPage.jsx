import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ROLES, TEST_PHONE } from '../auth/roles';
import { getUserRole } from '../auth/roles';
import { resetWhatsNew, resetTestAccount, setTestAccountRole, getUserByPhone, getUserByRollNo, adminSetUserEmail, adminSetTempPassword, createCustomAccount, listCustomAccounts, updateCustomAccountPassword, deleteCustomAccount, getAllAccessCodes, saveAccessCodes, resetAccessCodeVerificationForRoll, saveMonitorRolls } from '../auth/authService';
import { getAllUsers, getActivitySummary, purgeTestData, deleteUserDoc } from '../services/adminService';
import { calcAttendance } from '../data/attendanceUtils';
import { getClosedDays } from '../services/calendarOverrideService';
import { doc, getDoc } from 'firebase/firestore';
import { db, sendEmailLink } from '../firebase';
import { Users, Activity, Settings, Search, ShieldAlert, ShieldCheck, User, Users as UsersIcon, Clock, BarChart2, GitMerge, AlertTriangle, Check, FileText, FileJson, CheckCircle, XCircle, Trash2, GraduationCap, Plus, KeyRound, BookOpen, Mail, MailCheck, FlaskConical, Download, ClipboardList, Beaker, X, Save, ToggleLeft, ToggleRight, ChevronDown, ChevronUp, Megaphone, Send, Star, Sparkles, AlertCircle, Flag, Target, UserPlus, Copy, Eye, EyeOff, RefreshCw, FilePlus, UploadCloud, Bot, Globe } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { fetchDuplicates, mergeProfiles } from '../services/mergeService';
import { getComplaints, updateComplaintStatus, applyOverride, deleteComplaint } from '../services/marksService';
import { getTeachers, addTeacher, updateTeacherPassword, deleteTeacher, setTeacherMarksAccess, setTeacherSyllabusSubjects } from '../services/teacherService';
import { getTestData, saveTestData } from '../services/testDataService';
import { syllabusData } from '../data/syllabusData';
import { getTables, setTeacherRecordTables } from '../services/recordsService';
import { getInAppNotices, addInAppNotice, deleteInAppNotice } from '../services/inAppNoticeService';
import UXCampaignAdmin from '../ux/admin/UXCampaignAdmin';
import { getStarBatchConfig, setStarBatchCode, addInternalStudent, removeInternalStudent } from '../services/starBatchService';
import { getTrackingConfig, saveTrackingConfig } from '../services/starBatchTrackingService';
import { uploadImageToCloudinary } from '../services/starBatchSyllabusService';
import { uploadTestJSON, getAllTestAttempts, getRecentTests, getAllTests, updateTestQuestions, getPendingReportedQuestions, resolveReportedQuestion } from '../services/starBatchTestService';
import { uploadSubjectiveTestJSON, getAllSubjectiveTests, getAllSubjectiveTestAttempts } from '../services/starBatchSubjectiveTestService';
import { uploadTermPracticeTest } from '../services/termPracticeService';
import { uploadPeriodicTest, getPeriodicTestsMeta, deletePeriodicTest, repairPeriodicTestSequence, getAllRecentPeriodicAttempts, getPeriodicConfig, setPeriodicConfig, backfillLegacyConcepts } from '../services/periodicPredictedService';

// Flat list of all subjects across all sections for the syllabus toggle UI
const ALL_SUBJECTS = syllabusData.flatMap(sec =>
  sec.subjects.map(sub => ({ subjectId: sub.subjectId, label: `${sub.subjectName} (${sec.sectionName})` }))
);
import { getPendingNotes, approveNote, rejectNote, deleteNote, getPublishedNotes } from '../services/notesService';
import { earnSparks, spendSparks, SPARK_UPLOAD_REWARD } from '../services/sparksService';
import { getAllClasswork } from '../services/classworkService';
import { getHomework } from '../services/homeworkService';
import { createPage, updatePage, getPage, getAllPages, deletePage } from '../services/dynamicPageService';
import { createCustomTest, updateCustomTest, getCustomTests, getCustomTestAttempts } from '../services/customTestService';
import { getAllowedChapters, addAllowedChapter, removeAllowedChapter } from '../services/aiChatService';
import { getUploadHistory, deleteUpload } from '../services/starBatchUploadService';

const TABS = [
  { id: 'universal',  label: 'Universal Test',   Icon: Globe },
  { id: 'users',      label: 'User Directory',  Icon: Users },
  { id: 'accountRecovery',   label: 'Account Recovery',   Icon: KeyRound, ownerPhoneOnly: '8102783645' },
  { id: 'activity',   label: 'Activity',         Icon: Activity },
  { id: 'marks',      label: 'Marks Complaints', Icon: FileText },
  { id: 'notes',      label: 'Notes Review',     Icon: BookOpen },
  { id: 'teachers',   label: 'Teachers',         Icon: GraduationCap },
  { id: 'merge',      label: 'Merge Profiles',   Icon: GitMerge },
  { id: 'onboarding', label: 'Onboarding',       Icon: Settings },
  { id: 'test',       label: 'Test Account',     Icon: FlaskConical },
  { id: 'data',       label: 'Data Export',      Icon: Download },
  { id: 'records',    label: 'Records',           Icon: ClipboardList },
  { id: 'testdata',   label: 'Test Data',         Icon: Beaker },
  { id: 'push',       label: 'Pop-up Notifications', Icon: Megaphone },
  { id: 'starbatch',  label: 'Star Batch',       Icon: Star },
  { id: 'mathfixer',  label: 'Math Fixer',       Icon: Sparkles },
  { id: 'reportedQs', label: 'Reported Questions', Icon: Flag },
  { id: 'uploadHistory', label: 'Upload History', Icon: UploadCloud },
  { id: 'periodicPredicted', label: 'Predicted Analysis', Icon: Target },
  { id: 'customAccounts',    label: 'Custom Accounts',    Icon: UserPlus },
  { id: 'accessCodes',       label: 'Access Codes',       Icon: ShieldCheck },
  { id: 'monitorRoles',      label: 'Monitor Roles',      Icon: UsersIcon },
  { id: 'pages',             label: 'Page Creation',      Icon: FilePlus },
  { id: 'customTests',       label: 'Custom Tests',       Icon: Target },
  { id: 'aichat',            label: 'AI Chat Config',     Icon: Bot },
  { id: 'jsonQuizStudio',    label: 'JSON Quiz Studio',   Icon: FileJson },
];

const ROLE_STYLE = {
  ADMIN:    { color: '#ef4444', bg: 'rgba(239,68,68,0.1)',    Icon: ShieldAlert },
  MONITOR:  { color: '#3b82f6', bg: 'rgba(59,130,246,0.1)',   Icon: ShieldCheck },
  STUDENT:  { color: '#10b981', bg: 'rgba(16,185,129,0.1)',   Icon: User },
  OUTSIDER: { color: '#a8a29e', bg: 'rgba(168,162,158,0.1)',  Icon: UsersIcon },
};

function relativeTime(ms) {
  if (!ms) return '—';
  const diff = Date.now() - ms;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });
}

// ── Push Notices Tab ──────────────────────────────────────────
function PushNoticesTab() {
  const [notices, setNotices] = useState(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [buttonText, setButtonText] = useState('');
  const [isMandatory, setIsMandatory] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadNotices();
  }, []);

  function loadNotices() {
    getInAppNotices().then(setNotices).catch(() => setNotices([]));
  }

  async function handleAdd(e) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setBusy(true);
    try {
      await addInAppNotice({ title: title.trim(), body: body.trim(), buttonText: buttonText.trim(), isMandatory });
      setTitle('');
      setBody('');
      setButtonText('');
      setIsMandatory(false);
      loadNotices();
    } catch (err) {
      alert('Failed to add notice: ' + err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm("Delete this push notice? It will no longer show for users who haven't seen it.")) return;
    try {
      await deleteInAppNotice(id);
      loadNotices();
    } catch (err) {
      alert('Failed to delete: ' + err.message);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="as-card">
        <h4 className="as-section-title"><Send size={15} /> Create Pop-up Notification</h4>
        <p className="as-muted" style={{ marginBottom: '1.25rem' }}>
          This will pop up on the user's screen 5 seconds after they log in. If they have multiple unseen notices, they will appear one by one.
        </p>
        <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <input
            type="text"
            className="as-input"
            placeholder="Notice Title"
            value={title}
            onChange={e => setTitle(e.target.value)}
            required
            maxLength={60}
          />
          <textarea
            className="as-input"
            placeholder="Notice Body"
            value={body}
            onChange={e => setBody(e.target.value)}
            required
            rows={3}
            style={{ resize: 'vertical' }}
          />
          <input
            type="text"
            className="as-input"
            placeholder="Custom Button Text (Optional)"
            value={buttonText}
            onChange={e => setButtonText(e.target.value)}
            maxLength={30}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
            <input 
              type="checkbox" 
              checked={isMandatory} 
              onChange={e => setIsMandatory(e.target.checked)} 
              style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
            />
            Mandatory (Users must click "I Understand" to dismiss)
          </label>
          <button type="submit" className="auth-btn primary" disabled={busy} style={{ alignSelf: 'flex-start', padding: '0.6rem 1.2rem', marginTop: '0.5rem' }}>
            {busy ? 'Adding...' : 'Add Pop-up Notification'}
          </button>
        </form>
      </div>

      <div className="as-card">
        <h4 className="as-section-title"><Megaphone size={15} /> Active Pop-up Notifications</h4>
        {notices === null ? (
          <p className="as-muted">Loading...</p>
        ) : notices.length === 0 ? (
          <p className="as-muted">No active notifications.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {notices.map(n => (
              <div key={n.id} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', padding: '1rem', background: 'var(--bg-card)', position: 'relative' }}>
                <button 
                  onClick={() => handleDelete(n.id)}
                  style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', width: 28, height: 28, borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  title="Delete Notice"
                >
                  <Trash2 size={14} />
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <h5 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)', paddingRight: '2rem' }}>{n.title}</h5>
                  {n.isMandatory && <span style={{ fontSize: '0.7rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', padding: '0.1rem 0.4rem', borderRadius: 4, fontWeight: 600, textTransform: 'uppercase' }}>Mandatory</span>}
                </div>
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.9rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{n.body}</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Created: {new Date(n.createdAt).toLocaleString()}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Button: <strong>{n.buttonText || (n.isMandatory ? 'I Understand' : 'Acknowledge')}</strong>
                  </div>
                </div>
                {n.acknowledgedBy && n.acknowledgedBy.length > 0 && (
                  <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed var(--border)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    <strong>Acknowledged by ({n.acknowledgedBy.length}):</strong>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.4rem' }}>
                      {n.acknowledgedBy.map((user, idx) => (
                        <span key={idx} style={{ background: 'var(--surface-hover)', padding: '0.1rem 0.4rem', borderRadius: 4 }}>
                          {user}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Users Tab ─────────────────────────────────────────────────
function UsersTab() {
  const [users, setUsers] = useState(null);
  const [closedDays, setClosedDays] = useState([]);
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    Promise.all([getAllUsers(), getClosedDays()])
      .then(([u, c]) => {
        // Attach a computed role (never persisted in Firestore — derived from
        // rollNo, same as AuthContext does on login) so display + filtering
        // works correctly here too.
        const withRoles = u.map(x => ({ ...x, role: getUserRole(x.rollNo) }));
        setUsers(withRoles);
        setClosedDays(c);
      })
      .catch(() => setUsers([]));
  }, []);

  const filtered = (users || [])
    .filter(u => u.name?.toLowerCase().includes(query.toLowerCase()) || String(u.rollNo).includes(query))
    .sort((a, b) => (a.rollNo || 999) - (b.rollNo || 999));

  async function handleDelete(u) {
    if (!window.confirm(`Are you sure you want to permanently delete ${u.name} (Roll ${u.rollNo})?`)) return;
    setBusyId(u.id);
    try {
      await deleteUserDoc(u.id);
      setUsers(prev => prev.filter(x => x.id !== u.id));
    } catch (e) {
      alert("Failed to delete user: " + e.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="as-search-row">
        <Search size={16} />
        <input
          className="as-search"
          placeholder="Search by name or roll no…"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
      </div>
      {users === null ? (
        <p className="as-muted">Loading…</p>
      ) : (
        <>
          <p className="as-muted" style={{ marginBottom: '0.75rem' }}>{filtered.length} of {users.length} users</p>
          <div className="as-table-wrap">
            <table className="as-table">
              <thead>
                <tr>
                  <th>Roll</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Role</th>
                  <th>Email</th>
                  <th>Attendance</th>
                  <th>Joined</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(u => {
                  const rs = ROLE_STYLE[u.role] || ROLE_STYLE.OUTSIDER;
                  const RIcon = rs.Icon;
                  const masked = u.phone?.replace(/(\d{2})\d{6}(\d{2})/, '$1XXXXXX$2') || '—';
                  return (
                    <tr key={u.id}>
                      <td>{u.rollNo || '—'}</td>
                      <td style={{ fontWeight: 500 }}>{u.name}</td>
                      <td className="as-mono">{masked}</td>
                      <td>
                        <span className="as-role-badge" style={{ color: rs.color, background: rs.bg }}>
                          <RIcon size={11} /> {u.role}
                        </span>
                      </td>
                      <td>
                        {u.email ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: u.emailVerified ? '#6ee7b7' : '#fbbf24', fontSize: '0.82rem' }}>
                            {u.emailVerified ? <MailCheck size={12} /> : <Mail size={12} />}
                            {u.email}
                          </span>
                        ) : <span className="as-muted-cell">—</span>}
                      </td>
                      <td>
                        {(() => {
                          const att = calcAttendance(u.attendance_absentDays || [], undefined, closedDays);
                          const c = att.percentage >= 75 ? '#6ee7b7' : att.percentage >= 60 ? '#fbbf24' : '#f87171';
                          return <span style={{ color: c, fontWeight: 600 }}>{att.percentage}% <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.78rem' }}>({att.presentDays}/{att.totalDays})</span></span>;
                        })()}
                      </td>
                      <td className="as-muted-cell">{u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }) : '—'}</td>
                      <td>
                        <button 
                          onClick={() => handleDelete(u)} 
                          disabled={busyId === u.id}
                          style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0.25rem' }}
                          title="Delete User"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ── Activity Tab ──────────────────────────────────────────────
function ActivityTab() {
  const [summary, setSummary] = useState(null);
  const [users, setUsers] = useState([]);
  const [sort, setSort] = useState('lastSeen'); // lastSeen | totalVisits

  useEffect(() => {
    Promise.all([getActivitySummary(), getAllUsers()]).then(([act, usr]) => {
      setSummary(act);
      setUsers(usr);
    }).catch(() => setSummary([]));
  }, []);

  if (summary === null) return <p className="as-muted">Loading…</p>;

  // Merge activity with user names
  const userMap = Object.fromEntries(users.map(u => [u.phone, u]));

  const rows = summary.map(a => {
    const totalVisits = Object.values(a.events || {}).reduce((s, v) => s + v, 0);
    const topPage = Object.entries(a.events || {}).sort((x, y) => y[1] - x[1])[0];
    return { ...a, totalVisits, topPage: topPage?.[0] || '—', user: userMap[a.phone] };
  });

  const sorted = [...rows].sort((a, b) =>
    sort === 'lastSeen' ? (b.lastSeen || 0) - (a.lastSeen || 0) : b.totalVisits - a.totalVisits
  );

  // Aggregate page usage across all users
  const pageAgg = {};
  summary.forEach(a => {
    Object.entries(a.events || {}).forEach(([page, cnt]) => {
      pageAgg[page] = (pageAgg[page] || 0) + cnt;
    });
  });
  const topPages = Object.entries(pageAgg).sort((a, b) => b[1] - a[1]);
  const maxCount = topPages[0]?.[1] || 1;

  return (
    <div>
      {/* Page popularity */}
      <h4 className="as-section-title"><BarChart2 size={15} /> Page Popularity</h4>
      <div className="as-bar-list">
        {topPages.map(([page, cnt]) => (
          <div key={page} className="as-bar-row">
            <span className="as-bar-label">{page}</span>
            <div className="as-bar-track">
              <div className="as-bar-fill" style={{ width: `${(cnt / maxCount) * 100}%` }} />
            </div>
            <span className="as-bar-count">{cnt}</span>
          </div>
        ))}
      </div>

      {/* Per-user table */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', margin: '1.5rem 0 0.75rem' }}>
        <h4 className="as-section-title" style={{ margin: 0 }}><Users size={15} /> Per-User Activity</h4>
        <select className="as-select" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="lastSeen">Sort: Last Active</option>
          <option value="totalVisits">Sort: Most Active</option>
        </select>
      </div>
      <div className="as-table-wrap">
        <table className="as-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Last Active</th>
              <th>Total Visits</th>
              <th>Top Page</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(row => (
              <tr key={row.phone}>
                <td style={{ fontWeight: 500 }}>{row.user?.name || row.phone}</td>
                <td className="as-muted-cell"><Clock size={12} style={{ marginRight: 4 }} />{relativeTime(row.lastSeen)}</td>
                <td style={{ textAlign: 'center' }}>{row.totalVisits}</td>
                <td className="as-muted-cell">{row.topPage}</td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr><td colSpan={4} className="as-muted" style={{ textAlign: 'center', padding: '1.5rem' }}>No activity data yet. Users will appear here once they browse.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Onboarding Tab ────────────────────────────────────────────
function OnboardingTab() {
  return <UXCampaignAdmin />;
}


// ── Marks Complaints Tab ──────────────────────────────────────
function MarksTab() {
  const [complaints, setComplaints] = useState(null);
  const [busy, setBusy] = useState(null); // id being processed

  useEffect(() => {
    getComplaints().then(setComplaints).catch(() => setComplaints([]));
  }, []);

  async function handleApprove(c) {
    setBusy(c.id);
    try {
      await applyOverride(c.rollNo, c.test, c.claimedMarks);
      await updateComplaintStatus(c.id, 'approved');
      setComplaints(prev => prev.map(x => x.id === c.id ? { ...x, status: 'approved' } : x));
    } catch (e) { alert(e.message); }
    finally { setBusy(null); }
  }

  async function handleReject(c) {
    setBusy(c.id);
    try {
      await updateComplaintStatus(c.id, 'rejected');
      setComplaints(prev => prev.map(x => x.id === c.id ? { ...x, status: 'rejected' } : x));
    } catch (e) { alert(e.message); }
    finally { setBusy(null); }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this complaint?')) return;
    setBusy(id);
    try {
      await deleteComplaint(id);
      setComplaints(prev => prev.filter(x => x.id !== id));
    } catch (e) { alert(e.message); }
    finally { setBusy(null); }
  }

  const pending = (complaints || []).filter(c => c.status === 'pending');
  const resolved = (complaints || []).filter(c => c.status !== 'pending');

  const STATUS_COLOR = { pending: '#f59e0b', approved: '#10b981', rejected: '#ef4444' };

  function ComplaintRow({ c }) {
    const isPending = c.status === 'pending';
    return (
      <div className="marks-complaint-row">
        <div className="marks-complaint-info">
          <strong>{c.name}</strong> <span className="as-muted">Roll {c.rollNo}</span>
          <span style={{ color: STATUS_COLOR[c.status], fontSize: '0.78rem', fontWeight: 600, textTransform: 'capitalize', marginLeft: '0.5rem' }}>
            {c.status}
          </span>
          <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            {c.test === 'test1' ? 'Test 1' : 'Test 2'} · Current: <strong>{c.currentMarks ?? 'Absent'}</strong> → Claimed: <strong>{c.claimedMarks}</strong>
            {c.reason && <span> · "{c.reason}"</span>}
          </div>
        </div>
        <div className="marks-complaint-actions">
          {isPending && (
            <>
              <button className="marks-btn approve" onClick={() => handleApprove(c)} disabled={!!busy}>
                <CheckCircle size={14} /> Approve
              </button>
              <button className="marks-btn reject" onClick={() => handleReject(c)} disabled={!!busy}>
                <XCircle size={14} /> Reject
              </button>
            </>
          )}
          <button className="marks-btn delete" onClick={() => handleDelete(c.id)} disabled={!!busy}>
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    );
  }

  if (complaints === null) return <p className="as-muted">Loading…</p>;

  return (
    <div>
      <h4 className="as-section-title" style={{ marginBottom: '0.75rem' }}>
        <Clock size={14} /> Pending ({pending.length})
      </h4>
      {pending.length === 0
        ? <p className="as-muted">No pending complaints.</p>
        : pending.map(c => <ComplaintRow key={c.id} c={c} />)
      }
      {resolved.length > 0 && (
        <>
          <h4 className="as-section-title" style={{ margin: '1.5rem 0 0.75rem' }}>
            <Check size={14} /> Resolved ({resolved.length})
          </h4>
          {resolved.map(c => <ComplaintRow key={c.id} c={c} />)}
        </>
      )}
    </div>
  );
}

// ── Merge Tab ─────────────────────────────────────────────────
function MergeTab() {
  const [rollNo, setRollNo] = useState('');
  const [dupes, setDupes] = useState(null);
  const [loading, setLoading] = useState(false);
  const [primaryPhone, setPrimaryPhone] = useState('');
  const [status, setStatus] = useState(null); // null | 'confirm' | 'merging' | 'done' | 'error'
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSearch() {
    if (!rollNo) return;
    setLoading(true); setDupes(null); setStatus(null); setPrimaryPhone('');
    try {
      const found = await fetchDuplicates(rollNo);
      setDupes(found);
      if (found.length >= 2) setPrimaryPhone(found[0].phone);
    } catch(e) { setErrorMsg(e.message); setStatus('error'); }
    finally { setLoading(false); }
  }

  async function handleMerge() {
    setStatus('merging');
    try {
      const secondary = dupes.find(u => u.phone !== primaryPhone);
      await mergeProfiles(primaryPhone, secondary.phone);
      setStatus('done');
    } catch(e) { setErrorMsg(e.message); setStatus('error'); }
  }

  const secondary = dupes?.find(u => u.phone !== primaryPhone);

  function mask(phone) { return phone?.replace(/(\d{2})\d{6}(\d{2})/, '$1XXXXXX$2') || '—'; }

  return (
    <div>
      <p className="as-muted" style={{ marginBottom: '1rem' }}>
        Search by roll number to find duplicate accounts, then merge them into one profile.
        Array data (homework, attendance, syllabus) is always unioned — nothing is lost.
        The user will be prompted to set a new password on next login.
      </p>

      <div className="as-search-row" style={{ maxWidth: 320 }}>
        <Search size={16} />
        <input className="as-search" placeholder="Roll number…" value={rollNo}
          onChange={e => setRollNo(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSearch()} />
        <button className="auth-btn secondary" style={{ padding: '0.25rem 0.75rem', fontSize: '0.85rem' }}
          onClick={handleSearch} disabled={loading}>
          {loading ? '…' : 'Search'}
        </button>
      </div>

      {dupes !== null && dupes.length < 2 && (
        <p className="as-muted" style={{ marginTop: '1rem' }}>
          {dupes.length === 0 ? 'No users found for this roll number.' : 'Only one account found — no merge needed.'}
        </p>
      )}

      {dupes?.length >= 2 && status !== 'done' && (
        <div className="merge-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: '#f59e0b' }}>
            <AlertTriangle size={16} /> <strong>2 accounts found for Roll {rollNo}</strong>
          </div>

          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
            Choose which phone number becomes the <strong>primary</strong> (login) number.
            The other becomes the alternate — both will still work to log in.
          </p>

          <div className="merge-phone-list">
            {dupes.map(u => (
              <label key={u.phone} className={`merge-phone-option ${primaryPhone === u.phone ? 'selected' : ''}`}>
                <input type="radio" name="primary" value={u.phone}
                  checked={primaryPhone === u.phone}
                  onChange={() => setPrimaryPhone(u.phone)} />
                <div>
                  <div style={{ fontWeight: 600 }}>{u.name}</div>
                  <div className="as-mono" style={{ fontSize: '0.82rem' }}>{mask(u.phone)}</div>
                  <div className="as-muted" style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>
                    Joined {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '—'} ·{' '}
                    Homework: {(u.completedHomework || []).length} ·{' '}
                    Absent days: {(u.attendance_absentDays || []).length}
                  </div>
                </div>
              </label>
            ))}
          </div>

          {secondary && (
            <div className="merge-summary">
              <strong>After merge:</strong> {mask(primaryPhone)} is primary · {mask(secondary.phone)} becomes alternate ·
              Array data unioned · Password cleared (user sets new one on next login)
            </div>
          )}

          {status === 'confirm' ? (
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
              <button className="auth-btn" style={{ flex: 1 }} onClick={handleMerge}>
                Yes, merge permanently
              </button>
              <button className="auth-btn secondary" style={{ flex: 1 }} onClick={() => setStatus(null)}>
                Cancel
              </button>
            </div>
          ) : status === 'merging' ? (
            <p className="as-muted" style={{ marginTop: '1rem' }}>Merging…</p>
          ) : (
            <button className="auth-btn" style={{ marginTop: '1rem', width: '100%' }}
              onClick={() => setStatus('confirm')} disabled={!primaryPhone}>
              <GitMerge size={15} /> Merge Profiles
            </button>
          )}

          {status === 'error' && <p style={{ color: '#ef4444', marginTop: '0.75rem', fontSize: '0.85rem' }}>{errorMsg}</p>}
        </div>
      )}

      {status === 'done' && (
        <div className="merge-card merge-done">
          <Check size={20} color="#10b981" />
          <div>
            <strong>Merge complete.</strong>
            <p className="as-muted">
              {mask(primaryPhone)} is now the primary account.
              The user will see a banner on their dashboard and be prompted to set a new password on next login.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Notes Review Tab ──────────────────────────────────────────
function NotesReviewTab() {
  const [notes,     setNotes]     = useState(null);
  const [published, setPublished] = useState(null);
  const [busy,      setBusy]      = useState(null);
  const [showPub,   setShowPub]   = useState(false);

  useEffect(() => {
    getPendingNotes().then(setNotes).catch(() => setNotes([]));
  }, []);

  useEffect(() => {
    if (!showPub || published !== null) return;
    getPublishedNotes().then(setPublished).catch(() => setPublished([]));
  }, [showPub]);

  async function handleApprove(n) {
    setBusy(n.id);
    try {
      await approveNote(n.id);
      await earnSparks(n.uploaderPhone, SPARK_UPLOAD_REWARD, `Notes approved: ${n.title}`);
      setNotes(prev => prev.filter(x => x.id !== n.id));
    } catch (e) { alert(e.message); }
    finally { setBusy(null); }
  }


  async function handleCancelAI(n) {
    const reason = prompt(`Reason for cancelling AI approval for "${n.title}":`);
    if (reason === null) return;
    setBusy(n.id);
    try {
      await rejectNote(n.id, "AI Approval Cancelled: " + reason.trim());
      await spendSparks(n.uploaderPhone, SPARK_UPLOAD_REWARD, `AI Notes approval cancelled: ${n.title}`);
      setPublished(prev => prev.filter(x => x.id !== n.id));
      alert('AI Approval cancelled and 4 Sparks deducted from the user.');
    } catch (e) { alert(e.message); }
    finally { setBusy(null); }
  }

  async function handleReject(n) {
    const reason = prompt(`Reason for rejecting "${n.title}" (students will see this):`);
    if (reason === null) return;
    setBusy(n.id);
    try {
      await rejectNote(n.id, reason.trim());
      setNotes(prev => prev.filter(x => x.id !== n.id));
    } catch (e) { alert(e.message); }
    finally { setBusy(null); }
  }

  async function handleDelete(id, fromPublished) {
    if (!confirm('Permanently delete this note?')) return;
    setBusy(id);
    try {
      await deleteNote(id);
      if (fromPublished) setPublished(prev => prev.filter(x => x.id !== id));
      else setNotes(prev => prev.filter(x => x.id !== id));
    } catch (e) { alert(e.message); }
    finally { setBusy(null); }
  }

  function NoteRow({ n, fromPublished }) {
    return (
      <div className="marks-complaint-row">
        <div className="marks-complaint-info">
          <strong>{n.title}</strong>
          {n.aiVerified && <span style={{ marginLeft: '8px', padding: '2px 6px', background: '#8b5cf6', color: '#fff', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold' }}>AI APPROVED</span>}
          <span className="as-muted" style={{ marginLeft: '0.5rem', fontSize: '0.82rem' }}>
            {n.subjectName} · {n.chapterName}
          </span>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            by {n.uploaderName}
            {n.description && <span> · "{n.description}"</span>}
          </div>
          <div style={{ marginTop: '0.4rem' }}>
            <a href={`https://docs.google.com/viewer?url=${encodeURIComponent(n.blobUrl)}`}
              target="_blank" rel="noopener noreferrer"
              style={{ fontSize: '0.8rem', color: 'var(--primary)' }}>
              Preview PDF ↗
            </a>
          </div>
        </div>
        <div className="marks-complaint-actions">
          {fromPublished && n.aiVerified && (
            <button className="marks-btn reject" onClick={() => handleCancelAI(n)} disabled={!!busy}>
              <XCircle size={14} /> Cancel AI Approval (-4✦)
            </button>
          )}
          {!fromPublished && (
            <>
              <button className="marks-btn approve" onClick={() => handleApprove(n)} disabled={!!busy}>
                <CheckCircle size={14} /> Approve (+4✦)
              </button>
              <button className="marks-btn reject" onClick={() => handleReject(n)} disabled={!!busy}>
                <XCircle size={14} /> Reject
              </button>
            </>
          )}
          <button className="marks-btn delete" onClick={() => handleDelete(n.id, fromPublished)} disabled={!!busy}>
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    );
  }

  if (notes === null) return <p className="as-muted">Loading…</p>;

  return (
    <div>
      <h4 className="as-section-title" style={{ marginBottom: '0.75rem' }}>
        <BookOpen size={14} /> Pending ({notes.length})
      </h4>
      {notes.length === 0
        ? <p className="as-muted">No pending notes to review.</p>
        : <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {notes.map(n => <NoteRow key={n.id} n={n} fromPublished={false} />)}
          </div>
      }

      <div style={{ marginTop: '1.5rem', borderTop: '1px solid var(--border)', paddingTop: '1.25rem' }}>
        <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem', padding: 0, fontFamily: 'inherit', fontSize: '0.88rem' }}
          onClick={() => setShowPub(o => !o)}>
          <CheckCircle size={14} color="#10b981" /> Published Notes {showPub ? '▲' : '▼'}
        </button>
        {showPub && (
          <div style={{ marginTop: '0.75rem' }}>
            {published === null
              ? <p className="as-muted">Loading…</p>
              : published.length === 0
              ? <p className="as-muted">No published notes yet.</p>
              : <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {published.map(n => <NoteRow key={n.id} n={n} fromPublished={true} />)}
                </div>
            }
          </div>
        )}
      </div>
    </div>
  );
}

// ── Teachers Tab ──────────────────────────────────────────────
function TeachersTab() {
  const [teachers, setTeachers] = useState(null);
  const [busy, setBusy]         = useState(null);
  const [form, setForm]         = useState({ name: '', subject: '', period: '', password: '' });
  const [editingId, setEditingId] = useState(null); // id of teacher getting password reset
  const [newPass, setNewPass]   = useState('');
  const [showAdd, setShowAdd]   = useState(false);

  // Which teacher's syllabus panel is open
  const [syllabusExpandedId, setSyllabusExpandedId] = useState(null);
  // Which teacher's records panel is open
  const [recordsExpandedId, setRecordsExpandedId] = useState(null);
  const [allTables, setAllTables] = useState([]);

  useEffect(() => {
    getTeachers().then(setTeachers).catch(() => setTeachers([]));
    getTables().then(setAllTables).catch(() => {});
  }, []);

  async function handleAdd(e) {
    e.preventDefault();
    if (!form.name || !form.subject || !form.period || !form.password) return;
    setBusy('add');
    try {
      await addTeacher(form);
      const fresh = await getTeachers();
      setTeachers(fresh);
      setForm({ name: '', subject: '', period: '', password: '' });
      setShowAdd(false);
    } catch (err) { alert(err.message); }
    finally { setBusy(null); }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this teacher account?')) return;
    setBusy(id);
    try {
      await deleteTeacher(id);
      setTeachers(prev => prev.filter(t => t.id !== id));
    } catch (err) { alert(err.message); }
    finally { setBusy(null); }
  }

  async function handleSetPassword(e) {
    e.preventDefault();
    if (!newPass.trim()) return;
    setBusy(editingId);
    try {
      await updateTeacherPassword(editingId, newPass);
      setEditingId(null); setNewPass('');
      alert('Password updated.');
    } catch (err) { alert(err.message); }
    finally { setBusy(null); }
  }

  async function handleToggleMarks(t) {
    setBusy(t.id);
    try {
      const next = !t.canManageMarks;
      await setTeacherMarksAccess(t.id, next);
      setTeachers(prev => prev.map(x => x.id === t.id ? { ...x, canManageMarks: next } : x));
    } catch (err) { alert(err.message); }
    finally { setBusy(null); }
  }

  async function handleToggleSyllabusSubject(t, subjectId) {
    const current = t.syllabusSubjects || [];
    const next = current.includes(subjectId)
      ? current.filter(id => id !== subjectId)
      : [...current, subjectId];
    setBusy(t.id + subjectId);
    try {
      await setTeacherSyllabusSubjects(t.id, next);
      setTeachers(prev => prev.map(x => x.id === t.id ? { ...x, syllabusSubjects: next } : x));
    } catch (err) { alert(err.message); }
    finally { setBusy(null); }
  }

  async function handleToggleRecordTable(t, tableId) {
    const current = t.recordTables || [];
    const next = current.includes(tableId)
      ? current.filter(id => id !== tableId)
      : [...current, tableId];
    setBusy(t.id + tableId);
    try {
      await setTeacherRecordTables(t.id, next);
      setTeachers(prev => prev.map(x => x.id === t.id ? { ...x, recordTables: next } : x));
    } catch (err) { alert(err.message); }
    finally { setBusy(null); }
  }

  if (teachers === null) return <p className="as-muted">Loading…</p>;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
        <h4 className="as-section-title" style={{ margin: 0 }}><GraduationCap size={14} /> Teacher Accounts ({teachers.length})</h4>
        <button className="auth-btn secondary" style={{ padding: '0.3rem 0.8rem', fontSize: '0.82rem', flexShrink: 0 }}
          onClick={() => setShowAdd(o => !o)}>
          <Plus size={13} /> {showAdd ? 'Cancel' : 'Add Teacher'}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="marks-complaint-row" style={{ flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem', padding: '1rem' }}>
          <h4 style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-primary)' }}>New Teacher</h4>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <input className="as-search" placeholder="Full name (e.g. R.K. Jha)" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
            <input className="as-search" placeholder="Subject (e.g. Maths)" value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} required />
            <input className="as-search" placeholder="Period (e.g. 5th Period)" value={form.period} onChange={e => setForm(f => ({ ...f, period: e.target.value }))} required />
            <input className="as-search" placeholder="Password to give teacher" type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required />
          </div>
          <button className="auth-btn primary" type="submit" disabled={busy === 'add'} style={{ alignSelf: 'flex-start' }}>
            {busy === 'add' ? 'Adding…' : 'Add Teacher'}
          </button>
        </form>
      )}

      {teachers.length === 0 ? (
        <p className="as-muted">No teachers added yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {teachers.map(t => (
            <div key={t.id} className="marks-complaint-row">
              <div className="marks-complaint-info">
                <strong>{t.name}</strong>
                <span className="as-muted" style={{ marginLeft: '0.5rem', fontSize: '0.82rem' }}>{t.subject} · {t.period}</span>
                {editingId === t.id && (
                  <form onSubmit={handleSetPassword} style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                    <input className="as-search" type="password" placeholder="New password" value={newPass}
                      onChange={e => setNewPass(e.target.value)} required style={{ minWidth: 160 }} />
                    <button className="marks-btn approve" type="submit" disabled={!!busy}>Save</button>
                    <button type="button" className="marks-btn delete" onClick={() => { setEditingId(null); setNewPass(''); }}>Cancel</button>
                  </form>
                )}
                {syllabusExpandedId === t.id && (
                  <div style={{ marginTop: '0.75rem' }}>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>Grant syllabus subject access:</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {ALL_SUBJECTS.map(({ subjectId, label }) => {
                        const granted = (t.syllabusSubjects || []).includes(subjectId);
                        return (
                          <button
                            key={subjectId}
                            className={`marks-btn ${granted ? 'approve' : ''}`}
                            style={{ fontSize: '0.75rem', opacity: busy === t.id + subjectId ? 0.5 : 1 }}
                            onClick={() => handleToggleSyllabusSubject(t, subjectId)}
                            disabled={!!busy}
                          >
                            {granted ? <Check size={11} /> : <Plus size={11} />} {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {recordsExpandedId === t.id && (
                  <div style={{ marginTop: '0.75rem' }}>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>Grant record table access:</p>
                    {allTables.length === 0
                      ? <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No record tables created yet.</p>
                      : <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                          {allTables.map(table => {
                            const granted = (t.recordTables || []).includes(table.id);
                            return (
                              <button
                                key={table.id}
                                className={`marks-btn ${granted ? 'approve' : ''}`}
                                style={{ fontSize: '0.75rem', opacity: busy === t.id + table.id ? 0.5 : 1 }}
                                onClick={() => handleToggleRecordTable(t, table.id)}
                                disabled={!!busy}
                              >
                                {granted ? <Check size={11} /> : <Plus size={11} />} {table.title}
                              </button>
                            );
                          })}
                        </div>
                    }
                  </div>
                )}
              </div>
              <div className="marks-complaint-actions">
                <button
                  className={`marks-btn ${t.canManageMarks ? 'approve' : 'delete'}`}
                  onClick={() => handleToggleMarks(t)}
                  disabled={!!busy}
                  title={t.canManageMarks ? 'Marks access ON — click to revoke' : 'Marks access OFF — click to grant'}
                >
                  <BarChart2 size={13} /> Marks: {t.canManageMarks ? 'On' : 'Off'}
                </button>
                <button
                  className={`marks-btn ${syllabusExpandedId === t.id ? 'approve' : ''}`}
                  onClick={() => setSyllabusExpandedId(id => id === t.id ? null : t.id)}
                  disabled={!!busy}
                  title="Manage syllabus subject access"
                >
                  <BookOpen size={13} /> Syllabus {(t.syllabusSubjects || []).length > 0 ? `(${t.syllabusSubjects.length})` : ''}
                </button>
                <button
                  className={`marks-btn ${recordsExpandedId === t.id ? 'approve' : ''}`}
                  onClick={() => setRecordsExpandedId(id => id === t.id ? null : t.id)}
                  disabled={!!busy}
                  title="Manage record table access"
                >
                  <ClipboardList size={13} /> Records {(t.recordTables || []).length > 0 ? `(${t.recordTables.length})` : ''}
                </button>
                <button className="marks-btn approve" onClick={() => { setEditingId(t.id); setNewPass(''); }} disabled={!!busy}>
                  <KeyRound size={13} /> Password
                </button>
                <button className="marks-btn delete" onClick={() => handleDelete(t.id)} disabled={!!busy}>
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Test Account Tab ──────────────────────────────────────────
function TestAccountTab() {
  const [account, setAccount] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function load() {
    const u = await getUserByPhone(TEST_PHONE);
    setAccount(u);
  }

  useEffect(() => { load(); }, []);

  async function handleSwitchRole(role) {
    setBusy(true); setMsg('');
    try { await setTestAccountRole(role); await load(); setMsg(`✓ Switched to ${role}`); }
    catch (e) { setMsg('Failed: ' + e.message); }
    finally { setBusy(false); }
  }

  async function handleReset() {
    if (!window.confirm('Reset test account to clean state?')) return;
    setBusy(true); setMsg('');
    try { await resetTestAccount(); await load(); setMsg('✓ Account reset.'); }
    catch (e) { setMsg('Failed: ' + e.message); }
    finally { setBusy(false); }
  }

  async function handlePurge() {
    if (!window.confirm('Delete ALL test-tagged data (notes, homework, classwork)?')) return;
    setBusy(true); setMsg('');
    try { const n = await purgeTestData(); setMsg(`✓ Purged ${n} test record${n === 1 ? '' : 's'}.`); }
    catch (e) { setMsg('Failed: ' + e.message); }
    finally { setBusy(false); }
  }

  if (!account) return <p className="as-muted">Loading…</p>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '480px' }}>
      <div className="glass-card" style={{ padding: '1rem' }}>
        <p className="as-muted" style={{ marginBottom: '0.5rem', fontSize: '0.8rem' }}>Phone: {TEST_PHONE}</p>
        <p style={{ marginBottom: '0.75rem' }}>
          Current role: <strong style={{ color: 'var(--primary)' }}>{account.activeRole || 'STUDENT'}</strong>
          {account.email && <> · Email: <span style={{ color: account.emailVerified ? '#6ee7b7' : '#fbbf24' }}>{account.email}</span></>}
        </p>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
          {[ROLES.STUDENT, ROLES.MONITOR, ROLES.TEACHER, ROLES.ADMIN].map(role => (
            <button key={role}
              className={`auth-btn ${account.activeRole === role ? 'primary' : 'secondary'}`}
              style={{ flex: 1, minWidth: '80px', fontSize: '0.8rem', padding: '0.4rem 0.6rem' }}
              disabled={busy} onClick={() => handleSwitchRole(role)}>
              {role}
            </button>
          ))}
        </div>
        <button className="auth-btn secondary" style={{ width: '100%', marginBottom: '0.5rem', color: '#f87171', borderColor: 'rgba(248,113,113,0.3)' }}
          disabled={busy} onClick={handleReset}>
          🔄 Reset Test Account
        </button>
        <button className="auth-btn secondary" style={{ width: '100%', color: '#f87171', borderColor: 'rgba(248,113,113,0.3)' }}
          disabled={busy} onClick={handlePurge}>
          🗑 Purge All Test Data
        </button>
        {msg && <p style={{ marginTop: '0.6rem', fontSize: '0.85rem', color: 'var(--text-secondary)', textAlign: 'center' }}>{msg}</p>}
      </div>
      <p className="as-muted" style={{ fontSize: '0.78rem' }}>
        Test account phone: <strong>{TEST_PHONE}</strong>. All writes made while logged in as this account are tagged <code>isTest: true</code> in Firestore and can be purged in bulk.
      </p>
    </div>
  );
}

// ── Data Export Tab ───────────────────────────────────────────
function DataExportTab() {
  const [busy, setBusy] = useState(false);
  const [msg,  setMsg]  = useState('');

  async function handleDownload() {
    setBusy(true); setMsg('Fetching data…');
    try {
      const [homework, classwork] = await Promise.all([getHomework(), getAllClasswork()]);
      const payload = {
        exportedAt: new Date().toISOString(),
        homework,
        classwork,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `homework-classwork-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setMsg(`✓ Downloaded — ${homework.length} homework, ${classwork.length} classwork entries.`);
    } catch (e) {
      setMsg('Error: ' + e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 480 }}>
      <p className="as-muted" style={{ marginBottom: '1.25rem' }}>
        Downloads a JSON file with every homework and classwork record from Firestore, sorted newest first.
      </p>
      <button
        className="auth-btn primary"
        onClick={handleDownload}
        disabled={busy}
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
      >
        <Download size={16} />
        {busy ? 'Fetching…' : 'Download JSON'}
      </button>
      {msg && (
        <p style={{ marginTop: '0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{msg}</p>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────
function MathFixerTab() {
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [changes, setChanges] = useState([]);

  const fixMathString = (str) => {
    if (!str || typeof str !== 'string') return str;
    let s = str;
    s = s.replace(/\x0Crac/g, '\\frac'); 
    s = s.replace(/\brac\s*(?=\{)/g, '\\frac'); 
    s = s.replace(/\x09imes/g, '\\times'); 
    s = s.replace(/\bimes\b/g, '\\times'); 
    s = s.replace(/\bsqrt\s*(?=\{)/g, '\\sqrt'); 
    
    // Automatically wrap common unescaped blocks if they aren't wrapped in $. 
    // We only wrap if we explicitly see a fixed command like \frac or \sqrt, and there's no $ nearby.
    // A safe hack: if we modified the string and it contains no $, we can blindly wrap the whole thing or just leave it.
    // We will let the user review it in the diff.
    if (s !== str && !s.includes('$')) {
      s = `$${s}$`;
    }
    return s;
  };

  const scanDatabase = async () => {
    setLoading(true);
    setChanges([]);
    try {
      const allTests = await getAllTests();
      const detectedChanges = [];

      allTests.forEach(test => {
        if (!test.questions) return;
        let testModified = false;
        const newQuestions = test.questions.map((q, qIndex) => {
          let qModified = false;
          const newQ = { ...q };

          const fixedText = fixMathString(q.text);
          if (fixedText !== q.text) {
            newQ.text = fixedText;
            qModified = true;
          }

          if (q.options) {
            newQ.options = q.options.map((opt) => {
              const fixedOpt = fixMathString(opt);
              if (fixedOpt !== opt) qModified = true;
              return fixedOpt;
            });
          }

          if (qModified) testModified = true;
          return newQ;
        });

        if (testModified) {
          detectedChanges.push({
            testId: test.id,
            chapterId: test.chapterId,
            title: test.title,
            originalQuestions: test.questions,
            newQuestions: newQuestions
          });
        }
      });
      setChanges(detectedChanges);
      setTests(allTests);
    } catch (err) {
      alert("Error scanning tests: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const applyFixes = async () => {
    if (!window.confirm(`Are you sure you want to update ${changes.length} tests in the database?`)) return;
    setFixing(true);
    try {
      for (const change of changes) {
        await updateTestQuestions(change.testId, change.newQuestions);
      }
      alert("All math fixes applied successfully!");
      scanDatabase();
    } catch (err) {
      alert("Failed to apply fixes: " + err.message);
    } finally {
      setFixing(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="as-card">
        <h4 className="as-section-title"><Sparkles size={15} /> Database Math Fixer</h4>
        <p className="as-muted" style={{ marginBottom: '1.5rem' }}>
          Scans all Star Batch Tests for broken LaTeX caused by JSON escaping (e.g., <code>rac</code> instead of <code>\frac</code>) and automatically suggests fixes.
        </p>
        <button className="auth-btn primary" onClick={scanDatabase} disabled={loading || fixing} style={{ alignSelf: 'flex-start', padding: '0.6rem 1.2rem' }}>
          {loading ? 'Scanning Database...' : 'Scan Database for Broken Math'}
        </button>
      </div>

      {changes.length > 0 && (
        <div className="as-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <h4 className="as-section-title" style={{ margin: 0 }}><AlertCircle size={15} color="#fbbf24" /> {changes.length} Tests Require Fixes</h4>
            <button className="auth-btn" onClick={applyFixes} disabled={fixing} style={{ background: '#10b981', color: '#fff', padding: '0.5rem 1rem' }}>
              {fixing ? 'Applying...' : 'Apply All Fixes to Database'}
            </button>
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {changes.map((c, idx) => (
              <div key={idx} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem' }}>
                <h5 style={{ margin: '0 0 1rem', color: '#fbbf24' }}>{c.title} ({c.chapterId})</h5>
                {c.newQuestions.map((nq, qIdx) => {
                  const oq = c.originalQuestions[qIdx];
                  const qChanged = nq.text !== oq.text || nq.options.some((opt, oIdx) => opt !== oq.options[oIdx]);
                  if (!qChanged) return null;
                  
                  return (
                    <div key={qIdx} style={{ marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px dashed rgba(255,255,255,0.1)' }}>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>Question {qIdx + 1}</div>
                      {nq.text !== oq.text && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                          <div style={{ color: '#ef4444', textDecoration: 'line-through' }}>{oq.text}</div>
                          <div style={{ color: '#10b981' }}>{nq.text}</div>
                        </div>
                      )}
                      {nq.options.map((opt, oIdx) => {
                        if (opt !== oq.options[oIdx]) {
                          return (
                            <div key={oIdx} style={{ display: 'flex', gap: '0.5rem', fontSize: '0.85rem', marginLeft: '1rem', marginTop: '0.25rem' }}>
                              <span style={{ color: '#ef4444', textDecoration: 'line-through' }}>{oq.options[oIdx]}</span>
                              <span style={{ color: '#10b981' }}>→ {opt}</span>
                            </div>
                          );
                        }
                        return null;
                      })}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
      {changes.length === 0 && !loading && tests.length > 0 && (
        <div className="as-card" style={{ textAlign: 'center', color: '#10b981', padding: '3rem 1rem' }}>
          <CheckCircle size={32} style={{ margin: '0 auto 1rem', opacity: 0.8 }} />
          Database is clean! No broken math detected.
        </div>
      )}
    </div>
  );
}

// ── Reported Questions Tab ──────────────────────────────────────
function ReportedQuestionsTab() {
  const [reports, setReports] = useState(null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    getPendingReportedQuestions().then(setReports).catch(() => setReports([]));
  }, []);

  async function handleAction(report, action) {
    if (!window.confirm(`Are you sure you want to ${action} this report?`)) return;
    setBusy(report.id);
    try {
      await resolveReportedQuestion(report.id, action, report.testId, report.questionIndex);
      setReports(prev => prev.filter(r => r.id !== report.id));
    } catch(err) {
      alert('Failed to ' + action + ': ' + err.message);
    } finally {
      setBusy(null);
    }
  }

  if (reports === null) return <p className="as-muted">Loading...</p>;
  if (reports.length === 0) return <p className="as-muted">No reported questions.</p>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <h4 className="as-section-title"><Flag size={15} /> Pending Reports ({reports.length})</h4>
      {reports.map(r => (
        <div key={r.id} style={{ border: '1px solid var(--border)', padding: '1rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-card)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.testTitle}</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{r.createdAt?.toDate ? r.createdAt.toDate().toLocaleString() : 'Just now'}</span>
          </div>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{r.questionText}</ReactMarkdown>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="auth-btn" onClick={() => handleAction(r, 'approve')} disabled={!!busy} style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
              Approve (Delete Question)
            </button>
            <button className="auth-btn" onClick={() => handleAction(r, 'make_super_difficult')} disabled={!!busy} style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: '#8b5cf6', borderColor: '#8b5cf6' }}>
              Make Super Difficult
            </button>
            <button className="auth-btn secondary" onClick={() => handleAction(r, 'reject')} disabled={!!busy} style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
              Reject (Keep Question)
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}


// ── Custom Accounts Tab ────────────────────────────────────────
function CustomAccountsTab() {
  const [accounts, setAccounts] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', rollNo: '', password: '' });
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editingPhone, setEditingPhone] = useState(null);
  const [newPass, setNewPass] = useState('');
  const [newPassVisible, setNewPassVisible] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(null);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const list = await listCustomAccounts();
      list.sort((a, b) => b.createdAt - a.createdAt);
      setAccounts(list);
    } catch (err) {
      setAccounts([]);
      console.error(err);
    }
  }

  function formVal(field, val) {
    setForm(f => ({ ...f, [field]: val }));
  }

  async function handleCreate(e) {
    e.preventDefault();
    const rollNo = parseInt(form.rollNo, 10);
    if (isNaN(rollNo) || rollNo < 0 || rollNo > 99) {
      alert('Roll No must be a number between 0 and 99 (use 0 for outsider/no roll).');
      return;
    }
    if (form.password.length < 4) {
      alert('Password must be at least 4 characters.');
      return;
    }
    setBusy(true);
    try {
      await createCustomAccount({
        name: form.name.trim(),
        phone: form.phone.trim(),
        rollNo,
        password: form.password,
      });
      setForm({ name: '', phone: '', rollNo: '', password: '' });
      setShowForm(false);
      await load();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(phone) {
    if (!window.confirm(`Delete account for ${phone}? This cannot be undone.`)) return;
    setBusy(phone);
    try {
      await deleteCustomAccount(phone);
      setAccounts(prev => prev.filter(a => a.phone !== phone));
    } catch (err) { alert(err.message); }
    finally { setBusy(null); }
  }

  async function handleChangePass(e, phone) {
    e.preventDefault();
    if (newPass.length < 4) { alert('Password must be at least 4 characters.'); return; }
    setBusy(phone + '_pass');
    try {
      await updateCustomAccountPassword(phone, newPass);
      setEditingPhone(null);
      setNewPass('');
      alert('Password updated.');
    } catch (err) { alert(err.message); }
    finally { setBusy(null); }
  }

  function copyText(text, key) {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedPhone(key);
      setTimeout(() => setCopiedPhone(k => k === key ? null : k), 2000);
    });
  }

  const pillStyle = (color) => ({
    display: 'inline-block',
    padding: '0.15rem 0.55rem',
    borderRadius: '20px',
    fontSize: '0.72rem',
    fontWeight: 700,
    background: `${color}18`,
    color,
    border: `1px solid ${color}30`,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div>
          <h4 className="as-section-title" style={{ margin: 0 }}>
            <UserPlus size={15} /> Custom Accounts
          </h4>
          <p className="as-muted" style={{ margin: '0.3rem 0 0' }}>
            Create shareable login credentials for test users, parents, or outsiders. These accounts skip onboarding and are tracked separately.
          </p>
        </div>
        <button
          className={`auth-btn ${showForm ? 'secondary' : 'primary'}`}
          style={{ padding: '0.45rem 1rem', fontSize: '0.85rem', flexShrink: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          onClick={() => setShowForm(s => !s)}
        >
          {showForm ? <><X size={14} /> Cancel</> : <><Plus size={14} /> New Account</>}
        </button>
      </div>

      {/* ── Create Form ── */}
      {showForm && (
        <div className="as-card" style={{ border: '1px solid rgba(59,130,246,0.25)', background: 'rgba(59,130,246,0.04)' }}>
          <h5 style={{ margin: '0 0 1rem', fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <UserPlus size={14} color="#3b82f6" /> Create New Custom Account
          </h5>
          <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Full Name *
                </label>
                <input
                  className="as-input"
                  placeholder="e.g. Test User 1"
                  value={form.name}
                  onChange={e => formVal('name', e.target.value)}
                  required
                  maxLength={50}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Phone No. (Login ID) *
                </label>
                <input
                  className="as-input"
                  placeholder="10-digit phone no."
                  value={form.phone}
                  onChange={e => formVal('phone', e.target.value)}
                  required
                  maxLength={20}
                  inputMode="numeric"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Roll No. (2-digit, 0 = Outsider) *
                </label>
                <input
                  className="as-input"
                  placeholder="0 – 99"
                  value={form.rollNo}
                  onChange={e => formVal('rollNo', e.target.value)}
                  required
                  type="number"
                  min={0}
                  max={99}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Password *
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    className="as-input"
                    placeholder="Min 4 characters"
                    value={form.password}
                    onChange={e => formVal('password', e.target.value)}
                    type={showPass ? 'text' : 'password'}
                    required
                    style={{ paddingRight: '2.5rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(s => !s)}
                    style={{ position: 'absolute', right: '0.6rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0, display: 'flex', alignItems: 'center' }}
                  >
                    {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingTop: '0.25rem' }}>
              <button type="submit" className="auth-btn primary" disabled={busy === true} style={{ padding: '0.55rem 1.2rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                {busy === true ? <RefreshCw size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <UserPlus size={14} />}
                {busy === true ? 'Creating…' : 'Create Account'}
              </button>
              <p className="as-muted" style={{ margin: 0, fontSize: '0.78rem' }}>
                Roll 0 = outsider (no duplicate check). Phone is the unique login ID.
              </p>
            </div>
          </form>
        </div>
      )}

      {/* ── Accounts List ── */}
      <div className="as-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h5 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            All Custom Accounts {accounts !== null && `(${accounts.length})`}
          </h5>
          <button
            onClick={load}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem' }}
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        {accounts === null ? (
          <p className="as-muted">Loading…</p>
        ) : accounts.length === 0 ? (
          <p className="as-muted">No custom accounts yet. Create one above.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {accounts.map(acc => (
              <div key={acc.phone} style={{
                border: '1px solid var(--border)',
                borderRadius: '12px',
                padding: '1rem 1.1rem',
                background: 'var(--bg-card)',
                position: 'relative',
              }}>
                {/* Top row */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <span style={{ fontSize: '0.97rem', fontWeight: 700, color: 'var(--text-primary)' }}>{acc.name}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={pillStyle('#a8a29e')}>Roll {acc.rollNo === 0 ? '— Outsider' : String(acc.rollNo).padStart(2, '0')}</span>
                      <span style={pillStyle('#3b82f6')}>Custom</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Created {new Date(acc.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}
                      </span>
                    </div>
                  </div>
                  {/* Actions */}
                  <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                    <button
                      onClick={() => { setEditingPhone(editingPhone === acc.phone ? null : acc.phone); setNewPass(''); setNewPassVisible(false); }}
                      title="Change Password"
                      style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)', color: '#f59e0b', borderRadius: '8px', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                    >
                      <KeyRound size={14} />
                    </button>
                    <button
                      onClick={() => handleDelete(acc.phone)}
                      disabled={busy === acc.phone}
                      title="Delete Account"
                      style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#ef4444', borderRadius: '8px', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Credentials copy row */}
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => copyText(acc.phone, `phone_${acc.phone}`)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.4rem',
                      background: copiedPhone === `phone_${acc.phone}` ? 'rgba(16,185,129,0.12)' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${copiedPhone === `phone_${acc.phone}` ? 'rgba(16,185,129,0.3)' : 'var(--border)'}`,
                      borderRadius: '8px', padding: '0.35rem 0.75rem',
                      fontSize: '0.8rem', fontWeight: 600,
                      color: copiedPhone === `phone_${acc.phone}` ? '#10b981' : 'var(--text-secondary)',
                      cursor: 'pointer', transition: 'all 0.15s',
                    }}
                  >
                    {copiedPhone === `phone_${acc.phone}` ? <Check size={13} /> : <Copy size={13} />}
                    {copiedPhone === `phone_${acc.phone}` ? 'Copied!' : `Phone: ${acc.phone}`}
                  </button>
                  <button
                    onClick={() => {
                      const msg = `📱 Login Credentials\nPhone: ${acc.phone}\nUse your assigned password to log in.`;
                      copyText(msg, `share_${acc.phone}`);
                    }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.4rem',
                      background: copiedPhone === `share_${acc.phone}` ? 'rgba(16,185,129,0.12)' : 'rgba(59,130,246,0.06)',
                      border: `1px solid ${copiedPhone === `share_${acc.phone}` ? 'rgba(16,185,129,0.3)' : 'rgba(59,130,246,0.2)'}`,
                      borderRadius: '8px', padding: '0.35rem 0.75rem',
                      fontSize: '0.8rem', fontWeight: 600,
                      color: copiedPhone === `share_${acc.phone}` ? '#10b981' : '#3b82f6',
                      cursor: 'pointer', transition: 'all 0.15s',
                    }}
                  >
                    {copiedPhone === `share_${acc.phone}` ? <Check size={13} /> : <Send size={13} />}
                    {copiedPhone === `share_${acc.phone}` ? 'Copied!' : 'Copy Share Message'}
                  </button>
                </div>

                {/* Change Password Panel */}
                {editingPhone === acc.phone && (
                  <form
                    onSubmit={e => handleChangePass(e, acc.phone)}
                    style={{
                      marginTop: '0.9rem', paddingTop: '0.9rem',
                      borderTop: '1px dashed var(--border)',
                      display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ position: 'relative', flex: 1, minWidth: '180px' }}>
                      <input
                        className="as-input"
                        placeholder="New password (min 4 chars)"
                        value={newPass}
                        onChange={e => setNewPass(e.target.value)}
                        type={newPassVisible ? 'text' : 'password'}
                        required
                        style={{ paddingRight: '2.5rem' }}
                      />
                      <button
                        type="button"
                        onClick={() => setNewPassVisible(s => !s)}
                        style={{ position: 'absolute', right: '0.6rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0, display: 'flex', alignItems: 'center' }}
                      >
                        {newPassVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={busy === acc.phone + '_pass'}
                      className="auth-btn primary"
                      style={{ padding: '0.45rem 0.9rem', fontSize: '0.83rem', flexShrink: 0, display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      <Save size={13} />
                      {busy === acc.phone + '_pass' ? 'Saving…' : 'Save Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setEditingPhone(null); setNewPass(''); }}
                      className="auth-btn secondary"
                      style={{ padding: '0.45rem 0.8rem', fontSize: '0.83rem', flexShrink: 0 }}
                    >
                      Cancel
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Account Recovery Tab (8102783645 only) ──────────────────────
function generateRecoveryCode(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function AccountRecoveryTab() {
  const [lookupMode, setLookupMode] = useState('roll'); // 'roll' | 'phone'
  const [lookupValue, setLookupValue] = useState('');
  const [searching, setSearching] = useState(false);
  const [lookupErr, setLookupErr] = useState('');
  const [targetUser, setTargetUser] = useState(null);

  // Add Email + Send 15-min Code / Reset Link
  const [emailInput, setEmailInput] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailResult, setEmailResult] = useState(null);
  const [emailErr, setEmailErr] = useState('');

  // Temp Password / Code (15 mins)
  const [tempPassInput, setTempPassInput] = useState(() => generateRecoveryCode(6));
  const [tempBusy, setTempBusy] = useState(false);
  const [tempResult, setTempResult] = useState(null);
  const [tempErr, setTempErr] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  async function handleLookup(e) {
    e.preventDefault();
    setLookupErr('');
    setEmailResult(null);
    setTempResult(null);
    setEmailErr('');
    setTempErr('');

    const raw = lookupValue.trim();
    if (!raw) return;

    setSearching(true);
    try {
      const user = lookupMode === 'roll'
        ? await getUserByRollNo(raw)
        : await getUserByPhone(raw.replace(/\D/g, '').slice(-10));
      if (!user) {
        setTargetUser(null);
        setLookupErr(`No active user found for ${lookupMode === 'roll' ? 'Roll No' : 'Phone'} "${raw}".`);
      } else {
        setTargetUser(user);
        setEmailInput(user.email || '');
      }
    } catch (err) {
      setLookupErr(err?.message || 'Lookup failed.');
    } finally {
      setSearching(false);
    }
  }

  async function handleAssignEmailAndSend(e) {
    e.preventDefault();
    if (!targetUser) return;
    setEmailErr('');
    setEmailResult(null);

    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailErr('Please enter a valid email address.');
      return;
    }

    setEmailBusy(true);
    try {
      const targetId = targetUser._docId || targetUser.phone;
      await adminSetUserEmail(targetId, cleanEmail);
      const code = generateRecoveryCode(6);
      const expiresAt = await adminSetTempPassword(targetId, code, 15);

      let emailLinkSent = false;
      let linkWarning = '';
      try {
        await sendEmailLink(cleanEmail, 'reset', targetUser.phone);
        emailLinkSent = true;
      } catch (linkErr) {
        linkWarning = linkErr?.message || 'Could not dispatch Firebase email link.';
      }

      setTargetUser(prev => prev ? { ...prev, email: cleanEmail, emailVerified: true } : prev);
      setEmailResult({
        email: cleanEmail,
        code,
        expiresAt,
        emailLinkSent,
        linkWarning,
      });
    } catch (err) {
      setEmailErr(err?.message || 'Failed to save email or generate recovery code.');
    } finally {
      setEmailBusy(false);
    }
  }

  async function handleCreateTempPassword(e) {
    e.preventDefault();
    if (!targetUser) return;
    setTempErr('');
    setTempResult(null);

    const cleanTemp = tempPassInput.trim();
    if (cleanTemp.length < 4) {
      setTempErr('Temporary password / code must be at least 4 characters.');
      return;
    }

    setTempBusy(true);
    try {
      const targetId = targetUser._docId || targetUser.phone;
      const expiresAt = await adminSetTempPassword(targetId, cleanTemp, 15);
      setTempResult({
        phone: targetUser.phone,
        rollNo: targetUser.rollNo,
        code: cleanTemp,
        expiresAt,
      });
    } catch (err) {
      setTempErr(err?.message || 'Failed to set temporary password.');
    } finally {
      setTempBusy(false);
    }
  }

  function copyText(text, key) {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    }).catch(() => {});
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: 720 }}>
      <div className="as-card" style={{ padding: '1.25rem' }}>
        <h3 style={{ margin: '0 0 0.35rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <KeyRound size={18} color="#f59e0b" />
          Account Recovery &amp; 15-Min Temp Access
        </h3>
        <p className="as-muted" style={{ margin: '0 0 1rem', fontSize: '0.86rem' }}>
          Exclusive to 8102783645. Look up any student by Roll No or Phone to attach a verified email + send a 15-min reset link/code, or issue a 15-min temporary password for immediate login.
        </p>

        <form onSubmit={handleLookup} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="auth-input"
            value={lookupMode}
            onChange={e => { setLookupMode(e.target.value); setLookupValue(''); setLookupErr(''); }}
            style={{ width: 140 }}
          >
            <option value="roll">By Roll No</option>
            <option value="phone">By Phone</option>
          </select>
          <input
            className="auth-input"
            type={lookupMode === 'roll' ? 'number' : 'tel'}
            placeholder={lookupMode === 'roll' ? 'Enter Roll No (e.g. 14)' : 'Enter 10-digit Phone'}
            value={lookupValue}
            onChange={e => setLookupValue(e.target.value)}
            style={{ flex: 1, minWidth: 180 }}
            required
          />
          <button type="submit" className="auth-btn primary" disabled={searching} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Search size={15} /> {searching ? 'Finding…' : 'Find User'}
          </button>
        </form>

        {lookupErr && (
          <p style={{ color: '#ef4444', fontSize: '0.86rem', marginTop: '0.75rem', marginBottom: 0 }}>{lookupErr}</p>
        )}

        {targetUser && (
          <div style={{
            marginTop: '1rem', padding: '0.85rem 1rem', borderRadius: 10,
            background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)',
            display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{targetUser.name}</div>
              <div className="as-muted" style={{ fontSize: '0.82rem' }}>
                Roll #{targetUser.rollNo} · Phone: <strong>{targetUser.phone}</strong>
              </div>
              <div className="as-muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
                Email: {targetUser.email ? (
                  <span><strong>{targetUser.email}</strong> {targetUser.emailVerified ? '✓ Verified' : '(Unverified)'}</span>
                ) : (
                  <span style={{ color: '#f59e0b' }}>No email saved</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {targetUser && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
          {/* Card 1: Add Email + Send 15-min Reset Code & Link */}
          <div className="as-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Mail size={16} color="#3b82f6" /> Add Email &amp; Send Code
            </h4>
            <p className="as-muted" style={{ margin: 0, fontSize: '0.8rem' }}>
              Saves &amp; verifies the student&apos;s email, sends a password reset link to their email, and creates a 15-minute recovery code.
            </p>
            <form onSubmit={handleAssignEmailAndSend} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <input
                className="auth-input"
                type="email"
                placeholder="student@example.com"
                value={emailInput}
                onChange={e => setEmailInput(e.target.value)}
                required
              />
              {emailErr && <div style={{ color: '#ef4444', fontSize: '0.82rem' }}>{emailErr}</div>}
              <button type="submit" className="auth-btn primary" disabled={emailBusy} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                <Send size={14} /> {emailBusy ? 'Sending…' : 'Save Email & Send Reset'}
              </button>
            </form>

            {emailResult && (
              <div style={{
                padding: '0.75rem', borderRadius: 8,
                background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.3)',
                fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.4rem',
              }}>
                <div>
                  <strong>Email saved:</strong> {emailResult.email}
                </div>
                <div>
                  {emailResult.emailLinkSent
                    ? '✓ Reset link sent to their email inbox.'
                    : `⚠ Email link not sent (${emailResult.linkWarning}), use the 15-min code below:`}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginTop: 2 }}>
                  <span>15-Min Code: <strong style={{ fontSize: '0.95rem', letterSpacing: 1 }}>{emailResult.code}</strong></span>
                  <button
                    type="button"
                    className="auth-btn secondary"
                    style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
                    onClick={() => copyText(`Phone: ${targetUser.phone}\n15-Min Recovery Code: ${emailResult.code}\nLog in with this code and set your new password (valid for 15 mins).`, 'emailCode')}
                  >
                    {copiedKey === 'emailCode' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <div className="as-muted" style={{ fontSize: '0.74rem' }}>
                  Valid until {new Date(emailResult.expiresAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} (15 mins)
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Instant 15-Min Temp Password for Roll No */}
          <div className="as-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Clock size={16} color="#f59e0b" /> 15-Min Temp Password (Roll #{targetUser.rollNo})
            </h4>
            <p className="as-muted" style={{ margin: 0, fontSize: '0.8rem' }}>
              Create a temporary password/code valid for 15 minutes. When they log in with it, they are immediately asked to set a new password.
            </p>
            <form onSubmit={handleCreateTempPassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  className="auth-input"
                  type="text"
                  placeholder="Temp password / code"
                  value={tempPassInput}
                  onChange={e => setTempPassInput(e.target.value)}
                  style={{ flex: 1 }}
                  required
                />
                <button
                  type="button"
                  className="auth-btn secondary"
                  onClick={() => setTempPassInput(generateRecoveryCode(6))}
                  title="Generate random 6-char code"
                >
                  <RefreshCw size={14} />
                </button>
              </div>
              {tempErr && <div style={{ color: '#ef4444', fontSize: '0.82rem' }}>{tempErr}</div>}
              <button type="submit" className="auth-btn primary" disabled={tempBusy}>
                {tempBusy ? 'Setting…' : 'Set 15-Min Temp Password'}
              </button>
            </form>

            {tempResult && (
              <div style={{
                padding: '0.75rem', borderRadius: 8,
                background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)',
                fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.4rem',
              }}>
                <div>
                  Login Phone: <strong>{tempResult.phone}</strong> (Roll #{tempResult.rollNo})
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <span>Temp Code: <strong style={{ fontSize: '0.95rem', letterSpacing: 1 }}>{tempResult.code}</strong></span>
                  <button
                    type="button"
                    className="auth-btn secondary"
                    style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
                    onClick={() => copyText(`Login Phone: ${tempResult.phone}\nTemp Password: ${tempResult.code}\n(Valid for 15 mins — you will be asked to set a new password on login.)`, 'tempCode')}
                  >
                    {copiedKey === 'tempCode' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <div className="as-muted" style={{ fontSize: '0.74rem' }}>
                  Expires at {new Date(tempResult.expiresAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} (15 mins)
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminServicesPage() {
  const { currentUser, triggerTour, loading } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('users');

  const isOwner8102783645 = Boolean(
    currentUser && String(currentUser.phone || '').replace(/\D/g, '').slice(-10) === '8102783645'
  );
  const visibleTabs = TABS.filter(t => !t.ownerPhoneOnly || (t.ownerPhoneOnly === '8102783645' && isOwner8102783645));

  useEffect(() => {
    if (!loading && (!currentUser || currentUser.role !== ROLES.ADMIN)) navigate('/');
  }, [currentUser, loading, navigate]);

  if (!currentUser || currentUser.role !== ROLES.ADMIN) return null;

  return (
    <div className="as-page">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <ShieldAlert size={22} color="#ef4444" />
        <h1 className="page-title text-gradient" style={{ margin: 0 }}>Admin Services</h1>
        
      </div>

      <div className="as-tabs">
        {visibleTabs.map(({ id, label, Icon }) => (
          <button key={id} className={`as-tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      <div className="as-content">
        {tab === 'users'      && <UsersTab />}
        {tab === 'activity'   && <ActivityTab />}
        {tab === 'marks'      && <MarksTab />}
        {tab === 'notes'      && <NotesReviewTab />}
        {tab === 'teachers'   && <TeachersTab />}
        {tab === 'merge'      && <MergeTab />}
        {tab === 'onboarding' && <OnboardingTab />}
        {tab === 'test'       && <TestAccountTab />}
        {tab === 'data'       && <DataExportTab />}
        {tab === 'records'    && (
          <div style={{ maxWidth: 480 }}>
            <p className="as-muted" style={{ marginBottom: '1.25rem' }}>
              Create and manage class record tables. Students see non-sensitive tables on their Records page; monitors fill them in.
            </p>
            <button
              className="auth-btn primary"
              onClick={() => navigate('/records-admin')}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <ClipboardList size={16} /> Open Records Admin
            </button>
          </div>
        )}
        {tab === 'testdata'   && <TestDataTab />}
        {tab === 'push'       && <PushNoticesTab />}
        { tab === 'universal'  && <UniversalTestTab /> }
        { tab === 'starbatch'  && <StarBatchTab /> }
        { tab === 'mathfixer'  && <MathFixerTab /> }
        { tab === 'reportedQs' && <ReportedQuestionsTab /> }
        {tab === 'uploadHistory' && <UploadHistoryTab />}
        { tab === 'periodicPredicted' && <PeriodicPredictedAdminTab /> }
        { tab === 'customAccounts'    && <CustomAccountsTab /> }
        { tab === 'accessCodes'       && <AccessCodesTab /> }
        { tab === 'monitorRoles'      && <MonitorRolesTab /> }
        { tab === 'pages'             && <PageCreationTab /> }
        { tab === 'customTests'       && <CustomTestsTab /> }
        { tab === 'aichat'            && <AiChatConfigTab /> }
        { tab === 'jsonQuizStudio'    && (
          <div style={{ maxWidth: 520 }}>
            <p className="as-muted" style={{ marginBottom: '1.25rem' }}>
              Paste or load a Study Room quiz JSON, view and edit every question inline, attach public or Cloudinary images (upload, drag &amp; drop, or Ctrl+V), download the updated JSON, or save it to the shared Library.
            </p>
            <button
              className="auth-btn primary"
              onClick={() => navigate('/json-quiz-studio')}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <FileJson size={16} /> Open JSON Quiz Studio
            </button>
          </div>
        )}
        { tab === 'accountRecovery'   && isOwner8102783645 && <AccountRecoveryTab /> }
      </div>
    </div>
  );
}

// ── Page Creation Tab ──────────────────────────────────────────
function PageCreationTab() {
  const [pages, setPages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Form State
  const [pageId, setPageId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnail, setThumbnail] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [jsonCode, setJsonCode] = useState('');
  
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => { loadPages(); }, []);
  
  async function loadPages() {
    setBusy(true);
    try { setPages(await getAllPages()); } catch (err) {}
    setBusy(false);
  }

  function validateJSON() {
    try {
      JSON.parse(jsonCode);
      alert('JSON is valid!');
    } catch (e) {
      alert('Invalid JSON: ' + e.message);
    }
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const url = await uploadImageToCloudinary(file);
      setThumbnail(url);
    } catch (err) {
      alert('Failed to upload image: ' + err.message);
    }
    setUploadingImage(false);
  }

  function handleDragOver(e) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave() {
    setIsDragging(false);
  }

  async function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    if (file.name.endsWith('.json')) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        setJsonCode(evt.target.result);
      };
      reader.readAsText(file);
    } else if (file.type.startsWith('image/')) {
      setUploadingImage(true);
      try {
        const url = await uploadImageToCloudinary(file);
        setThumbnail(url);
      } catch (err) {
        alert('Failed to upload image: ' + err.message);
      }
      setUploadingImage(false);
    } else {
      alert('Please drop a valid .json or image file');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    try {
      JSON.parse(jsonCode); // Ensure valid
    } catch (err) {
      return alert('Cannot save: Invalid JSON code');
    }
    
    setBusy(true);
    const data = { title, description, thumbnail, visibility, jsonCode };
    try {
      if (isEditing) {
        await updatePage(pageId, data);
      } else {
        await createPage(pageId, data);
      }
      setIsEditing(false);
      resetForm();
      loadPages();
    } catch (err) {
      alert(err.message);
    }
    setBusy(false);
  }

  function resetForm() {
    setPageId(''); setTitle(''); setDescription(''); setThumbnail(''); setVisibility('public'); setJsonCode('');
    setIsEditing(false);
  }

  function handleEdit(p) {
    setPageId(p.id); setTitle(p.title || ''); setDescription(p.description || ''); setThumbnail(p.thumbnail || '');
    setVisibility(p.visibility || 'public'); 
    setJsonCode(typeof p.jsonCode === 'string' ? p.jsonCode : JSON.stringify(p.jsonCode, null, 2));
    setIsEditing(true);
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this page?')) return;
    try {
      await deletePage(id);
      loadPages();
    } catch (err) { alert(err.message); }
  }

  async function handleToggleHide(p) {
    try {
      await updatePage(p.id, { visibility: p.visibility === 'hidden' ? 'public' : 'hidden' });
      loadPages();
    } catch (err) {}
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="as-card">
        <h4 className="as-section-title"><FilePlus size={15} /> {isEditing ? 'Edit Page' : 'Create New Page'}</h4>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <input className="as-input" placeholder="Page ID (e.g. my-page)" value={pageId} onChange={e=>setPageId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} disabled={isEditing} required />
          <input className="as-input" placeholder="Page Title (OG)" value={title} onChange={e=>setTitle(e.target.value)} required />
          <input className="as-input" placeholder="Page Description (OG)" value={description} onChange={e=>setDescription(e.target.value)} required />
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <input className="as-input" placeholder="Thumbnail URL (OG) or upload image ->" value={thumbnail} onChange={e=>setThumbnail(e.target.value)} style={{ flex: 1 }} />
            <label className="auth-btn secondary" style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap' }}>
              <UploadCloud size={16} />
              {uploadingImage ? 'Uploading...' : 'Upload Image'}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} disabled={uploadingImage} />
            </label>
          </div>
          <select className="as-input" value={visibility} onChange={e=>setVisibility(e.target.value)}>
            <option value="public">Public (No login required)</option>
            <option value="private">Private (Login required)</option>
            <option value="hidden">Hidden</option>
          </select>

          <div 
            style={{ 
              position: 'relative', 
              border: `2px dashed ${isDragging ? '#3b82f6' : 'transparent'}`, 
              borderRadius: '8px',
              transition: 'border-color 0.2s',
              marginTop: '0.5rem'
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <div style={{
              display: 'flex',
              background: '#0d1117',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.1)',
              overflow: 'hidden'
            }}>
              <div style={{
                padding: '1rem 0.5rem',
                background: '#161b22',
                color: '#6e7681',
                textAlign: 'right',
                userSelect: 'none',
                fontFamily: 'monospace',
                fontSize: '14px',
                minWidth: '40px',
                borderRight: '1px solid rgba(255,255,255,0.1)'
              }}>
                {jsonCode.split('\n').map((_, i) => <div key={i}>{i + 1}</div>)}
              </div>
              <textarea 
                className="as-input" 
                placeholder="JSON Code (UI Spec) - Drag & Drop .json or image files here" 
                value={jsonCode} 
                onChange={e=>setJsonCode(e.target.value)} 
                rows={15} 
                required 
                style={{ 
                  flex: 1, 
                  fontFamily: 'monospace', 
                  fontSize: '14px',
                  background: 'transparent',
                  border: 'none',
                  padding: '1rem',
                  outline: 'none',
                  resize: 'vertical',
                  lineHeight: '1.5',
                  color: '#c9d1d9'
                }} 
              />
            </div>
            {isDragging && (
              <div style={{
                position: 'absolute', inset: 0, background: 'rgba(59,130,246,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', borderRadius: '8px', backdropFilter: 'blur(2px)'
              }}>
                <div style={{ background: '#3b82f6', color: '#fff', padding: '0.5rem 1rem', borderRadius: '20px', fontWeight: 'bold' }}>Drop JSON or Image File</div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '1rem' }}>
            <button type="button" className="auth-btn secondary" onClick={validateJSON}>Validate JSON</button>
            <button type="submit" className="auth-btn" disabled={busy}>{busy ? 'Saving...' : 'Save Page'}</button>
            {isEditing && <button type="button" className="auth-btn secondary" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
      </div>

      <div className="as-card">
        <h4 className="as-section-title">Created Pages</h4>
        {pages.length === 0 ? <p className="as-muted">No custom pages created yet.</p> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {pages.map(p => (
              <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: '8px' }}>
                <div>
                  <strong>{p.title}</strong> <span style={{ opacity: 0.5 }}>/p/{p.id}</span>
                  <div style={{ fontSize: '0.8rem', opacity: 0.7, marginTop: '4px' }}>Visibility: {p.visibility}</div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="as-btn secondary" onClick={() => window.open(`/p/${p.id}`, '_blank')} title="View"><Eye size={14} /></button>
                  <button className="as-btn secondary" onClick={() => handleEdit(p)} title="Edit"><Settings size={14} /></button>
                  <button className="as-btn secondary" onClick={() => handleToggleHide(p)} title="Toggle Hidden">{p.visibility === 'hidden' ? <Eye size={14} /> : <EyeOff size={14} />}</button>
                  <button className="as-btn" style={{ color: '#ef4444', borderColor: '#ef4444' }} onClick={() => handleDelete(p.id)} title="Delete"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Test Data Tab
──────────────────────────────────────────────────────────────*/
function newSection() {
  return {
    id: `sec_${Date.now()}`,
    name: '',
    date: '',
    totalMarks: 0,
    status: 'predicted',
    subsections: [{ name: '', chapters: [''] }],
  };
}

function TestDataTab() {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedSec, setExpandedSec] = useState(null);
  // rawChapters: { 'sIdx_subIdx': string } — keeps the live textarea text
  // so Enter/space aren't eaten by array conversion on every keystroke.
  const [rawChapters, setRawChapters] = useState({});

  useEffect(() => {
    getTestData().then(d => {
      const initial = d || {
        visible: false,
        testName: '',
        description: '',
        dateFrom: '',
        dateTo: '',
        period: '',
        sections: [],
      };
      setConfig(initial);
      // Pre-populate rawChapters from loaded data
      const raw = {};
      (initial.sections || []).forEach((sec, sIdx) => {
        (sec.subsections || []).forEach((sub, subIdx) => {
          raw[`${sIdx}_${subIdx}`] = (sub.chapters || []).join('\n');
        });
      });
      setRawChapters(raw);
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  function update(key, val) {
    setConfig(prev => ({ ...prev, [key]: val }));
  }

  function updateSection(idx, key, val) {
    setConfig(prev => {
      const sections = prev.sections.map((s, i) => i === idx ? { ...s, [key]: val } : s);
      return { ...prev, sections };
    });
  }

  function updateSubsection(sIdx, subIdx, key, val) {
    setConfig(prev => {
      const sections = prev.sections.map((s, i) => {
        if (i !== sIdx) return s;
        const subsections = s.subsections.map((sub, j) => j === subIdx ? { ...sub, [key]: val } : sub);
        return { ...s, subsections };
      });
      return { ...prev, sections };
    });
  }

  function addSubsection(sIdx) {
    setConfig(prev => {
      const sections = prev.sections.map((s, i) => {
        if (i !== sIdx) return s;
        return { ...s, subsections: [...(s.subsections || []), { name: '', chapters: [''] }] };
      });
      return { ...prev, sections };
    });
  }

  function removeSubsection(sIdx, subIdx) {
    setConfig(prev => {
      const sections = prev.sections.map((s, i) => {
        if (i !== sIdx) return s;
        return { ...s, subsections: s.subsections.filter((_, j) => j !== subIdx) };
      });
      return { ...prev, sections };
    });
  }

  function setChapters(sIdx, subIdx, raw) {
    // Just store the raw text — don't parse yet (preserves Enter/spaces while typing)
    setRawChapters(prev => ({ ...prev, [`${sIdx}_${subIdx}`]: raw }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      // Before saving, flush all raw textarea text into config chapters arrays
      const finalConfig = {
        ...config,
        sections: (config.sections || []).map((sec, sIdx) => ({
          ...sec,
          subsections: (sec.subsections || []).map((sub, subIdx) => {
            const key = `${sIdx}_${subIdx}`;
            const raw = rawChapters[key];
            return raw !== undefined
              ? { ...sub, chapters: raw.split('\n').map(c => c.trim()).filter(Boolean) }
              : sub;
          }),
        })),
      };
      await saveTestData(finalConfig);
      // Sync config state to match what was saved
      setConfig(finalConfig);
      alert('Saved successfully!');
    } catch (err) {
      console.error(err);
      alert('Failed to save: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="as-muted">Loading…</p>;

  return (
    <div style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

      {/* Visibility toggle */}
      <div className="td-admin-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>Show on Dashboard</h3>
            <p className="as-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.82rem' }}>
              When off, the test card is hidden from all students.
            </p>
          </div>
          <button
            className={`td-toggle-btn ${config.visible ? 'on' : 'off'}`}
            onClick={() => update('visible', !config.visible)}
          >
            {config.visible ? <ToggleRight size={28} /> : <ToggleLeft size={28} />}
          </button>
        </div>
      </div>

      {/* Basic info */}
      <div className="td-admin-card">
        <h3 className="td-admin-card-title">Basic Info</h3>
        <div className="td-admin-field">
          <label className="td-admin-label">Test Name</label>
          <input className="td-admin-input" value={config.testName} onChange={e => update('testName', e.target.value)} placeholder="e.g. Unit Test 1" />
        </div>
        <div className="td-admin-field">
          <label className="td-admin-label">Short Description (shown on dashboard card)</label>
          <textarea className="td-admin-input td-admin-textarea" rows={2} value={config.description} onChange={e => update('description', e.target.value)} placeholder="e.g. First unit test covering all subjects" />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div className="td-admin-field">
            <label className="td-admin-label">From Date</label>
            <input className="td-admin-input" type="date" value={config.dateFrom} onChange={e => update('dateFrom', e.target.value)} />
          </div>
          <div className="td-admin-field">
            <label className="td-admin-label">To Date</label>
            <input className="td-admin-input" type="date" value={config.dateTo} onChange={e => update('dateTo', e.target.value)} />
          </div>
        </div>
        <div className="td-admin-field">
          <label className="td-admin-label">Timing / Period</label>
          <input className="td-admin-input" value={config.period} onChange={e => update('period', e.target.value)} placeholder="e.g. 9:00 AM – 11:00 AM" />
        </div>
      </div>

      {/* Sections */}
      <div className="td-admin-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h3 className="td-admin-card-title" style={{ margin: 0 }}>Sections / Subjects</h3>
          <button
            className="auth-btn secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.85rem', fontSize: '0.85rem' }}
            onClick={() => {
              const sec = newSection();
              setConfig(prev => ({ ...prev, sections: [...(prev.sections || []), sec] }));
              setExpandedSec(sec.id);
            }}
          >
            <Plus size={14} /> Add Section
          </button>
        </div>

        {(!config.sections || config.sections.length === 0) && (
          <p className="as-muted">No sections yet. Click "Add Section" to begin.</p>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {(config.sections || []).map((sec, sIdx) => (
            <div key={sec.id} className="td-admin-section-row">
              {/* Section collapse toggle */}
              <div
                className="td-admin-section-header"
                onClick={() => setExpandedSec(expandedSec === sec.id ? null : sec.id)}
              >
                <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  {sec.name || <em style={{ color: 'var(--text-muted)' }}>Unnamed section</em>}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>FM {sec.totalMarks || 0}</span>
                  <button
                    onClick={e => { e.stopPropagation(); setConfig(prev => ({ ...prev, sections: prev.sections.filter((_, i) => i !== sIdx) })); }}
                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', display: 'flex' }}
                    title="Delete section"
                  >
                    <Trash2 size={14} />
                  </button>
                  {expandedSec === sec.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </div>
              </div>

              {expandedSec === sec.id && (
                <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div className="td-admin-field">
                      <label className="td-admin-label">Section Name</label>
                      <input className="td-admin-input" value={sec.name} onChange={e => updateSection(sIdx, 'name', e.target.value)} placeholder="e.g. Science" />
                    </div>
                    <div className="td-admin-field">
                      <label className="td-admin-label">Exam Date</label>
                      <input className="td-admin-input" type="date" value={sec.date} onChange={e => updateSection(sIdx, 'date', e.target.value)} />
                    </div>
                    <div className="td-admin-field">
                      <label className="td-admin-label">Full Marks (FM)</label>
                      <input className="td-admin-input" type="number" min="0" value={sec.totalMarks} onChange={e => updateSection(sIdx, 'totalMarks', Number(e.target.value))} />
                    </div>
                    <div className="td-admin-field">
                      <label className="td-admin-label">Syllabus Status</label>
                      <select className="td-admin-input" value={sec.status} onChange={e => updateSection(sIdx, 'status', e.target.value)}>
                        <option value="predicted">Predicted</option>
                        <option value="accurate">Confirmed / Accurate</option>
                      </select>
                    </div>
                  </div>

                  {/* Subsections */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <label className="td-admin-label">Subsections &amp; Chapters</label>
                      <button
                        onClick={() => addSubsection(sIdx)}
                        style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                      >
                        <Plus size={12} /> Add subsection
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      {(sec.subsections || []).map((sub, subIdx) => (
                        <div key={subIdx} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '0.75rem' }}>
                          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', alignItems: 'center' }}>
                            <input
                              className="td-admin-input"
                              style={{ flex: 1, marginBottom: 0 }}
                              value={sub.name}
                              onChange={e => updateSubsection(sIdx, subIdx, 'name', e.target.value)}
                              placeholder="Subsection name (e.g. Physics) — leave blank for none"
                            />
                            {(sec.subsections || []).length > 1 && (
                              <button
                                onClick={() => removeSubsection(sIdx, subIdx)}
                                style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', display: 'flex', flexShrink: 0 }}
                              >
                                <X size={14} />
                              </button>
                            )}
                          </div>
                          <label className="td-admin-label">Chapters (one per line)</label>
                          <textarea
                            className="td-admin-input td-admin-textarea"
                            rows={5}
                            value={rawChapters[`${sIdx}_${subIdx}`] ?? (sub.chapters || []).join('\n')}
                            onChange={e => setChapters(sIdx, subIdx, e.target.value)}
                            placeholder={'Chapter 1: Light\nChapter 2: Electricity\nChapter 3: Magnetic Effects'}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Save button */}
      <button
        className="auth-btn primary"
        onClick={handleSave}
        disabled={saving}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', padding: '0.85rem' }}
      >
        <Save size={16} /> {saving ? 'Saving…' : 'Save Test Data'}
      </button>
    </div>
  );
}


/* ─────────────────────────────────────────────────────────────
   Universal Test Tab
──────────────────────────────────────────────────────────────*/
function UniversalTestTab() {
  const [activeSubject, setActiveSubject] = useState('SCIENCE');
  const [syllabusText, setSyllabusText] = useState('');
  const [syllabusLoading, setSyllabusLoading] = useState(false);
  
  const [busy, setBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [pendingUpload, setPendingUpload] = useState(null);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pastedJson, setPastedJson] = useState("");
  const [uploadType, setUploadType] = useState('questionBank');

  const [apiUploads, setApiUploads] = useState([]);
  const [analyticsSubject, setAnalyticsSubject] = useState('SCIENCE');
  const [analyticsChapter, setAnalyticsChapter] = useState('');
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  useEffect(() => {
    async function loadApiUploads() {
      try {
        const { fetchUniversalApiUploads } = await import('../services/testGenerationService');
        const uploads = await fetchUniversalApiUploads();
        setApiUploads(uploads);
      } catch (e) {
        console.error(e);
      }
    }
    loadApiUploads();
  }, []);

  useEffect(() => {
    async function loadSyllabus() {
      setSyllabusLoading(true);
      try {
        const { fetchActiveSyllabus } = await import('../services/testGenerationService');
        const chapterIds = await fetchActiveSyllabus(activeSubject);
        setSyllabusText(chapterIds.join(', '));
      } catch (e) {
        console.error(e);
      } finally {
        setSyllabusLoading(false);
      }
    }
    loadSyllabus();
  }, [activeSubject]);

  const handleUpdateSyllabus = async () => {
    if (!window.confirm(`Update active syllabus for ${activeSubject}?`)) return;
    setBusy(true);
    try {
      const { uploadActiveSyllabus } = await import('../services/testGenerationService');
      const chapterIdsArray = syllabusText.split(',').map(s => s.trim()).filter(Boolean);
      await uploadActiveSyllabus(activeSubject, chapterIdsArray);
      alert('Syllabus updated successfully!');
    } catch (e) {
      alert('Failed to update syllabus: ' + e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }
  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  }
  const getFriendlyTitle = (chapterId) => {
    if (!chapterId) return 'Untitled Test';
    for (const sec of syllabusData) {
      for (const sub of sec.subjects) {
        for (const chap of sub.chapters) {
          if (chap.chapterId === chapterId) {
            return `${sub.subjectName} - ${chap.chapterName} Subjective Test`;
          }
        }
      }
    }
    return `${chapterId} Upload`;
  }
  const handlePastedJson = () => {
    if (!pastedJson.trim()) return alert("Please paste some JSON code first.");
    setBusy(true);
    try {
      let json = JSON.parse(pastedJson);
      
      if (Array.isArray(json) && json.length > 0 && (json[0].question || json[0].text || json[0].answerSteps || json[0].options)) {
        json = {
          chapterId: json[0].chapterId || 'Unknown',
          subjectId: json[0].subjectId || 'Unknown',
          sectionId: json[0].sectionId || 'Unknown',
          title: getFriendlyTitle(json[0].chapterId),
          questions: json.map(q => {
            if (q.question && !q.text) q.text = q.question;
            return q;
          })
        };
      }
      
      let sampleQuestions = [];
      if (Array.isArray(json)) {
        if (json[0] && Array.isArray(json[0].questions)) {
          sampleQuestions = json[0].questions;
        } else if (json[0] && (json[0].question || json[0].text)) {
          sampleQuestions = json;
        }
      } else if (json.questions) {
        sampleQuestions = json.questions;
      }

      if (sampleQuestions.length > 0 && uploadType !== 'termPractice' && uploadType !== 'questionBank') {
        const sample = sampleQuestions[0];
        if (!!sample.answerSteps) setUploadType('subjective');
        else setUploadType('objective');
      }
      
      let summary = [];
      const computeMarks = (questions) => {
        let b = {1:0, 2:0, 3:0, 4:0, 5:0};
        if (Array.isArray(questions)) {
          questions.forEach(q => {
            if (q.marks) b[q.marks] = (b[q.marks] || 0) + 1;
          });
        }
        return b;
      };

      if (Array.isArray(json)) {
        summary = json.map(test => ({
          chapterId: test.chapterId || test.subjectId || 'Unknown',
          title: test.title || getFriendlyTitle(test.chapterId || test.subjectId),
          count: Array.isArray(test.questions) ? test.questions.length : 0,
          marksBreakdown: computeMarks(test.questions)
        }));
      } else {
        summary = [{
          chapterId: json.chapterId || json.subjectId || 'Unknown',
          title: json.title || json.chapterId || json.subjectId || 'Untitled',
          count: Array.isArray(json.questions) ? json.questions.length : 0,
          marksBreakdown: computeMarks(json.questions)
        }];
      }
      
      setPendingUpload({
        data: json,
        summary: summary,
        totalQuestions: summary.reduce((acc, curr) => acc + curr.count, 0)
      });
      setShowPasteModal(false);
      setPastedJson('');
    } catch (err) {
      alert("Failed to parse JSON: " + err.message);
    } finally {
      setBusy(false);
    }
  }
  const handleFile = async (file) => {
    if (!file) return;
    if (file.type !== "application/json" && !file.name.endsWith(".json")) {
      return alert("Please upload a valid JSON file.");
    }
    setBusy(true);
    try {
      const text = await file.text();
      let json = JSON.parse(text);
      
      // Auto-wrap if it's an array of questions rather than a test object/array of tests
      if (Array.isArray(json) && json.length > 0 && (json[0].question || json[0].text || json[0].answerSteps || json[0].options)) {
        json = {
          chapterId: json[0].chapterId || 'Unknown',
          subjectId: json[0].subjectId || 'Unknown',
          sectionId: json[0].sectionId || 'Unknown',
          title: getFriendlyTitle(json[0].chapterId),
          questions: json.map(q => {
            if (q.question && !q.text) {
              q.text = q.question;
            }
            return q;
          })
        };
      }
      
      let sampleQuestions = [];
      if (Array.isArray(json)) {
        if (json[0] && Array.isArray(json[0].questions)) {
          sampleQuestions = json[0].questions;
        } else if (json[0] && (json[0].question || json[0].text)) {
          sampleQuestions = json;
        }
      } else if (json.questions) {
        sampleQuestions = json.questions;
      }

      if (sampleQuestions.length > 0) {
        const sample = sampleQuestions[0];
        const isSubjectiveData = !!sample.answerSteps;
        const isObjectiveData = !!sample.options;
        
        if (uploadType === 'subjective' && isObjectiveData && !isSubjectiveData) {
          setBusy(false);
          return alert("Format Mismatch: You are trying to upload an Objective JSON (contains options) but you selected Subjective upload!");
        }
        if (uploadType === 'objective' && isSubjectiveData && !isObjectiveData) {
          setBusy(false);
          return alert("Format Mismatch: You are trying to upload a Subjective JSON (contains answerSteps) but you selected Objective upload!");
        }
      }
      
      let summary = [];
      const computeMarks = (questions) => {
        let b = {1:0, 2:0, 3:0, 4:0, 5:0};
        if (Array.isArray(questions)) {
          questions.forEach(q => {
            if (q.marks) b[q.marks] = (b[q.marks] || 0) + 1;
          });
        }
        return b;
      };

      if (Array.isArray(json)) {
        summary = json.map(test => ({
          chapterId: test.chapterId || test.subjectId || 'Unknown',
          title: test.title || getFriendlyTitle(test.chapterId || test.subjectId),
          count: Array.isArray(test.questions) ? test.questions.length : 0,
          marksBreakdown: computeMarks(test.questions)
        }));
      } else {
        summary = [{
          chapterId: json.chapterId || json.subjectId || 'Unknown',
          title: json.title || json.chapterId || json.subjectId || 'Untitled',
          count: Array.isArray(json.questions) ? json.questions.length : 0,
          marksBreakdown: computeMarks(json.questions)
        }];
      }
      
      setPendingUpload({
        data: json,
        summary: summary,
        totalQuestions: summary.reduce((acc, curr) => acc + curr.count, 0)
      });
    } catch (err) {
      alert("Failed to parse JSON file: " + err.message);
    } finally {
      setBusy(false);
    }
  }
  const confirmUpload = async () => {
    if (!pendingUpload) return;
    setBusy(true);
    try {
      if (uploadType === 'subjective') {
        await uploadSubjectiveTestJSON(pendingUpload.data);
      } else if (uploadType === 'termPractice') {
        await uploadTermPracticeTest(pendingUpload.data);
      } else if (uploadType === 'questionBank') {
        const { uploadQuestionBankJSON } = await import('../services/testGenerationService');
        await uploadQuestionBankJSON(pendingUpload.data.questions || pendingUpload.data);
      } else {
        await uploadTestJSON(pendingUpload.data);
      }
      alert(`${uploadType === 'subjective' ? 'Subjective Test' : uploadType === 'termPractice' ? 'Term Practice Set' : uploadType === 'questionBank' ? 'Universal Question Bank' : 'Objective Test'} uploaded successfully!`);
      setPendingUpload(null);
    } catch (err) {
      alert("Failed to upload test: " + err.message);
    } finally {
      setBusy(false);
    }
  }
  const handleConfirmApiUpload = async (upload) => {
    if (!window.confirm('Are you sure you want to push this AI upload to the Universal Question Bank?')) return;
    setBusy(true);
    try {
      const { confirmUniversalUpload, fetchUniversalApiUploads } = await import('../services/testGenerationService');
      await confirmUniversalUpload(upload.id, upload.payloadString ? JSON.parse(upload.payloadString) : upload.payload);
      alert('Upload confirmed and pushed to question bank!');
      const updated = await fetchUniversalApiUploads();
      setApiUploads(updated);
    } catch (e) {
      alert('Failed to confirm upload: ' + e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadAnalytics = async () => {
    setAnalyticsLoading(true);
    try {
      const { fetchSubjectAnalytics } = await import('../services/testGenerationService');
      const data = await fetchSubjectAnalytics(analyticsSubject);
      setAnalyticsData(data);
    } catch (e) {
      alert('Failed to load analytics: ' + e.message);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  return (
    <div>

      <div className="as-card" style={{marginBottom: '2rem'}}>
        <h4 className="as-section-title"><Globe size={15} /> Manage Universal Syllabus</h4>
        <p className="as-muted" style={{marginBottom: '1rem'}}>
          Define which chapters are active for each subject. The dynamic test generator will only pull questions from these chapters.
        </p>
        <div style={{display: 'flex', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap'}}>
          {['SCIENCE', 'MATH', 'SST', 'ENGLISH', 'HINDI', 'IT'].map(sub => (
             <label key={sub} style={{display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', color: '#fff'}}>
               <input type="radio" name="activeSubject" value={sub} checked={activeSubject === sub} onChange={() => setActiveSubject(sub)} />
               {sub}
             </label>
          ))}
        </div>
        
        <div style={{display: 'flex', flexDirection: 'column', gap: '1rem'}}>
          <textarea 
            className="as-input"
            rows={4}
            placeholder="Enter Chapter IDs separated by commas (e.g. sci-0-c1, sci-0-c2)"
            value={syllabusText}
            onChange={e => setSyllabusText(e.target.value)}
            disabled={syllabusLoading}
          />
          <button className="auth-btn primary" onClick={handleUpdateSyllabus} disabled={busy || syllabusLoading} style={{alignSelf: 'flex-start'}}>
            Update Syllabus
          </button>
        </div>
      </div>

      <div className="as-card">
        <h4 className="as-section-title"><BookOpen size={15} /> Upload Chapter Test / Practice Set</h4>
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem', color: '#fff', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input type="radio" name="uploadType" value="objective" checked={uploadType === 'objective'} onChange={() => setUploadType('objective')} />
            Objective (MCQ)
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input type="radio" name="uploadType" value="subjective" checked={uploadType === 'subjective'} onChange={() => setUploadType('subjective')} />
            Subjective
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input type="radio" name="uploadType" value="termPractice" checked={uploadType === 'termPractice'} onChange={() => setUploadType('termPractice')} />
            Term Practice Set
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: '#10b981', fontWeight: 'bold' }}>
            <input type="radio" name="uploadType" value="questionBank" checked={uploadType === 'questionBank'} onChange={() => setUploadType('questionBank')} />
            Universal Question Bank
          </label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <p className="as-muted" style={{ margin: 0 }}>Upload a valid JSON file containing subjectId/chapterId, title, and a questions array.</p>
          <button className="auth-btn" onClick={() => setShowPasteModal(true)} disabled={busy} style={{ background: 'rgba(251, 191, 36, 0.1)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.3)', padding: '0.5rem 1rem' }}>Paste JSON Instead</button>
        </div>
        
        {pendingUpload ? (
          <div style={{ marginTop: '1rem', background: 'rgba(255,255,255,0.05)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <h5 style={{ margin: '0 0 0.5rem 0', color: '#fbbf24', fontSize: '1.05rem' }}>Upload Summary</h5>
            <p className="as-muted" style={{ margin: '0 0 1rem 0' }}>Total {pendingUpload.totalQuestions} questions will be added across {pendingUpload.summary.length} chapters.</p>
            <ul style={{ paddingLeft: '1.5rem', margin: '0 0 1.5rem 0', color: '#e2e8f0', fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              {pendingUpload.summary.map((item, idx) => (
                <li key={idx}>
                  <strong>{item.title}</strong> ({item.chapterId}): <span style={{color: '#10b981', fontWeight: 600}}>+{item.count}</span> questions
                  {uploadType === 'subjective' && item.marksBreakdown && (
                    <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '4px' }}>
                      <span style={{ marginRight: '8px' }}>1M: <strong>{item.marksBreakdown[1] || 0}</strong></span>
                      <span style={{ marginRight: '8px' }}>2M: <strong>{item.marksBreakdown[2] || 0}</strong></span>
                      <span style={{ marginRight: '8px' }}>3M: <strong>{item.marksBreakdown[3] || 0}</strong></span>
                      <span style={{ marginRight: '8px' }}>4M: <strong>{item.marksBreakdown[4] || 0}</strong></span>
                      <span>5M: <strong>{item.marksBreakdown[5] || 0}</strong></span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <div style={{ display: 'flex', gap: '1rem' }}>
              <button className="auth-btn primary" onClick={confirmUpload} disabled={busy}>Approve & Upload</button>
              <button className="auth-btn" onClick={() => setPendingUpload(null)} disabled={busy} style={{ background: 'transparent', border: '1px solid var(--border)' }}>Cancel</button>
            </div>
          </div>
        ) : (
          <div 
            onDragEnter={handleDrag} 
            onDragLeave={handleDrag} 
            onDragOver={handleDrag} 
            onDrop={handleDrop}
            style={{
              background: dragActive ? 'rgba(251, 191, 36, 0.1)' : 'rgba(255,255,255,0.03)', 
              padding: '3rem 1rem', 
              borderRadius: '12px', 
              border: `2px dashed ${dragActive ? '#fbbf24' : 'rgba(255,255,255,0.2)'}`,
              width: '100%',
              textAlign: 'center',
              transition: 'all 0.2s',
              position: 'relative'
            }}
          >
            <div style={{ pointerEvents: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', color: dragActive ? '#fbbf24' : '#e2e8f0' }}>
              <FileText size={32} style={{ opacity: 0.8 }} />
              <div style={{ fontWeight: 600, fontSize: '1.1rem' }}>Drag & Drop your JSON file here</div>
              <div style={{ fontSize: '0.9rem', color: 'rgba(255,255,255,0.5)' }}>or click to browse</div>
            </div>
            <input 
              type="file" 
              accept=".json" 
              disabled={busy}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleFile(e.target.files[0]);
                }
                e.target.value = '';
              }}
              style={{ 
                position: 'absolute',
                top: 0, left: 0, width: '100%', height: '100%',
                opacity: 0, cursor: 'pointer'
              }} 
            />
          </div>
        )}
        {busy && <div style={{ color: '#fbbf24', marginTop: '1rem', fontSize: '0.9rem', textAlign: 'center' }}>Processing test... Please wait.</div>}
      </div>
      {showPasteModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100000, padding: '1rem' }}>
          <div style={{ background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '16px', padding: '2rem', width: '100%', maxWidth: '700px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h3 style={{ color: '#fff', margin: 0 }}>Paste Test JSON</h3>
            <p style={{ color: 'rgba(255,255,255,0.6)', margin: 0, fontSize: '0.9rem' }}>Paste your raw objective or subjective JSON code here. The system will auto-detect the type.</p>
            <textarea 
              value={pastedJson}
              onChange={e => setPastedJson(e.target.value)}
              placeholder="Paste JSON here..."
              style={{ width: '100%', height: '300px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '1rem', color: '#fff', fontFamily: 'monospace', resize: 'vertical' }}
            />
            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
              <button className="auth-btn" onClick={() => { setShowPasteModal(false); setPastedJson(''); }} style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.2)' }}>Cancel</button>
              <button className="auth-btn primary" onClick={handlePastedJson} disabled={busy}>Proceed</button>
            </div>
          </div>
        </div>
      )}

      {/* API Uploads Manager */}
      <div className="as-card" style={{ marginTop: '2rem' }}>
        <h4 className="as-section-title"><Globe size={15} /> Pending API Uploads</h4>
        <p className="as-muted" style={{ marginBottom: '1rem' }}>Review and confirm practice sets uploaded by the AI agent via the API.</p>
        
        {apiUploads.length === 0 ? (
          <div style={{ color: '#94a3b8', fontStyle: 'italic' }}>No API uploads found.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {apiUploads.map(up => (
              <div key={up.id} style={{ background: 'rgba(255,255,255,0.05)', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h5 style={{ margin: '0 0 0.5rem 0', color: '#fff' }}>{up.title || 'Untitled'}</h5>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#94a3b8' }}>
                    Subject: {up.subjectId} | Chapter: {up.chapterId} | Questions: {up.totalQuestions}
                  </p>
                  {up.marksBreakdown && (
                    <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '4px' }}>
                      <span style={{ marginRight: '8px' }}>1M: <strong>{up.marksBreakdown[1] || 0}</strong></span>
                      <span style={{ marginRight: '8px' }}>2M: <strong>{up.marksBreakdown[2] || 0}</strong></span>
                      <span style={{ marginRight: '8px' }}>3M: <strong>{up.marksBreakdown[3] || 0}</strong></span>
                      <span style={{ marginRight: '8px' }}>4M: <strong>{up.marksBreakdown[4] || 0}</strong></span>
                      <span>5M: <strong>{up.marksBreakdown[5] || 0}</strong></span>
                    </div>
                  )}
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: up.status === 'confirmed' ? '#10b981' : '#fbbf24', textTransform: 'uppercase', fontWeight: 'bold' }}>
                    Status: {up.status}
                  </p>
                </div>
                {up.status !== 'confirmed' && (
                  <button className="auth-btn primary" onClick={() => handleConfirmApiUpload(up)} disabled={busy} style={{ background: '#10b981', padding: '0.5rem 1rem', fontSize: '0.9rem' }}>
                    Confirm & Push
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Subject & Syllabus Analytics */}
      <div className="as-card" style={{ marginTop: '2rem' }}>
        <h4 className="as-section-title"><BookOpen size={15} /> Subject & Syllabus Analytics</h4>
        <p className="as-muted" style={{ marginBottom: '1rem' }}>Check total uploaded questions in the subject and see the breakdown for questions matching the active syllabus.</p>
        
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <select 
            className="as-input" 
            value={analyticsSubject} 
            onChange={e => setAnalyticsSubject(e.target.value)} 
            style={{ width: '200px' }}
          >
            {['SCIENCE', 'MATH', 'SST', 'ENGLISH', 'HINDI', 'IT'].map(sub => (
              <option key={sub} value={sub}>{sub}</option>
            ))}
          </select>
          <button className="auth-btn" onClick={handleLoadAnalytics} disabled={analyticsLoading} style={{ background: 'rgba(255,255,255,0.1)' }}>
            {analyticsLoading ? 'Loading...' : 'Check Analytics'}
          </button>
        </div>

        {analyticsData && (
          <div style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid rgba(16,185,129,0.2)', padding: '1.5rem', borderRadius: '8px' }}>
            <h5 style={{ margin: '0 0 1rem 0', color: '#10b981', fontSize: '1.1rem' }}>Results for {analyticsSubject}</h5>
            
            <div style={{ display: 'flex', gap: '2rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
              <div>
                <p style={{ margin: '0 0 0.25rem 0', color: '#94a3b8', fontSize: '0.9rem' }}>Total Questions in Subject</p>
                <div style={{ color: '#fff', fontSize: '1.5rem', fontWeight: 'bold' }}>{analyticsData.totalSubjectQuestions}</div>
              </div>
              <div>
                <p style={{ margin: '0 0 0.25rem 0', color: '#94a3b8', fontSize: '0.9rem' }}>Questions Matching Active Syllabus</p>
                <div style={{ color: '#fbbf24', fontSize: '1.5rem', fontWeight: 'bold' }}>
                  {analyticsData.totalSyllabusQuestions} 
                  <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 'normal', marginLeft: '0.5rem' }}>
                    (from {analyticsData.activeChaptersCount} active chapters)
                  </span>
                </div>
              </div>
            </div>
            
            <h6 style={{ margin: '0 0 0.75rem 0', color: '#e2e8f0', fontSize: '0.95rem' }}>Active Syllabus Breakdown by Marks:</h6>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.5rem', textAlign: 'center' }}>
              {[1, 2, 3, 4, 5].map(m => (
                <div key={m} style={{ background: 'rgba(255,255,255,0.05)', padding: '0.75rem', borderRadius: '6px' }}>
                  <div style={{ color: '#94a3b8', fontSize: '0.85rem', marginBottom: '4px' }}>{m} Mark</div>
                  <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '1.3rem' }}>{analyticsData.marksBreakdown[m] || 0}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Star Batch Tab
──────────────────────────────────────────────────────────────*/
function StarBatchTab() {
  const [config, setConfig] = useState(null);
  const [trackingConfig, setTrackingConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [newCode, setNewCode] = useState('');
  const [rollInput, setRollInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState([]);
  const [allBankTests, setAllBankTests] = useState([]);
  const [allSubjectiveTests, setAllSubjectiveTests] = useState([]);
  const [usersMap, setUsersMap] = useState({});
  const [testsMap, setTestsMap] = useState({});
  
  const [expandedBankSections, setExpandedBankSections] = useState({});
  const [expandedBankSubjects, setExpandedBankSubjects] = useState({});

  const toggleBankSection = (secId) => setExpandedBankSections(p => ({ ...p, [secId]: !p[secId] }));
  const toggleBankSubject = (subId) => setExpandedBankSubjects(p => ({ ...p, [subId]: !p[subId] }));

;

;

;

;

;

;

  useEffect(() => {
    loadConfig();
  }, []);

  function loadConfig() {
    setLoading(true);
    Promise.all([
      getStarBatchConfig(),
      getAllTestAttempts(),
      getAllSubjectiveTestAttempts(),
      getAllUsers(),
      getAllTests(),
      getTrackingConfig(),
      getAllSubjectiveTests()
    ]).then(([c, objAtts, subjAtts, usersList, allTests, trkConfig, subTests]) => {
      setConfig(c);
      setNewCode(c.code);
      
      const allAtts = [...objAtts.map(a => ({...a, type: 'objective'})), ...subjAtts.map(a => ({...a, type: 'subjective'}))];
      allAtts.sort((a, b) => {
        const timeA = typeof a.createdAt?.toMillis === 'function' ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
        const timeB = typeof b.createdAt?.toMillis === 'function' ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
        return timeB - timeA;
      });
      setAttempts(allAtts);
      
      setAllBankTests(allTests);
      setTrackingConfig(trkConfig);
      setAllSubjectiveTests(subTests || []);
      
      const uMap = {};
      usersList.forEach(u => {
        const name = u.name || String(u.rollNo);
        if (u.id) uMap[u.id] = name;
        if (u.phone) uMap[u.phone] = name;
      });
      setUsersMap(uMap);
      
      const tMap = {};
      allTests.forEach(t => tMap[t.id] = t.title);
      setTestsMap(tMap);
    }).catch(e => console.error(e)).finally(() => setLoading(false));
  }

  async function handleSetCode() {
    if (!/^\d{4}$/.test(newCode)) return alert("Code must be exactly 4 digits (0-9 only).");
    setBusy(true);
    try {
      await setStarBatchCode(newCode);
      alert('Code updated');
      loadConfig();
    } catch(e) { alert(e.message); }
    finally { setBusy(false); }
  }

  async function handleAddStudent(e) {
    e.preventDefault();
    if (!rollInput) return;
    setBusy(true);
    try {
      await addInternalStudent(rollInput);
      setRollInput('');
    } catch(e) {
      // addInternalStudent may throw even after successfully writing to the
      // allow-list (e.g. "no matching user found yet") — always reload so
      // the UI reflects what was actually persisted, not just clean success.
      alert(e.message);
    } finally {
      loadConfig();
      setBusy(false);
    }
  }

  async function handleRemove(roll) {
    if (!window.confirm(`Remove roll ${roll} from Star Batch?`)) return;
    setBusy(true);
    try {
      await removeInternalStudent(roll);
    } catch(e) {
      alert(e.message);
    } finally {
      loadConfig();
      setBusy(false);
    }
  }

  if (loading) return <p className="as-muted">Loading...</p>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="as-card">
        <h4 className="as-section-title"><KeyRound size={15} /> 4-Digit Access Code</h4>
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
          <input className="as-input" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={4} value={newCode} onChange={e => setNewCode(e.target.value.replace(/\D/g, '').slice(0, 4))} style={{ width: 100 }} />
          <button className="auth-btn primary" onClick={handleSetCode} disabled={busy}>Update Code</button>
        </div>
      </div>
      
      <div className="as-card">
        <h4 className="as-section-title"><Star size={15} /> Internal Students</h4>
        <p className="as-muted" style={{ marginBottom: '0.75rem', fontSize: '0.85rem' }}>
          These students bypass the Access Code check and always see the Star Batch.
        </p>
        <form onSubmit={handleAddStudent} style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', marginBottom: '1rem' }}>
          <input className="as-input" type="number" placeholder="Roll No." value={rollInput} onChange={e => setRollInput(e.target.value)} style={{ width: 120 }} />
          <button className="auth-btn" type="submit" disabled={busy}>Add Student</button>
        </form>
        
        {config?.internalRolls?.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {config.internalRolls.map(r => (
              <span key={r} style={{ background: 'rgba(251, 191, 36, 0.1)', color: '#fbbf24', padding: '0.2rem 0.5rem', borderRadius: 4, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                Roll {r}
                <button onClick={() => handleRemove(r)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0 }}><X size={12}/></button>
              </span>
            ))}
          </div>
        ) : (
          <p className="as-muted">No internal students added.</p>
        )}
      </div>



      <div className="as-card">
        <h4 className="as-section-title"><BookOpen size={15} /> Question Bank Status</h4>
        <p className="as-muted" style={{ marginBottom: '1rem' }}>See exactly how many questions are in the bank for each chapter.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {(() => {
            const questionCountsByChapter = {};
            const subjectiveCountsByChapter = {};
            
            allBankTests.forEach(test => {
              if (test.chapterId && test.questions) {
                questionCountsByChapter[test.chapterId] = (questionCountsByChapter[test.chapterId] || 0) + test.questions.length;
              }
            });
            
            allSubjectiveTests.forEach(test => {
              if (test.chapterId && test.questions) {
                subjectiveCountsByChapter[test.chapterId] = (subjectiveCountsByChapter[test.chapterId] || 0) + test.questions.length;
              }
            });
            
            return syllabusData.map(sec => (
              <div key={sec.sectionId} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                <div 
                  onClick={() => toggleBankSection(sec.sectionId)}
                  style={{ padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', cursor: 'pointer', fontWeight: 600, color: '#f1f5f9' }}
                >
                  {sec.sectionName}
                  {expandedBankSections[sec.sectionId] ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </div>
                
                {expandedBankSections[sec.sectionId] && (
                  <div style={{ borderTop: '1px solid var(--border)', background: 'rgba(0,0,0,0.2)' }}>
                    {sec.subjects.map(sub => (
                      <div key={sub.subjectId}>
                        <div 
                          onClick={() => toggleBankSubject(sub.subjectId)}
                          style={{ padding: '0.75rem 1rem 0.75rem 2rem', display: 'flex', justifyContent: 'space-between', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.02)', color: '#e2e8f0' }}
                        >
                          {sub.subjectName}
                          {expandedBankSubjects[sub.subjectId] ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </div>
                        
                        {expandedBankSubjects[sub.subjectId] && (
                          <div style={{ padding: '0.5rem 1rem 0.5rem 3rem', display: 'flex', flexDirection: 'column', gap: '0.25rem', borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                            {sub.chapters.map(ch => {
                              const testDoc = allBankTests.find(t => t.chapterId === ch.chapterId);
                              const qCount = testDoc?.questions?.length || 0;
                              const subjCount = subjectiveCountsByChapter[ch.chapterId] || 0;
                              return (
                                <div key={ch.chapterId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.4rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                  <span>{ch.chapterName}</span>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    {testDoc && qCount > 0 && (
                                      <a 
                                        href={`/star-tests/${testDoc.id}?level=medium&count=10`}
                                        target="_blank"
                                        rel="noreferrer"
                                        style={{ color: '#fbbf24', fontSize: '0.75rem', textDecoration: 'none', border: '1px solid rgba(251,191,36,0.3)', padding: '0.1rem 0.4rem', borderRadius: '4px', background: 'rgba(251,191,36,0.1)' }}
                                      >
                                        Sample Test
                                      </a>
                                    )}
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                                      <span style={{ fontWeight: 600, color: qCount > 0 ? '#10b981' : 'rgba(255,255,255,0.3)', background: qCount > 0 ? 'rgba(16, 185, 129, 0.1)' : 'transparent', padding: '0.1rem 0.5rem', borderRadius: 4, fontSize: '0.8rem' }}>
                                        {qCount} Obj {qCount === 1 ? 'Q' : 'Qs'}
                                      </span>
                                      <span style={{ fontWeight: 600, color: subjCount > 0 ? '#f59e0b' : 'rgba(255,255,255,0.3)', background: subjCount > 0 ? 'rgba(245, 158, 11, 0.1)' : 'transparent', padding: '0.1rem 0.5rem', borderRadius: 4, fontSize: '0.8rem' }}>
                                        {subjCount} Subj {subjCount === 1 ? 'Q' : 'Qs'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ));
          })()}
        </div>
      </div>

      <div className="as-card">
        <h4 className="as-section-title"><Activity size={15} /> Student Test Scores</h4>
        {attempts.length === 0 ? (
          <p className="as-muted">No tests taken yet.</p>
        ) : (
          <div className="as-table-wrap">
            <table className="as-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Test Name</th>
                  <th>Score</th>
                  <th>Accuracy</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map(att => {
                  const isSubj = att.type === 'subjective';
                  const student = usersMap[att.userId] || att.userId || 'Unknown';
                  
                  let testTitle = 'Unknown Test';
                  if (isSubj) {
                    const found = allSubjectiveTests.find(t => t.id === att.testId);
                    testTitle = found ? found.title : (att.chapterId || 'Unknown Test');
                  } else {
                    testTitle = testsMap[att.testId] || att.chapterId || 'Unknown Test';
                  }

                  const s = isSubj ? (att.marksObtained || 0) : (att.score || 0);
                  const t = isSubj ? (att.totalMarks || 0) : (att.total || 0);
                  const accuracy = t > 0 ? Math.round((s / t) * 100) : 0;
                  
                  return (
                    <tr key={att.id}>
                      <td style={{ fontWeight: 500 }}>{student}</td>
                      <td>
                        {testTitle} 
                        {isSubj && <span style={{ marginLeft: '0.5rem', fontSize: '0.7rem', padding: '2px 6px', background: 'rgba(245,158,11,0.2)', color: '#f59e0b', borderRadius: '4px', fontWeight: 'bold' }}>SUBJ</span>}
                      </td>
                      <td style={{ fontWeight: 600 }}>{s} / {t}</td>
                      <td>
                        <span style={{ color: accuracy >= 80 ? '#10b981' : accuracy >= 50 ? '#fbbf24' : '#ef4444', fontWeight: 600 }}>
                          {accuracy}%
                        </span>
                      </td>
                      <td className="as-muted-cell">{att.createdAt?.toDate ? att.createdAt.toDate().toLocaleDateString('en-IN') : new Date(att.createdAt).toLocaleDateString('en-IN')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="as-card">
        <h4 className="as-section-title"><Target size={15} /> Syllabus Tracking Checklist</h4>
        <p className="as-muted" style={{ marginBottom: '1rem' }}>Manage the tasks students must complete for each chapter. Adding tasks here dynamically updates the tracking portal.</p>
        
        {trackingConfig && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <h5 style={{ margin: '0 0 1rem 0', color: '#f1f5f9', fontSize: '1rem' }}>Global Tasks (Apply to all subjects)</h5>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
                {(trackingConfig.globalChecklist || []).map((t, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.2)', padding: '0.5rem 0.75rem', borderRadius: '4px' }}>
                    <span>{t.label} <span className="as-muted" style={{ fontSize: '0.8rem', marginLeft: '0.5rem' }}>({t.id})</span></span>
                    <button onClick={async () => {
                      if (!window.confirm('Delete this task?')) return;
                      const next = { ...trackingConfig, globalChecklist: trackingConfig.globalChecklist.filter(x => x.id !== t.id) };
                      setTrackingConfig(next);
                      await saveTrackingConfig(next);
                    }} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}><X size={14} /></button>
                  </div>
                ))}
              </div>
              <button className="auth-btn secondary" onClick={async () => {
                const label = window.prompt("Enter task label (e.g., 'NCERT Reading'):");
                if (!label) return;
                const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                const next = { ...trackingConfig, globalChecklist: [...(trackingConfig.globalChecklist || []), { id, label }] };
                setTrackingConfig(next);
                await saveTrackingConfig(next);
              }} style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}><Plus size={14} /> Add Global Task</button>
            </div>

            <div style={{ background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <h5 style={{ margin: '0 0 1rem 0', color: '#f1f5f9', fontSize: '1rem' }}>Section-Specific Tasks</h5>
              {syllabusData.map(sec => {
                const secTasks = trackingConfig.sectionChecklists?.[sec.sectionId] || [];
                return (
                  <div key={sec.sectionId} style={{ marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ fontWeight: 600, color: '#fbbf24', marginBottom: '0.5rem' }}>{sec.sectionName} ({sec.sectionId})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.75rem' }}>
                      {secTasks.map((t, i) => (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.2)', padding: '0.5rem 0.75rem', borderRadius: '4px' }}>
                          <span>{t.label}</span>
                          <button onClick={async () => {
                            if (!window.confirm('Delete this task?')) return;
                            const next = { 
                              ...trackingConfig, 
                              sectionChecklists: { 
                                ...trackingConfig.sectionChecklists, 
                                [sec.sectionId]: secTasks.filter(x => x.id !== t.id) 
                              } 
                            };
                            setTrackingConfig(next);
                            await saveTrackingConfig(next);
                          }} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}><X size={14} /></button>
                        </div>
                      ))}
                      {secTasks.length === 0 && <div className="as-muted" style={{ fontSize: '0.85rem' }}>No specific tasks.</div>}
                    </div>
                    <button className="auth-btn secondary" onClick={async () => {
                      const label = window.prompt(`Enter task label for ${sec.sectionName}:`);
                      if (!label) return;
                      const id = sec.sectionId + '-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                      const next = { 
                        ...trackingConfig, 
                        sectionChecklists: { 
                          ...trackingConfig.sectionChecklists, 
                          [sec.sectionId]: [...secTasks, { id, label }] 
                        } 
                      };
                      setTrackingConfig(next);
                      await saveTrackingConfig(next);
                    }} style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}><Plus size={12} /> Add {sec.sectionName} Task</button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {/* Paste JSON Modal */}

    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Periodic Predicted Admin Tab
──────────────────────────────────────────────────────────────*/
function PeriodicPredictedAdminTab() {
  const SUBJECTS = ['Science', 'Maths', 'SST', 'English', 'Hindi', 'IT'];
  const [meta, setMeta] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(SUBJECTS[0]);
  const [fileContent, setFileContent] = useState('');
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [isDragging, setIsDragging] = useState(false);

  const [deleteSubject, setDeleteSubject] = useState(SUBJECTS[0]);
  const [deleteSetNumber, setDeleteSetNumber] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [recentAttempts, setRecentAttempts] = useState(null);
  const [usersMap, setUsersMap] = useState({});
  const [isHidden, setIsHidden] = useState(false);
  const [togglingConfig, setTogglingConfig] = useState(false);

  const loadMeta = async () => {
    try {
      const [data, attempts, allUsers, config] = await Promise.all([
        getPeriodicTestsMeta(),
        getAllRecentPeriodicAttempts(30),
        getAllUsers(),
        getPeriodicConfig()
      ]);
      setMeta(data);
      setRecentAttempts(attempts);
      setIsHidden(config.isHidden);
      const uMap = {};
      allUsers.forEach(u => {
        uMap[u.id] = u.name;
        if (u.phone) uMap[u.phone] = u.name;
      });
      setUsersMap(uMap);
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleVisibility = async () => {
    setTogglingConfig(true);
    try {
      const newHidden = !isHidden;
      await setPeriodicConfig({ isHidden: newHidden });
      setIsHidden(newHidden);
      setMsg({ type: 'success', text: `Predicted Analysis is now ${newHidden ? 'hidden from' : 'visible on'} student dashboards.` });
    } catch (e) {
      setMsg({ type: 'error', text: 'Failed to update visibility.' });
    } finally {
      setTogglingConfig(false);
    }
  };

  useEffect(() => {
    loadMeta();
  }, []);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      setFileContent(evt.target.result);
      setMsg({ type: 'success', text: `Loaded file: ${file.name}` });
    };
    reader.readAsText(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    if (file.name && !file.name.endsWith('.json')) {
      setMsg({ type: 'error', text: 'Please drop a .json file only.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
      setFileContent(evt.target.result);
      setMsg({ type: 'success', text: `Loaded file: ${file.name}` });
    };
    reader.readAsText(file);
  };

  const handleUploadTest = async () => {
    if (!fileContent) {
      setMsg({ type: 'error', text: 'Please select a JSON file first.' });
      return;
    }
    
    setUploading(true);
    setMsg({ type: '', text: '' });
    
    try {
      // Auto-fix 4 backslashes to 2 backslashes (e.g. \\\\alpha -> \\alpha)
      let processedContent = fileContent.replace(/\\\\\\\\/g, '\\\\');
      
      let parsed;
      try {
        parsed = JSON.parse(processedContent);
      } catch (parseError) {
        if (parseError.message.includes('Bad escaped character') || parseError.message.includes('Unexpected token')) {
          throw new Error('Invalid JSON format. If you used LaTeX, make sure you use double backslashes (e.g., \\\\alpha instead of \\alpha). Raw Error: ' + parseError.message);
        }
        throw parseError;
      }

      if (!Array.isArray(parsed) || parsed.length !== 20) {
        throw new Error('JSON must be an array of exactly 20 questions.');
      }
      
      const newSetNumber = await uploadPeriodicTest(selectedSubject, parsed);
      setMsg({ type: 'success', text: `Successfully uploaded Set ${newSetNumber} for ${selectedSubject}.${fileContent !== processedContent ? ' (Auto-fixed 4x backslashes)' : ''}` });
      setFileContent('');
      document.getElementById('periodic-file-upload').value = '';
      loadMeta();
    } catch (e) {
      setMsg({ type: 'error', text: e.message || 'Error uploading test' });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteTest = async () => {
    if (!deleteSetNumber || isNaN(deleteSetNumber)) {
      setMsg({ type: 'error', text: 'Please enter a valid set number.' });
      return;
    }
    if (!window.confirm(`Are you sure you want to delete Set ${deleteSetNumber} of ${deleteSubject}? This action cannot be undone.`)) return;

    setDeleting(true);
    setMsg({ type: '', text: '' });
    try {
      await deletePeriodicTest(deleteSubject, parseInt(deleteSetNumber));
      setMsg({ type: 'success', text: `Successfully deleted Set ${deleteSetNumber} for ${deleteSubject}.` });
      setDeleteSetNumber('');
      loadMeta();
    } catch (e) {
      setMsg({ type: 'error', text: e.message || 'Error deleting test' });
    } finally {
      setDeleting(false);
    }
  };

  const handleRepairSequence = async () => {
    if (!deleteSubject) {
      setMsg({ type: 'error', text: 'Select a subject to repair.' });
      return;
    }
    const confirm = window.confirm(`Are you sure you want to auto-repair gaps in ${deleteSubject}? This will shift sets down to close any gaps left by older deletions.`);
    if (!confirm) return;

    setDeleting(true);
    setMsg({ type: '', text: '' });
    try {
      await repairPeriodicTestSequence(deleteSubject);
      setMsg({ type: 'success', text: `Repaired sequence for ${deleteSubject}. All gaps are now closed!` });
      loadMeta();
    } catch (e) {
      setMsg({ type: 'error', text: e.message || 'Failed to repair sequence' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div style={{ animation: 'fade-in 0.3s ease' }}>
      <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Target size={22} color="#f59e0b" /> Predicted Analysis Tests
        </div>
        <button 
          onClick={handleToggleVisibility} 
          disabled={togglingConfig}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: isHidden ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', color: isHidden ? '#10b981' : '#ef4444', border: `1px solid ${isHidden ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`, padding: '0.4rem 0.8rem', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}
        >
          {isHidden ? <ToggleLeft size={16} /> : <ToggleRight size={16} />} 
          {isHidden ? 'Show on Dashboard' : 'Hide from Dashboard'}
        </button>
      </h2>
      <p className="as-muted" style={{ marginBottom: '1.5rem' }}>Upload JSON arrays of exactly 20 questions for specific subjects.</p>

      {meta && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '1rem', marginBottom: '2.5rem' }}>
          {SUBJECTS.map(sub => (
            <div key={sub} className="as-card" style={{ padding: '1.25rem', textAlign: 'center', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <h4 style={{ margin: '0 0 0.5rem', color: '#f8fafc', fontSize: '1.05rem' }}>{sub}</h4>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Sets uploaded: <strong style={{ color: '#f59e0b', fontSize: '1.1rem' }}>{meta[sub] || 0}</strong></p>
            </div>
          ))}
        </div>
      )}

      <div className="as-card" style={{ maxWidth: '600px', background: 'rgba(255,255,255,0.02)' }}>
        <div className="input-group" style={{ marginBottom: '1.25rem' }}>
          <label style={{ color: '#e2e8f0', marginBottom: '0.5rem', display: 'block', fontWeight: 600 }}>1. Select Subject</label>
          <select value={selectedSubject} onChange={e => setSelectedSubject(e.target.value)} className="auth-input" style={{ background: 'rgba(0,0,0,0.2)' }}>
            {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className="input-group" style={{ marginBottom: '1.5rem' }}>
          <label style={{ color: '#e2e8f0', marginBottom: '0.5rem', display: 'block', fontWeight: 600 }}>2. Upload Test JSON File</label>
          <div 
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            style={{ 
              border: `2px dashed ${isDragging ? '#f59e0b' : 'rgba(255,255,255,0.2)'}`, 
              borderRadius: '12px', 
              padding: '2.5rem 1rem', 
              textAlign: 'center',
              background: isDragging ? 'rgba(245, 158, 11, 0.05)' : 'rgba(0,0,0,0.2)',
              transition: 'all 0.2s',
              cursor: 'pointer'
            }}
            onClick={() => document.getElementById('periodic-file-upload').click()}
          >
            <input 
              type="file" 
              id="periodic-file-upload" 
              accept=".json" 
              onChange={handleFileUpload} 
              style={{ display: 'none' }} 
            />
            <Download size={32} color={isDragging ? '#f59e0b' : 'rgba(255,255,255,0.4)'} style={{ margin: '0 auto 1rem' }} />
            <h4 style={{ color: isDragging ? '#f59e0b' : '#f8fafc', margin: '0 0 0.5rem' }}>
              {isDragging ? 'Drop JSON file here' : 'Drag & Drop JSON file here'}
            </h4>
            <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '0.85rem' }}>
              or click to browse from your computer
            </p>
          </div>
        </div>

        {msg.text && (
          <div style={{ marginBottom: '1.5rem', padding: '1rem', borderRadius: '12px', background: msg.type === 'error' ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)', color: msg.type === 'error' ? '#ef4444' : '#10b981', border: `1px solid ${msg.type === 'error' ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.3)'}`, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {msg.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle size={18} />} {msg.text}
          </div>
        )}

        <button 
          className="auth-btn primary" 
          onClick={handleUploadTest} 
          disabled={uploading || !fileContent}
          style={{ width: '100%', padding: '1rem', background: !fileContent ? 'rgba(255,255,255,0.05)' : 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)', color: !fileContent ? 'rgba(255,255,255,0.3)' : '#000', border: 'none' }}
        >
          {uploading ? 'Uploading and Formatting...' : `Upload Set ${meta ? (meta[selectedSubject] || 0) + 1 : 1} for ${selectedSubject}`}
        </button>
      </div>

      <div className="as-card" style={{ maxWidth: '600px', background: 'rgba(255,255,255,0.02)', marginTop: '2rem' }}>
        <h3 style={{ margin: '0 0 1rem', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Trash2 size={18} /> Delete a Test Set</h3>
        <p className="as-muted" style={{ marginBottom: '1.25rem', fontSize: '0.9rem' }}>If a test was uploaded by mistake, you can delete it here. Students who have already attempted it will keep their marks on the report card, but it will no longer be available for new attempts.</p>
        
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem' }}>
          <div className="input-group" style={{ flex: 1 }}>
            <label style={{ color: '#e2e8f0', marginBottom: '0.5rem', display: 'block', fontWeight: 600 }}>Subject</label>
            <select value={deleteSubject} onChange={e => setDeleteSubject(e.target.value)} className="auth-input" style={{ background: 'rgba(0,0,0,0.2)' }}>
              {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="input-group" style={{ flex: 1 }}>
            <label style={{ color: '#e2e8f0', marginBottom: '0.5rem', display: 'block', fontWeight: 600 }}>Set Number</label>
            <input 
              type="number" 
              min="1"
              value={deleteSetNumber}
              onChange={e => setDeleteSetNumber(e.target.value)}
              className="auth-input"
              style={{ background: 'rgba(0,0,0,0.2)' }}
              placeholder="e.g. 1"
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1rem' }}>
          <button 
            className="auth-btn" 
            onClick={handleDeleteTest} 
            disabled={deleting || !deleteSetNumber}
            style={{ flex: 1, padding: '1rem', background: (!deleteSetNumber || deleting) ? 'rgba(239,68,68,0.2)' : 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)' }}
          >
            {deleting ? 'Deleting...' : `Delete Set ${deleteSetNumber || '?'} for ${deleteSubject}`}
          </button>
          
          <button 
            className="auth-btn" 
            onClick={handleRepairSequence} 
            disabled={deleting}
            style={{ flex: 1, padding: '1rem', background: deleting ? 'rgba(245, 158, 11, 0.2)' : 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.3)' }}
            title="Fixes missing gaps (e.g. if Set 2 is deleted, Set 3 becomes Set 2)"
          >
            {deleting ? 'Working...' : `Repair Gaps for ${deleteSubject}`}
          </button>
        </div>

        <div style={{ marginTop: '1rem' }}>
          <button 
            className="auth-btn" 
            onClick={async () => {
              if (!window.confirm(`This will use AI to assign canonical topics to all legacy ${deleteSubject} questions. Proceed?`)) return;
              setDeleting(true);
              try {
                const { updatedCount } = await backfillLegacyConcepts(deleteSubject);
                if (updatedCount === 0) {
                  alert('All questions already have valid canonical concepts!');
                } else {
                  alert(`Successfully backfilled ${updatedCount} questions!`);
                }
              } catch (err) {
                console.error(err);
                alert('Error: ' + err.message);
              }
              setDeleting(false);
            }} 
            disabled={deleting}
            style={{ width: '100%', padding: '1rem', background: deleting ? 'rgba(168, 85, 247, 0.2)' : 'rgba(168, 85, 247, 0.15)', color: '#a855f7', border: '1px solid rgba(168, 85, 247, 0.3)' }}
          >
            {deleting ? 'Backfilling...' : `AI Backfill Topics for ${deleteSubject}`}
          </button>
        </div>
      </div>

      {recentAttempts && recentAttempts.length > 0 && (
        <div className="as-card" style={{ background: 'rgba(255,255,255,0.02)', marginTop: '2rem' }}>
          <h3 style={{ margin: '0 0 1rem', color: '#fff', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Activity size={18} color="#10b981" /> Recent Test Attempts
          </h3>
          <div className="as-table-wrap">
            <table className="as-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Subject</th>
                  <th>Set</th>
                  <th>Score</th>
                  <th>Time Taken</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {recentAttempts.map(a => {
                  const pct = Math.round((a.score / a.total) * 100);
                  const color = pct >= 80 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#ef4444';
                  const dateObj = new Date(a.timestamp);
                  return (
                    <tr key={a.id}>
                      <td style={{ fontWeight: 500 }}>{usersMap[a.userId] || a.userId}</td>
                      <td>{a.subject}</td>
                      <td>Set {a.setNumber}</td>
                      <td>
                        <span style={{ color, fontWeight: 700 }}>{a.score}/{a.total} ({pct}%)</span>
                      </td>
                      <td className="as-muted-cell">{a.timeConsumed ? `${Math.floor(a.timeConsumed/60)}m ${a.timeConsumed%60}s` : '—'}</td>
                      <td className="as-muted-cell">{dateObj.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Access Codes Tab
──────────────────────────────────────────────────────────────*/
function AccessCodesTab() {
  const [codes, setCodes] = useState({});
  const [busy, setBusy] = useState(false);
  
  useEffect(() => { loadCodes(); }, []);
  
  async function loadCodes() {
    try {
      const data = await getAllAccessCodes();
      setCodes(data || {});
    } catch (e) {
      alert('Failed to load codes: ' + e.message);
    }
  }

  function generateCode() {
    return Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
  }

  async function handleGenerateAll() {
    if (!window.confirm("This will overwrite ALL existing access codes. Are you sure?")) return;
    setBusy(true);
    try {
      const newCodes = {};
      for (let i = 1; i <= 40; i++) newCodes[String(i)] = generateCode();
      await saveAccessCodes(newCodes);
      setCodes(newCodes);
      alert('All codes generated successfully.');
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegen(rollNo) {
    if (!window.confirm(`Generate new code for Roll ${rollNo}? Existing users won't be logged out, but you should also Reset their verification.`)) return;
    setBusy(true);
    try {
      const newCodes = { ...codes, [String(rollNo)]: generateCode() };
      await saveAccessCodes(newCodes);
      setCodes(newCodes);
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(rollNo) {
    if (!window.confirm(`Force users with Roll ${rollNo} to re-enter their code?`)) return;
    setBusy(true);
    try {
      await resetAccessCodeVerificationForRoll(rollNo);
      alert(`Roll ${rollNo} verifications reset.`);
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setBusy(false);
    }
  }

  function handleCopyAll() {
    let text = "🔑 *Access Codes for 10th HI*\n\n";
    for (let i = 1; i <= 40; i++) {
      if (codes[String(i)]) text += `Roll ${String(i).padStart(2, '0')}: ${codes[String(i)]}\n`;
    }
    navigator.clipboard.writeText(text);
    alert('Codes copied to clipboard!');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '600px' }}>
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
        <button className="auth-btn primary" onClick={handleGenerateAll} disabled={busy}>
          🎲 Generate All Codes
        </button>
        <button className="auth-btn secondary" onClick={handleCopyAll} disabled={busy || Object.keys(codes).length === 0}>
          📋 Copy All as List
        </button>
      </div>

      <div className="glass-card" style={{ padding: '0' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)', background: 'rgba(255,255,255,0.02)' }}>
              <th style={{ padding: '0.75rem 1rem' }}>Roll</th>
              <th style={{ padding: '0.75rem 1rem' }}>Code</th>
              <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 40 }).map((_, i) => {
              const roll = i + 1;
              const is23 = roll === 23;
              return (
                <tr key={roll} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '0.75rem 1rem' }}>{String(roll).padStart(2, '0')}</td>
                  <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontSize: '1.1rem', color: codes[roll] ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                    {codes[roll] || '------'}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                      <button className="auth-btn secondary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }} onClick={() => handleRegen(roll)} disabled={busy}>
                        🔄 Regen
                      </button>
                      <button className="auth-btn secondary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }} onClick={() => handleReset(roll)} disabled={busy || is23} title={is23 ? "Admin auto-bypasses" : ""}>
                        🔓 Reset
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Monitor Roles Tab
──────────────────────────────────────────────────────────────*/
function MonitorRolesTab() {
  const [monitors, setMonitors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [newRoll, setNewRoll] = useState('');
  
  useEffect(() => { loadMonitors(); }, []);
  
  async function loadMonitors() {
    try {
      const snap = await getDoc(doc(db, 'settings', 'roleConfig'));
      setMonitors(snap.exists() && snap.data().monitors ? snap.data().monitors : [1, 9, 35, 37]);
    } catch (e) {
      console.error(e);
    }
  }

  async function handleAdd(e) {
    e.preventDefault();
    const roll = parseInt(newRoll, 10);
    if (!roll || roll < 1 || roll > 40) return alert('Invalid roll number');
    if (monitors.includes(roll)) return alert('Already a monitor');
    
    setBusy(true);
    try {
      const updated = [...monitors, roll].sort((a, b) => a - b);
      await saveMonitorRolls(updated);
      setMonitors(updated);
      setNewRoll('');
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(roll) {
    if (!window.confirm(`Remove Roll ${roll} from Monitors?`)) return;
    setBusy(true);
    try {
      const updated = monitors.filter(m => m !== roll);
      await saveMonitorRolls(updated);
      setMonitors(updated);
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '400px' }}>
      <div className="glass-card" style={{ padding: '1.5rem' }}>
        <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <UsersIcon size={18} /> Current Monitors
        </h3>
        
        {monitors.length === 0 ? (
          <p className="as-muted" style={{ marginBottom: '1rem' }}>No active monitors.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.5rem' }}>
            {monitors.map(roll => (
              <div key={roll} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                <span>Roll {String(roll).padStart(2, '0')}</span>
                <button onClick={() => handleRemove(roll)} disabled={busy} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAdd} style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Add Monitor Roll</label>
            <input 
              type="number" 
              value={newRoll} 
              onChange={e => setNewRoll(e.target.value)} 
              placeholder="e.g. 15" 
              min={1} max={40} 
              style={{ width: '100%', marginTop: '0.25rem', padding: '0.5rem' }} 
            />
          </div>
          <button type="submit" className="auth-btn primary" disabled={busy || !newRoll}>
            + Add
          </button>
        </form>
        
        <p style={{ marginTop: '1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          Note: Changes are applied instantly to all connected users.
        </p>
      </div>
    </div>
  );
}

// ── Custom Tests Tab ──────────────────────────────────────────
function CustomTestsTab() {
  const [tests, setTests] = useState([]);
  const [busy, setBusy] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [activeTest, setActiveTest] = useState(null);
  const [attempts, setAttempts] = useState([]);

  useEffect(() => {
    loadTests();
  }, []);

  async function loadTests() {
    setBusy(true);
    try {
      setTests(await getCustomTests());
    } catch (e) {
      alert("Error loading tests: " + e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    try {
      const data = JSON.parse(jsonInput);
      await createCustomTest(data);
      setJsonInput('');
      loadTests();
    } catch (err) {
      alert("Invalid JSON: " + err.message);
    }
  }

  async function handleUpdate(testId, updates) {
    try {
      await updateCustomTest(testId, updates);
      loadTests();
    } catch (err) {
      alert("Update failed: " + err.message);
    }
  }

  async function openTestStats(test) {
    setActiveTest(test);
    try {
      setAttempts(await getCustomTestAttempts(test.id));
    } catch (e) {
      alert("Failed to load attempts: " + e.message);
    }
  }

  function copyLink(id) {
    const origin = window.location.origin;
    navigator.clipboard.writeText(`${origin}/custom-tests/${id}`);
    alert("Share link copied! Users will be prompted for their info if public.");
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="as-card">
        <h4 className="as-section-title"><Target size={15} /> Create Custom Test</h4>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <textarea
            className="as-input"
            rows={10}
            style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}
            placeholder="Paste Custom Test JSON here..."
            value={jsonInput}
            onChange={e => setJsonInput(e.target.value)}
            required
          />
          <button type="submit" className="auth-btn primary" disabled={busy} style={{ alignSelf: 'flex-start' }}>
            {busy ? 'Creating...' : 'Create Test'}
          </button>
        </form>
      </div>

      <div className="as-card">
        <h4 className="as-section-title"><Target size={15} /> Existing Custom Tests</h4>
        {tests.length === 0 ? (
          <p className="as-muted">No custom tests found.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {tests.map(t => (
              <div key={t.id} style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem', background: 'var(--bg-card)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <h5 style={{ margin: '0 0 0.2rem', fontSize: '1.05rem', color: 'var(--text-primary)' }}>{t.title}</h5>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>{t.description}</div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button onClick={() => openTestStats(t)} className="auth-btn secondary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}>
                      <BarChart2 size={12} /> Stats
                    </button>
                    <button onClick={() => copyLink(t.id)} className="auth-btn secondary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}>
                      <Copy size={12} /> Link
                    </button>
                  </div>
                </div>
                
                <div style={{ display: 'flex', gap: '1rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={t.isPrivate} onChange={e => handleUpdate(t.id, { isPrivate: e.target.checked })} />
                    Private
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={t.allowMultipleAttempts} onChange={e => handleUpdate(t.id, { allowMultipleAttempts: e.target.checked })} />
                    Multiple Attempts
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {activeTest && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '2rem', width: '100%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button onClick={() => setActiveTest(null)} style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={20} />
            </button>
            <h3 style={{ margin: '0 0 1rem', color: 'var(--text-primary)' }}>{activeTest.title} - Stats</h3>
            <p className="as-muted" style={{ marginBottom: '1.5rem' }}>Total Attempts: {attempts.length}</p>
            
            {attempts.length > 0 ? (
              <table className="as-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Score</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map(a => (
                    <tr key={a.id}>
                      <td>
                        {a.userId ? <span style={{ color: '#3b82f6' }}>{a.userId}</span> : <span>{a.publicUser?.name} ({a.publicUser?.school})</span>}
                      </td>
                      <td style={{ fontWeight: 600 }}>{a.score} / {a.total}</td>
                      <td className="as-muted-cell">{new Date(a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt || Date.now())).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="as-muted">No one has taken this test yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── AI Chat Config Tab ─────────────────────────────────────────
function AiChatConfigTab() {
  const [chapters, setChapters] = useState([]);
  const [busy, setBusy] = useState(false);

  // Dropdown state
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedChapter, setSelectedChapter] = useState('');

  useEffect(() => {
    loadChapters();
  }, []);

  async function loadChapters() {
    try {
      const data = await getAllowedChapters();
      setChapters(data);
    } catch (err) {
      console.error(err);
    }
  }

  // Derive dropdown options
  const activeSection = syllabusData.find(s => s.sectionId === selectedSection);
  const activeSubject = activeSection?.subjects?.find(s => s.subjectId === selectedSubject);

  async function handleAdd(e) {
    e.preventDefault();
    if (!selectedChapter) return;
    
    // Find the chapter name from the selected ID
    const chapterObj = activeSubject?.chapters?.find(c => c.chapterId === selectedChapter);
    if (!chapterObj) return;
    
    setBusy(true);
    try {
      await addAllowedChapter(chapterObj.chapterName);
      setSelectedChapter('');
      loadChapters();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(chapterName) {
    if (!window.confirm("Remove this chapter from allowed list?")) return;
    setBusy(true);
    try {
      await removeAllowedChapter(chapterName);
      loadChapters();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="as-card">
        <h4 className="as-section-title"><Bot size={15} /> Add Allowed Chapter</h4>
        <p className="as-muted" style={{ marginBottom: '1.25rem' }}>
          Select a chapter from the syllabus that is available in the Vector DB. 
          The AI Chat will reject queries that do not match these chapters.
        </p>
        <form onSubmit={handleAdd} style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          
          <div style={{ flex: 1, minWidth: '150px' }}>
            <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Section</label>
            <select
              className="as-input"
              value={selectedSection}
              onChange={e => {
                setSelectedSection(e.target.value);
                setSelectedSubject('');
                setSelectedChapter('');
              }}
              required
            >
              <option value="">Select Section</option>
              {syllabusData.map(sec => (
                <option key={sec.sectionId} value={sec.sectionId}>{sec.sectionName}</option>
              ))}
            </select>
          </div>

          <div style={{ flex: 1, minWidth: '150px' }}>
            <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Subject</label>
            <select
              className="as-input"
              value={selectedSubject}
              onChange={e => {
                setSelectedSubject(e.target.value);
                setSelectedChapter('');
              }}
              required
              disabled={!selectedSection}
            >
              <option value="">Select Subject</option>
              {activeSection?.subjects.map(sub => (
                <option key={sub.subjectId} value={sub.subjectId}>{sub.subjectName}</option>
              ))}
            </select>
          </div>

          <div style={{ flex: 2, minWidth: '200px' }}>
            <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Chapter</label>
            <select
              className="as-input"
              value={selectedChapter}
              onChange={e => setSelectedChapter(e.target.value)}
              required
              disabled={!selectedSubject}
            >
              <option value="">Select Chapter</option>
              {activeSubject?.chapters.map(chap => (
                <option key={chap.chapterId} value={chap.chapterId}>{chap.chapterName}</option>
              ))}
            </select>
          </div>

          <button type="submit" className="auth-btn primary" disabled={busy || !selectedChapter} style={{ padding: '0.6rem 1.2rem', height: '42px' }}>
            {busy ? 'Adding...' : 'Add Chapter'}
          </button>
        </form>
      </div>

      <div className="as-card">
        <h4 className="as-section-title"><CheckCircle size={15} /> Active Allowed Chapters</h4>
        {chapters.length === 0 ? (
          <p className="as-muted">No chapters allowed yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {chapters.map((c, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{c}</span>
                <button 
                  onClick={() => handleRemove(c)}
                  disabled={busy}
                  style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', padding: '0.4rem 0.6rem', borderRadius: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Upload History Tab ─────────────────────────────────────────
function UploadHistoryTab() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchHistory();
  }, []);

  async function fetchHistory() {
    try {
      setLoading(true);
      const data = await getUploadHistory();
      setHistory(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(uploadId) {
    if (!window.confirm("Are you sure you want to delete this upload? This will remove all questions added in this upload.")) return;
    try {
      setDeletingId(uploadId);
      await deleteUpload(uploadId);
      setHistory(prev => prev.filter(u => u.uploadId !== uploadId));
    } catch (err) {
      alert("Error deleting upload: " + err.message);
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) return <div style={{ color: 'var(--text-muted)' }}>Loading history...</div>;
  if (error) return <div style={{ color: 'red' }}>{error}</div>;

  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.2rem', color: '#fff' }}>Star Test API Upload History</h2>
        <button className="auth-btn outline" onClick={fetchHistory} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>
      
      {history.length === 0 ? (
        <p style={{ color: 'var(--text-muted)' }}>No API uploads found.</p>
      ) : (
        <div className="as-table-wrap">
          <table className="as-table">
            <thead>
              <tr>
                <th>Date & Time</th>
                <th>Upload ID</th>
                <th>Chapters</th>
                <th>Total Questions</th>
                <th>Source</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {history.map(u => (
                <tr key={u.uploadId}>
                  <td>{u.timestamp?.toDate ? u.timestamp.toDate().toLocaleString() : 'N/A'}</td>
                  <td><code style={{ fontSize: '0.8rem', background: 'rgba(255,255,255,0.05)', padding: '2px 4px', borderRadius: 4 }}>{u.uploadId}</code></td>
                  <td>
                    {u.chapters && u.chapters.length > 0 ? (
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {u.chapters.map(c => (
                          <span key={c} style={{ fontSize: '0.75rem', background: 'rgba(59, 130, 246, 0.2)', color: '#60a5fa', padding: '2px 6px', borderRadius: 12 }}>
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : '-'}
                  </td>
                  <td>{u.totalQuestions}</td>
                  <td>{u.source}</td>
                  <td>
                    <button 
                      className="auth-btn outline" 
                      onClick={() => handleDelete(u.uploadId)}
                      disabled={deletingId === u.uploadId}
                      style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', borderColor: 'var(--error)' }}
                    >
                      {deletingId === u.uploadId ? 'Deleting...' : 'Delete / Revert'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
