import Link from 'next/link';
import { ArrowLeft, CirclePlay, SearchX } from 'lucide-react';
import { Button, Logo } from '@/components/ui';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[680px] flex-col justify-center px-4 py-10">
      <div className="mb-5"><Logo /></div>
      <section className="panel p-6 sm:p-9">
        <span className="tile-icon indigo mb-4" aria-hidden="true"><SearchX size={19} /></span>
        <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
        <p className="muted mt-2 mb-5">Return to your workspace or open the FixMeter sample walkthrough.</p>
        <div className="actions">
          <Button asChild><Link href="/dashboard"><ArrowLeft size={16} aria-hidden /> Open workspace</Link></Button>
          <Button asChild variant="secondary"><Link href="/demo"><CirclePlay size={16} aria-hidden /> Open demo</Link></Button>
        </div>
      </section>
    </main>
  );
}
