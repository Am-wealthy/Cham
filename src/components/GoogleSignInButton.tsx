import React, { useState, useEffect } from 'react';
import {
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
  subscribeToGoogleAuth,
  getGoogleAccessToken,
} from '../utils/googleWorkspaceAuth';
import { User } from 'firebase/auth';

interface GoogleSignInButtonProps {
  onSuccess?: (user: User, token: string) => void;
  className?: string;
  variant?: 'compact' | 'full' | 'header';
  compact?: boolean;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  onSuccess,
  className = '',
  variant = 'full',
  compact = false,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCompact = compact || variant === 'compact';

  useEffect(() => {
    const unsub = subscribeToGoogleAuth((u, t) => {
      setUser(u);
      setToken(t);
    });
    return unsub;
  }, []);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await signInWithGoogleWorkspace();
      if (res && onSuccess) {
        onSuccess(res.user, res.accessToken);
      }
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setError(err?.message || 'Failed to sign in with Google');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    try {
      await signOutGoogleWorkspace();
    } finally {
      setLoading(false);
    }
  };

  if (user && token) {
    if (isCompact) {
      return (
        <div className={`flex items-center gap-1.5 w-full h-full min-h-[44px] ${className}`}>
          <div className="flex-1 min-h-[44px] h-[44px] flex items-center justify-center gap-1.5 px-3 py-1 bg-[#1E293B] border border-emerald-500/35 rounded-xl text-slate-100 text-xs font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate text-slate-100 font-semibold">Google Connected</span>
            <span className="text-slate-400 font-mono-code text-[11px] truncate max-w-[80px] sm:max-w-[110px]">
              ({user.email?.split('@')[0]})
            </span>
          </div>
          <button
            onClick={handleSignOut}
            title="Disconnect Google account"
            type="button"
            className="min-h-[44px] h-[44px] px-3 py-1 text-xs text-slate-300 hover:text-rose-300 bg-[#1E293B] hover:bg-rose-500/10 rounded-xl border border-white/[0.08] hover:border-rose-500/30 transition-colors cursor-pointer shrink-0 font-medium"
          >
            Disconnect
          </button>
        </div>
      );
    }

    return (
      <div
        className={`flex items-center justify-between p-3.5 bg-[#111827] border border-emerald-500/30 rounded-xl ${className}`}
      >
        <div className="flex items-center gap-3">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Google User'}
              className="w-9 h-9 rounded-full border border-white/15"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#1E293B] border border-white/[0.08] flex items-center justify-center text-xs font-bold text-white">
              {user.displayName?.charAt(0) || user.email?.charAt(0) || 'G'}
            </div>
          )}
          <div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <p className="text-xs font-semibold text-white">
                Connected to Google Drive &amp; Sheets
              </p>
            </div>
            <p className="text-[11px] text-slate-400 font-mono-code">{user.email}</p>
          </div>
        </div>
        <button
          onClick={handleSignOut}
          disabled={loading}
          className="text-xs px-3 py-1.5 rounded-lg bg-[#1E293B] hover:bg-rose-500/15 text-slate-200 hover:text-rose-300 font-medium border border-white/[0.08] hover:border-rose-500/30 transition-colors cursor-pointer"
        >
          Disconnect
        </button>
      </div>
    );
  }

  if (isCompact) {
    return (
      <div className={`flex items-center w-full h-full min-h-[44px] ${className}`}>
        <button
          onClick={handleSignIn}
          disabled={loading}
          type="button"
          className="w-full min-h-[44px] h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#1E293B] hover:bg-[#26354B] text-[#F8FAFC] border border-white/[0.08] hover:border-white/[0.16] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
          title="Sign in with your Google account to enable live Google Sheets synchronization"
        >
          <div className="w-5 h-5 flex-shrink-0 bg-white rounded-full p-0.5 flex items-center justify-center">
            <svg
              version="1.1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 48 48"
              style={{ display: 'block', width: '100%', height: '100%' }}
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              ></path>
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              ></path>
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              ></path>
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              ></path>
              <path fill="none" d="M0 0h48v48H0z"></path>
            </svg>
          </div>
          <span className="text-[#F8FAFC] font-medium">{loading ? 'Connecting...' : 'Login with Google'}</span>
        </button>
        {error && (
          <span className="text-[10px] text-rose-300 ml-1.5 max-w-[150px] truncate font-medium" title={error}>
            {error}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <button
        onClick={handleSignIn}
        disabled={loading}
        type="button"
        className="gsi-material-button flex items-center justify-center gap-3 px-4 py-2.5 min-h-[44px] bg-[#1E293B] hover:bg-[#26354B] text-[#F8FAFC] rounded-xl font-semibold text-xs md:text-sm border border-white/[0.08] hover:border-white/[0.16] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed w-full"
      >
        <div className="w-5 h-5 flex-shrink-0 bg-white rounded-full p-0.5 flex items-center justify-center">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            style={{ display: 'block', width: '100%', height: '100%' }}
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            ></path>
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            ></path>
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            ></path>
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            ></path>
            <path fill="none" d="M0 0h48v48H0z"></path>
          </svg>
        </div>
        <span className="font-semibold text-[#F8FAFC]">
          {loading ? 'Connecting to Google...' : 'Sign in with Google to Sync to Drive'}
        </span>
      </button>
      {error && (
        <p className="text-[11px] text-rose-400 text-center font-medium bg-rose-950/40 p-1.5 rounded border border-rose-500/20">
          {error}
        </p>
      )}
    </div>
  );
};
