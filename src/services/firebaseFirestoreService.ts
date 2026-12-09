import {
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
  limit,
} from "firebase/firestore";
import { db } from "../firebase";
import { SchoolAccount } from "../types";

/**
 * Persists a school profile and settings to Firestore under /schools/{schoolId}
 */
export async function syncSchoolToFirestore(school: SchoolAccount): Promise<void> {
  try {
    if (!school || !school.id) return;
    const cleanId = String(school.id).trim();
    const schoolRef = doc(db, "schools", cleanId);
    await setDoc(
      schoolRef,
      {
        ...school,
        id: cleanId,
        adminEmail: (school.adminEmail || "").toLowerCase().trim(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    console.log(`[Firebase] School ${cleanId} synced to Firestore successfully.`);
  } catch (err) {
    console.warn(`[Firebase] Error syncing school ${school?.id} to Firestore:`, err);
  }
}

/**
 * Retrieves a school by ID or by adminEmail from Firestore
 */
export async function getSchoolFromFirestore(schoolIdOrEmail: string): Promise<SchoolAccount | null> {
  try {
    const queryTerm = String(schoolIdOrEmail || "").trim();
    if (!queryTerm) return null;

    // 1. Direct document lookup by ID
    const schoolRef = doc(db, "schools", queryTerm);
    const snap = await getDoc(schoolRef);
    if (snap.exists()) {
      return snap.data() as SchoolAccount;
    }

    // 2. Query by adminEmail
    const cleanEmail = queryTerm.toLowerCase();
    const schoolsCol = collection(db, "schools");
    const q = query(schoolsCol, where("adminEmail", "==", cleanEmail), limit(1));
    const querySnap = await getDocs(q);
    if (!querySnap.empty) {
      return querySnap.docs[0].data() as SchoolAccount;
    }
  } catch (err) {
    console.warn(`[Firebase] Could not fetch school '${schoolIdOrEmail}' from Firestore:`, err);
  }
  return null;
}

/**
 * Deletes a school profile from Firestore
 */
export async function deleteSchoolFromFirestore(schoolId: string): Promise<void> {
  try {
    if (!schoolId) return;
    const schoolRef = doc(db, "schools", String(schoolId).trim());
    await deleteDoc(schoolRef);
    console.log(`[Firebase] School ${schoolId} removed from Firestore.`);
  } catch (err) {
    console.warn(`[Firebase] Error removing school ${schoolId} from Firestore:`, err);
  }
}

/**
 * Persists class broadsheet results into Firestore under /schools/{schoolId}/broadsheets/{broadsheetId}
 */
export async function syncBroadsheetToFirestore(
  schoolId: string,
  broadsheetId: string,
  data: any
): Promise<void> {
  try {
    if (!schoolId || !broadsheetId) return;
    const cleanSchoolId = String(schoolId).trim();
    const cleanBroadsheetId = String(broadsheetId).replace(/[^a-zA-Z0-9_-]/g, "_");
    const broadsheetRef = doc(db, "schools", cleanSchoolId, "broadsheets", cleanBroadsheetId);
    await setDoc(
      broadsheetRef,
      {
        data,
        schoolId: cleanSchoolId,
        broadsheetId: cleanBroadsheetId,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    console.log(`[Firebase] Broadsheet ${cleanBroadsheetId} synced to Firestore.`);
  } catch (err) {
    console.warn(`[Firebase] Error syncing broadsheet to Firestore:`, err);
  }
}

/**
 * Retrieves a class broadsheet from Firestore
 */
export async function getBroadsheetFromFirestore(
  schoolId: string,
  broadsheetId: string
): Promise<any | null> {
  try {
    if (!schoolId || !broadsheetId) return null;
    const cleanSchoolId = String(schoolId).trim();
    const cleanBroadsheetId = String(broadsheetId).replace(/[^a-zA-Z0-9_-]/g, "_");
    const broadsheetRef = doc(db, "schools", cleanSchoolId, "broadsheets", cleanBroadsheetId);
    const snap = await getDoc(broadsheetRef);
    if (snap.exists()) {
      return snap.data();
    }
  } catch (err) {
    console.warn(`[Firebase] Could not fetch broadsheet from Firestore:`, err);
  }
  return null;
}

/**
 * Persists a teacher invite short link into Firestore under /short_links/{shortCode}
 */
export async function syncShortLinkToFirestore(link: {
  shortCode: string;
  schoolId: string;
  schoolName: string;
  targetUrl: string;
  adminSheetUrl?: string;
  googleDriveFolderId?: string;
  durationOption?: string;
  expiresAt?: string;
  createdAt?: string;
}): Promise<void> {
  try {
    if (!link || !link.shortCode) return;
    const linkRef = doc(db, "short_links", link.shortCode.toUpperCase());
    await setDoc(
      linkRef,
      {
        ...link,
        shortCode: link.shortCode.toUpperCase(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    console.log(`[Firebase] Short link ${link.shortCode} synced to Firestore.`);
  } catch (err) {
    console.warn(`[Firebase] Error syncing short link to Firestore:`, err);
  }
}

/**
 * Retrieves a teacher invite short link from Firestore
 */
export async function getShortLinkFromFirestore(shortCode: string): Promise<any | null> {
  try {
    if (!shortCode) return null;
    const linkRef = doc(db, "short_links", shortCode.toUpperCase());
    const snap = await getDoc(linkRef);
    if (snap.exists()) {
      return snap.data();
    }
  } catch (err) {
    console.warn(`[Firebase] Could not fetch short link from Firestore:`, err);
  }
  return null;
}

/**
 * Loads all registered schools from Firestore
 */
export async function loadSchoolsFromFirestore(): Promise<Record<string, SchoolAccount>> {
  const result: Record<string, SchoolAccount> = {};
  try {
    const schoolsCol = collection(db, "schools");
    const snapshot = await getDocs(schoolsCol);
    snapshot.forEach((d) => {
      const data = d.data() as SchoolAccount;
      if (data && data.id) {
        result[data.id] = data;
        if (data.adminEmail) {
          result[data.adminEmail.toLowerCase()] = data;
        }
      }
    });
    console.log(`[Firebase] Loaded ${snapshot.size} schools from Firestore.`);
  } catch (err) {
    console.warn("[Firebase] Could not fetch schools from Firestore:", err);
  }
  return result;
}
