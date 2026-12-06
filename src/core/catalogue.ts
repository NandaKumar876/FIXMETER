import Papa from 'papaparse';
import { z } from 'zod';

export const fields = ['product_id', 'title', 'description', 'category', 'price', 'currency', 'availability', 'brand', 'image_url', 'gtin', 'condition'] as const;
export const fieldSchema = z.enum(fields);
export type Field = z.infer<typeof fieldSchema>;
export type ProductData = Record<Field, string>;
export const limit = 2 * 1024 * 1024;
export const mappingSchema = z.partialRecord(fieldSchema, z.string().max(200));
export const parseCsv = (csv: string, mapping: z.infer<typeof mappingSchema> = {}) => {
  if (new TextEncoder().encode(csv).length > limit) throw new Error('CSV must be 2 MB or smaller.');
  if (csv.includes('\0')) throw new Error('Upload a UTF-8 CSV file.');
  const data = Papa.parse<string[]>(csv, { skipEmptyLines: 'greedy', delimiter: ',' });
  const [rawHeaders, ...rows] = data.data;
  const headers = rawHeaders?.map((header) => header.trim());
  if (data.errors.length || !headers?.length || headers.some((header) => !header) || new Set(headers).size !== headers.length || !rows.length || rows.some((row) => row.length !== headers.length)) throw new Error('CSV needs unique headers and equally sized, valid data rows.');
  if (rows.length > 1000) throw new Error('Upload at most 1,000 product rows per catalogue.');
  const columns = fields.map((field) => headers.indexOf(mapping[field] ?? field));
  if (columns[0] < 0 || columns[1] < 0) throw new Error('Map product_id and title before uploading.');
  const mapped = columns.filter((index) => index >= 0);
  if (new Set(mapped).size !== mapped.length) throw new Error('Map each source column to only one product field.');
  if (rows.some((row) => !row[columns[0]].trim() || row.some((value) => value.length > 8000))) throw new Error('Each row needs a product ID. Individual cells may contain up to 8,000 characters.');
  return rows.map((row) => Object.fromEntries(fields.map((field, i) => [field, row[columns[i]] ?? ''])) as ProductData);
};

export type Issue = { field: Field; type: string; severity: 'Critical' | 'Warning' | 'Informational'; explanation: string };
const availability = ['in_stock', 'out_of_stock', 'preorder', 'backorder'];
const conditions = ['new', 'used', 'refurbished'];
const tidy = (value: string) => value.trim().replace(/\s+/g, ' ');
const token = (value: string) => tidy(value).toLowerCase().replace(/[\s-]+/g, '_');
const stripHtml = (value: string) => tidy(value.replace(/<\/?[a-z][^>]*>/gi, ' '));
const tags = /<\/?[a-z][^>]*>/i;
export function validGtin(value: string) {
  if (!/^(?:\d{8}|\d{12,14})$/.test(value)) return false;
  const sum = [...value.slice(0, -1)].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 1 : 3), 0);
  return (10 - sum % 10) % 10 === Number(value.at(-1));
}
export function detect(product: ProductData, source: ProductData[]): Issue[] {
  const issues: Issue[] = [];
  function add(field: Field, type: string, severity: Issue['severity'], explanation: string) {
    issues.push({ field, type, severity, explanation });
  }
  if (!product.title.trim()) add('title', 'missing_title', 'Critical', 'A product title is required.');
  if (!/^-?\d+(?:\.\d+)?$/.test(product.price) || !Number.isFinite(Number(product.price))) add('price', 'invalid_price', 'Critical', 'Price requires a numeric amount from a trusted source.');
  else if (Number(product.price) <= 0) add('price', 'nonpositive_price', 'Critical', 'Price must be greater than zero.');
  if (!/^[A-Z]{3}$/.test(product.currency)) add('currency', 'currency_format', 'Warning', 'Use a three-letter uppercase currency code.');
  if (!availability.includes(product.availability)) add('availability', 'availability_format', 'Warning', 'Use a supported availability value.');
  if (product.category && source.some((row) => row.category === categoryCandidate(product.category)) && product.category !== categoryCandidate(product.category)) add('category', 'category_format', 'Warning', 'A catalogue row provides the canonical category spelling.');
  if (product.image_url) {
    let valid = false;
    try {
      const url = new URL(product.image_url);
      valid = ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !/\s/.test(product.image_url);
    } catch { /* Invalid URL syntax. */ }
    if (!valid) add('image_url', 'invalid_url', 'Warning', 'Use an HTTP(S) URL with no credentials or whitespace.');
  }
  if (product.gtin && !validGtin(product.gtin)) add('gtin', 'invalid_gtin', 'Warning', 'GTIN length or check digit is invalid.');
  if (product.condition && !conditions.includes(product.condition)) add('condition', 'condition_format', 'Warning', 'Use a supported product condition.');
  if (source.filter((row) => row.product_id.trim() === product.product_id.trim()).length > 1) add('product_id', 'duplicate_id', 'Critical', 'Multiple rows share this product identifier.');
  if (!product.description.trim() || (tags.test(product.description) && !stripHtml(product.description))) add('description', 'missing_description', 'Warning', 'A product description is required.');
  if (tags.test(product.description)) add('description', 'description_html', 'Warning', 'Use plain text in product descriptions.');
  for (const field of ['title', 'description', 'brand', 'category'] as const) {
    if (product[field].trim() && product[field] !== tidy(product[field])) add(field, 'whitespace', 'Informational', 'Remove extra whitespace.');
  }
  return issues;
}

