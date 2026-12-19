"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { SignOutLoader } from "@/components/layout/session-vault";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";

export function AdminSignOut() {
  const router = useRouter();
  const { toast } = useToast();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    const response = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (!response?.ok) {
      toast({ kind: "error", title: "Couldn’t sign out. Try again." });
      setSigningOut(false);
      return;
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      {signingOut && <SignOutLoader />}
      <Button type="button" variant="secondary" className="h-11 shrink-0" disabled={signingOut} onClick={signOut}>
        <LogOut size={16} aria-hidden="true" />
        Sign out
      </Button>
    </>
  );
}
