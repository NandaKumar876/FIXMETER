import { Skeleton } from '@/components/ui';

export default function DashboardLoading() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <div className="grid w-full max-w-sm gap-2" aria-hidden="true">
        <div className="h-7 w-2/3 rounded-md bg-slate-200 motion-safe:animate-pulse" />
        <div className="h-4 rounded-md bg-slate-200 motion-safe:animate-pulse" />
      </div>
      <div className="metric-grid" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <div className="panel metric motion-safe:animate-pulse" key={index}>
            <i className="h-4 w-2/3 rounded bg-slate-200" />
            <i className="h-7 w-1/3 rounded bg-slate-200" />
          </div>
        ))}
      </div>
      <Skeleton label="Loading dashboard view" />
    </div>
  );
}
