import { listInternships } from "@/lib/db";
import { getAutoSyncStatus } from "@/lib/aggregator/scheduler";
import { InternshipExplorer } from "@/components/InternshipExplorer";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialData = listInternships({ page: 1, pageSize: 12, sort: "newest" });
  const autoSync = getAutoSyncStatus();
  return <InternshipExplorer initialData={initialData} autoSync={autoSync} />;
}
