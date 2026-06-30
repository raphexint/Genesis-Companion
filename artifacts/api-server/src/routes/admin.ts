import { Router } from "express";
import { eq, desc, count } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";

const router = Router();

async function requireAdmin(
  req: import("express").Request,
  res: import("express").Response,
  next: import("express").NextFunction,
) {
  const userId = (req.session as { userId?: number }).userId;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  if (!user?.isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  next();
}

router.get("/admin/users", requireAdmin, async (req, res) => {
  const users = await db
    .select({
      id: usersTable.id,
      name: usersTable.name,
      email: usersTable.email,
      plan: usersTable.plan,
      isAdmin: usersTable.isAdmin,
      paystackReference: usersTable.paystackReference,
      createdAt: usersTable.createdAt,
    })
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt));
  res.json(users);
});

router.get("/admin/stats", requireAdmin, async (req, res) => {
  const [total] = await db.select({ count: count() }).from(usersTable);
  const [pro] = await db
    .select({ count: count() })
    .from(usersTable)
    .where(eq(usersTable.plan, "pro"));
  const [premium] = await db
    .select({ count: count() })
    .from(usersTable)
    .where(eq(usersTable.plan, "premium"));
  const [free] = await db
    .select({ count: count() })
    .from(usersTable)
    .where(eq(usersTable.plan, "free"));

  const proCount = Number(pro?.count ?? 0);
  const premiumCount = Number(premium?.count ?? 0);
  const monthlyRevenue = proCount * 1500 + premiumCount * 3000;

  res.json({
    totalUsers: Number(total?.count ?? 0),
    freeUsers: Number(free?.count ?? 0),
    proUsers: proCount,
    premiumUsers: premiumCount,
    monthlyRevenue,
  });
});

router.patch("/admin/users/:id/plan", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const { plan } = req.body as { plan?: string };
  const validPlans = ["free", "pro", "premium"];
  if (!plan || !validPlans.includes(plan)) {
    res.status(400).json({ error: "Invalid plan" });
    return;
  }
  const [updated] = await db
    .update(usersTable)
    .set({ plan, updatedAt: new Date() })
    .where(eq(usersTable.id, id))
    .returning({ id: usersTable.id, plan: usersTable.plan });
  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json(updated);
});

router.patch("/admin/users/:id/toggle-admin", requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, id))
    .limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const [updated] = await db
    .update(usersTable)
    .set({ isAdmin: !user.isAdmin, updatedAt: new Date() })
    .where(eq(usersTable.id, id))
    .returning({ id: usersTable.id, isAdmin: usersTable.isAdmin });
  res.json(updated);
});

export default router;
