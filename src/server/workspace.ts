import { createHash, randomUUID } from 'node:crypto';
import { detect, parseCsv, proposalSchema, verify, type Issue, type ProductData } from '../core/catalogue';
import { generateOpenAI, localProposal } from './ai';
import { AppError, configuration, now } from './config';
import type { Database } from './database';

type Catalogue = { id: string; name: string; is_demo: number; archived: number; created_at: string; scanned_at: string | null };
type Product = { id: string; row_number: number; data: string; original_data: string };
type StoredIssue = Issue & { id: string; product_id: string; original: string; detected_at: string };
type RepairRow = { id: string; issue_id: string; proposal: string; engine: string; created_at: string; decision: string | null; status: string | null; evidence: string | null; checked_at: string | null; catalogue_id: string; product_id: string; is_demo: number; usage_status: string | null };
type Outcome = { id: string; repair_id: string; product_id: string; product_code: string; catalogue_id: string; customer_id: string; field: string; before_value: string; after_value: string; evidence: string; verified_at: string; accepted_at: string; outcome_hash: string; event_id: string; units: number; unit_price: number; currency: string; status: string; provider: string; external_id: string | null; error: string | null };
type Audit = { id: number; action: string; detail: string; created_at: string };

export class Workspace {
  constructor(public db: Database, public config = configuration()) {}

