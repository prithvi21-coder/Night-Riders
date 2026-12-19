import { corsHeaders } from "../_shared/cors.ts";
import { requireAdmin, serviceClient } from "../_shared/admin.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    await requireAdmin(req);
    const { rider_id, is_active, is_on_duty } = await req.json();
    if (!rider_id) throw new Error("rider_id required");
    const service = serviceClient();
    if (typeof is_active === "boolean") {
      const { error } = await service.from("profiles").update({ is_active }).eq("id", rider_id);
      if (error) throw error;
    }
    if (typeof is_on_duty === "boolean") {
      const { error } = await service.from("riders").update({ is_on_duty }).eq("id", rider_id);
      if (error) throw error;
    }
    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400, headers: corsHeaders });
  }
});
