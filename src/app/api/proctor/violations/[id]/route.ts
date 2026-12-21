import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

const patchSchema = z.object({
  proctor_status: z.enum(["pending", "reviewed", "cleared", "flagged_for_action"]),
  proctor_notes: z.string().max(500).optional().nullable(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole(["admin", "proctor"]);
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());
    const admin = createAdminClient();

    const { data, error } = await admin
      .from("violation_logs")
      .update({
        proctor_status: body.proctor_status,
        proctor_notes: body.proctor_notes ?? null,
        handled_by: ctx.user.id,
        handled_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return handleApiError(error);
  }
}
