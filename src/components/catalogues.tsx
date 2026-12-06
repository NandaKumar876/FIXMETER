'use client';
import { useRef, useState } from 'react';
import Papa from 'papaparse';
import Link from 'next/link';
import { ArrowRight, Download, FileSpreadsheet, ScanLine, Search, Sparkles, Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { fields, limit, parseCsv, type Field, type ProductData } from '@/core/catalogue';
import { request, useAction, useData } from './data';
import type { CatalogueDetail, CatalogueSummary } from './types';
import { Badge, Button, Empty, PageHeading, Skeleton } from './ui';

export function Products({ rows }: { rows: ProductData[] }) {
  return <div className="table-scroll"><table><thead><tr><th>Product ID</th><th>Title</th><th>Category</th><th>Price</th><th>Availability</th><th>Condition</th></tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}><td className="mono">{row.product_id}</td><td>{row.title || '—'}</td><td>{row.category || '—'}</td><td>{row.price ? row.currency + ' ' + row.price : '—'}</td><td>{row.availability || '—'}</td><td>{row.condition || '—'}</td></tr>)}</tbody></table></div>;
}
export function Catalogues() {
  const { data, error, reload } = useData<CatalogueSummary[]>('catalogues');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const visible = data?.filter((row) =>
    row.name.toLowerCase().includes(search.trim().toLowerCase()) &&
    (status === 'all' || (status === 'scanned') === Boolean(row.scanned_at)));
  return <><PageHeading title="Catalogues" description="Upload, scan and export your product catalogues."><Button asChild><Link href="/dashboard/upload"><Upload size={16} /> Upload catalogue</Link></Button></PageHeading>
    {error ? <div className="panel p-4"><p role="alert" className="error">{error}</p><Button variant="secondary" className="mt-3" onClick={reload}>Retry loading catalogues</Button></div> :
      !data || !visible ? <Skeleton label="Loading catalogues" /> : !data.length ? <Empty title="No catalogues yet" href="/dashboard/upload" action="Upload a CSV">Add your first catalogue to start detecting data issues.</Empty> :
      <section className="panel">
        <div className="panel-head flex-wrap">
          <label className="workspace-search"><Search size={15} aria-hidden /><input type="search" aria-label="Search catalogues" placeholder="Search catalogues" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label className="flex flex-wrap items-center gap-2 text-xs font-semibold">Scan status
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All catalogues</option><option value="scanned">Scanned</option><option value="unscanned">Awaiting scan</option>
            </select>
          </label>
          <p className="result-count" role="status">{visible.length} of {data.length} catalogues</p>
        </div>
        {visible.length ? <div className="table-scroll"><table><thead><tr><th>Catalogue</th><th>Rows</th><th>Detected issues</th><th>Last scanned</th><th><span className="sr-only">Open catalogue</span></th></tr></thead><tbody>
          {visible.map((row) => <tr key={row.id}>
            <td><Link className="row-link" href={'/dashboard/catalogues/' + row.id}><FileSpreadsheet size={18} aria-hidden />{row.name}</Link>{row.is_demo ? <Badge label="DEMO MODE" /> : null}</td>
            <td>{row.products}</td><td>{row.scanned_at ? row.issues : '—'}</td>
            <td>{row.scanned_at ? <time dateTime={row.scanned_at}>{new Date(row.scanned_at).toLocaleString()}</time> : <Badge label="Awaiting scan" />}</td>
            <td><Link href={'/dashboard/catalogues/' + row.id} aria-label={'View ' + row.name}><ArrowRight size={17} aria-hidden /></Link></td>
          </tr>)}
        </tbody></table></div> : <Empty title="No matching catalogues"><button type="button" className="font-semibold text-indigo-700 underline" onClick={() => { setSearch(''); setStatus('all'); }}>Clear filters</button></Empty>}
      </section>}
  </>;
}
export function IssueTable({ catalogue }: { catalogue: CatalogueDetail }) {
  const codes = new Map(catalogue.products.map((row) => [row.id, row.product_id]));
  return <div className="table-scroll"><table><thead><tr><th>Product</th><th>Field</th><th>Original</th><th>Severity</th><th>Finding</th><th>Status</th></tr></thead>
    <tbody>{catalogue.issues.map((issue) => <tr key={issue.id}><td className="mono">{codes.get(issue.product_id)}</td><td>{issue.field.replaceAll('_', ' ')}</td><td className="cell-truncate" title={issue.original}>{issue.original || 'Empty'}</td><td><Badge label={issue.severity} /></td><td>{issue.explanation}</td><td><Badge label={issue.resolved ? 'Resolved' : 'Open'} /></td></tr>)}</tbody></table></div>;
}
export function CatalogueView({ id }: { id: string }) {
  const { data, error, reload } = useData<CatalogueDetail>('catalogues/' + id);
  const { busy, run } = useAction();
  const router = useRouter();
  if (error) return <Empty title={error} href="/dashboard/catalogues" action="Back to catalogues" />;
  if (!data) return <Skeleton />;
  const count = data.products.length;
  const findings = data.issues.length;
  return <><PageHeading title={data.name} description={count + (count === 1 ? ' product · ' : ' products · ') + findings + (findings === 1 ? ' detected issue' : ' detected issues')}><div className="actions">
    <Button asChild variant="secondary"><a href={'/api/catalogues/' + id + '/export'}><Download size={16} /> Export CSV</a></Button>
    <Button disabled={busy} onClick={() => void run(async () => { await request('catalogues/' + id + '/scan', {}); reload(); }, 'Catalogue scan complete')}><ScanLine size={16} /> {busy ? 'Working…' : 'Scan catalogue'}</Button>
  </div></PageHeading>
    <section className="panel"><div className="panel-head"><div><h2>Detected issues</h2><p>Deterministic findings and their current status</p></div>
      <Button disabled={busy || !data.issues.some((issue) => !issue.resolved)} variant="secondary" onClick={() => void run(async () => {
        await request('catalogues/' + id + '/repair', {}); router.push('/dashboard/repairs?catalogue=' + id);
      }, 'Repair workspace updated')}><Sparkles size={16} /> Generate next batch</Button>
    </div>{data.issues.length ? <IssueTable catalogue={data} /> : <Empty title={data.scanned_at ? 'No issues were detected' : 'Ready for your first scan'}>Scan the catalogue to check data formatting, required fields, and product identifiers.</Empty>}</section>
    <section className="panel"><div className="panel-head"><h2>Product preview</h2></div><Products rows={data.products} /></section>
  </>;
}

