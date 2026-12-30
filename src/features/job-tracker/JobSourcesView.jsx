import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { formatRelativeDays } from '../../utils/dateUtils';
import './jobExtra.css';

const KEY = 'jobSources';
const CATS = [
  { id: 'portal', label: 'Portal Lowongan Kerja', hint: 'Platform utama untuk mencari lowongan QA, IT, dan korporat secara langsung.' },
  { id: 'perusahaan', label: 'Halaman Karir Perusahaan', hint: 'Laman rekrutmen resmi langsung dari perusahaan target tanpa perantara.' },
  { id: 'penyalur', label: 'Penyalur & Berita Kerja', hint: 'Media pihak ketiga, info magang, dan kanal loker daerah yang rutin diperbarui.' },
];
const s = (category, name, url, desc, target = false) => ({ id: url, category, name, url, desc, target, checkedAt: null });
const DEFAULTS = [
  s('portal', 'Glints', 'https://glints.com/id', 'Banyak lowongan startup, QA Automation, dan posisi teknologi junior hingga menengah.'),
  s('portal', 'Indeed Indonesia', 'https://id.indeed.com', 'Agregator lowongan lintas industri dari situs perusahaan maupun portal pihak ketiga.'),
  s('portal', 'Dealls (Deall)', 'https://dealls.com', 'Portal lowongan startup Indonesia dengan rentang gaji dan status lamaran cepat.'),
  s('portal', 'JobStreet', 'https://id.jobstreet.com', 'Lowongan perusahaan besar, manufaktur, perbankan, dan korporasi nasional.'),
  s('perusahaan', 'Bank Central Asia (BCA)', 'https://karir.bca.co.id', 'IT Trainee, Quality Assurance, Management Trainee, dan staf operasional pusat.', true),
  s('perusahaan', 'Indofood', 'https://career.indofood.com', 'Rekrutmen resmi grup Indofood untuk divisi IT, operasional pabrik, dan korporat.'),
  s('perusahaan', 'Isuzu Astra Motor Indonesia', 'https://isuzu-astra.com', 'Posisi engineering, quality assurance otomotif, dan staf pendukung manufaktur.'),
  s('perusahaan', 'Astra International', 'https://career.astra.co.id', 'Karir grup Astra untuk fresh graduate, analis sistem, dan teknologi.'),
  s('penyalur', 'MagangUpdate', 'https://magangupdate.id', 'Info magang, management trainee, dan lowongan fresh graduate harian.'),
  s('penyalur', 'LokerBogor', 'https://lokerbogor.id', 'Lowongan area Bogor, Cibinong, Sentul, dan Jabodetabek sekitar.'),
  s('penyalur', 'Disnakerja', 'https://disnakerja.com', 'Ringkasan rekrutmen BUMN, swasta nasional, dan bank beserta syaratnya.'),
  s('penyalur', 'Bursa Kerja Depnaker', 'https://bursakerjadepnaker.com', 'Kurasi lowongan pabrik, staf administrasi, dan teknik lintas daerah.'),
];

