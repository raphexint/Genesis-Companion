import { Router } from "express";
import bcrypt from "bcryptjs";
import { eq, count } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { sendWelcomeEmail } from "../lib/mailer";

const router = Router();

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

router.post("/auth/register", async (req, res) => {
  const { name, username, phone, email, password } = req.body as {
    name?: string;
    username?: string;
    phone?: string;
    email?: string;
    password?: string;
  };
  if (!name || !username || !email || !password) {
    res.status(400).json({ error: "Name, username, email and password are required" });
    return;
  }
  if (username.length < 3) {
    res.status(400).json({ error: "Username must be at least 3 characters" });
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

  const passwordHash = await bcrypt.hash(password, 10);
  const [totalResult] = await db.select({ count: count() }).from(usersTable);
  const isFirstUser = Number(totalResult?.count ?? 0) === 0;

  const [user] = await db
    .insert(usersTable)
    .values({ name, username, phone: phone ?? null, email, passwordHash, isAdmin: isFirstUser })
    .returning();

  (req.session as { userId?: number }).userId = user.id;
  sendWelcomeEmail(user.email, user.name).catch(() => {});
  res.json(userPayload(user));
});

router.post("/auth/login", async (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (!user) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }
  (req.session as { userId?: number }).userId = user.id;
  res.json(userPayload(user));
});

router.post("/auth/logout", (req, res) => {
  req.session.destroy(() => {});
  res.json({ success: true });
});

router.get("/auth/me", async (req, res) => {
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
  res.json(userPayload(user));
});

export default router;
