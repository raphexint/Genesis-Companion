import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import crypto from "crypto";
import router from "./routes";
import { logger } from "./lib/logger";
import { db, pool, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { sendPaymentReceiptEmail } from "./lib/mailer";

const PgStore = connectPgSimple(session);

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

app.use(cors({ origin: true, credentials: true }));

// Paystack webhook — must come BEFORE express.json() to get raw body
app.post(
  "/api/paystack/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) { res.sendStatus(500); return; }

    const signature = req.headers["x-paystack-signature"] as string | undefined;
    const expected = crypto
      .createHmac("sha512", secretKey)
      .update(req.body as Buffer)
      .digest("hex");

    if (signature !== expected) { res.sendStatus(401); return; }

    type WebhookPayload = {
      event: string;
      data: {
        reference: string;
        amount: number;
        status: string;
        customer: { email: string };
        metadata?: { plan?: string };
      };
    };

    const payload = JSON.parse((req.body as Buffer).toString()) as WebhookPayload;

    if (payload.event === "charge.success" && payload.data.status === "success") {
      const { reference, amount, customer, metadata } = payload.data;
      const plan = metadata?.plan;
      const email = customer?.email;

      if (plan && email) {
        const [updated] = await db
          .update(usersTable)
          .set({ plan, paystackReference: reference, updatedAt: new Date() })
          .where(eq(usersTable.email, email))
          .returning();

        if (updated) {
          const planAmounts: Record<string, number> = { pro: 2000, premium: 3000 };
          sendPaymentReceiptEmail(
            updated.email,
            updated.name,
            plan,
            reference,
            planAmounts[plan] ?? Math.round(amount / 100),
          ).catch(() => {});
        }
      }
    }

    res.sendStatus(200);
  },
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    store: new PgStore({ pool, tableName: "sessions", createTableIfMissing: true }),
    secret: process.env.SESSION_SECRET ?? "genesis-companion-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    },
  }),
);

app.use("/api", router);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error({ err }, "unhandled server error");
  res.status(500).json({ error: "An unexpected error occurred. Please try again." });
});

export default app;
