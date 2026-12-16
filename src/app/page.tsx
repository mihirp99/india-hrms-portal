import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/dal";
import { ROLE_HOME } from "@/lib/rbac/roles";

/** The front door: send people to their own dashboard, or to the login page. */
export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? ROLE_HOME[user.role] : "/login");
}