export function UploadCatalogue() {
  const [file, setFile] = useState<File>();
  const [csv, setCsv] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Partial<Record<Field, string>>>({});
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<number>();
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  async function select(next?: File) {
    setError(''); setFile(undefined); setHeaders([]); setMapping({}); setCsv('');
    if (!next) return;
    if (!next.name.toLowerCase().endsWith('.csv') || next.size > limit) {
      setError('Choose a .csv file smaller than 2 MB.'); return;
    }
    try {
      const raw = await next.text();
      const source = Papa.parse<string[]>(raw, { preview: 1, skipEmptyLines: 'greedy', delimiter: ',' }).data[0]?.map((header) => header.trim());
      if (!source?.length) { setError('The CSV has no headers.'); return; }
      setHeaders(source);
      setMapping(Object.fromEntries(fields.filter((field) => source.includes(field)).map((field) => [field, field])));
      setFile(next); setCsv(raw);
    } catch { setError('The CSV could not be read.'); }
  }
  let rows: ProductData[] = [];
  let validation = '';
  if (csv) {
    try { rows = parseCsv(csv, mapping); }
    catch (failure) { validation = failure instanceof Error ? failure.message : 'Invalid CSV.'; }
  }
  const duplicates = rows.length - new Set(rows.map((row) => row.product_id.trim())).size;
  function upload() {
    if (!file || !rows.length) return;
    const form = new FormData();
    form.set('file', file);
    form.set('mapping', JSON.stringify(mapping));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/catalogues/upload');
    xhr.responseType = 'json';
    setProgress(0);
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
    xhr.onload = () => {
      setProgress(undefined);
      if (xhr.status < 200 || xhr.status >= 300 || !xhr.response?.data) { setError(xhr.response?.error ?? 'Upload failed.'); return; }
      toast.success('Catalogue uploaded');
      router.push('/dashboard/catalogues/' + xhr.response.data.id);
    };
    xhr.onerror = () => { setProgress(undefined); setError('Network error during upload.'); };
    xhr.send(form);
  }
  return <><PageHeading title="Upload catalogue" description="Bring in a CSV, map its columns and review the rows before scanning."><Button asChild variant="secondary"><a href="/sample-catalogue.csv" download><Download size={16} /> Sample CSV</a></Button></PageHeading>
    <section className="panel upload-panel"><div className={'dropzone' + (over ? ' drag-over' : '')} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); if (progress === undefined) void select(event.dataTransfer.files[0]); }}>
      <div className="upload-icon"><Upload size={25} /></div><h2>{file?.name ?? 'Drop your catalogue here'}</h2><p>CSV only · up to 2 MB and 1,000 rows</p>
      <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(event) => { void select(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
      <Button variant="secondary" disabled={progress !== undefined} onClick={() => input.current?.click()}>{file ? 'Replace file' : 'Browse files'}</Button>
    </div>{(error || validation) && <p className="error" role="alert">{error || validation}</p>}</section>
    {file && <section className="panel"><div className="panel-head"><div><h2>Column mapping</h2><p>Product ID and title columns are required.</p></div></div><div className="field-grid">
      {fields.map((field) => <label key={field}>{field.replaceAll('_', ' ')}<select name={field} aria-label={field.replaceAll('_', ' ')} value={mapping[field] ?? ''} disabled={progress !== undefined} onChange={(event) => setMapping({ ...mapping, [field]: event.target.value })}>
        <option value="">Unmapped</option>{headers.map((header, index) => <option key={index} value={header}>{header}</option>)}</select></label>)}
    </div></section>}
    {rows.length > 0 && <section className="panel"><div className="panel-head"><div><h2>Preview</h2><p>{rows.length} rows{duplicates > 0 && ' · ' + duplicates + ' duplicate identifiers will be flagged at scan time'}</p></div><Button disabled={progress !== undefined} onClick={upload}>{progress === undefined ? 'Upload catalogue' : 'Uploading ' + progress + '%'}</Button></div>
      {progress !== undefined && <progress value={progress} max={100} aria-label="Catalogue upload" />}<Products rows={rows.slice(0, 8)} /></section>}
  </>;
}
