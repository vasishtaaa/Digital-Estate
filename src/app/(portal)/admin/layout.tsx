import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/services/auth";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getCurrentSession();
  if (!session || session.user.platform_role !== "admin") redirect("/admin-login");
  return <>{children}</>;
}
