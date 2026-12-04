import { doc, getDoc, getDocs, collection, setDoc, updateDoc, query, where, arrayUnion, deleteDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Phone is the document ID
function userRef(phone) {
  return doc(db, 'users', phone);
}

export async function getUserByPhone(phone) {
  const snap = await getDoc(userRef(phone));
  if (!snap.exists()) return null;
  const data = snap.data();
  // If this phone was merged into another, transparently load the primary
  if (data.mergedInto) {
    const primarySnap = await getDoc(userRef(data.mergedInto));
    return primarySnap.exists() ? { ...primarySnap.data(), _loginPhone: phone } : null;
  }
  return data;
}

export async function getUserByRollNo(rollNo) {
  const q = query(collection(db, 'users'), where('rollNo', '==', Number(rollNo)));
  const snap = await getDocs(q);
  const active = snap.docs.map(d => d.data()).find(u => !u.mergedInto);
  return active || null;
}

export async function adminSetUserEmail(phone, email) {
  await updateDoc(userRef(phone), {
    email: email.trim().toLowerCase(),
    emailVerified: true,
    emailAddedByAdminAt: Date.now(),
  });
}

export async function adminSetTempPassword(phone, tempPassword, ttlMinutes = 15) {
  const hash = await sha256(tempPassword);
  const expiresAt = Date.now() + ttlMinutes * 60 * 1000;
  await updateDoc(userRef(phone), {
    tempPasswordHash: hash,
    tempPasswordExpiresAt: expiresAt,
  });
  return expiresAt;
}

export async function registerUser({ name, phone, rollNo }) {
  const existing = await getUserByPhone(phone);
  if (existing) throw new Error('Phone already registered. Please login.');
  
  let isStarBatch = false;
  let hasUnlockedStarBatch = false;
  
  // Prevent duplicate roll numbers (0 = outsider/unassigned, always allowed to repeat).
  if (rollNo !== 0) {
    const allSnap = await getDocs(collection(db, 'users'));
    const dup = allSnap.docs.find(d => {
      const u = d.data();
      return Number(u.rollNo) === Number(rollNo) && !u.mergedInto;
    });
    if (dup) throw new Error('This roll number is already registered.');
    
    // Check if the admin pre-approved this roll number for Star Batch
    const settingsSnap = await getDoc(doc(db, 'settings', 'starbatch'));
    if (settingsSnap.exists()) {
      const settingsData = settingsSnap.data();
      if (settingsData.internalRolls && settingsData.internalRolls.includes(Number(rollNo))) {
        isStarBatch = true;
        hasUnlockedStarBatch = true;
      }
    }
  }
  
  await setDoc(userRef(phone), {
    name,
    phone,
    rollNo,
    isStarBatch,
    hasUnlockedStarBatch,
    passwordHash: null,
    createdAt: Date.now(),
  });
}

export async function setPassword(phone, password) {
  const hash = await sha256(password);
  await updateDoc(userRef(phone), { passwordHash: hash });
}

export async function loginUser(phone, password) {
  const user = await getUserByPhone(phone);
  if (!user) return null;
  const hash = await sha256(password);

  // Check 15-minute admin temporary password / recovery code first
  if (user.tempPasswordHash && hash === user.tempPasswordHash) {
    if (!user.tempPasswordExpiresAt || Date.now() > user.tempPasswordExpiresAt) {
      throw new Error('This temporary password/code has expired (valid for 15 minutes). Request a new one.');
    }
    return { __needsPasswordReset: true, phone: user.phone };
  }

  // Post-merge: passwordHash cleared, user must set a new one
  if (!user.passwordHash) return { __needsPasswordReset: true, phone: user.phone };
  if (hash !== user.passwordHash) return null;
  return user;
}

export async function updatePassword(phone, newPassword) {
  const hash = await sha256(newPassword);
  await updateDoc(userRef(phone), {
    passwordHash: hash,
    tempPasswordHash: null,
    tempPasswordExpiresAt: null,
  });
}

export async function updateHolidayHomework(phone, completedKeys) {
  await updateDoc(userRef(phone), { completedHolidayHomework_v2: completedKeys });
}

export async function getHolidayHomework(phone) {
  const user = await getUserByPhone(phone);
  return user?.completedHolidayHomework_v2 || [];
}

export async function completeOnboarding(phone) {
  await updateDoc(userRef(phone), { onboardingCompleted: true });
}

// One-time "What's New" announcement (syllabus, classwork, CBSE attendance).
export async function completeWhatsNew(phone) {
  await updateDoc(userRef(phone), { whatsNewSeen_v1: true });
}

// Testing helper — clears the flag so the announcement shows again.
export async function resetWhatsNew(phone) {
  await updateDoc(userRef(phone), { whatsNewSeen_v1: false });
}

// ── CTA Banner "seen" flag ─────────────────────────────────────
// Stores the banner's updatedAt timestamp. If it matches the current
// banner config, the banner is never shown again (cross-device).
export async function markBannerSeen(phone, id) {
  await updateDoc(userRef(phone), { seenCtaBannerId: id });
}

// ── Attendance ─────────────────────────────────────────────────
// Stored on the user document as an array of absent date keys
// (YYYY-MM-DD). All working days are implicitly "present"; only
// absences are persisted, keeping the document small.

export async function getAttendance(phone) {
  const user = await getUserByPhone(phone);
  return user?.attendance_absentDays || [];
}

export async function setAttendance(phone, absentDays) {
  // De-duplicate and sort for a clean, deterministic stored value.
  const cleaned = Array.from(new Set(absentDays)).sort();
  await updateDoc(userRef(phone), { attendance_absentDays: cleaned });
  return cleaned;
}


// ── Daily homework completion ──────────────────────────────────
// Keys are "{homeworkDocId}_{taskIndex}" strings.

export async function getHomeworkDone(phone) {
  const user = await getUserByPhone(phone);
  return user?.completedHomework || [];
}

export async function setHomeworkDone(phone, doneKeys) {
  const cleaned = Array.from(new Set(doneKeys));
  await updateDoc(userRef(phone), { completedHomework: cleaned });
  return cleaned;
}

// ── Dashboard Preferences ──────────────────────────────────────

export async function updateDashboardPreferences(phone, preferences) {
  await updateDoc(userRef(phone), { dashboardPreferences: preferences });
}


// ── Syllabus "checked" topics (per-student) ────────────────────
// Keys are globally-unique topic IDs (e.g. "science-0-c0-t3"). A student
// may only meaningfully check topics the monitor has marked completed; the
// UI enforces this and the percentage math ignores orphaned checks.

export async function getCheckedTopics(phone) {
  const user = await getUserByPhone(phone);
  return user?.checkedTopics || [];
}

export async function setCheckedTopics(phone, checkedKeys) {
  const cleaned = Array.from(new Set(checkedKeys));
  await updateDoc(userRef(phone), { checkedTopics: cleaned });
  return cleaned;
}


// ── Test account helpers ───────────────────────────────────────

export async function setTestAccountRole(role) {
  await updateDoc(userRef('9999999999'), { activeRole: role });
}

export async function resetTestAccount() {
  await updateDoc(userRef('9999999999'), {
    email: null,
    emailVerified: false,
    attendance_absentDays: [],
    checkedTopics: [],
    completedHomework: [],
    completedHolidayHomework_v2: [],
    onboardingCompleted: false,
    whatsNewSeen_v1: false,
    activeRole: 'STUDENT',
  });
}

// ── Broadcast key (admin push auth) ────────────────────────────
// The serverless send endpoint can't verify a Firebase ID token (this app
// uses custom phone+password auth), so an admin proves authority with a
// per-account secret stored on their user doc. Generated once, lazily.

function randomKey() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ── Email verification ─────────────────────────────────────────

export async function saveEmail(phone, email) {
  await updateDoc(userRef(phone), { email: email.toLowerCase(), emailVerified: false });
}

export async function clearEmail(phone) {
  await updateDoc(userRef(phone), { email: null, emailVerified: false });
}


export async function markEmailVerified(phone) {
  await updateDoc(userRef(phone), { emailVerified: true });
}

export async function getUserByEmail(email) {
  const q = query(collection(db, 'users'), where('email', '==', email.toLowerCase()));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const data = snap.docs[0].data();
  if (data.mergedInto) {
    const primarySnap = await getDoc(doc(db, 'users', data.mergedInto));
    return primarySnap.exists() ? primarySnap.data() : null;
  }
  return data;
}

export async function getUserByRollNo(rollNo) {
  const q = query(collection(db, 'users'), where('rollNo', '==', Number(rollNo)));
  const snap = await getDocs(q);
  const active = snap.docs.map(d => d.data()).find(u => !u.mergedInto);
  return active || null;
}

export async function adminSetUserEmail(phone, email) {
  await updateDoc(userRef(phone), {
    email: email.trim().toLowerCase(),
    emailVerified: true,
    emailAddedByAdminAt: Date.now(),
  });
}

export async function adminSetTempPassword(phone, tempPassword, ttlMinutes = 15) {
  const hash = await sha256(tempPassword);
  const expiresAt = Date.now() + ttlMinutes * 60 * 1000;
  await updateDoc(userRef(phone), {
    tempPasswordHash: hash,
    tempPasswordExpiresAt: expiresAt,
  });
  return expiresAt;
}

export async function ensureBroadcastKey(phone) {
  const user = await getUserByPhone(phone);
  if (!user) throw new Error('User not found.');
  if (user.broadcastKey) return user.broadcastKey;
  const key = randomKey();
  await updateDoc(userRef(phone), { broadcastKey: key });
  return key;
}

// ── Feature Launch Popup "seen" flag ──────────────────────────
export async function markFeaturePopupSeen(phone, id) {
  await updateDoc(doc(db, 'users', phone), { seenFeaturePopups: arrayUnion(id) });
}

// ── Admin-created Custom Accounts ─────────────────────────────
// These are guest / test / outsider accounts created by the admin.
// They are stored as regular user documents (phone = doc ID) with
// an extra `isCustomAccount: true` flag so they can be listed separately.

export async function createCustomAccount({ name, phone, rollNo, password }) {
  const existing = await getUserByPhone(phone);
  if (existing) throw new Error('This phone number is already registered.');

  // Ensure roll number is not already taken (0 is always allowed to repeat — outsider)
  if (rollNo !== 0) {
    const allSnap = await getDocs(collection(db, 'users'));
    const dup = allSnap.docs.find(d => {
      const u = d.data();
      return Number(u.rollNo) === Number(rollNo) && !u.mergedInto;
    });
    if (dup) throw new Error(`Roll no. ${rollNo} is already taken by another account.`);
  }

  const passwordHash = await sha256(password);

  await setDoc(doc(db, 'users', phone), {
    name,
    phone,
    rollNo,
    passwordHash,
    isCustomAccount: true,
    isStarBatch: false,
    hasUnlockedStarBatch: false,
    onboardingCompleted: true,   // skip onboarding for custom accounts
    createdAt: Date.now(),
  });
}

export async function listCustomAccounts() {
  const q = query(collection(db, 'users'), where('isCustomAccount', '==', true));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function updateCustomAccountPassword(phone, newPassword) {
  const hash = await sha256(newPassword);
  await updateDoc(doc(db, 'users', phone), { passwordHash: hash });
}

export async function deleteCustomAccount(phone) {
  await deleteDoc(doc(db, 'users', phone));
}

// ── Access Codes ───────────────────────────────────────────────

export async function getAllAccessCodes() {
  const snap = await getDoc(doc(db, 'settings', 'accessCodes'));
  return snap.exists() ? snap.data() : {};
}

export async function verifyAndMarkAccessCode(phone, rollNo, enteredCode) {
  const snap = await getDoc(doc(db, 'settings', 'accessCodes'));
  if (!snap.exists()) throw new Error('Access codes not set up yet. Contact Utkarsh.');
  const codes = snap.data();
  const expected = codes[String(rollNo)];
  if (!expected) throw new Error('No code set for roll ' + rollNo + '. Contact Utkarsh.');
  if (enteredCode.trim() !== String(expected))
    throw new Error('Incorrect code. Ask Utkarsh on WhatsApp for your 6-digit code.');
  await updateDoc(doc(db, 'users', phone), { accessCodeVerified: true });
}

export async function saveAccessCodes(codesMap) {
  await setDoc(doc(db, 'settings', 'accessCodes'), codesMap);
}

export async function resetAccessCodeVerificationForRoll(rollNo) {
  const snap = await getDocs(
    query(collection(db, 'users'), where('rollNo', '==', Number(rollNo)))
  );
  await Promise.all(
    snap.docs.map(d => updateDoc(doc(db, 'users', d.id), { accessCodeVerified: false }))
  );
}

// ── Monitor Role Config ────────────────────────────────────────

export function subscribeMonitorRolls(callback) {
  return onSnapshot(doc(db, 'settings', 'roleConfig'), (snap) => {
    if (snap.exists() && snap.data().monitors) {
      callback(snap.data().monitors);
    } else {
      callback([1, 9, 35, 37]); // Default fallback
    }
  });
}

export async function saveMonitorRolls(rollsArray) {
  await setDoc(doc(db, 'settings', 'roleConfig'), { monitors: rollsArray });
}

export function subscribeUserDoc(phone, callback) {
  return onSnapshot(doc(db, 'users', phone), (snap) => {
    callback(snap.exists(), snap.data());
  });
}
