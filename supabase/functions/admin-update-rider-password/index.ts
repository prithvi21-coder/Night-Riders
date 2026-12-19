import { corsHeaders } from "../_shared/cors.ts";
import { requireAdmin, serviceClient } from "../_shared/admin.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    await requireAdmin(req);
    const { rider_id, password } = await req.json();
    if (!rider_id || (password ?? "").length < 8) throw new Error("Invalid rider or password");
    const { error } = await serviceClient().auth.admin.updateUserById(rider_id, { password });
    if (error) throw error;
    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400, headers: corsHeaders });
  }
});
