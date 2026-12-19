import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export function supabaseForRequest(req: Request) {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
  );
}

export function serviceClient() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

export async function requireAdmin(req: Request) {
  const supabase = supabaseForRequest(req);
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Unauthorized");
  const { data: profile } = await supabase.from("profiles").select("role,is_active").eq("id", auth.user.id).single();
  if (profile?.role !== "admin" || !profile.is_active) throw new Error("Forbidden");
  return { userId: auth.user.id, supabase };
}
