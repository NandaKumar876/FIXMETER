import type { Workspace } from './workspace';

export function analytics(workspace: Workspace) {
  const { db, config } = workspace;
  const attempts = workspace.repairs();
  const outcomes = workspace.usage();
  const activePrice = outcomes.filter((row) => row.currency === config.currency).reduce((sum, row) => sum + row.unit_price * row.units, 0);
  const reviewed = attempts.filter((row) => row.status || row.decision === 'Rejected');
  const verified = reviewed.filter((row) => row.status === 'Verified' && row.decision !== 'Rejected');
  const failed = reviewed.length - verified.length;
  const counts = db.get<{ scanned: number; issues: number }>(String.raw`
    SELECT COUNT(*) scanned, (SELECT COUNT(*) FROM detected_issue i JOIN product p ON p.id=i.product_id JOIN catalogue c ON c.id=p.catalogue_id WHERE c.archived=0) issues
    FROM product p JOIN catalogue c ON c.id=p.catalogue_id WHERE c.archived=0 AND c.scanned_at IS NOT NULL
  `)!;
  const categories = db.all<{ name: string; count: number }>('SELECT i.field name, COUNT(*) count FROM detected_issue i JOIN product p ON p.id=i.product_id JOIN catalogue c ON c.id=p.catalogue_id WHERE c.archived=0 GROUP BY i.field ORDER BY count DESC LIMIT 8');
  const dates = Array.from({ length: 7 }, (_, index) => new Date(Date.now() - (6 - index) * 86400000).toISOString().slice(0, 10));
  const trend = dates.map((date) => ({
    date: date.slice(5),
    verified: verified.filter((row) => row.checked_at?.startsWith(date)).length,
    cost: outcomes.filter((row) => row.accepted_at.startsWith(date) && row.currency === config.currency).reduce((sum, row) => sum + row.units * row.unit_price, 0),
  }));
  return {
    ...counts, attempts: attempts.length, verified: verified.length, failed, accepted: outcomes.length,
    successRate: reviewed.length ? Math.round(verified.length / reviewed.length * 100) : 0,
    units: outcomes.reduce((sum, row) => sum + row.units, 0), costs: activePrice,
    savings: (attempts.length - outcomes.length) * config.unitPrice,
    trend, categories, config,
  };
}
