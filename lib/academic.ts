import type { Academic } from "@/lib/place-match";
import { supabase } from "@/lib/supabase/client";

/** The signed-in student's department and school, or why we don't have one. */
export async function loadAcademic(): Promise<{ status: "guest" | "unset" | "error" } | { status: "ready"; academic: Academic }> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { status: "guest" };

  const { data: profile, error } = await supabase
    .from("profiles").select("department_id,school_id").eq("id", data.session.user.id).maybeSingle();
  if (error) return { status: "error" };
  if (!profile?.department_id) return { status: "unset" };

  const [department, school] = await Promise.all([
    supabase.from("departments").select("name,short_name").eq("id", profile.department_id).maybeSingle(),
    supabase.from("schools").select("name,short_name").eq("id", profile.school_id).maybeSingle(),
  ]);
  if (!department.data) return { status: "error" };
  return { status: "ready", academic: { department: department.data, school: school.data } };
}
