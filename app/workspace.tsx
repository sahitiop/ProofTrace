'use client';

import { useEffect, useState } from 'react';
import { Fingerprint, Plus, ShieldCheck, FileText, ArrowUpRight, Search, GitBranch, Clock, Download, Upload, CheckCircle2, AlertTriangle, LockKeyhole, FolderOpen, ArrowLeft, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
const sample = '2026-09-13T02:13:01Z 10.0.0.27 LOGIN FAILED admin\n2026-09-13T02:13:08Z 10.0.0.27 LOGIN FAILED admin\n2026-09-13T02:13:22Z 10.0.0.27 LOGIN SUCCESS admin\n';
const date = (s: string) => new Date(s).toLocaleString();
function save(name: string, content: string) {
  const u = URL.createObjectURL(new Blob([content], {
    type: 'application/json'
  }));
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
export default function Workspace() {
  const [items, setItems] = useState<any[]>([]),
    [user, setUser] = useState('Local analyst'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [open, setOpen] = useState(false),
    [selected, setSelected] = useState<any>(null),
    [query, setQuery] = useState(''),
    [result, setResult] = useState<any>(null),
    [tab, setTab] = useState('evidence'),
    [file, setFile] = useState<File | null>(null),
    [caseName, setCaseName] = useState(''),
    [note, setNote] = useState('');
  async function api(url: string, options?: RequestInit) {
    const r = await fetch(url, options);
    const d: any = await r.json();
    if (!r.ok) {
      throw new Error(d.error || 'Request failed');
    }
    return d;
  }
  async function load() {
    try {
      const d = await api('/api/evidence');
      setItems(d.items);
      setUser(d.user);
      setError('');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function perform(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function detail(id: string) {
    const d = await api('/api/evidence?id=' + id);
    setSelected(d);
  }
  async function register(f: File, c: string) {
    const form = new FormData();
    form.set('file', f);
    form.set('caseName', c);
    const d = await api('/api/evidence', {
      method: 'POST',
      body: form
    });
    await load();
    await detail(d.id);
    setOpen(false);
    setFile(null);
    setResult(null);
  }
  async function verify(f: File) {
    const form = new FormData();
    form.set('action', 'verify');
    form.set('id', selected.item.id);
    form.set('file', f);
    const d = await api('/api/evidence', {
      method: 'POST',
      body: form
    });
    setResult(d);
    await detail(selected.item.id);
  }
  const filtered = items.filter(i => `${i.name} ${i.case_name} ${i.entities}`.toLowerCase().includes(query.toLowerCase()));
  const cases = new Set(items.map(i => i.case_name));
  const links = items.flatMap(i => JSON.parse(i.entities).map((ip: string) => ({
    ip,
    item: i
  })));
  return <div className="app-shell">
      <header className="topbar">
        <a href="/" className="brand"><span className="brand-mark">
            <Fingerprint size={26} />
          </span>ProofTrace<span className="edition">EVIDENCE LAB</span></a>
        <span className="account">
          <LockKeyhole size={14} />
          <span>Local workspace</span>
          <b>{user.slice(0, 1).toUpperCase()}</b>
        </span>
      </header>
      <div className="workspace"><div className="breadcrumbs">Workspace <span>/</span> Investigations {selected && <><span>/</span> Evidence detail</>}</div><div className="heading">
          <div>
            <div className="eyebrow">PRESERVE. VERIFY. INVESTIGATE.</div>
            <h1>
              {selected ? 'Evidence detail' : 'Evidence workspace'}
              <span className="accent">.</span>
            </h1>
            <p>{selected ? 'Inspect the record. Trace every recorded action.' : 'Every artifact has a story. Keep its integrity intact.'}</p>
          </div>
          <Button size="lg" onClick={() => setOpen(true)} disabled={busy}><Plus />Register evidence</Button>
        </div>{error && <div className="error" role="alert">{error} {<button onClick={() => load()}>Retry</button>}</div>}{busy && <div role="status" className="working">Processing evidence…</div>}
{selected ? <>
          <Button variant="ghost" onClick={() => {
          setSelected(null);
          setResult(null);
        }}><ArrowLeft />All evidence</Button>
          <div className="detail-grid">
            <section className="panel">
              <div className="panel-title">
                <div className="file-icon">
                  <FileText />
                </div>
                <div>
                  <h2>{selected.item.name}</h2>
                  <p>{selected.item.case_name}</p>
                </div>
              </div>
              <div className="status-row">
                <span className={selected.signatureValid ? 'badge' : 'badge bad'}>{selected.signatureValid ? 'Signature valid' : 'Signature invalid'}</span>
                <span className={selected.chainValid ? 'badge' : 'badge bad'}>{selected.chainValid ? 'Audit links valid' : 'Audit chain incomplete'}</span>
              </div>
              <dl>
                <dt>Evidence ID</dt>
                <dd className="mono">{selected.item.id}</dd>
                <dt>Registered</dt>
                <dd>{date(selected.item.created)}</dd>
                <dt>SHA-256 fingerprint</dt>
                <dd className="hash">{selected.item.hash}</dd>
                <dt>Original size</dt>
                <dd>{selected.item.size.toLocaleString()} bytes</dd>
              </dl>
              <div className="actions">
                <Button variant="outline" asChild>
                  <a href={'/api/evidence?id=' + selected.item.id + '&download=1'}><Download />Original</a>
                </Button>
                <Button variant="outline" onClick={() => save(selected.item.name + '.prooftrace.json', JSON.stringify({
                manifest: selected.item.manifest,
                signature: selected.item.signature,
                public_key: JSON.parse(selected.item.public_key),
                events: selected.history,
                audit_head: selected.history.at(-1)?.hash,
                exported_at: new Date().toISOString()
              }, null, 2))}>Export proof</Button>
              </div>
              <p className="fine">Signed by the local signing key; the collector is recorded in the manifest. Export your proof to retain an independent audit checkpoint.</p>
            </section>
            <section className="panel verify-panel">
              <div className="eyebrow">INTEGRITY CHECK</div>
              <h2>Same evidence. Prove it.</h2>
              <p>Select a candidate file to compare with the preserved original.</p>
              <label className="upload-zone">
                <Upload size={28} />
                <strong>Choose a file to verify</strong>
                <span>Any file type · up to 5 MB</span>
                <input aria-label="Candidate file" type="file" disabled={busy} onChange={e => {
                const f = e.target.files?.[0];
                if (f) perform(() => verify(f));
                e.target.value = '';
              }} />
              </label>
              {selected.item.name === 'authentication.log' && <Button variant="outline" disabled={busy} onClick={() => perform(() => verify(new File([sample.replace('LOGIN FAILED', 'LOGIN SUCCESS')], 'authentication-edited.log', {
              type: 'text/plain'
            })))}><FlaskConical />Test an altered sample</Button>}
              {result && <div className={result.match ? 'verification good' : 'verification bad'}>
                <h3>{result.match ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />} {result.match ? 'Exact match' : 'Integrity mismatch'}</h3>
                <p>{result.note}</p>
                <p>Preserved original: {result.baselineValid ? 'verified' : 'FAILED'} · Signature: {result.signatureValid ? 'valid' : 'INVALID'}</p>
                <code className="hash">{result.hash}</code>
              </div>}
            </section>
          </div>
          {result && !result.match && <section className="panel diff">
            <div className="panel-title">
              <GitBranch />
              <h2>Forensic comparison</h2>
              <span className="muted">{result.originalSize} → {result.candidateSize} bytes</span>
            </div>
            {result.text ? <>
              <p className="fine">Line-position comparison · first 200 differences. Insertions may shift subsequent lines.</p>
              <div className="diff-head">
                <span>REGISTERED ORIGINAL</span>
                <span>CANDIDATE FILE</span>
              </div>
              {result.changes.map((c: any) => <div className="diff-row" key={c.line}>
                <pre><span>{c.line}</span> − {c.before ?? '[absent]'}</pre>
                <pre><span>{c.line}</span> + {c.after ?? '[absent]'}</pre>
              </div>)}
            </> : <p>Line preview is available for text files up to 512 KB. Other comparisons show hashes and byte counts.</p>}
          </section>}
          <section className="panel timeline">
            <div className="panel-title">
              <Clock />
              <h2>Chain of custody</h2>
              <span className="muted">{selected.history.length} recorded events</span>
            </div>
            {selected.history.map((e: any) => <div className="event" key={e.seq}>
              <span className="event-number">{String(e.seq).padStart(2, '0')}</span>
              <div>
                <strong>{e.action}</strong>
                <p>{e.actor} · {date(e.at)}</p>
                {e.detail.note && <p>{e.detail.note}</p>}
                {e.action === 'Candidate verified' && <p>{e.detail.candidate} — {e.detail.match ? 'match' : 'mismatch'}</p>}
                <code>{e.hash.slice(0, 24)}…</code>
              </div>
            </div>)}
            <form className="note-form" onSubmit={e => {
            e.preventDefault();
            perform(async () => {
              const f = new FormData();
              f.set('action', 'custody');
              f.set('id', selected.item.id);
              f.set('note', note);
              await api('/api/evidence', {
                method: 'POST',
                body: f
              });
              await detail(selected.item.id);
              setNote('');
            });
          }}>
              <Textarea aria-label="Custody note" placeholder="Record a handoff, review, or handling note…" maxLength={1000} value={note} onChange={e => setNote(e.target.value)} />
              <Button disabled={busy || !note.trim()}>Add custody note</Button>
            </form>
            <p className="fine">Notes record declarations; they do not grant file access or confirm receipt. Hash-linked records are tamper-evident against an independently saved checkpoint, not immutable against an administrator who can rewrite the entire chain.</p>
          </section>
        </> : <>
          <div className="stats">
            <div>
              <FileText />
              <span>Registered artifacts</span>
              <strong>{String(items.length).padStart(2, '0')}</strong>
              <small>Preserved originals</small>
            </div>
            <div>
              <FolderOpen />
              <span>Investigations</span>
              <strong>{String(cases.size).padStart(2, '0')}</strong>
              <small>Distinct case labels</small>
            </div>
            <div>
              <GitBranch />
              <span>Extracted addresses</span>
              <strong>{String(new Set(links.map(l => l.ip)).size).padStart(2, '0')}</strong>
              <small>IPv4 entities from text</small>
            </div>
            <div className="assurance">
              <ShieldCheck />
              <span>Evidence protection</span>
              <strong>SHA-256</strong>
              <small>ECDSA P-256 signed manifests</small>
            </div>
          </div>
          <Tabs value={tab} onValueChange={setTab}>
            <div className="toolbar">
              <TabsList variant="line">
                <TabsTrigger value="evidence">Evidence registry <span className="count">{items.length}</span></TabsTrigger>
                <TabsTrigger value="relationships">Relationships</TabsTrigger>
                <TabsTrigger value="about">How it works</TabsTrigger>
              </TabsList>
              <div className="search">
                <Search size={17} />
                <Input aria-label="Search evidence" placeholder="Search files, cases or IPs…" value={query} onChange={e => setQuery(e.target.value)} />
              </div>
            </div>
            <TabsContent value="evidence">
              <section className="registry">
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>ARTIFACT</th>
                        <th>INVESTIGATION</th>
                        <th>REGISTERED</th>
                        <th>FINGERPRINT</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>{filtered.map(i => <tr key={i.id} onClick={() => perform(async () => {
                      await detail(i.id);
                      setResult(null);
                    })}>
                        <td>
                          <button className="file-name">
                            <span className="file-icon">
                              <FileText size={20} />
                            </span>
                            <span>
                              <strong>{i.name}</strong>
                              <small>{(i.size / 1024).toFixed(1)} KB · {i.name.split('.').pop()?.toUpperCase()}</small>
                            </span>
                          </button>
                        </td>
                        <td>{i.case_name}</td>
                        <td>{new Date(i.created).toLocaleDateString()}</td>
                        <td>
                          <code>{i.hash.slice(0, 12)}…</code>
                        </td>
                        <td>
                          <ArrowUpRight size={18} />
                        </td>
                      </tr>)}</tbody>
                  </table>
                </div>
                {!filtered.length && <div className="empty">
                  <div className="empty-symbol">
                    <Fingerprint size={48} />
                  </div>
                  <h2>{loading ? 'Loading your evidence…' : query ? 'No matching evidence' : 'Your first investigation starts here'}</h2>
                  <p>{query ? 'Try a different filename, case, or IP address.' : 'Register an original file, or explore a sample authentication log.'}</p>
                  {!query && !loading && <Button variant="outline" disabled={busy} onClick={() => perform(() => register(new File([sample], 'authentication.log', {
                  type: 'text/plain'
                }), 'Demo · Authentication investigation'))}><FlaskConical />Create sample investigation</Button>}
                </div>}
              </section>
            </TabsContent>
            <TabsContent value="relationships">
              <section className="panel">
                <div className="panel-title">
                  <GitBranch />
                  <h2>Evidence relationships</h2>
                </div>
                <p>Shared IPv4 addresses link text artifacts across your investigations. Select a file to inspect its evidence record.</p>
                {[...new Set(links.map(l => l.ip))].filter(ip => !query || ip.includes(query) || links.some(l => l.ip === ip && `${l.item.name} ${l.item.case_name}`.toLowerCase().includes(query.toLowerCase()))).map(ip => <div className="relationship" key={ip}>
                  <code>{ip}</code>
                  <div>{links.filter(l => l.ip === ip).map(l => <Button variant="outline" key={l.item.id} onClick={() => perform(() => detail(l.item.id))}>
                      <FileText />
                      {l.item.name}
                      <small>{l.item.case_name}</small>
                    </Button>)}</div>
                </div>)}
                {!links.length && <div className="empty">
                  <GitBranch size={35} />
                  <h2>No connections yet</h2>
                  <p>Upload text or log files containing IPv4 addresses to build relationships.</p>
                </div>}
              </section>
            </TabsContent>
            <TabsContent value="about">
              <section className="panel guide">
                <h2>What your proof establishes</h2>
                <p>SHA-256 compares exact bytes. A valid ECDSA signature verifies that a manifest was signed by the service key corresponding to the exported public key. It does not establish the truth of a screenshot or the identity of its original creator.</p>
                <h3>A workflow you can demonstrate</h3>
                <ol>
                  <li>Register a log file and export its signed proof.</li>
                  <li>Download the original and change one character in a copy.</li>
                  <li>Upload the copy for verification. Inspect the mismatch and changed lines.</li>
                  <li>Add a custody note and export the updated audit checkpoint.</li>
                </ol>
                <h3>Scope of this version</h3>
                <p>Persistent originals, single-user local storage, signed manifests, candidate verification, text diffs, audit links, IPv4 relationships and proof export are implemented. Image-region comparison, PDF text extraction, PCAP parsing, investigator-owned keys, external timestamping and AI analysis are future extensions.</p>
                <p>Candidate checks measure the file submitted at that check. They do not continuously monitor an external file or establish a tampering time window. There is no external audit anchor or certified timestamp in this version.</p>
              </section>
            </TabsContent>
          </Tabs>
          <div className="bottom-note">
            <ShieldCheck size={16} />
            <span>Originals preserved. Every verification recorded.</span>
            <span className="right-note">PROOFTRACE / v1.0</span>
          </div>
        </>}
<Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Register evidence</DialogTitle>
              <DialogDescription>Preserve original bytes and create a signed evidence manifest.</DialogDescription>
            </DialogHeader>
            <form className="register-form" onSubmit={e => {
            e.preventDefault();
            if (file) perform(() => register(file, caseName));
          }}>
              <label>Investigation name<Input required maxLength={100} placeholder="e.g. Authentication incident" value={caseName} onChange={e => setCaseName(e.target.value)} /></label>
              <label>Original artifact<Input required type="file" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
              <p className="fine">Any file type, maximum 5 MB. Registration time is recorded by the local server. The source file is retained unchanged.</p>
              <Button disabled={busy || !file} size="lg">
                <ShieldCheck />
                {busy ? 'Registering…' : 'Preserve & sign evidence'}
              </Button>
              {error && <p role="alert" className="bad">{error}</p>}
            </form>
          </DialogContent>
        </Dialog></div>
    </div>;
}
