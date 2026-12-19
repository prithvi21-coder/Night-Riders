import { corsHeaders } from "../_shared/cors.ts";
import { requireAdmin, serviceClient } from "../_shared/admin.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const admin = await requireAdmin(req);
    const body = await req.json();
    if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(body.username ?? "")) throw new Error("Invalid username");
    if ((body.password ?? "").length < 8) throw new Error("Password must have at least 8 characters");
    const service = serviceClient();
    const email = `${body.username.toLowerCase()}@riders.campus.local`;
    const { data: created, error } = await service.auth.admin.createUser({
      email, password: body.password, email_confirm: true,
      user_metadata: { full_name: body.full_name, role: "rider" },
    });
    if (error) throw error;
    const { error: profileError } = await service.from("profiles").insert({
      id: created.user.id, role: "rider", full_name: body.full_name,
      email, phone_number: body.phone_number ?? null, is_active: true,
    });
    if (profileError) throw profileError;
    const { error: riderError } = await service.from("riders").insert({
      id: created.user.id, username: body.username, assigned_hostel: body.assigned_hostel,
      assigned_block: body.assigned_block || null, is_on_duty: true,
      created_by_admin_id: admin.userId,
    });
    if (riderError) throw riderError;
    return Response.json({ ok: true, rider_id: created.user.id }, { headers: corsHeaders });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400, headers: corsHeaders });
  }
});
