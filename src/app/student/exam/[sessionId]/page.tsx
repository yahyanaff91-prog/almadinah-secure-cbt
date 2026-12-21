import React from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/auth/session";
import ExamRunnerClient from "@/components/exam/ExamRunnerClient";

export default async function StudentExamSessionPage(props: {
  params: Promise<{ sessionId: string }>;
}) {
  const ctx = await getAuthenticatedUser();
  if (!ctx || ctx.user.role !== "student") {
    redirect("/login");
  }
  const { sessionId } = await props.params;
  return <ExamRunnerClient sessionId={sessionId} />;
}
