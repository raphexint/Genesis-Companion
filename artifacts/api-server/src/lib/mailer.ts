import nodemailer from "nodemailer";

const SMTP_PORT = Number(process.env.SMTP_PORT) || 465;
const SMTP_USER = process.env.SMTP_USER?.trim();
const SMTP_PASS = process.env.SMTP_PASS?.trim();

const transporter = nodemailer.createTransport({
  host: (process.env.SMTP_HOST ?? "mail.privateemail.com").trim(),
  port: SMTP_PORT,
  secure: SMTP_PORT === 465, // SSL/TLS on 465, STARTTLS otherwise
  auth: {
    user: SMTP_USER,
    pass: SMTP_PASS,
  },
});

const FROM = `"Genesis Companion" <${SMTP_USER}>`;

export async function sendWelcomeEmail(to: string, name: string) {
  await transporter.sendMail({
    from: FROM,
    to,
    subject: "Welcome to Genesis Companion 📖",
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background:#f5f0e8;font-family:'Outfit',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f0e8;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.07);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#2d1b4e 0%,#4a2d7a 100%);padding:40px 48px;text-align:center;">
              <p style="margin:0 0 8px;color:#c9a84c;font-size:13px;letter-spacing:2px;text-transform:uppercase;font-weight:600;">A Sanctuary in Your Pocket</p>
              <h1 style="margin:0;color:#fff;font-size:32px;font-weight:700;letter-spacing:-0.5px;">Genesis Companion</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:48px;">
              <h2 style="margin:0 0 16px;color:#1a1a2e;font-size:24px;font-weight:700;">Welcome, ${name}! 🙏</h2>
              <p style="margin:0 0 20px;color:#555;font-size:16px;line-height:1.7;">
                We're so glad you're here. Your account has been created and you're now part of the Genesis Companion community — a place where ancient wisdom meets modern revelation.
              </p>
              <p style="margin:0 0 20px;color:#555;font-size:16px;line-height:1.7;">
                You're currently on the <strong style="color:#2d1b4e;">Free plan</strong>. When you're ready to go deeper, upgrade to <strong>Pro</strong> or <strong>Premium</strong> to unlock:
              </p>
              <table cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                <tr><td style="padding:6px 0;color:#555;font-size:15px;">📖 &nbsp; AI-powered Bible study companion</td></tr>
                <tr><td style="padding:6px 0;color:#555;font-size:15px;">🎵 &nbsp; Curated worship music playlists</td></tr>
                <tr><td style="padding:6px 0;color:#555;font-size:15px;">❓ &nbsp; Daily scripture trivia & challenges</td></tr>
                <tr><td style="padding:6px 0;color:#555;font-size:15px;">🏛️ &nbsp; Church community connections</td></tr>
              </table>
              <div style="text-align:center;margin:32px 0;">
                <a href="https://www.raphexint.com/#pricing" style="display:inline-block;background:#c9a84c;color:#fff;text-decoration:none;padding:14px 36px;border-radius:50px;font-weight:700;font-size:16px;letter-spacing:0.3px;">Explore Plans →</a>
              </div>
              <p style="margin:24px 0 0;color:#888;font-size:14px;line-height:1.6;">
                Blessings on your journey,<br/>
                <strong style="color:#2d1b4e;">The Genesis Companion Team</strong>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#f5f0e8;padding:24px 48px;text-align:center;border-top:1px solid #e8dfc8;">
              <p style="margin:0;color:#aaa;font-size:12px;">© ${new Date().getFullYear()} Genesis Companion · <a href="https://www.raphexint.com" style="color:#c9a84c;text-decoration:none;">raphexint.com</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  });
}

