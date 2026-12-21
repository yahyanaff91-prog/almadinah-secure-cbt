import React from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/auth/session";
import AdminShell from "@/components/layout/AdminShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthenticatedUser();
  if (!ctx) {
    redirect("/login");
  }
  if (!["admin", "teacher", "proctor"].includes(ctx.user.role)) {
    redirect("/student");
  }

  return (
    <AdminShell userName={ctx.user.full_name} userRole={ctx.user.role}>
      {children}
    </AdminShell>
  );
}
