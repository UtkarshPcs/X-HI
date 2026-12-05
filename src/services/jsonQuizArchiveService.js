/**
 * jsonQuizArchiveService.js
 * Stores and retrieves Study Room Custom JSON Quizzes and per-user attempt records
 * under studyRooms/__json_quizzes__/ so existing Firestore rules cover them.
 */

import {
  collection, doc, getDoc, getDocs, setDoc, deleteDoc, query, where,
} from 'firebase/firestore';
import { db } from '../firebase';

const ARCHIVE_ROOT = 'studyRooms';
const ARCHIVE_DOC = '__json_quizzes__';
const QUIZZES_SUB = 'quizzes';
const USER_QUIZZES_SUB = 'userQuizzes';
const LIBRARY_SUB = 'library';

function quizDocRef(quizId) {
  return doc(db, ARCHIVE_ROOT, ARCHIVE_DOC, QUIZZES_SUB, String(quizId));
}

function userQuizDocRef(userPhone, quizId) {
  return doc(db, ARCHIVE_ROOT, ARCHIVE_DOC, USER_QUIZZES_SUB, `${userPhone}_${quizId}`);
}

/**
 * Saves the full custom JSON quiz (all N questions) when started in a room.
 */
export async function saveJsonQuizToArchive(roomId, quizState) {
  if (!quizState?.isCustomJson || !quizState?.quizId) return;
  await setDoc(quizDocRef(quizState.quizId), {
    quizId: String(quizState.quizId),
    roomId: roomId || null,
    sectionId: quizState.sectionId || '',
    sectionName: quizState.sectionName || '',
    subjectId: quizState.subjectId || '',
    subject: quizState.subject || 'Custom',
    chapterId: quizState.chapterId || '',
    chapterTitle: quizState.chapterTitle || 'Custom Quiz',
    difficulty: quizState.difficulty || 'Mixed',
    quizMode: quizState.quizMode || 'all',
    questions: quizState.questions || [],
    questionCount: (quizState.questions || []).length,
    createdAt: quizState.createdAt || Date.now(),
  }, { merge: true });
}

/**
 * Ensures a user who joins or participates in a running JSON quiz has the quiz
 * linked to their archive (saving all N questions for them, even if they joined late).
 */
export async function enrollUserInJsonQuiz(userPhone, roomId, quizState) {
  if (!userPhone || !quizState?.isCustomJson || !quizState?.quizId) return;
  await setDoc(userQuizDocRef(userPhone, quizState.quizId), {
    userPhone,
    quizId: String(quizState.quizId),
    roomId: roomId || null,
    sectionId: quizState.sectionId || '',
    sectionName: quizState.sectionName || '',
    subjectId: quizState.subjectId || '',
    subject: quizState.subject || 'Custom',
    chapterId: quizState.chapterId || '',
    chapterTitle: quizState.chapterTitle || 'Custom Quiz',
    createdAt: quizState.createdAt || Date.now(),
    joinedAt: Date.now(),
  }, { merge: true });
}

/**
 * Records a user's answer for a specific question index in a JSON quiz.
 */
export async function recordUserJsonQuizAnswer(userPhone, quizId, qIndex, answerValue) {
  if (!userPhone || !quizId || qIndex === undefined || qIndex === null) return;
  await setDoc(userQuizDocRef(userPhone, quizId), {
    userPhone,
    quizId: String(quizId),
    updatedAt: Date.now(),
    answers: {
      [String(qIndex)]: answerValue,
    },
  }, { merge: true });
}

/**
 * Loads all JSON quizzes a user has participated in (plus their answers and full question lists).
 */
export async function getUserJsonQuizArchive(userPhone) {
  if (!userPhone) return [];
  const q = query(
    collection(db, ARCHIVE_ROOT, ARCHIVE_DOC, USER_QUIZZES_SUB),
    where('userPhone', '==', userPhone),
  );
  const userSnap = await getDocs(q);
  if (userSnap.empty) return [];

  const enrollments = userSnap.docs.map(d => d.data());
  const quizDocs = await Promise.all(
    enrollments.map(async (enr) => {
      const snap = await getDoc(quizDocRef(enr.quizId));
      return snap.exists() ? snap.data() : null;
    })
  );

  const combined = [];
  enrollments.forEach((enr, idx) => {
    const quiz = quizDocs[idx];
    if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) return;
    combined.push({
      ...quiz,
      userAnswers: enr.answers || {},
      joinedAt: enr.joinedAt || quiz.createdAt,
    });
  });

  // Sort newest first
  combined.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return combined;
}

function libraryDocRef(id) {
  return doc(db, ARCHIVE_ROOT, ARCHIVE_DOC, LIBRARY_SUB, String(id));
}

/**
 * Saves or updates a JSON quiz in the shared Study Room Library.
 */
export async function saveJsonQuizToLibrary({ id, title, subject, difficulty, jsonData, createdBy }) {
  const docId = id ? String(id) : `lib_${Date.now()}`;
  const now = Date.now();
  const payload = {
    id: docId,
    title: String(title || jsonData?.title || 'Untitled Quiz').trim(),
    subject: String(subject || jsonData?.subject || 'Custom').trim(),
    difficulty: String(difficulty || jsonData?.difficulty || 'Mixed').trim(),
    questionCount: Array.isArray(jsonData?.questions) ? jsonData.questions.length : 0,
    jsonData,
    createdBy: createdBy || '',
    updatedAt: now,
    ...(!id ? { createdAt: now } : {}),
  };
  await setDoc(libraryDocRef(docId), payload, { merge: true });
  return payload;
}

/**
 * Fetches all saved JSON quizzes from the Library, newest first.
 */
export async function getJsonQuizLibrary() {
  const snap = await getDocs(collection(db, ARCHIVE_ROOT, ARCHIVE_DOC, LIBRARY_SUB));
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
}

/**
 * Deletes a saved JSON quiz from the Library.
 */
export async function deleteJsonQuizFromLibrary(id) {
  if (!id) return;
  await deleteDoc(libraryDocRef(id));
}
