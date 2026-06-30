const BASE_URL = "https://api.sendchamp.com/api/v1";

function getKey() {
  const key = process.env.SENDCHAMP_API_KEY;
  if (!key) throw new Error("SENDCHAMP_API_KEY is not set");
  return key;
}

export async function sendSmsOtp(phone: string, otp: string): Promise<string | null> {
  const normalised = phone.startsWith("+") ? phone : `+${phone}`;
  const res = await fetch(`${BASE_URL}/sms/send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getKey()}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      to: [normalised],
      message: `Your Genesis Companion verification code is: ${otp}. It expires in 10 minutes.`,
      sender_name: "GenComp",
      route: "international",
    }),
  });

  const data = await res.json() as {
    status: string;
    message?: string;
    data?: { id?: string; data?: Array<{ id?: string }> };
  };
  if (!res.ok || data.status === "error") {
    throw new Error(data.message ?? "Failed to send SMS");
  }

  return data.data?.id ?? data.data?.data?.[0]?.id ?? null;
}