  log(action: string, detail: string, catalogueId: string | null = null) {
    this.db.run('INSERT INTO audit_log(catalogue_id, action, detail, created_at) VALUES (?, ?, ?, ?)', catalogueId, action, detail, now());
  }
  catalogues() {
    return this.db.all<Catalogue & { products: number; issues: number }>(
      'SELECT c.*, (SELECT COUNT(*) FROM product p WHERE p.catalogue_id=c.id) products, (SELECT COUNT(*) FROM detected_issue i JOIN product p ON p.id=i.product_id WHERE p.catalogue_id=c.id) issues FROM catalogue c WHERE c.archived=0 ORDER BY c.created_at DESC');
  }
  catalogue(id: string) {
    const catalogue = this.db.get<Catalogue>('SELECT * FROM catalogue WHERE id=? AND archived=0', id);
    if (!catalogue) throw new AppError('Catalogue was not found.', 404);
    return catalogue;
  }
  products(id: string) {
    return this.db.all<Product>('SELECT * FROM product WHERE catalogue_id=? ORDER BY row_number', id);
  }
  issues(id: string) {
    return this.db.all<StoredIssue>('SELECT i.* FROM detected_issue i JOIN product p ON p.id=i.product_id WHERE p.catalogue_id=? ORDER BY p.row_number, i.field, i.type', id);
  }
  details(id: string) {
    const catalogue = this.catalogue(id);
    const products = this.products(id).map((row) => ({ id: row.id, ...JSON.parse(row.data) as ProductData }));
    const issues = this.issues(id);
    const active = new Set(issues.length ? products.flatMap((product) => detect(product, products).map((issue) =>
      JSON.stringify([product.id, issue.field, issue.type, product[issue.field]]))) : []);
    return {
      ...catalogue,
      products,
      issues: issues.map((issue) => ({ ...issue, resolved: !active.has(JSON.stringify([issue.product_id, issue.field, issue.type, issue.original])) })),
    };
  }
  upload(name: string, csv: string, mapping = {}, demo = false) {
    let rows: ProductData[];
    try {
      rows = parseCsv(csv, mapping);
    } catch (error) {
      throw new AppError(error instanceof Error ? error.message : 'CSV could not be read.');
    }
    const id = randomUUID();
    return this.db.transaction(() => {
      this.db.run('INSERT INTO catalogue(id, customer_id, name, is_demo, created_at) VALUES (?, ?, ?, ?, ?)', id, 'merchant', name, Number(demo), now());
      rows.forEach((row, index) => this.db.run('INSERT INTO product VALUES (?, ?, ?, ?, ?)', randomUUID(), id, index + 1, JSON.stringify(row), JSON.stringify(row)));
      this.log('Catalogue uploaded', name, id);
      return this.details(id);
    });
  }
  scan(id: string) {
    return this.db.transaction(() => {
      this.catalogue(id);
      const products = this.products(id);
      const data = products.map((row) => JSON.parse(row.data) as ProductData);
      const detectedAt = now();
      let count = 0;
      products.forEach((row, index) => {
        for (const issue of detect(data[index], data)) {
          const result = this.db.run('INSERT OR IGNORE INTO detected_issue VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            randomUUID(), row.id, issue.field, issue.type, issue.severity, issue.explanation, data[index][issue.field], detectedAt);
          count += Number(result.changes);
        }
      });
      this.db.run('UPDATE catalogue SET scanned_at=? WHERE id=?', detectedAt, id);
      this.log('Catalogue scanned', count + ' newly detected issues', id);
      return this.details(id);
    });
  }
  repairs(catalogueId?: string, repairId?: string) {
    const rows = this.db.all<RepairRow>(String.raw`
      SELECT r.*, v.status, v.evidence, v.checked_at, c.id catalogue_id, p.id product_id, c.is_demo, u.status usage_status
      FROM repair_attempt r JOIN detected_issue i ON r.issue_id=i.id JOIN product p ON p.id=i.product_id
      JOIN catalogue c ON c.id=p.catalogue_id LEFT JOIN verification_result v ON v.repair_id=r.id
      LEFT JOIN accepted_outcome o ON o.repair_id=r.id LEFT JOIN usage_event u ON u.outcome_id=o.id
      WHERE c.archived=0 AND (? IS NULL OR c.id=?) AND (? IS NULL OR r.id=?) ORDER BY r.created_at DESC, r.rowid DESC
    `, catalogueId ?? null, catalogueId ?? null, repairId ?? null, repairId ?? null);
    return rows.map((row) => ({
      ...row, proposal: proposalSchema.parse(JSON.parse(row.proposal)), evidence: row.evidence ? JSON.parse(row.evidence) as string[] : [],
      displayStatus: row.decision || row.status || 'Pending',
    }));
  }
  async propose(catalogueId: string, retry?: string) {
    const catalogue = this.catalogue(catalogueId);
    if (!catalogue.scanned_at) throw new AppError('Scan the catalogue before generating repairs.');
    const products = this.products(catalogueId);
    const source = products.map((row) => JSON.parse(row.original_data) as ProductData);
    const current = new Map(products.map((row) => [row.id, JSON.parse(row.data) as ProductData]));
    const attempted = new Set(this.repairs(catalogueId).map((row) => row.issue_id));
    const inputs = this.issues(catalogueId).flatMap((issue) => {
      const product = current.get(issue.product_id);
      if (!product || (retry ? issue.id !== retry : attempted.has(issue.id)) || !detect(product, source).some((found) => found.type === issue.type && found.field === issue.field) || product[issue.field] !== issue.original) return [];
      if (catalogue.is_demo && !/^P00[1-5]$/.test(product.product_id)) return [];
      return [{ issue, product, source }];
    }).slice(0, 20);
    if (!inputs.length) return this.repairs(catalogueId);
    const useOpenAI = this.config.openai && !catalogue.is_demo;
    if (!useOpenAI && !this.config.demo) throw new AppError('Configure OpenAI or enable the local demonstration engine.', 503);
    for (let index = 0; index < inputs.length; index += 5) {
      const batch = inputs.slice(index, index + 5);
      const entries = useOpenAI ? await generateOpenAI(batch) : batch.map(localProposal);
      if (catalogue.is_demo) {
        const repeated = entries.find((entry) => entry.productId === 'P004');
        if (repeated) entries.push(repeated);
      }
      this.db.transaction(() => {
        this.catalogue(catalogueId);
        for (const proposal of entries) {
          if (!batch.some(({ issue }) => issue.id === proposal.issueId)) continue;
          this.db.run('INSERT INTO repair_attempt VALUES (?, ?, ?, ?, ?, NULL)', randomUUID(), proposal.issueId, JSON.stringify(proposal), useOpenAI ? 'OpenAI' : 'Local demo', now());
        }
        this.log('Proposals generated', entries.length + ' via ' + (useOpenAI ? 'OpenAI' : 'local demo engine'), catalogueId);
      });
    }
    return this.repairs(catalogueId);
  }
  private load(id: string) {
    const [row] = this.repairs(undefined, id);
    if (!row) throw new AppError('Repair was not found.', 404);
    const issue = this.db.get<StoredIssue>('SELECT * FROM detected_issue WHERE id=?', row.issue_id)!;
    const products = this.products(row.catalogue_id);
    const current = products.map((product) => JSON.parse(product.data) as ProductData);
    const productIndex = products.findIndex((product) => product.id === issue.product_id);
    const product = current[productIndex];
    return { row, issue, product, current, source: products.map((entry) => JSON.parse(entry.original_data) as ProductData) };
  }
  private check(item: ReturnType<Workspace['load']>) {
    const { row, issue, product, current, source } = item;
    const result = verify(product, current, issue, row.proposal, source);
    const duplicate = this.db.get('SELECT id FROM accepted_outcome WHERE outcome_hash=?', this.outcomeHash(item));
    const earlier = this.db.get('SELECT 1 FROM repair_attempt a JOIN repair_attempt b ON b.id=? JOIN verification_result v ON v.repair_id=a.id WHERE a.issue_id=b.issue_id AND a.rowid<b.rowid AND a.decision IS NULL AND v.status=? AND json_extract(a.proposal, ?) IS json_extract(b.proposal, ?)', row.id, 'Verified', '$.suggestedValue', '$.suggestedValue');
    if (duplicate || earlier) return { status: 'Rejected', evidence: ['Duplicate repair. This outcome does not create usage.'] };
    return result;
  }
  verify(id: string) {
    return this.db.transaction(() => {
      const item = this.load(id);
      if (item.row.decision) throw new AppError('This repair already has a merchant decision.', 409);
      const result = this.check(item);
      this.db.run('INSERT INTO verification_result VALUES (?, ?, ?, ?) ON CONFLICT(repair_id) DO UPDATE SET status=excluded.status, evidence=excluded.evidence, checked_at=excluded.checked_at',
        id, result.status, JSON.stringify(result.evidence), now());
      this.log('Verification ' + result.status.toLowerCase(), item.row.proposal.productId + ' · ' + item.issue.field, item.row.catalogue_id);
      return result;
    });
  }
  reject(id: string) {
    return this.db.transaction(() => {
      const { row } = this.load(id);
      if (row.decision === 'Accepted') throw new AppError('An accepted outcome is immutable.', 409);
      if (!row.decision) {
        this.db.run('UPDATE repair_attempt SET decision=? WHERE id=?', 'Rejected', id);
        this.log('Repair rejected', row.proposal.productId + ' · ' + row.proposal.field, row.catalogue_id);
      }
      return { status: 'Rejected' };
    });
  }
  private outcomeHash({ row, issue, product }: ReturnType<Workspace['load']>) {
    const space = row.is_demo && this.config.provider === 'demo' ? row.catalogue_id : 'merchant';
    return createHash('sha256').update(JSON.stringify([space, product.product_id.trim(), issue.field, issue.original, row.proposal.suggestedValue])).digest('hex');
  }
  accept(id: string) {
    return this.db.transaction(() => {
      const item = this.load(id);
      const { row, issue, product } = item;
      if (row.decision === 'Accepted') return { idempotent: true };
      if (row.decision || row.status !== 'Verified') throw new AppError('Only independently verified repairs can be accepted.', 409);
      const result = this.check(item);
      if (result.status !== 'Verified' || row.proposal.suggestedValue === null) throw new AppError(result.evidence.join(' '), 409);
      const outcomeId = randomUUID();
      const acceptedAt = now();
      this.db.run('INSERT INTO accepted_outcome VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        outcomeId, id, issue.id, issue.product_id, row.catalogue_id, 'merchant', issue.field, issue.original, row.proposal.suggestedValue, JSON.stringify(result.evidence), row.checked_at, acceptedAt, this.outcomeHash(item));
      this.db.run('INSERT INTO usage_event(id, outcome_id, provider, units, unit_price, currency) VALUES (?, ?, ?, 1, ?, ?)',
        randomUUID(), outcomeId, this.config.provider, this.config.unitPrice, this.config.currency);
      const updated: ProductData = { ...product, [issue.field]: row.proposal.suggestedValue };
      this.db.run('UPDATE product SET data=? WHERE id=?', JSON.stringify(updated), issue.product_id);
      this.db.run('UPDATE repair_attempt SET decision=? WHERE id=?', 'Accepted', id);
      this.log('Outcome accepted', product.product_id + ' · ' + issue.field, row.catalogue_id);
      return { idempotent: false, outcomeId };
    });
  }
  usage(catalogueId?: string) {
    return this.db.all<Outcome>(String.raw`
      SELECT o.*, json_extract(p.original_data, '$.product_id') product_code,
        u.id event_id, u.units, u.unit_price, u.currency, u.status, u.provider, u.external_id, u.error
      FROM accepted_outcome o JOIN usage_event u ON u.outcome_id=o.id JOIN catalogue c ON c.id=o.catalogue_id
      JOIN product p ON p.id=o.product_id
      WHERE c.archived=0 AND (? IS NULL OR c.id=?) ORDER BY o.accepted_at DESC
    `, catalogueId ?? null, catalogueId ?? null);
  }
  activity() {
    return this.db.all<Audit>('SELECT * FROM audit_log ORDER BY id DESC LIMIT 200');
  }
  reset() {
    if (!this.config.demo) throw new AppError('Demo mode is disabled.', 403);
    this.db.transaction(() => {
      this.db.run('UPDATE catalogue SET archived=1 WHERE is_demo=1 AND archived=0');
      this.log('Local demo reset', 'Demo catalogues were archived. External usage is unaffected.');
    });
    return { archived: true };
  }
}
