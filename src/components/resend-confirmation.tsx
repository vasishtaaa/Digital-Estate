"use client";

import { useState } from "react";
import { Button } from "@/components/ui/primitives";

export type Confirmation = "requested" | "limited" | "unavailable";

export function ResendConfirmation({ email, initial }: { email: string; initial?: Confirmation }) {
  const [status, setStatus] = useState(initial);
  const [loading, setLoading] = useState(false);

  async function resend() {
    setLoading(true);
    try {
      const response = await fetch("/api/auth/resend-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setStatus(response.ok ? "requested" : response.status === 429 ? "limited" : "unavailable");
    } catch {
      setStatus("unavailable");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <p role="status" className="text-sm">
        {status === "requested" && "Check your inbox and spam folder. Open the latest confirmation link, then sign in."}
        {status === "limited" && "Too many email requests. Check your inbox or wait before trying again."}
        {status === "unavailable" && "We couldn’t send the confirmation email. Please try again later."}
      </p>
      <Button type="button" variant="secondary" loading={loading} onClick={resend}>
        Resend confirmation email
      </Button>
    </div>
  );
}
