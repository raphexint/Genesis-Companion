import { Router } from "express";
import { eq, and, gt, count } from "drizzle-orm";
import { db, usersTable, otpTable, smsDeliveryReportsTable } from "@workspace/db";
import { sendSmsOtp } from "../lib/sendchamp";

const router = Router();
const OTP_WINDOW_MS = 12 * 60 * 60 * 1000;
const OTP_MAX_SENDS = 2;

// Sendchamp delivery-report webhook — receives SMS/OTP status callbacks
router.post("/sendchamp/webhook", async (req, res) => {
  const secret = process.env.SENDCHAMP_WEBHOOK_SECRET;
  const isProd = process.env.NODE_ENV === "production";

  // Require a shared-secret token. Mandatory in production; if a secret is
  // configured in any environment it must match.
  if (isProd && !secret) {
    req.log.error("SENDCHAMP_WEBHOOK_SECRET not set — rejecting webhook in production");
    res.sendStatus(401);
    return;
  }
  if (secret && req.query.token !== secret) {
    res.sendStatus(401);
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const data = (body.data ?? body) as Record<string, unknown>;

  const messageId =
    (data.id as string) ??
    (data.message_id as string) ??
    (data.sms_id as string) ??
    null;
  const phone =
    (data.phone_number as string) ??
    (data.to as string) ??
    (data.phone as string) ??
    null;
  const status =
    (data.status as string) ??
    (data.delivery_status as string) ??
    (body.event as string) ??
    null;
  const reason =
    (data.reason as string) ??
    (data.message as string) ??
    null;

  // Reject obviously-invalid payloads so we don't store junk rows.
  if (!messageId && !status) {
    res.status(400).json({ error: "Missing message identifier and status" });
    return;
  }

  try {
    await db.insert(smsDeliveryReportsTable).values({
      messageId,
      phone,
      status,
      reason,
      rawPayload: body,
    });
    req.log.info({ messageId, phone, status }, "sendchamp delivery report stored");
    res.sendStatus(200);
  } catch (err) {
    // Return 5xx so Sendchamp retries instead of silently dropping the report.
    req.log.error({ err }, "failed to store sendchamp delivery report");
    res.sendStatus(500);
  }
});

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function normalisePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return `+234${digits.slice(1)}`;
  if (digits.startsWith("234")) return `+${digits}`;
  return `+${digits}`;
}

function userPayload(user: typeof usersTable.$inferSelect) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    phone: user.phone,
    phoneVerified: user.phoneVerified,
    email: user.email,
    plan: user.plan,
    isAdmin: user.isAdmin,
  };
}

async function checkRateLimit(phone: string): Promise<{ limited: boolean; retryAfter?: string }> {
  const windowStart = new Date(Date.now() - OTP_WINDOW_MS);
  const [result] = await db
    .select({ total: count() })
    .from(otpTable)
    .where(and(eq(otpTable.phone, phone), gt(otpTable.createdAt, windowStart)));

  const total = Number(result?.total ?? 0);
  if (total < OTP_MAX_SENDS) return { limited: false };

  // Find the oldest OTP in the window — retry is allowed 12h after it
  const [oldest] = await db
    .select({ createdAt: otpTable.createdAt })
    .from(otpTable)
    .where(and(eq(otpTable.phone, phone), gt(otpTable.createdAt, windowStart)))
    .orderBy(otpTable.createdAt)
    .limit(1);

  const retryAfter = new Date((oldest?.createdAt.getTime() ?? Date.now()) + OTP_WINDOW_MS);
  return { limited: true, retryAfter: retryAfter.toISOString() };
}

router.post("/auth/sms/send-otp", async (req, res) => {
  const { phone } = req.body as { phone?: string };
  if (!phone) {
    res.status(400).json({ error: "Phone number is required" });
    return;
  }
  const normalised = normalisePhone(phone);

  const { limited, retryAfter } = await checkRateLimit(normalised);
  if (limited) {
    res.status(429).json({ error: "rate_limited", retryAfter });
    return;
  }

  const otp = generateOtp();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  try {
    await sendSmsOtp(normalised, otp);
    await db.insert(otpTable).values({ phone: normalised, code: otp, expiresAt });
    res.json({ success: true, phone: normalised });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to send OTP" });
  }
});

