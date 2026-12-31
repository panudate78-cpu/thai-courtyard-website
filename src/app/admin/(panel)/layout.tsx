import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { getAdminCounts } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/auth";
import { getVisitSourceStatsSafe, getVisitStatsSafe } from "@/lib/visits";
import { loadTtlCached } from "@/lib/ttl-cache";

export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  // Aggregates can be served from a 60s in-process cache instead of firing
  // ~6 queries on every admin page navigation — the sidebar never needs
  // fresher figures than the poll already refreshes.
  const [counts, visits, sources] = await loadTtlCached(
    "admin-layout-reads",
    () => Promise.all([getAdminCounts(), getVisitStatsSafe(), getVisitSourceStatsSafe(30)]),
    60_000,
  );
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <AdminNav counts={counts} visits={visits} sources={sources} />
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</main>
    </div>
  );
}
