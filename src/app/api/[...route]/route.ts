import { readFile } from 'node:fs/promises';
import Papa from 'papaparse';
import { z } from 'zod';
import { fields, limit, mappingSchema } from '@/core/catalogue';
import { analytics } from '@/server/analytics';
import { AppError } from '@/server/config';
import { invoices, syncUsage, webhook } from '@/server/billing';
import { database } from '@/server/database';
import { Workspace } from '@/server/workspace';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ route: string[] }> };
const ok = (data: unknown) => Response.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
const json = async (request: Request) => {
  try {
    return await request.json() as unknown;
  } catch {
    throw new AppError('Send a valid JSON request.');
  }
};
function localOnly(request: Request, signedWebhook: boolean) {
  if (signedWebhook) return;
  const host = request.headers.get('host') ?? '';
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) throw new AppError('The workspace is available on loopback only.', 403);
  if (request.method !== 'GET') {
    const origin = request.headers.get('origin');
    if (origin && origin !== 'http://' + host && origin !== 'https://' + host) throw new AppError('Cross-origin workspace writes are disabled.', 403);
    if (request.headers.get('sec-fetch-site') === 'cross-site') throw new AppError('Cross-site workspace writes are disabled.', 403);
  }
}
async function handle(request: Request, context: Context) {
  try {
    const parts = (await context.params).route;
    const path = parts.join('/');
    localOnly(request, path === 'billing/webhook' && request.method === 'POST');
    const workspace = new Workspace(database());
    const [section, id, action] = parts;
    if (request.method === 'GET') {
      if (path === 'catalogues') return ok(workspace.catalogues());
      if (path === 'repairs') return ok(workspace.repairs(new URL(request.url).searchParams.get('catalogue') ?? undefined));
      if (path === 'analytics') return ok(analytics(workspace));
      if (path === 'activity') return ok(workspace.activity());
      if (path === 'billing/usage') return ok({ events: workspace.usage(new URL(request.url).searchParams.get('catalogue') ?? undefined), config: workspace.config });
      if (path === 'billing/invoices') return ok(await invoices(workspace));
      if (section === 'catalogues' && parts.length === 2) return ok(workspace.details(id));
      if (section === 'catalogues' && action === 'export' && parts.length === 3) {
        const catalogue = workspace.details(id);
        return new Response(Papa.unparse(catalogue.products, { columns: [...fields], escapeFormulae: true }), {
          headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="fixmeter-catalogue.csv"', 'Cache-Control': 'no-store' },
        });
      }
    } else {
      if (path === 'catalogues/upload') {
        const contentLength = Number(request.headers.get('content-length'));
        if (contentLength > limit + 65536) throw new AppError('CSV must be 2 MB or smaller.', 413);
        let form: FormData;
        try { form = await request.formData(); } catch { throw new AppError('Send a CSV as multipart form data.'); }
        const file = form.get('file');
        if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.csv')) throw new AppError('Choose a .csv file.');
        if (file.size > limit) throw new AppError('CSV must be 2 MB or smaller.', 413);
        let mapping: unknown;
        try { mapping = JSON.parse(String(form.get('mapping') ?? '{}')); } catch { throw new AppError('Invalid column mapping.'); }
        return ok(workspace.upload(file.name.slice(0, 150), await file.text(), mappingSchema.parse(mapping)));
      }
      if (path === 'demo/load') {
        if (!workspace.config.demo) throw new AppError('Demo mode is disabled.', 403);
        const existing = workspace.catalogues().find((entry) => entry.is_demo);
        if (existing) return ok(workspace.details(existing.id));
        const sample = await readFile('public/sample-catalogue.csv', 'utf8');
        const concurrent = workspace.catalogues().find((entry) => entry.is_demo);
        return ok(concurrent ? workspace.details(concurrent.id) : workspace.upload('Field Supply sample catalogue', sample, {}, true));
      }
      if (path === 'demo/reset') return ok(workspace.reset());
      if (section === 'catalogues' && parts.length === 3) {
        if (action === 'scan') return ok(workspace.scan(id));
        if (action === 'repair') {
          const body = z.object({ issueId: z.string().uuid().optional() }).parse(await json(request));
          return ok(await workspace.propose(id, body.issueId));
        }
      }
      if (section === 'repairs' && parts.length === 3) {
        if (action === 'verify') return ok(workspace.verify(id));
        if (action === 'accept') return ok(workspace.accept(id));
        if (action === 'reject') return ok(workspace.reject(id));
      }
      if (path === 'billing/sync') {
        const body = z.object({ catalogueId: z.string().uuid().optional() }).parse(await json(request));
        return ok(await syncUsage(workspace, body.catalogueId));
      }
      if (path === 'billing/checkout') throw new AppError('Prepaid credits are unavailable in this prototype.', 501);
      if (path === 'billing/webhook') return ok(webhook(workspace, await request.text(), request.headers.get('stripe-signature')));
    }
    throw new AppError('Endpoint was not found.', 404);
  } catch (error) {
    if (!(error instanceof z.ZodError || error instanceof AppError)) console.error(error);
    const detail = error instanceof AppError ? error.message : error instanceof z.ZodError ? 'Request fields do not match the expected schema.' : 'FixMeter could not complete the request.';
    return Response.json({ error: detail }, { status: error instanceof AppError ? error.status : error instanceof z.ZodError ? 400 : 500 });
  }
}
export const GET = handle;
export const POST = handle;