router.post("/auth/sms/verify-otp", async (req, res) => {
  const { phone, code, name, username, email } = req.body as {
    phone?: string;
    code?: string;
    name?: string;
    username?: string;
    email?: string;
  };

  if (!phone || !code) {
    res.status(400).json({ error: "Phone and OTP code are required" });
    return;
  }
  const normalised = normalisePhone(phone);

  const [record] = await db
    .select()
    .from(otpTable)
    .where(
      and(
        eq(otpTable.phone, normalised),
        eq(otpTable.code, code),
        eq(otpTable.used, false),
        gt(otpTable.expiresAt, new Date()),
      ),
    )
    .orderBy(otpTable.createdAt)
    .limit(1);

  if (!record) {
    res.status(400).json({ error: "Invalid or expired code" });
    return;
  }

  await db.update(otpTable).set({ used: true }).where(eq(otpTable.id, record.id));

  let user = (await db.select().from(usersTable).where(eq(usersTable.phone, normalised)).limit(1))[0];

  if (!user) {
    if (!name || !username || !email) {
      res.status(200).json({ verified: true, needsProfile: true, phone: normalised });
      return;
    }
    const existingEmail = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
    if (existingEmail.length > 0) {
      res.status(400).json({ error: "Email already registered" });
      return;
    }
    const existingUsername = await db.select().from(usersTable).where(eq(usersTable.username, username)).limit(1);
    if (existingUsername.length > 0) {
      res.status(400).json({ error: "Username already taken" });
      return;
    }
    const [newUser] = await db
      .insert(usersTable)
      .values({ name, username, email, phone: normalised, passwordHash: "", phoneVerified: true })
      .returning();
    user = newUser;
  } else {
    const [updated] = await db
      .update(usersTable)
      .set({ phoneVerified: true })
      .where(eq(usersTable.id, user.id))
      .returning();
    user = updated;
  }

  (req.session as { userId?: number }).userId = user.id;
  res.json({ verified: true, needsProfile: false, user: userPayload(user) });
});

// Send OTP to verify phone for an already-logged-in user
router.post("/auth/phone/send-otp", async (req, res) => {
  const userId = (req.session as { userId?: number }).userId;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  if (!user.phone) {
    res.status(400).json({ error: "No phone number on your account" });
    return;
  }

  const normalised = normalisePhone(user.phone);

  const { limited, retryAfter } = await checkRateLimit(normalised);
  if (limited) {
    res.status(429).json({ error: "rate_limited", retryAfter });
    return;
  }

  const otp = generateOtp();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  try {
    await sendSmsOtp(normalised, otp);
    await db.insert(otpTable).values({ phone: normalised, code: otp, expiresAt });
    res.json({ success: true, phone: normalised });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to send OTP" });
  }
});

// Verify OTP to confirm phone ownership for a logged-in user
router.post("/auth/phone/verify-otp", async (req, res) => {
  const userId = (req.session as { userId?: number }).userId;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const { code } = req.body as { code?: string };
  if (!code) {
    res.status(400).json({ error: "OTP code is required" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user || !user.phone) {
    res.status(400).json({ error: "User has no phone number" });
    return;
  }

  const normalised = normalisePhone(user.phone);

  const [record] = await db
    .select()
    .from(otpTable)
    .where(
      and(
        eq(otpTable.phone, normalised),
        eq(otpTable.code, code),
        eq(otpTable.used, false),
        gt(otpTable.expiresAt, new Date()),
      ),
    )
    .orderBy(otpTable.createdAt)
    .limit(1);

  if (!record) {
    res.status(400).json({ error: "Invalid or expired code" });
    return;
  }

  await db.update(otpTable).set({ used: true }).where(eq(otpTable.id, record.id));
  const [updated] = await db
    .update(usersTable)
    .set({ phoneVerified: true, updatedAt: new Date() })
    .where(eq(usersTable.id, userId))
    .returning();

  res.json({ success: true, user: userPayload(updated) });
});

export default router;