export async function sendPaymentReceiptEmail(
  to: string,
  name: string,
  plan: string,
  reference: string,
  amount: number,
) {
  const planLabel = plan.charAt(0).toUpperCase() + plan.slice(1);
  const date = new Date().toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" });

  await transporter.sendMail({
    from: FROM,
    to,
    subject: `Payment Receipt — Genesis Companion ${planLabel} Plan`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background:#f5f0e8;font-family:'Outfit',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f0e8;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.07);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#2d1b4e 0%,#4a2d7a 100%);padding:40px 48px;text-align:center;">
              <p style="margin:0 0 8px;color:#c9a84c;font-size:13px;letter-spacing:2px;text-transform:uppercase;font-weight:600;">Payment Confirmed</p>
              <h1 style="margin:0;color:#fff;font-size:32px;font-weight:700;">Genesis Companion</h1>
            </td>
          </tr>
          <!-- Receipt Box -->
          <tr>
            <td style="padding:48px;">
              <h2 style="margin:0 0 8px;color:#1a1a2e;font-size:22px;font-weight:700;">Thank you, ${name}! 🎉</h2>
              <p style="margin:0 0 32px;color:#555;font-size:16px;line-height:1.7;">
                Your payment was successful and your <strong style="color:#2d1b4e;">${planLabel} plan</strong> is now active. Here's your receipt for your records.
              </p>

              <!-- Receipt table -->
              <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e8dfc8;border-radius:12px;overflow:hidden;margin-bottom:32px;">
                <tr style="background:#f9f5ee;">
                  <td colspan="2" style="padding:16px 20px;font-weight:700;color:#2d1b4e;font-size:14px;letter-spacing:0.5px;text-transform:uppercase;">Receipt Summary</td>
                </tr>
                <tr style="border-top:1px solid #e8dfc8;">
                  <td style="padding:14px 20px;color:#666;font-size:14px;">Plan</td>
                  <td style="padding:14px 20px;color:#1a1a2e;font-size:14px;font-weight:600;text-align:right;">${planLabel}</td>
                </tr>
                <tr style="border-top:1px solid #e8dfc8;background:#fafafa;">
                  <td style="padding:14px 20px;color:#666;font-size:14px;">Amount Paid</td>
                  <td style="padding:14px 20px;color:#1a1a2e;font-size:14px;font-weight:600;text-align:right;">₦${amount.toLocaleString()}</td>
                </tr>
                <tr style="border-top:1px solid #e8dfc8;">
                  <td style="padding:14px 20px;color:#666;font-size:14px;">Billing Period</td>
                  <td style="padding:14px 20px;color:#1a1a2e;font-size:14px;font-weight:600;text-align:right;">Monthly</td>
                </tr>
                <tr style="border-top:1px solid #e8dfc8;background:#fafafa;">
                  <td style="padding:14px 20px;color:#666;font-size:14px;">Date</td>
                  <td style="padding:14px 20px;color:#1a1a2e;font-size:14px;font-weight:600;text-align:right;">${date}</td>
                </tr>
                <tr style="border-top:1px solid #e8dfc8;">
                  <td style="padding:14px 20px;color:#666;font-size:14px;">Reference</td>
                  <td style="padding:14px 20px;font-size:13px;text-align:right;"><code style="background:#f0ebe0;padding:3px 8px;border-radius:4px;color:#2d1b4e;font-family:monospace;">${reference}</code></td>
                </tr>
              </table>

              <p style="margin:0 0 20px;color:#555;font-size:15px;line-height:1.7;">
                You now have full access to all <strong>${planLabel}</strong> features. If you have any questions or need support, reply to this email and we'll be happy to help.
              </p>

              <div style="text-align:center;margin:32px 0;">
                <a href="https://www.raphexint.com" style="display:inline-block;background:#c9a84c;color:#fff;text-decoration:none;padding:14px 36px;border-radius:50px;font-weight:700;font-size:16px;">Go to Genesis Companion →</a>
              </div>

              <p style="margin:24px 0 0;color:#888;font-size:14px;line-height:1.6;">
                God bless you,<br/>
                <strong style="color:#2d1b4e;">The Genesis Companion Team</strong>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#f5f0e8;padding:24px 48px;text-align:center;border-top:1px solid #e8dfc8;">
              <p style="margin:0;color:#aaa;font-size:12px;">© ${new Date().getFullYear()} Genesis Companion · <a href="https://www.raphexint.com" style="color:#c9a84c;text-decoration:none;">raphexint.com</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  });
}
