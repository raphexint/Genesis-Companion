import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiUrl } from "@/lib/api";
import { RefreshCw, Clock } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

const MAX_SMS_SENDS = 2;

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: "login" | "register";
  onSuccess?: () => void;
}

type AuthMode = "login" | "register" | "sms";
type SmsStep = "phone" | "otp" | "profile";

class RateLimitError extends Error {
  retryAfter: string;
  constructor(retryAfter: string) {
    super("rate_limited");
    this.retryAfter = retryAfter;
  }
}

async function apiFetch(path: string, body: object) {
  const res = await fetch(apiUrl(path), {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json() as Record<string, unknown>;
  if (res.status === 429 && data.retryAfter) {
    throw new RateLimitError(data.retryAfter as string);
  }
  if (!res.ok) throw new Error((data.error as string) ?? "Request failed");
  return data;
}

function formatRetryTime(isoString: string): string {
  const retryDate = new Date(isoString);
  const now = new Date();
  const diffHours = Math.ceil((retryDate.getTime() - now.getTime()) / (60 * 60 * 1000));
  const timeStr = retryDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const isToday = retryDate.toDateString() === now.toDateString();
  const isTomorrow =
    retryDate.toDateString() === new Date(now.getTime() + 86400000).toDateString();

  if (diffHours <= 1) return "in less than an hour";
  if (isToday) return `at ${timeStr} today`;
  if (isTomorrow) return `at ${timeStr} tomorrow`;
  return `in about ${diffHours} hours`;
}

export function AuthModal({ open, onClose, defaultTab = "login", onSuccess }: AuthModalProps) {
  const { login, register, refreshUser } = useAuth();
  const [mode, setMode] = useState<AuthMode>(defaultTab === "register" ? "register" : "login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [smsStep, setSmsStep] = useState<SmsStep>("phone");
  const [smsPhone, setSmsPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [smsName, setSmsName] = useState("");
  const [smsUsername, setSmsUsername] = useState("");
  const [smsEmail, setSmsEmail] = useState("");
  const [smsSendCount, setSmsSendCount] = useState(0);
  const [smsCooldownUntil, setSmsCooldownUntil] = useState<string | null>(null);

  const smsResendsRemaining = MAX_SMS_SENDS - smsSendCount;
  const canSmsResend = smsResendsRemaining > 0 && !smsCooldownUntil;

  const reset = () => {
    setError("");
    setName(""); setUsername(""); setPhone(""); setEmail(""); setPassword("");
    setSmsStep("phone"); setSmsPhone(""); setOtp("");
    setSmsName(""); setSmsUsername(""); setSmsEmail("");
    setSmsSendCount(0);
    setSmsCooldownUntil(null);
  };

  const handleClose = () => { reset(); onClose(); };

  const handleSmsRateLimit = (retryAfter: string) => {
    setSmsCooldownUntil(retryAfter);
    setSmsSendCount(MAX_SMS_SENDS);
    setSmsStep("otp");
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(name, username, phone, email, password);
      }
      reset();
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await apiFetch("/auth/sms/send-otp", { phone: smsPhone });
      setSmsSendCount((c) => c + 1);
      setSmsStep("otp");
    } catch (err) {
      if (err instanceof RateLimitError) {
        handleSmsRateLimit(err.retryAfter);
      } else {
        setError(err instanceof Error ? err.message : "Failed to send OTP");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSmsResend = async () => {
    if (!canSmsResend) return;
    setError("");
    setOtp("");
    setLoading(true);
    try {
      await apiFetch("/auth/sms/send-otp", { phone: smsPhone });
      setSmsSendCount((c) => c + 1);
    } catch (err) {
      if (err instanceof RateLimitError) {
        handleSmsRateLimit(err.retryAfter);
      } else {
        setError(err instanceof Error ? err.message : "Failed to resend OTP");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/sms/verify-otp", { phone: smsPhone, code: otp });
      if (data.needsProfile) {
        setSmsStep("profile");
      } else {
        await refreshUser();
        reset();
        onSuccess?.();
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setLoading(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await apiFetch("/auth/sms/verify-otp", {
        phone: smsPhone,
        code: otp,
        name: smsName,
        username: smsUsername,
        email: smsEmail,
      });
      await refreshUser();
      reset();
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const tabs: { id: AuthMode; label: string }[] = [
    { id: "login", label: "Sign In" },
    { id: "register", label: "Sign Up" },
    { id: "sms", label: "📱 SMS" },
  ];

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl text-center">
            {mode === "login" ? "Welcome back" : mode === "register" ? "Create your account" : "Sign in with SMS"}
          </DialogTitle>
        </DialogHeader>

        <div className="flex gap-1 p-1 bg-muted rounded-lg mb-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all ${mode === t.id ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              onClick={() => { setMode(t.id); reset(); }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Email/Password forms */}
        {(mode === "login" || mode === "register") && (
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {mode === "register" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Full Name</Label>
                    <Input id="name" placeholder="John Doe" value={name} onChange={(e) => setName(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="username">Username</Label>
                    <Input
                      id="username"
                      placeholder="johndoe"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.replace(/[^a-z0-9_]/gi, "").toLowerCase())}
                      required minLength={3} maxLength={30}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input id="phone" type="tel" placeholder="+234 800 000 0000" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
              </>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
            </div>
            {error && <p className="text-sm text-destructive font-medium">{error}</p>}
            <Button type="submit" className="w-full rounded-full h-11 mt-1" disabled={loading}>
              {loading ? "Please wait…" : mode === "login" ? "Sign In" : "Create Account"}
            </Button>
          </form>
        )}

        {/* SMS OTP flow */}
        {mode === "sms" && (
          <>
            {smsStep === "phone" && (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <p className="text-sm text-muted-foreground">Enter your phone number and we'll send you a 6-digit code.</p>
                <div className="space-y-1.5">
                  <Label htmlFor="sms-phone">Phone Number</Label>
                  <Input
                    id="sms-phone"
                    type="tel"
                    placeholder="+234 800 000 0000"
                    value={smsPhone}
                    onChange={(e) => setSmsPhone(e.target.value)}
                    required
                  />
                </div>
                {error && <p className="text-sm text-destructive font-medium">{error}</p>}
                <Button type="submit" className="w-full rounded-full h-11" disabled={loading}>
                  {loading ? "Sending…" : "Send OTP"}
                </Button>
              </form>
            )}

            {smsStep === "otp" && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                {!smsCooldownUntil ? (
                  <p className="text-sm text-muted-foreground">
                    We sent a 6-digit code to <strong>{smsPhone}</strong>. Enter it below.
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Enter the code you already received, or try again{" "}
                    <strong>{formatRetryTime(smsCooldownUntil)}</strong>.
                  </p>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="otp">Verification Code</Label>
                  <Input
                    id="otp"
                    placeholder="123456"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    required
                    maxLength={6}
                    className="text-center text-2xl tracking-widest font-mono h-14"
                  />
                </div>

                {/* Resend tracker / cooldown notice */}
                {smsCooldownUntil ? (
                  <div className="flex items-center gap-2 text-xs rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-amber-700">
                    <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>
                      Maximum attempts reached. You can request a new code{" "}
                      <strong>{formatRetryTime(smsCooldownUntil)}</strong>.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs rounded-lg bg-muted px-3 py-2">
                    <span className="text-muted-foreground">
                      {smsResendsRemaining === 1
                        ? "1 resend remaining"
                        : `${smsResendsRemaining} resends remaining`}
                    </span>
                    <button
                      type="button"
                      onClick={handleSmsResend}
                      disabled={!canSmsResend || loading}
                      className={`flex items-center gap-1 font-medium transition-colors ${
                        canSmsResend && !loading
                          ? "text-primary hover:text-primary/80"
                          : "text-muted-foreground cursor-not-allowed opacity-50"
                      }`}
                    >
                      <RefreshCw className="w-3 h-3" />
                      Resend code
                    </button>
                  </div>
                )}

                {error && <p className="text-sm text-destructive font-medium">{error}</p>}
                <Button type="submit" className="w-full rounded-full h-11" disabled={loading || otp.length !== 6}>
                  {loading ? "Verifying…" : "Verify Code"}
                </Button>
                <button
                  type="button"
                  className="w-full text-sm text-muted-foreground hover:text-foreground text-center"
                  onClick={() => { setOtp(""); setError(""); setSmsStep("phone"); setSmsSendCount(0); setSmsCooldownUntil(null); }}
                >
                  ← Change number
                </button>
              </form>
            )}

            {smsStep === "profile" && (
              <form onSubmit={handleProfileSubmit} className="space-y-3">
                <p className="text-sm text-muted-foreground">Complete your profile to finish signing up.</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="sms-name">Full Name</Label>
                    <Input id="sms-name" placeholder="John Doe" value={smsName} onChange={(e) => setSmsName(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sms-username">Username</Label>
                    <Input
                      id="sms-username"
                      placeholder="johndoe"
                      value={smsUsername}
                      onChange={(e) => setSmsUsername(e.target.value.replace(/[^a-z0-9_]/gi, "").toLowerCase())}
                      required minLength={3} maxLength={30}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sms-email">Email</Label>
                  <Input id="sms-email" type="email" placeholder="you@example.com" value={smsEmail} onChange={(e) => setSmsEmail(e.target.value)} required />
                </div>
                {error && <p className="text-sm text-destructive font-medium">{error}</p>}
                <Button type="submit" className="w-full rounded-full h-11 mt-1" disabled={loading}>
                  {loading ? "Creating account…" : "Complete Sign Up"}
                </Button>
              </form>
            )}
          </>
        )}

        {(mode === "login" || mode === "register") && (
          <p className="text-center text-sm text-muted-foreground mt-2">
            {mode === "login" ? "Don't have an account? " : "Already have an account? "}
            <button
              className="text-primary hover:underline font-medium"
              onClick={() => { setMode(mode === "login" ? "register" : "login"); reset(); }}
            >
              {mode === "login" ? "Sign up" : "Sign in"}
            </button>
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