const toUrl = (v) => {
  try {
    const u = new URL(/^https?:\/\//i.test(v.trim()) ? v.trim() : `https://${v.trim()}`);
    return u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
};
const domainOf = (v) => {
  try { const u = new URL(v); return u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname.replace(/\/$/, '') : ''); }
  catch { return v; }
};

function SourceDrawer({ initial, onClose, onSave, onDelete }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const submit = (e) => {
    e.preventDefault();
    const url = toUrl(form.url);
    if (!form.name.trim() || !url) return setError('Isi nama web dan alamat yang valid, contoh: glints.com');
    onSave({ ...form, url, name: form.name.trim(), desc: form.desc.trim() });
  };
  return (
    <>
      <div className="job-scrim" onClick={onClose} />
      <aside className="job-drawer" role="dialog" aria-modal="true" aria-label="Tautan sumber loker">
        <header className="job-row job-drawer-head">
          <h2 className="t-28">{initial.id ? 'Ubah tautan' : 'Tambah tautan'}</h2>
          <button type="button" className="text-link" onClick={onClose}>Tutup</button>
        </header>
        <form id="source-form" className="job-drawer-body" onSubmit={submit} noValidate>
          <label className="job-field"><span>Nama web</span><input value={form.name} onChange={set('name')} autoFocus placeholder="Contoh: Glints" /></label>
          <label className="job-field"><span>Alamat web</span><input value={form.url} onChange={set('url')} placeholder="glints.com/id" /></label>
          <label className="job-field"><span>Kategori</span>
            <select className="src-select" value={form.category} onChange={set('category')}>
              {CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label className="job-field"><span>Keterangan (opsional)</span><textarea rows={3} value={form.desc} onChange={set('desc')} /></label>
          <label className="src-check"><input type="checkbox" checked={form.target} onChange={(e) => setForm((f) => ({ ...f, target: e.target.checked }))} /> Target utama</label>
          {error && <p role="alert" className="t-14">{error}</p>}
        </form>
        <footer className="job-row job-drawer-foot">
          {initial.id ? (
            <button type="button" className="text-link muted" onClick={() => (confirming ? onDelete(initial.id) : setConfirming(true))}>
              {confirming ? 'Klik lagi untuk hapus' : 'Hapus'}
            </button>
          ) : <span />}
          <button type="submit" form="source-form" className="btn btn-lime">Simpan tautan</button>
        </footer>
      </aside>
    </>
  );
}

export default function JobSourcesView({ tabs }) {
  const items = useLiveQuery(async () => (await db.settings.get(KEY))?.value ?? DEFAULTS, []);
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('all');
  const [editing, setEditing] = useState(null);
  const list = items || [];
  const q = search.trim().toLowerCase();

  const write = (next) => db.settings.put({ key: KEY, value: next });
  const save = async (item) => {
    await write(item.id ? list.map((x) => (x.id === item.id ? item : x)) : [...list, { ...item, id: `src-${Date.now()}` }]);
    setEditing(null);
  };
  const remove = async (id) => { await write(list.filter((x) => x.id !== id)); setEditing(null); };
  const visit = (id) => write(list.map((x) => (x.id === id ? { ...x, checkedAt: new Date().toISOString() } : x)));

  return (
    <div>
      <div className="job-tabs">
        {tabs}
        <div>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari portal atau perusahaan" aria-label="Cari sumber loker" />
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter kategori">
            <option value="all">Semua kategori</option>
            {CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <button type="button" className="btn btn-outline-ink btn-sm src-add" disabled={!items}
            onClick={() => setEditing({ name: '', url: '', category: cat === 'all' ? 'portal' : cat, desc: '', target: false, checkedAt: null })}>
            Tambah tautan
          </button>
        </div>
      </div>

      <div className="src-stack">
        {items && CATS.filter((c) => cat === 'all' || c.id === cat).map((c) => {
          const rows = list.filter((x) => x.category === c.id && (!q || `${x.name} ${x.url} ${x.desc}`.toLowerCase().includes(q)));
          if (q && !rows.length) return null;
          return (
            <section key={c.id} className="src-section">
              <div>
                <h2 className="t-28">{c.label}</h2>
                <strong className="t-12 muted tabular">{rows.length} tautan</strong>
                <p className="t-14 muted">{c.hint}</p>
              </div>
              <div className="src-body">
                {rows.map((x) => (
                  <article key={x.id} className="src-row">
                    <div>
                      <strong>{x.name}</strong> <span className="t-12 muted">{domainOf(x.url)}</span>
                      {x.desc && <p className="t-14">{x.desc}</p>}
                    </div>
                    <div className="src-actions">
                      <span className="t-12 muted">
                        {x.target ? 'Target utama' : x.checkedAt ? `Dicek ${formatRelativeDays(x.checkedAt).toLowerCase()}` : 'Belum dicek'}
                      </span>
                      <button type="button" className="text-link muted" onClick={() => setEditing(x)}>Ubah</button>
                      <a className="text-link" href={x.url} target="_blank" rel="noopener noreferrer"
                        onClick={() => visit(x.id)} onAuxClick={(e) => e.button === 1 && visit(x.id)}>Buka tautan ↗</a>
                    </div>
                  </article>
                ))}
                {!rows.length && <p className="src-row t-14 muted">Belum ada tautan.</p>}
              </div>
            </section>
          );
        })}
        {items && q && !list.some((x) => (cat === 'all' || x.category === cat) && `${x.name} ${x.url} ${x.desc}`.toLowerCase().includes(q)) &&
          <p className="t-14 muted">Tidak ada tautan yang cocok.</p>}
      </div>

      {editing && <SourceDrawer initial={editing} onClose={() => setEditing(null)} onSave={save} onDelete={remove} />}
    </div>
  );
}