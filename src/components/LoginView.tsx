import React, { useState } from 'react';
import { useAttendance } from '../context/AttendanceContext';
import { SoldOutShieldLogo } from './BrandLogo';
import { WorkspaceAnimation } from './WorkspaceAnimation';
import { Mail, Lock, User, Briefcase, LogOut, AlertCircle, CheckCircle2 } from 'lucide-react';

type AuthMode = 'login' | 'signup' | 'forgot';

const GoogleIcon: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.18 7.2 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.03C.37 7.5 0 8.99 0 10.68c0 1.69.37 3.18 1.03 4.5l4-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.07 1.19 15.3 0 12 0 7.2 0 3.04 2.82 1.03 6.82l4 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
    />
  </svg>
);

export const LoginView: React.FC = () => {
  const {
    user,
    authLoading,
    roleLoading,
    systemRole,
    ownMemberStatus,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    logout,
    firebaseError
  } = useAttendance();

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [track, setTrack] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetSentMessage, setResetSentMessage] = useState<string | null>(null);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const isChecking = authLoading || (Boolean(user) && roleLoading);
  const isUnenrolled = Boolean(user) && !roleLoading && systemRole === 'unenrolled';

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setParallax({ x: nx, y: ny });
  };

  const handleMouseLeave = () => {
    setParallax({ x: 0, y: 0 });
  };

  const switchMode = (nextMode: AuthMode) => {
    setResetSentMessage(null);
    setMode(nextMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setResetSentMessage(null);
    setSubmitting(true);

    if (mode === 'login') {
      await signInWithEmail(email, password);
    } else if (mode === 'signup') {
      await signUpWithEmail({
        name: fullName,
        track,
        email,
        password
      });
    } else if (mode === 'forgot') {
      const ok = await resetPassword(email);
      if (ok) {
        setResetSentMessage('Password reset instructions have been sent to your email.');
      }
    }

    setSubmitting(false);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-white font-sans">
      
      {/* Left 50% White Panel with Top-Left Brand Mark & Interactive WorkspaceAnimation */}
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="w-full lg:w-1/2 bg-white relative flex flex-col items-center justify-center px-7 pt-20 pb-10 lg:p-12 overflow-hidden"
      >
        {/* Top-Left Brand Mark (28px inset) */}
        <div className="absolute top-7 left-7 flex items-center gap-2.5 z-10">
          <SoldOutShieldLogo className="w-6 h-6 shrink-0" />
          <span className="text-[16px] font-semibold tracking-tight text-[#111827] whitespace-nowrap">
            Sold Out
          </span>
        </div>

        {/* Custom Animated Vector Workspace */}
        <div className="w-full flex items-center justify-center max-w-[480px]">
          <WorkspaceAnimation parallax={parallax} />
        </div>
      </div>

      {/* Right 50% #CC0000 Panel with Curved Left Corners & Decorative Bottom-Right Arcs */}
      <div className="w-full lg:w-1/2 bg-[#CC0000] lg:rounded-tl-[24px] lg:rounded-bl-[24px] relative flex items-center justify-center px-6 py-12 sm:p-10 overflow-hidden min-h-[540px] lg:min-h-screen">
        
        {/* Decorative 1px Translucent White Quarter-Circle Arcs in Bottom-Right */}
        <svg
          className="absolute bottom-0 right-0 w-[300px] h-[300px] pointer-events-none select-none"
          viewBox="0 0 300 300"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="300"
            cy="300"
            r="260"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="1"
          />
          <circle
            cx="300"
            cy="300"
            r="195"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="1"
          />
        </svg>

        {/* Centered Floating Pure White Card */}
        <div className="relative z-10 w-full max-w-[380px] bg-white rounded-[20px] p-9">
          {isChecking ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-[#6B7280]">
              <div className="w-6 h-6 border-2 border-[#E5E7EB] border-t-[#CC0000] animate-spin rounded-full" />
              <span className="text-[13px] font-medium">Verifying account...</span>
            </div>
          ) : isUnenrolled ? (
            <div className="space-y-5">
              <div>
                <h1 className="text-[28px] font-bold tracking-tight text-[#111827] leading-tight">
                  Access Pending
                </h1>
                <p className="text-[14px] text-[#6B7280] mt-1">
                  Your account is authenticated but not yet enrolled.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#FFF5F5] border border-[#CC0000]/25 text-[13px] text-[#111827] space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-[#111827]">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                  <span>
                    {ownMemberStatus === 'Archived'
                      ? 'Your account has been archived. Contact an Admin.'
                      : 'Request pending Admin approval.'}
                  </span>
                </div>
                <p className="text-[12px] text-[#6B7280]">
                  {ownMemberStatus === 'Archived'
                    ? 'You can sign out below or contact your administrator.'
                    : 'This page will automatically open your check-in workspace the moment an Admin clicks Accept.'}
                </p>
                <p className="text-[12px] text-[#6B7280] truncate pt-0.5">
                  Signed in as {user?.email}
                </p>
              </div>

              <button
                type="button"
                onClick={logout}
                className="w-full h-[46px] px-5 rounded-full text-[14px] font-medium text-white bg-[#CC0000] hover:bg-[#A30000] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div>
              {/* Card Header */}
              <h1 className="text-[28px] font-bold tracking-tight text-[#111827] leading-tight">
                {mode === 'forgot' ? 'Reset Password' : 'Hello!'}
              </h1>
              <p className="text-[14px] text-[#6B7280] mt-1">
                {mode === 'login' && 'Sign in to Sold Out'}
                {mode === 'signup' && 'Create your Sold Out account'}
                {mode === 'forgot' && 'Enter your email to receive a reset link'}
              </p>

              {/* Auth Form */}
              <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
                {mode === 'signup' && (
                  <>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#9CA3AF] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Full Name"
                        aria-label="Full Name"
                        className="pill-input w-full bg-white pl-11 pr-4 text-[14px] text-[#111827] placeholder:text-[#9CA3AF]"
                      />
                    </div>

                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-[#9CA3AF] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={track}
                        onChange={(e) => setTrack(e.target.value)}
                        placeholder="Track / Department"
                        aria-label="Track or Department"
                        className="pill-input w-full bg-white pl-11 pr-4 text-[14px] text-[#111827] placeholder:text-[#9CA3AF]"
                      />
                    </div>
                  </>
                )}

                <div className="relative">
                  <Mail className="w-4 h-4 text-[#9CA3AF] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address"
                    aria-label="Email Address"
                    className="pill-input w-full bg-white pl-11 pr-4 text-[14px] text-[#111827] placeholder:text-[#9CA3AF]"
                  />
                </div>

                {mode !== 'forgot' && (
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      aria-label="Password"
                      className="pill-input w-full bg-white pl-11 pr-4 text-[14px] text-[#111827] placeholder:text-[#9CA3AF]"
                    />
                  </div>
                )}

                {firebaseError && (
                  <div className="p-3 rounded-xl bg-[#FFF5F5] border border-[#CC0000]/25 text-[12px] text-[#CC0000] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{firebaseError}</span>
                  </div>
                )}

                {resetSentMessage && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[12px] text-emerald-700 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{resetSentMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-[46px] px-5 rounded-full text-[14px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Please wait...'
                    : mode === 'login'
                    ? 'Login'
                    : mode === 'signup'
                    ? 'Create Account'
                    : 'Send Reset Link'}
                </button>

                {mode === 'login' && (
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[13px] font-medium text-[#6B7280] hover:text-[#CC0000] transition-colors cursor-pointer"
                    >
                      Forgot Password
                    </button>
                  </div>
                )}

                {mode === 'forgot' && (
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-[13px] font-medium text-[#CC0000] hover:text-[#A30000] transition-colors cursor-pointer"
                    >
                      Back to Login
                    </button>
                  </div>
                )}
              </form>

              {/* Google Sign-In Option */}
              {mode !== 'forgot' && (
                <>
                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-[#E5E7EB]" />
                    <span className="text-[12px] text-[#6B7280]">or</span>
                    <div className="h-px flex-1 bg-[#E5E7EB]" />
                  </div>

                  <button
                    type="button"
                    onClick={signInWithGoogle}
                    className="w-full h-[46px] px-4 rounded-full text-[13px] font-medium text-[#111827] bg-white hover:bg-[#FAFAFA] border border-[#E5E7EB] flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <GoogleIcon />
                    <span>Continue with Google</span>
                  </button>
                </>
              )}

              {/* Bottom Mode Toggle */}
              <div className="mt-6 text-center text-[13px] text-[#6B7280]">
                {mode === 'login' ? (
                  <>
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="font-semibold text-[#CC0000] hover:text-[#A30000] transition-colors cursor-pointer"
                    >
                      Sign Up
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-semibold text-[#CC0000] hover:text-[#A30000] transition-colors cursor-pointer"
                    >
                      Login
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

    </div>
  );
};
