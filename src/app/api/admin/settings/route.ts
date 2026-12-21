import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleApiError } from "@/lib/api-response";

const settingsSchema = z.object({
  school_name: z.string().trim().min(2),
  school_subtitle: z.string().trim().min(2),
  school_logo_url: z.string().trim().optional().nullable(),
  academic_year: z.string().trim().min(4),
  show_score_default: z.boolean(),
  allow_kiosk_mode: z.boolean(),
  seb_download_url: z.string().trim().optional().nullable(),
  warning_threshold: z.number().int().min(3).max(10),
});

export async function GET() {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("app_settings")
      .select("*")
      .eq("id", 1)
      .single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const body = settingsSchema.parse(await req.json());
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("app_settings")
      .upsert({
        id: 1,
        ...body,
      })
      .select("*")
      .single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (error) {
    return handleApiError(error);
  }
}
