import {
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
  signOut,
} from 'firebase/auth';
import { auth } from '../firebase';

// Configure Google Provider with required Google Workspace Scopes
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
// Prompt user to select account if needed
provider.setCustomParameters({
  prompt: 'select_account',
  access_type: 'offline',
});

// In-memory token cache (Do not store in localStorage for security per guidelines)
let cachedAccessToken: string | null = null;
let cachedUser: User | null = null;
let isSigningIn = false;

// Subscribers for auth state changes
type AuthCallback = (user: User | null, token: string | null) => void;
const subscribers = new Set<AuthCallback>();

export const notifySubscribers = () => {
  subscribers.forEach((cb) => {
    try {
      cb(cachedUser, cachedAccessToken);
    } catch (e) {
      console.warn('Auth callback error:', e);
    }
  });
};

export const subscribeToGoogleAuth = (callback: AuthCallback) => {
  subscribers.add(callback);
  // Send initial state immediately
  callback(cachedUser, cachedAccessToken);
  return () => {
    subscribers.delete(callback);
  };
};

/**
 * Initialize Google Auth State Listener on app startup
 */
export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    cachedUser = user;
    if (user && cachedAccessToken) {
      notifySubscribers();
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      notifySubscribers();
      if (onAuthFailure) onAuthFailure();
    }
  });
};

/**
 * Trigger Google Sign-In popup with Google Drive & Sheets permissions
 */
export const signInWithGoogleWorkspace = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);

    if (!credential?.accessToken) {
      throw new Error(
        'Google did not return an access token. Please grant permissions to Google Drive and Sheets.'
      );
    }

    cachedUser = result.user;
    cachedAccessToken = credential.accessToken;
    notifySubscribers();

    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Google Workspace Sign-in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

/**
 * Get the currently cached access token or return null
 */
export const getGoogleAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

/**
 * Get current Google User
 */
export const getGoogleUser = (): User | null => {
  return cachedUser || auth.currentUser;
};

/**
 * Sign out from Google Workspace
 */
export const signOutGoogleWorkspace = async (): Promise<void> => {
  try {
    await signOut(auth);
  } finally {
    cachedAccessToken = null;
    cachedUser = null;
    notifySubscribers();
  }
};
