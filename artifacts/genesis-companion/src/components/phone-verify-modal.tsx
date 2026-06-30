import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiUrl } from "@/lib/api";
import { ShieldCheck, Smartphone, RefreshCw, Clock } from "lucide-react";

const MAX_SENDS = 2;

interface PhoneVerifyModalProps {
  open: boolean;
  phone: string | null;
  onClose: () => void;
  onVerified: () => void;
}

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
  const diffMs = retryDate.getTime() - now.getTime();
  const diffHours = Math.ceil(diffMs / (60 * 60 * 1000));
  const timeStr = retryDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const isToday = retryDate.toDateString() === now.toDateString();
  const isTomorrow =
    retryDate.toDateString() === new Date(now.getTime() + 86400000).toDateString();

  if (diffHours <= 1) return "in less than an hour";
  if (isToday) return `at ${timeStr} today`;
  if (isTomorrow) return `at ${timeStr} tomorrow`;
  return `in about ${diffHours} hours`;
}

export function PhoneVerifyModal({ open, phone, onClose, onVerified }: PhoneVerifyModalProps) {
  const [step, setStep] = useState<"send" | "verify">("send");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sendCount, setSendCount] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<string | null>(null);

  const maskedPhone = phone
    ? phone.replace(/(\+?\d{3})\d+(\d{4})/, "$1••••••$2")
    : "";

  const resendsRemaining = MAX_SENDS - sendCount;
  const canResend = resendsRemaining > 0 && !cooldownUntil;

  const handleRateLimit = (retryAfter: string) => {
    setCooldownUntil(retryAfter);
    setSendCount(MAX_SENDS);
    setStep("verify");
  };

  const handleSend = async () => {
    setError("");
    setLoading(true);
    try {
      await apiFetch("/auth/phone/send-otp", {});
      setSendCount((c) => c + 1);
      setStep("verify");
    } catch (err) {
      if (err instanceof RateLimitError) {
        handleRateLimit(err.retryAfter);
      } else {
        setError(err instanceof Error ? err.message : "Failed to send OTP");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!canResend) return;
    setError("");
    setOtp("");
    setLoading(true);
    try {
      await apiFetch("/auth/phone/send-otp", {});
      setSendCount((c) => c + 1);
    } catch (err) {
      if (err instanceof RateLimitError) {
        handleRateLimit(err.retryAfter);
      } else {
        setError(err instanceof Error ? err.message : "Failed to resend OTP");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await apiFetch("/auth/phone/verify-otp", { code: otp });
      onVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep("send");
    setOtp("");
    setError("");
    setSendCount(0);
    setCooldownUntil(null);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <div className="flex justify-center mb-2">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-primary" />
            </div>
          </div>
          <DialogTitle className="font-serif text-2xl text-center">
            Verify your phone
          </DialogTitle>
        </DialogHeader>

        {step === "send" && (
          <div className="space-y-4 pt-1">
            <p className="text-sm text-muted-foreground text-center leading-relaxed">
              Before subscribing, we need to verify your phone number. We'll send a 6-digit code to:
            </p>
            <div className="flex items-center justify-center gap-2 py-3 px-4 bg-muted rounded-xl">
              <Smartphone className="w-4 h-4 text-muted-foreground" />
              <span className="font-mono font-semibold text-foreground tracking-wide">{maskedPhone || phone}</span>
            </div>
            {error && <p className="text-sm text-destructive font-medium text-center">{error}</p>}
            <Button className="w-full rounded-full h-11" onClick={handleSend} disabled={loading}>
              {loading ? "Sending…" : "Send Verification Code"}
            </Button>
            <button
              type="button"
              className="w-full text-sm text-muted-foreground hover:text-foreground text-center"
              onClick={handleClose}
            >
              Cancel
            </button>
          </div>
        )}

        {step === "verify" && (
          <form onSubmit={handleVerify} className="space-y-4 pt-1">
            {!cooldownUntil ? (
              <p className="text-sm text-muted-foreground text-center leading-relaxed">
                Enter the 6-digit code sent to <strong>{maskedPhone || phone}</strong>.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground text-center leading-relaxed">
                Enter the code you already received, or try again {formatRetryTime(cooldownUntil)}.
              </p>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="phone-otp">Verification Code</Label>
              <Input
                id="phone-otp"
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                maxLength={6}
                autoFocus
                className="text-center text-2xl tracking-widest font-mono h-14"
              />
            </div>

            {/* Resend status */}
            {cooldownUntil ? (
              <div className="flex items-center gap-2 text-xs rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-amber-700">
                <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                <span>
                  Maximum attempts reached. You can request a new code{" "}
                  <strong>{formatRetryTime(cooldownUntil)}</strong>.
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between text-xs rounded-lg bg-muted px-3 py-2">
                <span className="text-muted-foreground">
                  {resendsRemaining === 1
                    ? "1 resend remaining"
                    : `${resendsRemaining} resends remaining`}
                </span>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={!canResend || loading}
                  className={`flex items-center gap-1 font-medium transition-colors ${
                    canResend && !loading
                      ? "text-primary hover:text-primary/80"
                      : "text-muted-foreground cursor-not-allowed opacity-50"
                  }`}
                >
                  <RefreshCw className="w-3 h-3" />
                  Resend code
                </button>
              </div>
            )}

            {error && <p className="text-sm text-destructive font-medium text-center">{error}</p>}

            <Button
              type="submit"
              className="w-full rounded-full h-11"
              disabled={loading || otp.length !== 6}
            >
              {loading ? "Verifying…" : "Verify & Continue to Payment"}
            </Button>
            <button
              type="button"
              className="w-full text-sm text-muted-foreground hover:text-foreground text-center"
              onClick={handleClose}
            >
              Cancel
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
