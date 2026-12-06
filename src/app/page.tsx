import Link from 'next/link';
import { ArrowRight, CheckCircle2, CirclePlay, ClipboardCheck, FileUp, ReceiptText, ShieldCheck, Sparkles } from 'lucide-react';
import { Comparison } from '@/components/finance';
import { ProductPreview } from '@/components/product-preview';
import { Badge, Button, Logo } from '@/components/ui';

const workflow = [
  { title: 'Upload a catalogue', detail: 'Import a CSV, map columns and catch invalid product data with deterministic checks.', Icon: FileUp },
  { title: 'Generate proposals', detail: 'AI suggests corrections from product context and abstains when evidence is missing.', Icon: Sparkles },
  { title: 'Verify and accept', detail: 'Independent checks compare each proposal with the source. Merchants approve verified changes.', Icon: ClipboardCheck },
  { title: 'Meter accepted usage', detail: 'Each unique accepted correction creates one auditable event for Stripe Billing.', Icon: ReceiptText },
];
const faq = [
  ['What counts as a billable repair?', 'One unique correction that independently resolves a detected issue and is accepted by the merchant.'],
  ['What happens when the AI is unsure?', 'FixMeter records an abstention or flags an unsupported proposal for review. Those attempts create zero billable units.'],
  ['Can FixMeter fill missing prices or GTINs?', 'These fields require trusted product information. The current verifier rejects invented values and asks for source-backed data.'],
  ['How are repairs billed?', 'Accepted outcomes are stored in the ledger and submitted to the configured Stripe test-mode meter. Stripe aggregates usage asynchronously for the metered subscription.'],
  ['Can I try FixMeter without API keys?', 'Yes. The guided demo uses a deterministic local repair engine and a clearly labelled local billing provider.'],
];
export default function Landing() {
  return <div className="landing"><header className="marketing-nav"><div className="marketing-container"><Logo /><nav aria-label="Marketing navigation"><a href="#product">Product</a><a href="#how">How it works</a><a href="#pricing">Pricing</a></nav><Button asChild variant="secondary"><Link href="/dashboard">Launch dashboard <ArrowRight size={15} /></Link></Button></div></header>
    <main>
      <section id="product" className="marketing-hero"><div className="marketing-container hero-grid">
        <div className="hero-copy"><div className="hero-kicker"><ShieldCheck size={16} /> VERIFIED OUTCOME BILLING</div>
        <h1>AI that earns<br className="hero-break" /> its revenue.</h1>
        <p>Fix broken product data with AI and pay only for independently verified results. No charges for failures, retries or wasted AI processing.</p>
        <div className="actions"><Button asChild><Link href="/dashboard/upload">Start repairing <ArrowRight size={17} /></Link></Button><Button asChild variant="secondary"><Link href="/demo"><CirclePlay size={17} /> Watch live demo</Link></Button></div>
        <div className="hero-proof"><CheckCircle2 size={15} /> No minimum fee <span /> <CheckCircle2 size={15} /> One event per verified outcome</div></div>
        <ProductPreview />
      </div></section>
      <section className="proof-strip"><div className="marketing-container"><span><Sparkles size={19} /> OpenAI structured proposals</span><span><ShieldCheck size={19} /> Independent verification</span><span><ReceiptText size={19} /> Stripe Billing Meters</span></div></section>
      <section className="marketing-section marketing-container value-grid"><div><h2>Don&apos;t pay for AI attempts. Pay for AI results.</h2><p>Per-attempt pricing counts every retry, including work that leaves your catalogue broken. FixMeter gives your team a reviewable correction and records the exact outcome that earned each billable unit.</p></div>
        <aside className="panel overflow-hidden" aria-label="Sample verification evidence">
          <div className="panel-head border-b border-slate-200">
            <div className="flex items-center gap-3">
              <span className="tile-icon emerald" aria-hidden="true"><ShieldCheck size={17} /></span>
              <div><h3>Availability repair</h3><span className="muted mono">P001 · Sample catalogue</span></div>
            </div>
            <Badge label="Verified" />
          </div>
          <div className="p-4 sm:p-5">
            <div className="comparison-values">
              <div><span>Before</span><pre>In Stock</pre></div>
              <ArrowRight size={15} aria-hidden />
              <div><span>Verified correction</span><pre>in_stock</pre></div>
            </div>
            <p className="text-sm">The verifier reproduced the correction from the source cell. Merchant acceptance creates a single usage event.</p>
            <Button asChild variant="ghost" className="mt-2"><Link href="/demo">Inspect the sample walkthrough <ArrowRight size={14} aria-hidden /></Link></Button>
          </div>
        </aside>
      </section>
      <section id="how" className="marketing-section workflow-section"><div className="marketing-container"><h2>From CSV to a verified outcome</h2><div className="workflow-grid">{workflow.map(({ title, detail, Icon }) => <article key={title} className="panel"><span className="tile-icon indigo"><Icon size={20} /></span><h3>{title}</h3><p>{detail}</p></article>)}</div></div></section>
      <section id="pricing" className="marketing-section marketing-container value-grid pricing-grid"><div><h2>₹2 per verified and accepted repair</h2><p>Illustrative prototype pricing. Failed, rejected, unresolved and duplicate attempts create zero billable units.</p><Button asChild><Link href="/demo">See a billing receipt <ArrowRight size={16} /></Link></Button></div><Comparison /></section>
      <section className="marketing-section marketing-container faq"><h2>Frequently asked questions</h2>{faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</section>
    </main>
    <footer className="marketing-footer"><div className="marketing-container"><Logo /><span>Built for Make it Count · Stripe × The Product Folks</span><Link href="/demo">Open demo <ArrowRight size={14} /></Link></div></footer>
  </div>;
}