function categoryCandidate(value: string) {
  return tidy(value).toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export const proposalSchema = z.object({
  productId: z.string().min(1), issueId: z.string().min(1), field: fieldSchema,
  originalValue: z.string(), suggestedValue: z.string().nullable(), explanation: z.string().min(1),
  supportingEvidence: z.array(z.string()), confidence: z.number().min(0).max(1),
  repairPossible: z.boolean(), abstentionReason: z.string().nullable(),
}).strict();

export type Proposal = z.infer<typeof proposalSchema>;
export function supportedRepair(product: ProductData, issue: Issue, source: ProductData[]) {
  const original = product[issue.field];
  switch (issue.type) {
    case 'availability_format': return availability.includes(token(original)) ? token(original) : null;
    case 'condition_format': return conditions.includes(token(original)) ? token(original) : null;
    case 'currency_format': return /^[A-Za-z]{3}$/.test(tidy(original)) ? tidy(original).toUpperCase() : null;
    case 'category_format': return source.some((row) => row.category === categoryCandidate(original)) ? categoryCandidate(original) : null;
    case 'description_html': return /<(?:script|style)\b|<!--/i.test(original) ? null : stripHtml(original) || null;
    case 'whitespace': return tidy(original);
    default: return null;
  }
}

export function verify(product: ProductData, source: ProductData[], issue: Issue & { id: string; original: string }, proposal: Proposal, evidenceSource = source) {
  const before = detect(product, source);
  if (!before.some((existing) => existing.type === issue.type && existing.field === issue.field) ||
      proposal.issueId !== issue.id || proposal.productId !== product.product_id || proposal.field !== issue.field ||
      product[issue.field] !== issue.original || proposal.originalValue !== issue.original) {
    return { status: 'Rejected', evidence: ['Original issue or proposal identity no longer matches the stored product.'] } as const;
  }
  if (!proposal.repairPossible || proposal.suggestedValue === null) return { status: 'Manual review', evidence: ['No supported correction was proposed.'] } as const;
  if (proposal.suggestedValue === issue.original) return { status: 'Rejected', evidence: ['The proposed value leaves the original issue unresolved.'] } as const;
  const expected = supportedRepair(product, issue, evidenceSource);
  if (expected === null || proposal.suggestedValue !== expected) return { status: 'Rejected', evidence: ['The proposed value cannot be reproduced from the uploaded source.'] } as const;
  const updated = { ...product, [issue.field]: expected };
  const after = detect(updated, source.map((row) => row === product ? updated : row));
  if (after.some((found) => found.field === issue.field && found.type === issue.type || !before.some((previous) => previous.field === found.field && previous.type === found.type))) {
    return { status: 'Rejected', evidence: ['The original issue remains or the proposed value introduces another validation error.'] } as const;
  }
  return { status: 'Verified', evidence: [
    issue.type === 'category_format' ? 'Exact category spelling matched another source row.' : 'Deterministic transformation reproduced from the original source cell.',
    'Original issue resolved and no new validation issue introduced.',
    'Only the affected field will be updated.',
  ] } as const;
}
