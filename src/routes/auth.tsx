import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import {
  syncSessionUserToCloud,
  saveUserToCloud,
  getUserRoleAsync,
  getStoredUsers,
  fetchUsersFromCloud,
} from "@/lib/admin-users";
import { format8DigitUserId } from "@/lib/user-id";
import { ClipboardPaste, Eye, EyeOff, Check } from "lucide-react";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { PageSkeleton } from "@/components/ui/SiteSkeletons";

interface PasswordRules {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

function checkPasswordRules(pass: string): PasswordRules {
  return {
    minLength: pass.length >= 8,
    hasUpper: /[A-Z]/.test(pass),
    hasLower: /[a-z]/.test(pass),
    hasNumber: /[0-9]/.test(pass),
    hasSpecial: /[^A-Za-z0-9]/.test(pass),
  };
}

function isPasswordStrong(rules: PasswordRules): boolean {
  return (
    rules.minLength &&
    rules.hasUpper &&
    rules.hasLower &&
    rules.hasNumber &&
    rules.hasSpecial
  );
}

function getStrengthScore(rules: PasswordRules): number {
  return [
    rules.minLength,
    rules.hasUpper,
    rules.hasLower,
    rules.hasNumber,
    rules.hasSpecial,
  ].filter(Boolean).length;
}

function PasswordStrengthIndicator({
  rules,
  score,
  value,
}: {
  rules: PasswordRules;
  score: number;
  value: string;
}) {
  const getStrengthLabel = () => {
    if (value.length === 0) return { text: "Required", color: "text-ink-muted", barColor: "bg-ink/10" };
    if (score <= 2) return { text: "Weak", color: "text-red-500", barColor: "bg-red-500" };
    if (score < 5) return { text: "Moderate", color: "text-amber-500", barColor: "bg-amber-500" };
    return { text: "Strong", color: "text-emerald-600", barColor: "bg-emerald-600" };
  };

  const strength = getStrengthLabel();

  return (
    <div className="space-y-2 rounded-lg border border-ink/10 bg-paper-2/60 p-3 text-xs animate-in fade-in duration-200">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-ink-muted">Password Strength</span>
        <span className={`text-[11px] font-semibold ${strength.color}`}>
          {strength.text}
        </span>
      </div>

      {/* 5-segment strength progress bar */}
      <div className="grid grid-cols-5 gap-1.5 h-1.5 w-full">
        {[1, 2, 3, 4, 5].map((seg) => (
          <div
            key={seg}
            className={`h-full rounded-full transition-all duration-300 ${
              value.length > 0 && seg <= score ? strength.barColor : "bg-ink/10"
            }`}
          />
        ))}
      </div>

      {/* Checklist of required items */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11px]">
        {[
          { met: rules.minLength, text: "At least 8 characters" },
          { met: rules.hasUpper, text: "At least 1 uppercase (A-Z)" },
          { met: rules.hasLower, text: "At least 1 lowercase (a-z)" },
          { met: rules.hasNumber, text: "At least 1 number (0-9)" },
          { met: rules.hasSpecial, text: "At least 1 symbol (!@#$...)" },
        ].map((req, i) => (
          <div
            key={i}
            className={`flex items-center gap-1.5 transition-colors ${
              req.met ? "text-emerald-600 font-medium" : "text-ink-muted"
            }`}
          >
            <div
              className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full transition-colors ${
                req.met
                  ? "bg-emerald-600 text-white"
                  : "border border-ink/25 text-transparent"
              }`}
            >
              <Check className="h-2 w-2 stroke-[3]" />
            </div>
            <span>{req.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const safePath = (p: unknown) =>
  typeof p === "string" &&
  p.startsWith("/") &&
  !p.startsWith("//") &&
  !p.startsWith("/\\") &&
  p !== "/pricing" &&
  p !== "/auth"
    ? p
    : "/services";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ redirect: safePath(s["redirect"]) }),
  head: () => ({
    meta: [
      { title: "Sign in — Creare Mind" },
      { name: "description", content: "Sign in or create your Creare Mind account to access digital software and services." },
      { property: "og:title", content: "Sign in — Creare Mind" },
      { property: "og:description", content: "Sign in or create your Creare Mind account to access digital software and services." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
  pendingComponent: PageSkeleton,
});

function AuthPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const { user } = useSession();
  const [mode, setMode] = useState<"in" | "up" | "otp" | "forgot" | "reset">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [showGooglePasswordSetup, setShowGooglePasswordSetup] = useState(false);

  const passwordRules = checkPasswordRules(password);
  const passwordScore = getStrengthScore(passwordRules);
  const isPasswordValid = isPasswordStrong(passwordRules);

  const newPasswordRules = checkPasswordRules(newPassword);
  const newPasswordScore = getStrengthScore(newPasswordRules);
  const isNewPasswordValid = isPasswordStrong(newPasswordRules);

  useEffect(() => {
    if (user && user.email) {
      let isMounted = true;
      (async () => {
        try {
          // Guaranteed to persist user record to cloud database before navigating
          await syncSessionUserToCloud(user);
        } catch (e) {
          console.warn("Session cloud sync error:", e);
        }

        const role = await getUserRoleAsync(user.email!);
        if (!isMounted) return;

        const p = sessionStorage.getItem("postAuth");
        sessionStorage.removeItem("postAuth");
        const targetDest = (redirect && redirect !== "/" && redirect !== "/profile" && redirect !== "/services" && redirect !== "/auth")
          ? redirect
          : (p && p !== "/" && p !== "/profile" && p !== "/services" && p !== "/auth")
          ? p
          : null;

        if (targetDest) {
          navigate({ to: safePath(targetDest), replace: true });
        } else if (role === "Intern") {
          navigate({ to: "/intern", replace: true });
        } else if (role === "Super Admin" || role === "Admin") {
          navigate({ to: "/admin", replace: true });
        } else {
          navigate({ to: "/profile", replace: true });
        }
      })();

      return () => {
        isMounted = false;
      };
    }
  }, [user, redirect, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    if (mode === "in" && lockoutUntil > Date.now()) {
      const secs = Math.ceil((lockoutUntil - Date.now()) / 1000);
      setMsg({
        ok: false,
        t: `Too many failed sign-in attempts. Please wait ${secs}s before trying again.`,
      });
      return;
    }

    if (mode === "up") {
      if (!name.trim()) {
        setMsg({ ok: false, t: "Please enter your full name." });
        return;
      }
      if (!isPasswordValid) {
        setMsg({
          ok: false,
          t: "Please ensure your password meets all strength requirements.",
        });
        return;
      }
      if (password !== confirmPassword) {
        setMsg({
          ok: false,
          t: "Passwords do not match. Please re-enter carefully.",
        });
        return;
      }
    }
    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);
    if (mode === "up") {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name },
        },
      });
      if (error) {
        setMsg({ ok: false, t: error.message });
      } else if (data.user && data.user.identities && data.user.identities.length === 0) {
        // User is already registered in Supabase! Immediately sync to cloud directory
        if (data.user) {
          syncSessionUserToCloud(data.user, name).catch(() => {});
        }
        setMsg({
          ok: false,
          t: "This email is already registered. Please sign in with your password.",
        });
        setMode("in");
      } else {
        if (data.user) {
          syncSessionUserToCloud(data.user, name).catch(() => {});
        }
        if (!data.session) {
          setMode("otp");
          setMsg({ ok: true, t: "We've sent a 6-digit verification code to your email." });
        }
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        if (error.message?.toLowerCase().includes("email not confirmed")) {
          // Sync existing unconfirmed account into directory preserving any appointed role
          getUserRoleAsync(email.trim().toLowerCase()).then((existingRole) => {
            saveUserToCloud({
              id: format8DigitUserId(email.trim().toLowerCase()),
              name: email.trim().toLowerCase().split("@")[0],
              email: email.trim().toLowerCase(),
              phone: "—",
              provider: "Email / Password",
              role: existingRole || "Customer",
              joinedDate: new Date().toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }),
            }).catch(() => {});
          });
          setMsg({
            ok: false,
            t: "Your email has not been verified yet. Please complete verification or sign up first.",
          });
        } else if (error.message?.toLowerCase().includes("invalid login credentials")) {
          const nextAttempts = failedAttempts + 1;
          setFailedAttempts(nextAttempts);
          if (nextAttempts >= 5) {
            setLockoutUntil(Date.now() + 30_000);
            setFailedAttempts(0);
          }

          const cleanEmail = email.trim().toLowerCase();
          let matchedGoogle = getStoredUsers().find(
            (u) => u.email.toLowerCase() === cleanEmail && u.provider?.toLowerCase().includes("google")
          );
          if (!matchedGoogle) {
            try {
              const cloudUsers = await fetchUsersFromCloud();
              matchedGoogle = cloudUsers.find(
                (u) => u.email.toLowerCase() === cleanEmail && u.provider?.toLowerCase().includes("google")
              );
            } catch {
              // Ignore cloud lookup failure
            }
          }

          if (matchedGoogle) {
            setShowGooglePasswordSetup(true);
            setMsg({
              ok: false,
              t: "This account was created with Google Sign-In and does not have a password yet. Click 'Continue with Google' above, or set a password below to also sign in with email & password.",
            });
          } else {
            setMsg({
              ok: false,
              t: "Invalid email or password. Please check your credentials or use Google Sign-in.",
            });
          }
        } else {
          setMsg({ ok: false, t: error.message });
        }
      } else if (data.user) {
        setFailedAttempts(0);
        setLockoutUntil(0);
        syncSessionUserToCloud(data.user).catch(() => {});
      }
    }
    setBusy(false);
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.trim().replace(/\D/g, "");
    if (cleanOtp.length < 6) {
      setMsg({ ok: false, t: "Please enter the full 6-digit code." });
      return;
    }
    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);
    
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: cleanOtp,
      type: "signup",
    });

    setBusy(false);
    if (error) {
      setMsg({ ok: false, t: error.message });
    } else if (data.session || data.user) {
      if (data.user) {
        syncSessionUserToCloud(data.user, name).catch(() => {});
      }
      setMsg({ ok: true, t: "Verified! Signing you in…" });
      navigate({ to: redirect, replace: true });
    }
  };

  const resendOtp = async () => {
    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
    });
    if (error) setMsg({ ok: false, t: error.message });
    else setMsg({ ok: true, t: "A new 6-digit code has been sent to your email." });
    setBusy(false);
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const digits = text.replace(/\D/g, "").slice(0, 6);
      if (digits) {
        setOtp(digits);
        setMsg(null);
      }
    } catch {
      setMsg({ ok: false, t: "Could not read clipboard. Please paste or type manually." });
    }
  };

  const requestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setMsg({ ok: false, t: "Please enter a valid email address." });
      return;
    }

    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);
    let existingUser = getStoredUsers().find((u) => u.email.toLowerCase() === cleanEmail);
    if (!existingUser) {
      try {
        const cloudUsers = await fetchUsersFromCloud();
        existingUser = cloudUsers.find((u) => u.email.toLowerCase() === cleanEmail);
      } catch {
        // Ignore cloud lookup failure
      }
    }

    if (!existingUser) {
      setBusy(false);
      setMsg({
        ok: false,
        t: "No registered account found for this email. Please create an account first.",
      });
      return;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: window.location.origin + "/auth",
    });
    setBusy(false);
    if (error) {
      setMsg({ ok: false, t: error.message });
    } else {
      setMode("reset");
      setOtp("");
      setMsg({ ok: true, t: "We've sent a 6-digit password reset code to your email." });
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.trim().replace(/\D/g, "");
    if (cleanOtp.length < 6) {
      setMsg({ ok: false, t: "Please enter the 6-digit recovery code." });
      return;
    }
    if (!isNewPasswordValid) {
      setMsg({
        ok: false,
        t: "New password must meet all strength requirements (uppercase, lowercase, number, symbol, min 8 chars).",
      });
      return;
    }
    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);

    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: cleanOtp,
      type: "recovery",
    });

    if (verifyError) {
      setBusy(false);
      setMsg({ ok: false, t: verifyError.message });
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });
    setBusy(false);

    if (updateError) {
      setMsg({ ok: false, t: updateError.message });
    } else {
      setMsg({ ok: true, t: "Password updated successfully!" });
      navigate({ to: redirect, replace: true });
    }
  };

  const google = async () => {
    sessionStorage.setItem("postAuth", redirect);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth`,
      },
    });
    if (error) setMsg({ ok: false, t: error.message ?? "Google sign-in failed" });
  };

  const input = "h-12 w-full border border-ink/20 bg-paper px-4 text-sm text-ink outline-none transition-colors focus:border-ink";

  return (
    <section className="grid min-h-screen place-items-center bg-paper px-5 pb-20 pt-32 text-ink">
      <div className="w-full max-w-md">
        {mode === "otp" ? (
          <div>
            <h1 className="text-4xl font-medium tracking-tight md:text-5xl">Verify your email</h1>
            <p className="mt-3 text-sm text-ink-muted">
              Enter the 6-digit code sent to <strong className="text-ink">{email}</strong>.
            </p>

            <form onSubmit={verifyOtp} className="mt-8 space-y-6">
              <div className="flex flex-col items-center gap-3">
                <InputOTP maxLength={6} value={otp} onChange={(val) => setOtp(val)}>
                  <InputOTPGroup className="gap-2">
                    <InputOTPSlot index={0} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={1} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={2} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={3} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={4} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={5} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                  </InputOTPGroup>
                </InputOTP>
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-ink"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Paste code from clipboard
                </button>
              </div>

              <button
                type="submit"
                disabled={busy || otp.length < 6}
                className="btn-ink w-full justify-center disabled:opacity-50"
              >
                {busy ? "Verifying…" : "Confirm & Sign In"}
              </button>
            </form>

            {msg && (
              <div className="mt-4 space-y-2.5">
                <p role="status" className={`text-sm ${msg.ok ? "text-ink" : "text-destructive"}`}>
                  {msg.t}
                </p>
                {showGooglePasswordSetup && mode === "in" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={requestPasswordReset}
                    className="inline-flex items-center justify-center rounded-md border border-ink/25 bg-paper-2 px-3.5 py-2 text-xs font-semibold text-ink hover:bg-ink hover:text-paper transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busy ? "Sending code…" : "Set Password via Email Code"}
                  </button>
                )}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between text-xs text-ink-muted">
              <button
                type="button"
                onClick={resendOtp}
                disabled={busy}
                className="text-ink underline underline-offset-4 disabled:opacity-50"
              >
                Resend code
              </button>
              <button
                type="button"
                onClick={() => { setMode("up"); setMsg(null); }}
                className="hover:text-ink"
              >
                Change email
              </button>
            </div>
          </div>
        ) : mode === "forgot" ? (
          <div>
            <h1 className="text-4xl font-medium tracking-tight md:text-5xl">Forgot password?</h1>
            <p className="mt-3 text-sm text-ink-muted">
              Enter your email address and we&apos;ll send you a 6-digit recovery code.
            </p>

            <form onSubmit={requestPasswordReset} className="mt-8 space-y-4">
              <input
                required
                type="email"
                placeholder="Email address"
                aria-label="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={input}
              />
              <button disabled={busy} className="btn-ink w-full justify-center disabled:opacity-50">
                {busy ? "Sending code…" : "Send Recovery Code"}
              </button>
            </form>

            {msg && (
              <div className="mt-4 space-y-2.5">
                <p role="status" className={`text-sm ${msg.ok ? "text-ink" : "text-destructive"}`}>
                  {msg.t}
                </p>
                {showGooglePasswordSetup && mode === "in" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={requestPasswordReset}
                    className="inline-flex items-center justify-center rounded-md border border-ink/25 bg-paper-2 px-3.5 py-2 text-xs font-semibold text-ink hover:bg-ink hover:text-paper transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busy ? "Sending code…" : "Set Password via Email Code"}
                  </button>
                )}
              </div>
            )}

            <p className="mt-8 text-sm text-ink-muted">
              Remember your password?{" "}
              <button
                type="button"
                onClick={() => { setMode("in"); setMsg(null); }}
                className="text-ink underline underline-offset-4"
              >
                Sign in
              </button>
            </p>
          </div>
        ) : mode === "reset" ? (
          <div>
            <h1 className="text-4xl font-medium tracking-tight md:text-5xl">Reset password</h1>
            <p className="mt-3 text-sm text-ink-muted">
              Enter the 6-digit code sent to <strong className="text-ink">{email}</strong> and pick a new password.
            </p>

            <form onSubmit={handlePasswordReset} className="mt-8 space-y-6">
              <div className="flex flex-col items-center gap-3">
                <InputOTP maxLength={6} value={otp} onChange={(val) => setOtp(val)}>
                  <InputOTPGroup className="gap-2">
                    <InputOTPSlot index={0} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={1} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={2} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={3} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={4} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                    <InputOTPSlot index={5} className="h-12 w-12 border-ink/20 text-lg text-ink" />
                  </InputOTPGroup>
                </InputOTP>
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-ink"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Paste code from clipboard
                </button>
              </div>

              <div className="relative">
                <input
                  required
                  type={showNewPassword ? "text" : "password"}
                  placeholder="New password"
                  aria-label="New password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={`${input} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-muted transition-colors hover:text-ink focus:outline-none"
                  aria-label={showNewPassword ? "Hide password" : "Show password"}
                  title={showNewPassword ? "Hide password" : "Show password"}
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              <PasswordStrengthIndicator
                rules={newPasswordRules}
                score={newPasswordScore}
                value={newPassword}
              />

              <button
                type="submit"
                disabled={busy || otp.length < 6 || !isNewPasswordValid}
                className="btn-ink w-full justify-center disabled:opacity-50"
              >
                {busy ? "Updating password…" : "Update Password & Sign In"}
              </button>
            </form>

            {msg && (
              <div className="mt-4 space-y-2.5">
                <p role="status" className={`text-sm ${msg.ok ? "text-ink" : "text-destructive"}`}>
                  {msg.t}
                </p>
                {showGooglePasswordSetup && mode === "in" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={requestPasswordReset}
                    className="inline-flex items-center justify-center rounded-md border border-ink/25 bg-paper-2 px-3.5 py-2 text-xs font-semibold text-ink hover:bg-ink hover:text-paper transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busy ? "Sending code…" : "Set Password via Email Code"}
                  </button>
                )}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between text-xs text-ink-muted">
              <button
                type="button"
                onClick={requestPasswordReset}
                disabled={busy}
                className="text-ink underline underline-offset-4 disabled:opacity-50"
              >
                Resend code
              </button>
              <button
                type="button"
                onClick={() => { setMode("in"); setMsg(null); }}
                className="hover:text-ink"
              >
                Back to sign in
              </button>
            </div>
          </div>
        ) : (
          <div>
            <h1 className="text-4xl font-medium tracking-tight md:text-5xl">
              {mode === "in" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="mt-3 text-sm text-ink-muted">
              {mode === "in" ? "Sign in to access your account." : "Create your account to get started with Creare Mind."}
            </p>

            <button
              onClick={google}
              className="mt-8 flex h-12 w-full items-center justify-center gap-3 border border-ink/20 text-sm font-medium transition-colors hover:bg-paper-2"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                <path
                  fill="currentColor"
                  d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3zM12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22zM6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14zM12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 5.9 12 5.9z"
                />
              </svg>
              Continue with Google
            </button>
            <div className="my-6 flex items-center gap-4 text-xs text-ink-muted">
              <span className="h-px flex-1 bg-ink/15" />or<span className="h-px flex-1 bg-ink/15" />
            </div>

            <form onSubmit={submit} className="space-y-3">
              {mode === "up" && (
                <input
                  required
                  placeholder="Full name"
                  aria-label="Full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={input}
                />
              )}
              <input
                required
                type="email"
                placeholder="Email"
                aria-label="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={input}
              />
              <div className="relative">
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  aria-label="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${input} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-muted transition-colors hover:text-ink focus:outline-none"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {mode === "up" && (
                <>
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    placeholder="Confirm password"
                    aria-label="Confirm password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={input}
                  />
                  <PasswordStrengthIndicator
                    rules={passwordRules}
                    score={passwordScore}
                    value={password}
                  />
                </>
              )}

              {mode === "in" && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => { setMode("forgot"); setMsg(null); }}
                    className="text-xs text-ink-muted hover:text-ink underline underline-offset-4"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                disabled={busy || (mode === "up" && (!isPasswordValid || password !== confirmPassword))}
                className="btn-ink w-full justify-center disabled:opacity-50"
              >
                {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
              </button>
            </form>
            {msg && (
              <div className="mt-4 space-y-2.5">
                <p role="status" className={`text-sm ${msg.ok ? "text-ink" : "text-destructive"}`}>
                  {msg.t}
                </p>
                {showGooglePasswordSetup && mode === "in" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={requestPasswordReset}
                    className="inline-flex items-center justify-center rounded-md border border-ink/25 bg-paper-2 px-3.5 py-2 text-xs font-semibold text-ink hover:bg-ink hover:text-paper transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busy ? "Sending code…" : "Set Password via Email Code"}
                  </button>
                )}
              </div>
            )}

            <p className="mt-8 text-sm text-ink-muted">
              {mode === "in" ? "New here? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "in" ? "up" : "in");
                  setMsg(null);
                  setShowPassword(false);
                }}
                className="text-ink underline underline-offset-4"
              >
                {mode === "in" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
