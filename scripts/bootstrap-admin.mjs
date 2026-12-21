/**
 * Bootstrap script to create initial Admin, Proctor, and Demo Student accounts
 * in Supabase Auth and public tables.
 *
 * Usage:
 *   node --env-file=.env.local scripts/bootstrap-admin.mjs
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const domain = process.env.CBT_EMAIL_DOMAIN || "cbt.almadinah.sch.id";

if (!url || !serviceKey) {
  console.error(
    "ERROR: Pastikan NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY sudah diisi di .env.local"
  );
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function ensureUser({ username, password, fullName, role }) {
  const email = `${username}@${domain}`;
  const { data: existing } = await admin
    .from("users")
    .select("id")
    .eq("username", username)
    .single();

  if (existing) {
    console.log(`[SKIP] Akun "${username}" sudah ada.`);
    return existing.id;
  }

  const { data: authCreated, error: authErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, role },
  });

  if (authErr || !authCreated.user) {
    throw new Error(`Gagal membuat auth user ${username}: ${authErr?.message}`);
  }

  const userId = authCreated.user.id;
  const { error: profileErr } = await admin.from("users").insert({
    id: userId,
    username,
    email,
    full_name: fullName,
    role,
    is_active: true,
  });

  if (profileErr) throw profileErr;
  console.log(`[OK] Akun ${role.toUpperCase()} dibuat -> username: ${username} | password: ${password}`);
  return userId;
}

async function main() {
  console.log("=== Bootstrap Akun Awal ALMADINAH SECURE CBT ===");

  // 1. Admin
  await ensureUser({
    username: "admin",
    password: "AdminCBT2026!",
    fullName: "Administrator Almadinah",
    role: "admin",
  });

  // 2. Proctor / Pengawas
  const proctorId = await ensureUser({
    username: "proktor01",
    password: "ProktorCBT2026!",
    fullName: "Ustadz Pengawas Ruang 1",
    role: "proctor",
  });

  await admin.from("teachers").upsert(
    {
      user_id: proctorId,
      nip: "198501012010011001",
      full_name: "Ustadz Pengawas Ruang 1",
      specialization: "Pengawas Ujian CBT",
      is_proctor: true,
    },
    { onConflict: "user_id" }
  );

  // 3. Demo Student assigned to 9A SMP
  const studentUserId = await ensureUser({
    username: "siswa001",
    password: "SiswaCBT2026!",
    fullName: "Ahmad Fauzan",
    role: "student",
  });

  const { data: cls } = await admin
    .from("classes")
    .select("id")
    .eq("name", "9A SMP")
    .single();

  await admin.from("students").upsert(
    {
      user_id: studentUserId,
      nis: "2026001",
      nisn: "0091234567",
      participant_number: "26-09-001",
      full_name: "Ahmad Fauzan",
      class_id: cls?.id ?? null,
      gender: "L",
    },
    { onConflict: "user_id" }
  );

  console.log("=== Bootstrap Selesai ===");
  console.log("Token ujian sampel dari migration 003: ALM202");
}

main().catch((err) => {
  console.error("Bootstrap gagal:", err);
  process.exit(1);
});
