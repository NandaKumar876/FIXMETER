'use client';
import { useState } from 'react';
import { ArrowUpRight, Check, CircleDollarSign, Database, LayoutDashboard, ScanLine, ShieldCheck, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { money } from '@/core/billing';

const samples = [
  { label: 'Sample catalogue', products: 20, issues: 11, verified: 4, failed: 2, accepted: 4, attempts: 6 },
  { label: 'Higher volume', products: 100, issues: 100, verified: 75, failed: 25, accepted: 75, attempts: 100 },
];
export function ProductPreview() {
  const [scenario, setScenario] = useState(0);
  const reducedMotion = useReducedMotion();
  const sample = samples[scenario];
  const tiles = [
    ['Products scanned', sample.products, ScanLine], ['Issues detected', sample.issues, Database],
    ['Verified repairs', sample.verified, ShieldCheck], ['Failed repairs', sample.failed, Sparkles],
    ['Total billable usage', money(sample.accepted * 200), CircleDollarSign], ['Customer savings', money((sample.attempts - sample.accepted) * 200), ArrowUpRight],
  ] as const;
  return <div className="preview" aria-label="Interactive illustrative product preview">
    <div className="preview-window"><div className="window-controls"><i /><i /><i /></div><span><ShieldCheck size={12} /> FixMeter product preview</span><small>Illustrative</small></div>
    <div className="preview-main"><aside aria-hidden="true"><LayoutDashboard size={18} /><Database size={17} /><Sparkles size={17} /><CircleDollarSign size={17} /></aside>
    <div className="preview-content"><div className="preview-heading"><div><h2>Workspace overview</h2><p>Verification and usage at a glance</p></div></div>
    <fieldset className="mb-3 flex flex-wrap gap-1">
      <legend className="sr-only">Preview scenario</legend>
      {samples.map(({ label }, index) => <label key={label} className="cursor-pointer">
        <input type="radio" name="preview-scenario" value={index} checked={scenario === index} onChange={() => setScenario(index)} className="peer sr-only" />
        <span className="inline-flex min-h-8 items-center rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 peer-checked:border-indigo-300 peer-checked:bg-indigo-50 peer-checked:text-indigo-800 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-600">{label}</span>
      </label>)}
    </fieldset>
    <motion.div key={scenario} initial={reducedMotion ? false : { opacity: 0.55, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} className="preview-metrics max-[480px]:grid-cols-2">
      {tiles.map(([label, value, Icon]) => <div key={label}><span><Icon size={13} />{label}</span><strong>{value}</strong></div>)}
    </motion.div>
    <div className="preview-chart"><div><h3>Outcome verification</h3><p>Accepted and unsuccessful attempts</p></div>
      <div className="preview-chart-visual"><div className="preview-bar" aria-hidden="true"><span style={{ flexGrow: sample.verified }} /><span style={{ flexGrow: sample.failed }} /></div>
      <div className="preview-legend"><span><i className="green-dot" /> {sample.verified} verified</span><span><i className="red-dot" /> {sample.failed} unsuccessful</span></div></div>
    </div>
    </div></div>
    <div className="preview-footer"><span><Check size={15} /> Independent verification</span><span>Sample values at ₹2 per accepted repair</span></div>
  </div>;
}
