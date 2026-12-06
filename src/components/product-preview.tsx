'use client';
import { useState } from 'react';
import { ArrowUpRight, Check, CircleDollarSign, Database, LayoutDashboard, ScanLine, ShieldCheck, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { money } from '@/core/billing';

const samples = [
  { products: 20, issues: 11, verified: 4, failed: 2, accepted: 4, attempts: 6 },
  { products: 100, issues: 100, verified: 75, failed: 25, accepted: 75, attempts: 100 },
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
    <div className="preview-content"><div className="preview-heading"><div><h2>Workspace overview</h2><p>Verification and usage at a glance</p></div><div className="preview-select"><label htmlFor="preview-scenario">Scenario</label><select id="preview-scenario" value={scenario} onChange={(event) => setScenario(Number(event.target.value))}><option value={0}>Sample catalogue</option><option value={1}>Higher volume</option></select></div></div>
    <motion.div key={scenario} initial={reducedMotion ? false : { opacity: 0.55, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} className="preview-metrics">
      {tiles.map(([label, value, Icon]) => <div key={label}><span><Icon size={13} />{label}</span><strong>{value}</strong></div>)}
    </motion.div>
    <div className="preview-chart"><div><h3>Outcome verification</h3><p>Accepted and unsuccessful attempts</p></div>
      <div className="preview-chart-visual"><div className="preview-bar"><span style={{ width: sample.verified / sample.attempts * 100 + '%' }} /><span style={{ width: sample.failed / sample.attempts * 100 + '%' }} /></div>
      <div className="preview-legend"><span><i className="green-dot" /> Verified</span><span><i className="red-dot" /> Unsuccessful</span></div></div>
    </div>
    </div></div>
    <div className="preview-footer"><span><Check size={15} /> Independent verification</span><span>Sample values at ₹2 per accepted repair</span></div>
  </div>;
}
