import { useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence, useScroll, useTransform, type Variants } from "framer-motion";
import { Play, BookOpen, Music, Users, Sparkles, Check, LogOut, Crown, ChevronDown, Mail, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { apiUrl } from "@/lib/api";
import { AuthModal } from "@/components/auth-modal";
import { useToast } from "@/hooks/use-toast";
import { PhoneVerifyModal } from "@/components/phone-verify-modal";

declare global {
  interface Window {
    PaystackPop: {
      setup: (config: {
        key: string;
        email: string;
        amount: number;
        currency: string;
        ref: string;
        metadata?: Record<string, unknown>;
        callback: (response: { reference: string }) => void;
        onClose: () => void;
      }) => { openIframe: () => void };
    };
  }
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-background border border-border rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-6 py-4 text-left gap-4 hover:bg-muted/40 transition-colors"
      >
        <span className="font-medium text-foreground">{question}</span>
        <ChevronDown className={`w-4 h-4 flex-shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-6 pb-5 text-sm text-muted-foreground leading-relaxed border-t border-border/50 pt-4">
          {answer}
        </div>
      )}
    </div>
  );
}

function AppDownloadBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const dismissed = localStorage.getItem("gc_app_banner_dismissed");
    if (dismissed) return undefined;
    const t = setTimeout(() => setVisible(true), 1200);
    return () => clearTimeout(t);
  }, []);

  const dismiss = () => {
    setVisible(false);
    try { localStorage.setItem("gc_app_banner_dismissed", "1"); } catch {}
  };

  const goToDownload = () => {
    document.getElementById("download")?.scrollIntoView({ behavior: "smooth" });
    dismiss();
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 120, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 120, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 28 }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-md"
        >
          <div className="flex items-center gap-3 bg-foreground text-background rounded-2xl shadow-2xl px-4 py-3">
            <img src="/logo.png" alt="Genesis Companion" className="w-10 h-10 rounded-xl object-contain bg-white flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold leading-tight">Get the full experience</p>
              <p className="text-xs opacity-70 leading-tight">Download the Genesis Companion app</p>
            </div>
            <button
              onClick={goToDownload}
              className="flex items-center gap-1.5 bg-primary text-primary-foreground text-sm font-semibold px-4 py-2 rounded-full hover:bg-primary/90 transition-colors flex-shrink-0"
            >
              <Smartphone className="w-4 h-4" />
              Get App
            </button>
            <button onClick={dismiss} aria-label="Dismiss" className="flex-shrink-0 p-1 opacity-60 hover:opacity-100 transition-opacity">
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const SUPPORT_PARTS = ["genesiscompanion", "raphexint", "com"];
function openSupportEmail() {
  const addr = `${SUPPORT_PARTS[0]}@${SUPPORT_PARTS[1]}.${SUPPORT_PARTS[2]}`;
  window.location.href = `mailto:${addr}?subject=${encodeURIComponent("Genesis Companion — Help & Support")}`;
}

const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 40 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.8, ease: "easeOut" } }
};

const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.2 }
  }
};

const plans = [
  {
    id: "pro" as const,
    name: "Pro",
    price: "₦2,000",
    period: "/month",
    amountKobo: 200000,
    description: "Perfect for daily devotion",
    features: [
      "50 AI Bible searches per day",
      "Daily devotionals",
      "Church service alerts",
      "Biblical trivia & tests",
      "Follow 5 pastors/ministries",
    ],
    highlight: false,
  },
  {
    id: "premium" as const,
    name: "Premium",
    price: "₦3,000",
    period: "/month",
    amountKobo: 300000,
    description: "For the serious student of the Word",
    features: [
      "Unlimited AI Bible searches",
      "Personalised daily devotionals",
      "YouTube music integration",
      "Advanced trivia & deep dives",
      "Follow unlimited pastors/ministries",
      "Priority support",
    ],
    highlight: true,
  },
];

const planBadgeColor: Record<string, string> = {
  pro: "bg-primary/10 text-primary border border-primary/20",
  premium: "bg-secondary/20 text-secondary-foreground border border-secondary/30",
};

export default function Home() {
  const { scrollYProgress } = useScroll();
  const yBg = useTransform(scrollYProgress, [0, 1], ["0%", "50%"]);
  const { user, logout, refreshUser } = useAuth();
  const { toast } = useToast();

  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [pendingPlan, setPendingPlan] = useState<typeof plans[number] | null>(null);
  const [paymentLoading, setPaymentLoading] = useState<string | null>(null);
  const [phoneVerifyOpen, setPhoneVerifyOpen] = useState(false);
  const [planAfterVerify, setPlanAfterVerify] = useState<typeof plans[number] | null>(null);

  const openPaystack = useCallback(async (plan: typeof plans[number], email: string) => {
    const publicKey = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY as string | undefined;
    if (!publicKey) {
      toast({ title: "Payment not configured", description: "Please add your Paystack public key.", variant: "destructive" });
      return;
    }
    setPaymentLoading(plan.id);
    if (!window.PaystackPop) {
      toast({ title: "Payment unavailable", description: "Payment service failed to load. Please refresh the page and try again.", variant: "destructive" });
      setPaymentLoading(null);
      return;
    }
    const ref = `gc_${plan.id}_${Date.now()}`;
    window.PaystackPop.setup({
      key: publicKey,
      email,
      amount: plan.amountKobo,
      currency: "NGN",
      ref,
      metadata: { plan: plan.id },
      callback: async (response) => {
        try {
          const res = await fetch(apiUrl("/paystack/verify"), {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reference: response.reference, plan: plan.id }),
          });
          const data = await res.json() as { success?: boolean; error?: string };
          if (data.success) {
            toast({ title: "🎉 Subscription activated!", description: `You're now on the ${plan.name} plan.` });
            window.location.reload();
          } else {
            toast({ title: "Verification failed", description: data.error ?? "Please contact support.", variant: "destructive" });
          }
        } catch {
          toast({ title: "Error", description: "Could not verify payment.", variant: "destructive" });
        } finally {
          setPaymentLoading(null);
        }
      },
      onClose: () => setPaymentLoading(null),
    }).openIframe();
  }, [toast]);

  const handleSubscribe = useCallback((plan: typeof plans[number]) => {
    if (!user) {
      setPendingPlan(plan);
      setAuthTab("register");
      setAuthOpen(true);
      return;
    }
    if (!user.phoneVerified) {
      setPlanAfterVerify(plan);
      setPhoneVerifyOpen(true);
      return;
    }
    openPaystack(plan, user.email);
  }, [user, openPaystack]);

  const handlePhoneVerified = useCallback(() => {
    setPhoneVerifyOpen(false);
    const plan = planAfterVerify;
    const email = user?.email ?? "";
    setPlanAfterVerify(null);
    void refreshUser().catch(() => {});
    if (plan && email) openPaystack(plan, email);
  }, [planAfterVerify, user, openPaystack, refreshUser]);

  const handleAuthSuccess = useCallback(() => {
    setAuthOpen(false);
    if (pendingPlan) {
      setPendingPlan(null);
      toast({
        title: "Account created! 🎉",
        description: `Click "${pendingPlan.name}" below to complete your subscription.`,
      });
      setTimeout(() => {
        document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" });
      }, 400);
    }
  }, [pendingPlan, toast]);

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-primary-foreground overflow-hidden">

      <AppDownloadBanner />

      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 px-6 py-4 flex items-center justify-between backdrop-blur-md bg-background/70 border-b border-border/40">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="Genesis Companion" className="w-8 h-8 rounded-lg object-contain" />
          <span className="font-serif font-semibold text-xl tracking-wide">Genesis Companion</span>
        </div>
        <div className="hidden md:flex gap-6 items-center font-medium text-sm">
          <a href="#features" className="text-muted-foreground hover:text-foreground transition-colors">Features</a>
          <a href="#pricing" className="text-muted-foreground hover:text-foreground transition-colors">Pricing</a>
          <a href="#community" className="text-muted-foreground hover:text-foreground transition-colors">Community</a>
          <a href="#help" className="text-muted-foreground hover:text-foreground transition-colors">Help</a>
          {user ? (
            <div className="flex items-center gap-3">
              {user.isAdmin && (
                <a href="/admin" className="text-xs font-semibold text-amber-600 hover:text-amber-700 border border-amber-200 bg-amber-50 px-2.5 py-1 rounded-full transition-colors">
                  Admin ⚙
                </a>
              )}
              <span className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${planBadgeColor[user.plan] ?? "bg-muted text-muted-foreground"}`}>
                {user.plan === "free" ? null : <Crown className="w-3 h-3 inline mr-1" />}
                {user.plan}
              </span>
              <span className="text-sm text-foreground font-medium">{user.name}</span>
              <button
                onClick={() => logout()}
                className="text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" className="rounded-full" onClick={() => { setAuthTab("login"); setAuthOpen(true); }}>
                Sign In
              </Button>
              <Button size="sm" className="rounded-full" onClick={() => { setAuthTab("register"); setAuthOpen(true); }}>
                Get Started
              </Button>
            </div>
          )}
        </div>
        {/* Mobile auth */}
        <div className="flex md:hidden items-center gap-2">
          {user ? (
            <button onClick={() => logout()} className="text-muted-foreground">
              <LogOut className="w-4 h-4" />
            </button>
          ) : (
            <Button size="sm" className="rounded-full text-xs" onClick={() => { setAuthTab("register"); setAuthOpen(true); }}>
              Get Started
            </Button>
          )}
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative min-h-[100dvh] flex items-center justify-center pt-20 overflow-hidden">
        <motion.div className="absolute inset-0 z-0" style={{ y: yBg }}>
          <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/80 to-background z-10" />
          <img src="/hero.png" alt="Beautifully bound Bible in sunlit room" className="w-full h-full object-cover opacity-60" />
        </motion.div>
        <div className="container relative z-10 px-6 md:px-12 mx-auto text-center flex flex-col items-center">
          <motion.div initial="hidden" animate="visible" variants={staggerContainer} className="max-w-4xl">
            {/* Greeting intro */}
            <motion.div
              variants={fadeInUp}
              className="mb-5 flex flex-col items-center gap-2"
            >
              <img src="/logo.png" alt="Genesis Companion Logo" className="w-36 h-36 md:w-44 md:h-44 rounded-3xl object-contain drop-shadow-2xl mb-3" />
              <p className="font-serif text-6xl md:text-8xl lg:text-9xl font-extrabold tracking-tight leading-tight" style={{ color: "#14521a", textShadow: "0 2px 18px rgba(255,255,255,0.6), 0 1px 4px rgba(255,255,255,0.8)" }}>
                I'm Genesis
              </p>
              <p className="text-lg md:text-2xl font-semibold tracking-wide italic mt-2" style={{ color: "#000000", textShadow: "0 1px 10px rgba(255,255,255,0.7)" }}>
                Your digital Bible companion
              </p>
            </motion.div>
            <motion.div variants={fadeInUp} className="mb-6 flex justify-center">
              <span className="px-4 py-1.5 rounded-full border border-primary/30 bg-primary/10 text-primary-foreground text-sm font-medium tracking-wide">
                A sanctuary in your pocket
              </span>
            </motion.div>
            <motion.h1 variants={fadeInUp} className="text-5xl md:text-7xl lg:text-8xl font-serif font-medium leading-[1.1] mb-8 text-foreground">
              Ancient wisdom meets <br/>
              <span className="italic text-primary">modern revelation.</span>
            </motion.h1>
            <motion.p variants={fadeInUp} className="text-lg md:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto leading-relaxed font-light">
              Deepen your faith with an always-available Bible study partner. Stay connected to scripture, your church, and the worship artists that move your soul.
            </motion.p>
            <motion.div variants={fadeInUp} className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="rounded-full px-8 h-14 text-base bg-foreground text-background hover:bg-foreground/90 w-full sm:w-auto" onClick={() => { setAuthTab("register"); setAuthOpen(true); }}>
                Get Started Free
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-8 h-14 text-base border-primary/20 hover:bg-primary/5 w-full sm:w-auto">
                <a href="#pricing">View Plans</a>
              </Button>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Feature 1: AI Bible Companion */}
      <section id="features" className="py-24 md:py-32 relative">
        <div className="container px-6 md:px-12 mx-auto">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-100px" }} variants={staggerContainer} className="order-2 md:order-1">
              <motion.div variants={fadeInUp} className="w-12 h-12 rounded-2xl bg-secondary/10 flex items-center justify-center mb-8">
                <Sparkles className="w-6 h-6 text-secondary" />
              </motion.div>
              <motion.h2 variants={fadeInUp} className="text-4xl md:text-5xl font-serif font-medium mb-6">
                Your personal guide through the Word.
              </motion.h2>
              <motion.p variants={fadeInUp} className="text-lg text-muted-foreground leading-relaxed mb-8">
                Ask any question, explore complex theology, or seek comfort in difficult times. The AI Bible Companion delivers deeply grounded, scripture-backed answers with exact verse references, wrapped in a warm and reverent interface.
              </motion.p>
              <motion.div variants={fadeInUp}>
                <ul className="space-y-4">
                  {["Context-aware theological answers", "Direct verse integration and cross-referencing", "Daily devotionals tailored to your journey"].map((item, i) => (
                    <li key={i} className="flex items-center gap-3 text-foreground font-medium">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
              </motion.div>
            </motion.div>
            <motion.div initial={{ opacity: 0, scale: 0.95 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.8 }} className="order-1 md:order-2 relative">
              <div className="aspect-[3/4] rounded-3xl overflow-hidden shadow-2xl relative">
                <img src="/feature-ai.png" alt="AI Interface" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
              </div>
              <div className="absolute -bottom-6 -left-6 w-32 h-32 bg-primary/20 rounded-full blur-3xl -z-10" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Feature 2: Worship Music */}
      <section className="py-24 md:py-32 bg-secondary text-secondary-foreground relative overflow-hidden">
        <div className="container px-6 md:px-12 mx-auto relative z-10">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <motion.div initial={{ opacity: 0, x: -40 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
              <div className="aspect-square md:aspect-[4/5] rounded-3xl overflow-hidden shadow-2xl relative">
                <img src="/feature-worship.png" alt="Worship Music" className="w-full h-full object-cover" />
              </div>
            </motion.div>
            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-100px" }} variants={staggerContainer}>
              <motion.div variants={fadeInUp} className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center mb-8">
                <Music className="w-6 h-6 text-primary" />
              </motion.div>
              <motion.h2 variants={fadeInUp} className="text-4xl md:text-5xl font-serif font-medium mb-6">
                The soundtrack to your devotion.
              </motion.h2>
              <motion.p variants={fadeInUp} className="text-lg text-secondary-foreground/80 leading-relaxed mb-8 font-light">
                Discover the latest releases from the Christian artists you love. Genesis Companion seamlessly tracks your favorite worship leaders and connects directly with YouTube for one-tap playback.
              </motion.p>
              <motion.div variants={fadeInUp}>
                <Button variant="outline" className="rounded-full bg-transparent border-primary/50 text-primary hover:bg-primary/10">
                  <Play className="w-4 h-4 mr-2" /> Explore Worship Library
                </Button>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Feature 3: Church & Community */}
      <section id="community" className="py-24 md:py-32 relative">
        <div className="container px-6 md:px-12 mx-auto">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-100px" }} variants={staggerContainer} className="order-2 md:order-1">
              <motion.div variants={fadeInUp} className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mb-8">
                <Users className="w-6 h-6 text-primary" />
              </motion.div>
              <motion.h2 variants={fadeInUp} className="text-4xl md:text-5xl font-serif font-medium mb-6">
                Connected to the Body.
              </motion.h2>
              <motion.p variants={fadeInUp} className="text-lg text-muted-foreground leading-relaxed mb-8">
                Follow your favorite pastors, ministries, and teachers. Our Church Service Monitor tracks live services and altar calls, sending you instant notifications with direct YouTube links so you never miss a moment of fellowship.
              </motion.p>
            </motion.div>
            <motion.div initial={{ opacity: 0, scale: 0.95 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.8 }} className="order-1 md:order-2">
              <div className="aspect-[3/4] rounded-3xl overflow-hidden shadow-2xl relative">
                <img src="/feature-church.png" alt="Church Gathering" className="w-full h-full object-cover" />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Feature 4: Trivia / Learning */}
      <section className="py-24 bg-muted/30">
        <div className="container px-6 md:px-12 mx-auto text-center max-w-4xl">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-100px" }} variants={staggerContainer}>
            <motion.h2 variants={fadeInUp} className="text-4xl font-serif font-medium mb-6">Grow in the Word</motion.h2>
            <motion.p variants={fadeInUp} className="text-lg text-muted-foreground mb-10">
              Engage with interactive Biblical trivia and tests. Challenge yourself to memorise scripture and understand the deeper context of the stories that shape our faith.
            </motion.p>
            <motion.div variants={fadeInUp} className="grid sm:grid-cols-3 gap-6 text-left">
              {[
                { title: "Daily Quizzes", desc: "Short bursts of knowledge to start your day." },
                { title: "Deep Dives", desc: "Theological tests for serious students." },
                { title: "Memory Verses", desc: "Tools to write the Word on your heart." }
              ].map((card, i) => (
                <div key={i} className="bg-background p-6 rounded-2xl border border-border shadow-sm hover:shadow-md transition-shadow">
                  <h3 className="font-serif font-medium text-xl mb-2">{card.title}</h3>
                  <p className="text-sm text-muted-foreground">{card.desc}</p>
                </div>
              ))}
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-24 md:py-32 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-background via-primary/3 to-background pointer-events-none" />
        <div className="container px-6 md:px-12 mx-auto relative z-10">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-80px" }} variants={staggerContainer} className="text-center mb-16">
            <motion.p variants={fadeInUp} className="text-primary font-medium text-sm tracking-widest uppercase mb-4">Simple Pricing</motion.p>
            <motion.h2 variants={fadeInUp} className="text-4xl md:text-5xl font-serif font-medium mb-6">
              Invest in your faith journey.
            </motion.h2>
            <motion.p variants={fadeInUp} className="text-lg text-muted-foreground max-w-xl mx-auto">
              Choose the plan that fits your walk. No hidden fees, cancel any time.
            </motion.p>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-80px" }}
            variants={staggerContainer}
            className="grid md:grid-cols-2 gap-8 max-w-3xl mx-auto"
          >
            {plans.map((plan) => (
              <motion.div
                key={plan.id}
                variants={fadeInUp}
                className={`relative rounded-3xl p-8 border transition-all ${
                  plan.highlight
                    ? "bg-secondary text-secondary-foreground border-secondary shadow-2xl shadow-secondary/20 scale-105"
                    : "bg-background border-border hover:border-primary/30 hover:shadow-lg"
                }`}
              >
                {plan.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="bg-primary text-primary-foreground text-xs font-bold px-4 py-1.5 rounded-full tracking-wide uppercase">
                      Most Popular
                    </span>
                  </div>
                )}

                <div className="mb-6">
                  <p className={`text-sm font-semibold tracking-wide uppercase mb-2 ${plan.highlight ? "text-primary" : "text-muted-foreground"}`}>
                    {plan.name}
                  </p>
                  <div className="flex items-baseline gap-1 mb-2">
                    <span className="text-4xl font-serif font-semibold">{plan.price}</span>
                    <span className={`text-sm ${plan.highlight ? "text-secondary-foreground/70" : "text-muted-foreground"}`}>{plan.period}</span>
                  </div>
                  <p className={`text-sm ${plan.highlight ? "text-secondary-foreground/70" : "text-muted-foreground"}`}>{plan.description}</p>
                </div>

                <ul className="space-y-3 mb-8">
                  {plan.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm">
                      <div className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 ${plan.highlight ? "bg-primary/20" : "bg-primary/10"}`}>
                        <Check className="w-2.5 h-2.5 text-primary" />
                      </div>
                      <span className={plan.highlight ? "text-secondary-foreground/90" : "text-foreground"}>{f}</span>
                    </li>
                  ))}
                </ul>

                {user?.plan === plan.id ? (
                  <div className="w-full py-3 rounded-full text-center text-sm font-semibold bg-primary/10 text-primary border border-primary/20">
                    ✓ Current Plan
                  </div>
                ) : (
                  <Button
                    className={`w-full rounded-full h-12 font-semibold ${
                      plan.highlight
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "bg-foreground text-background hover:bg-foreground/90"
                    }`}
                    onClick={() => handleSubscribe(plan)}
                    disabled={paymentLoading === plan.id}
                  >
                    {paymentLoading === plan.id ? "Processing…" : `Get ${plan.name}`}
                  </Button>
                )}
              </motion.div>
            ))}
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 0.5 }}
            className="text-center text-sm text-muted-foreground mt-8"
          >
            Powered by Paystack · Secure payments in Naira · Cancel anytime
          </motion.p>
          <motion.p
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ delay: 0.6 }}
            className="text-center text-xs text-muted-foreground/70 mt-3"
          >
            All payments are non-refundable. For transaction issues, please{" "}
            <button onClick={openSupportEmail} className="underline underline-offset-2 hover:text-foreground transition-colors">
              contact support
            </button>
            .
          </motion.p>
        </div>
      </section>

      {/* Help Centre */}
      <section id="help" className="py-24 md:py-32 bg-muted/30">
        <div className="container px-6 md:px-12 mx-auto max-w-3xl">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-80px" }} variants={staggerContainer} className="text-center mb-14">
            <motion.p variants={fadeInUp} className="text-primary font-medium text-sm tracking-widest uppercase mb-4">Support</motion.p>
            <motion.h2 variants={fadeInUp} className="text-4xl md:text-5xl font-serif font-medium mb-4">Help Centre</motion.h2>
            <motion.p variants={fadeInUp} className="text-lg text-muted-foreground">
              Answers to the most common questions about Genesis Companion.
            </motion.p>
          </motion.div>

          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-60px" }} variants={staggerContainer} className="space-y-3">
            {[
              {
                q: "What is Genesis Companion?",
                a: "Genesis Companion is a Bible-based digital companion that helps you deepen your faith through AI-powered Bible Q&A, daily devotionals, worship music discovery, church community connections, and scripture trivia."
              },
              {
                q: "How do I subscribe to Pro or Premium?",
                a: "Create a free account, verify your phone number, then click 'Get Pro' or 'Get Premium' on the pricing section. Payment is processed securely via Paystack in Nigerian Naira. You'll receive a receipt email immediately after."
              },
              {
                q: "Why do I need to verify my phone number before paying?",
                a: "Phone verification helps us protect your account and prevent unauthorised payments. You only need to verify once — after that, your phone is linked to your account permanently."
              },
              {
                q: "I didn't receive my OTP. What should I do?",
                a: "Check that your phone number is correct and includes the country code (e.g. +234 for Nigeria). You can resend the code once per session (maximum 2 sends per 12 hours). If you're still stuck, contact us at the email below."
              },
              {
                q: "Can I cancel my subscription?",
                a: "Yes — you can cancel at any time by contacting our support team. Your plan remains active until the end of the current billing period. No hidden fees. Please note that all payments are non-refundable. For any transaction issues, reach out to us via the support button below."
              },
              {
                q: "Will my subscription work on the Genesis Companion mobile app?",
                a: "Yes. Once you subscribe here, your plan is saved to your account. When the mobile app launches, sign in with the same account and your Pro or Premium access will be active automatically."
              },
              {
                q: "How do I contact support?",
                a: "Use the 'Click here to get help & support' button below and we'll get back to you as soon as possible. Please include your registered email address in your message."
              },
            ].map((item, i) => (
              <FaqItem key={i} question={item.q} answer={item.a} />
            ))}
          </motion.div>

          {/* Contact CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3 }}
            className="mt-12 text-center"
          >
            <p className="text-muted-foreground mb-4">Still have questions? We're happy to help.</p>
            <button
              type="button"
              onClick={openSupportEmail}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors"
            >
              <Mail className="w-4 h-4" />
              Click here to get help &amp; support
            </button>
          </motion.div>
        </div>
      </section>

      {/* CTA Section */}
      <section id="download" className="py-32 relative overflow-hidden">
        <div className="absolute inset-0 bg-primary/5" />
        <div className="container px-6 md:px-12 mx-auto text-center relative z-10">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} variants={staggerContainer} className="max-w-2xl mx-auto">
            <motion.h2 variants={fadeInUp} className="text-4xl md:text-6xl font-serif font-medium mb-8">
              Begin your journey.
            </motion.h2>
            <motion.p variants={fadeInUp} className="text-xl text-muted-foreground mb-10">
              Download Genesis Companion today and experience the Bible like never before.
            </motion.p>
            <motion.div variants={fadeInUp} className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="rounded-full px-8 h-14 text-base bg-foreground text-background hover:bg-foreground/90 w-full sm:w-auto">
                Get it on Google Play
              </Button>
            </motion.div>
            <motion.p variants={fadeInUp} className="text-sm text-muted-foreground mt-4">
              iOS coming soon
            </motion.p>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-14 border-t border-border/50 bg-background text-muted-foreground">
        <div className="container px-6 mx-auto">
          <div className="flex flex-col md:flex-row items-center md:items-start justify-between gap-10">
            {/* Brand */}
            <div className="flex flex-col items-center md:items-start gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-primary/60" />
                <span className="font-serif font-semibold text-foreground">Genesis Companion</span>
              </div>
              <p className="text-xs opacity-60 max-w-[200px] text-center md:text-left">Your sacred space in a digital world.</p>
            </div>

            {/* Links */}
            <div className="flex flex-wrap justify-center md:justify-end gap-x-8 gap-y-3 text-sm">
              <a href="#features" className="hover:text-foreground transition-colors">Features</a>
              <a href="#pricing" className="hover:text-foreground transition-colors">Pricing</a>
              <a href="#community" className="hover:text-foreground transition-colors">Community</a>
              <a href="#help" className="hover:text-foreground transition-colors">Help Centre</a>
              <button
                type="button"
                onClick={openSupportEmail}
                className="hover:text-foreground transition-colors flex items-center gap-1"
              >
                <Mail className="w-3.5 h-3.5" />
                Get Help &amp; Support
              </button>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-border/40 text-center text-xs opacity-50">
            © {new Date().getFullYear()} Genesis Companion · All rights reserved
          </div>
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        onClose={handleAuthSuccess}
        defaultTab={authTab}
      />

      <PhoneVerifyModal
        open={phoneVerifyOpen}
        phone={user?.phone ?? null}
        onClose={() => { setPhoneVerifyOpen(false); setPlanAfterVerify(null); }}
        onVerified={handlePhoneVerified}
      />
    </div>
  );
}
