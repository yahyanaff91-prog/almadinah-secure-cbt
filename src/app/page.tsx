import { redirect } from "next/navigation";
import { getAuthenticatedUser, getHomePathForRole } from "@/lib/auth/session";

export default async function HomePage() {
  const ctx = await getAuthenticatedUser();
  if (ctx) {
    redirect(getHomePathForRole(ctx.user.role));
  }
  redirect("/login");
}
