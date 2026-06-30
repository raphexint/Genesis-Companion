import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { sendPaymentReceiptEmail } from "../lib/mailer";

const router = Router();

router.post("/paystack/verify", async (req, res) => {
  const userId = (req.session as { userId?: number }).userId;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { reference, plan } = req.body as { reference?: string; plan?: string };
  if (!reference || !plan) {
    res.status(400).json({ error: "reference and plan are required" });
    return;
  }
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    res.status(500).json({ error: "Paystack not configured" });
    return;
  }
  const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secretKey}` },
  });
  const data = (await response.json()) as { status: boolean; data?: { status: string } };
  if (data.status && data.data?.status === "success") {
    const [updated] = await db
      .update(usersTable)
      .set({ plan, paystackReference: reference, updatedAt: new Date() })
      .where(eq(usersTable.id, userId))
      .returning();
    const planAmounts: Record<string, number> = { pro: 2000, premium: 3000 };
    if (updated) {
      sendPaymentReceiptEmail(
        updated.email,
        updated.name,
        plan,
        reference,
        planAmounts[plan] ?? 0,
      ).catch(() => {});
    }
    res.json({ success: true, plan });
    return;
  }
  res.status(400).json({ error: "Payment verification failed" });
});

export default router;
