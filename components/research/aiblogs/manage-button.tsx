"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-provider";
import { DESKS } from "@/lib/blogs/desks";
import { useTr } from "@/lib/i18n";

/**
 * For the administrators of AI Blogs only. The server says who they are, and only signed-in people ask it. Hiding the
 * button protects nothing: the desk and every database function behind it check again. It hangs below the text of the
 * banner, so nothing moves when it appears.
 */
export function ManageButton() {
  const tr = useTr();
  const { status, user } = useAuth();
  const [manage, setManage] = useState(false);
  useEffect(() => {
    if (status !== "signed-in") return setManage(false);
    let gone = false;
    fetch("/api/aiblogs/me").then((r) => r.json()).then((me) => void (!gone && setManage(me?.manage === true)), () => {});
    return () => void (gone = true);
  }, [status, user]);
  if (!manage) return null;
  return (
    <Link href={DESKS.ai.mine} className="absolute left-1/2 top-full mt-4 inline-flex min-h-11 -translate-x-1/2 items-center whitespace-nowrap rounded-full border border-gray-200 bg-white px-5 text-sm font-medium text-gray-900 shadow-sm transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400">
      {tr("Manage AI Blogs")}
    </Link>
  );
}
