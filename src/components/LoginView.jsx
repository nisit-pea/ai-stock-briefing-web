import { useState } from 'react';
import { AlertCircle, BarChart3, Loader2, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export function LoginView({ isDark = false, onToggleTheme }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supabase) {
      setErrorMessage('ยังไม่ได้ตั้งค่า VITE_SUPABASE_URL หรือ VITE_SUPABASE_ANON_KEY ในไฟล์ .env.local');
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        setErrorMessage(error.message || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
      }
    } catch (err) {
      setErrorMessage(err?.message ?? 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบยืนยันตัวตน');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12 transition-colors dark:bg-[#0B1120]">
      {typeof onToggleTheme === 'function' && (
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'สลับเป็นโหมดสว่าง (Light Mode)' : 'สลับเป็นโหมดมืด (Dark Mode)'}
          title={isDark ? 'สลับเป็นโหมดสว่าง (Light Mode)' : 'สลับเป็นโหมดมืด (Dark Mode)'}
          className="absolute right-4 top-4 inline-flex cursor-pointer items-center justify-center rounded border border-[#E2E8F0] bg-white p-2 text-[#475569] transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#FBBF24] dark:hover:border-[#475569] dark:hover:bg-[#334155]/70"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      )}
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-[#BAE6FD] bg-[#E0F2FE] text-[#0284C7] dark:border-[#0284C7]/40 dark:bg-[#0284C7]/15 dark:text-[#38BDF8]">
            <BarChart3 className="h-6 w-6" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0284C7] dark:text-[#38BDF8]">
            Executive Analytics Engine
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            AI Global Stock Briefing
          </h1>
          <p className="mt-2 text-sm text-[#64748B] dark:text-[#94A3B8]">
            เข้าสู่ระบบด้วยบัญชีที่ได้รับอนุญาตเพื่อดูข้อมูลพอร์ตและบทวิเคราะห์หุ้น
          </p>
        </div>

        <div className="card-executive p-6 sm:p-8">
          {!isSupabaseConfigured && (
            <div className="mb-5 flex items-start gap-2.5 rounded border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs text-[#BE123C] dark:border-[#F43F5E]/40 dark:bg-[#F43F5E]/15 dark:text-[#FDA4AF]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                ไม่พบการตั้งค่า <code className="font-semibold">VITE_SUPABASE_URL</code> หรือ{' '}
                <code className="font-semibold">VITE_SUPABASE_ANON_KEY</code> ใน{' '}
                <code className="font-semibold">.env.local</code>
              </span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs text-[#BE123C] dark:border-[#F43F5E]/40 dark:bg-[#F43F5E]/15 dark:text-[#FDA4AF]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#CBD5E1]"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8] dark:text-[#64748B]" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="input-executive w-full py-2.5 pl-9 pr-3 text-sm"
                  disabled={submitting || !isSupabaseConfigured}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#CBD5E1]"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8] dark:text-[#64748B]" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-executive w-full py-2.5 pl-9 pr-3 text-sm"
                  disabled={submitting || !isSupabaseConfigured}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !isSupabaseConfigured}
              className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded bg-[#0284C7] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:ring-offset-[#111827]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังตรวจสอบสิทธิ์...</span>
                </>
              ) : (
                <span>เข้าสู่ระบบ</span>
              )}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-[#F1F5F9] pt-4 text-[11px] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
            <span>Protected by Supabase Row Level Security (Authenticated Read-Only)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
