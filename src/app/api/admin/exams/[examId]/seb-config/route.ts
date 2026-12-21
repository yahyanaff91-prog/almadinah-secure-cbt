import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateSebConfigXml } from "@/lib/security/seb-config";
import { handleApiError } from "@/lib/api-response";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ examId: string }> }
) {
  try {
    await requireRole(["admin", "proctor"]);
    const { examId } = await context.params;
    const admin = createAdminClient();

    const { data: exam, error } = await admin
      .from("exams")
      .select("id, title")
      .eq("id", examId)
      .single();

    if (error || !exam) {
      return NextResponse.json({ error: "Ujian tidak ditemukan." }, { status: 404 });
    }

    const origin =
      process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin || "http://localhost:3000";
    const startUrl = `${origin.replace(/\/$/, "")}/login?seb=1&exam=${exam.id}`;
    const xml = generateSebConfigXml({
      examTitle: exam.title,
      startUrl,
    });

    const slug = exam.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/seb",
        "Content-Disposition": `attachment; filename="almadinah-cbt-${slug || exam.id}.seb"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
