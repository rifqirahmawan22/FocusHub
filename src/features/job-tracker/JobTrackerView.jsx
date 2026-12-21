import React, { useState, useMemo, useEffect, useCallback, Fragment } from 'react';
import { DndContext, PointerSensor, useSensor, useSensors, useDroppable, useDraggable, DragOverlay } from '@dnd-kit/core';
import { GripVertical } from 'lucide-react';
import { db } from '../../db/database';
import { formatRelativeDays, getDaysRemaining, toDateKey } from '../../utils/dateUtils';
import './jobTracker.css';

const COLUMNS = [
  { id: 'applied', label: 'Applied', step: 1 },
  { id: 'tes', label: 'Tes', step: 2 },
  { id: 'wawancara', label: 'Wawancara', step: 3 },
  { id: 'offering', label: 'Offering', step: 4 },
  { id: 'rejected', label: 'Ditolak', step: 0 },
];
const PORTALS = ['LinkedIn', 'JobStreet', 'Kalibrr', 'Glints', 'Karirhub', 'Tech in Asia', 'Company Web'];
const today = () => new Date().toISOString().split('T')[0];
const emptyForm = () => ({ company: '', position: 'QA Engineer', portal: 'LinkedIn', status: 'applied', appliedDate: today(), nextDate: '', jobUrl: '', notes: '' });
const fmt = (s, opts) => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', opts);
const shortDay = (s) => fmt(s, { weekday: 'long', day: 'numeric', month: 'short' });
const labelOf = (id) => COLUMNS.find((c) => c.id === id)?.label || id;

function Entry({ job, onSelect, onMoveStage }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: String(job.id), data: { job } });
  return (
    <article ref={setNodeRef} className={`job-entry ${isDragging ? 'dragging' : ''}`}>
      <div className="job-row">
        <button type="button" className="job-company" onClick={() => onSelect(job)}>{job.company}</button>
        <button type="button" {...listeners} {...attributes} className="job-grip" aria-label={`Seret ${job.company}`}>
          <GripVertical size={14} />
        </button>
      </div>
      <span className="t-14">{job.position}</span>
      <span className="t-12 muted tabular">{job.portal || 'Portal'}, {formatRelativeDays(job.appliedDate)}</span>
      {job.notes && <p className="t-12 job-note" onClick={() => onSelect(job)}>{job.notes}</p>}
      {job.nextDate && (
        <div className="job-deadline"><span aria-hidden="true" />{shortDay(job.nextDate)}</div>
      )}
      <div className="job-links">
        <select className="job-move" value={job.status} aria-label="Pindah tahap" onChange={(e) => onMoveStage(job.id, e.target.value)}>
          {COLUMNS.map((c) => (
            <option key={c.id} value={c.id}>{c.id === job.status ? 'Pindah tahap' : c.label}</option>
          ))}
        </select>
        {job.jobUrl && <a className="text-link job-small" href={job.jobUrl} target="_blank" rel="noreferrer">Buka lowongan</a>}
      </div>
    </article>
  );
}

function Column({ column, jobs, dragging, ...actions }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const target = isOver && dragging && dragging.status !== column.id;
  return (
    <div ref={setNodeRef} className={`job-col ${target ? 'target' : ''}`}>
      {target && <span className="job-drop">Lepas untuk pindah ke {column.label}</span>}
      <div className="job-row job-baseline">
        <h2 className="t-28">{column.label}</h2>
        <span className="t-17 tabular">{jobs.length}</span>
      </div>
      <div className="job-track">
        {column.step ? [1, 2, 3, 4].map((n) => <i key={n} className={n <= column.step ? 'on' : ''} />) : <b />}
      </div>
      <div>
        {jobs.map((job) => <Entry key={job.id} job={job} {...actions} />)}
        {jobs.length === 0 && <p className="job-entry t-12 muted">Kosong, seret lamaran ke sini</p>}
      </div>
    </div>
  );
}

function Drawer({ initial, onClose, onSave, onDelete }) {
  const [form, setForm] = useState(initial);
  const [confirming, setConfirming] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const editing = Boolean(initial.id);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const field = (key, label, props = {}, Tag = 'input') => (
    <label className="job-field">
      <span>{label}</span>
      <Tag value={form[key]} onChange={set(key)} {...props} />
    </label>
  );
  const stage = (c) => (
    <button key={c.id} type="button" role="radio" aria-checked={form.status === c.id}
      onClick={() => setForm((f) => ({ ...f, status: c.id }))}>
      {c.id === 'rejected' && <b aria-hidden="true" />}{c.label}
    </button>
  );

  return (
    <>
      <div className="job-scrim" onClick={onClose} />
      <aside className="job-drawer" role="dialog" aria-modal="true" aria-label={editing ? 'Ubah lamaran' : 'Tambah lamaran'}>
        <header className="job-row job-drawer-head">
          <div>
            <h2 className="t-28">{editing ? 'Ubah lamaran' : 'Tambah lamaran'}</h2>
            <p className="t-14">Catat portal, posisi, dan tahap rekrutmen.</p>
          </div>
          <button type="button" className="text-link" onClick={onClose}>Tutup</button>
        </header>

        <form id="job-form" className="job-drawer-body" onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
          {field('company', 'Nama perusahaan', { required: true, autoFocus: true, placeholder: 'Contoh: PT Teknologi Nusantara' })}
          {field('position', 'Posisi yang dilamar', { required: true, placeholder: 'Contoh: QA Automation Engineer' })}
          <div className="job-two">
            <div>
              {field('portal', 'Portal')}
              <div className="job-links job-wrap">
                {PORTALS.map((p) => (
                  <button key={p} type="button" className="text-link job-small" onClick={() => setForm((f) => ({ ...f, portal: p }))}>{p}</button>
                ))}
              </div>
            </div>
            {field('appliedDate', 'Tanggal apply', { type: 'date' })}
          </div>
          <div className="job-field" role="radiogroup" aria-label="Tahap lamaran">
            <span>Tahap saat ini</span>
            <div className="job-segments">{COLUMNS.slice(0, 4).map(stage)}</div>
            <div className="job-rejected">{stage(COLUMNS[4])}</div>
          </div>
          {field('nextDate', 'Jadwal tahap berikutnya (opsional)', { type: 'date' })}
          {field('jobUrl', 'Link lowongan (opsional)', { type: 'url', placeholder: 'https://linkedin.com/jobs/...' })}
          {field('notes', 'Catatan tahapan', { rows: 4, placeholder: 'Kontak HR, jadwal tes, tech stack, poin evaluasi' }, 'textarea')}
        </form>

        <footer className="job-row job-drawer-foot">
          {confirming ? (
            <>
              <strong className="t-14">Hapus lamaran ini?</strong>
              <div className="job-links">
                <button type="button" className="text-link" onClick={onDelete}>Ya, hapus</button>
                <button type="button" className="text-link muted" onClick={() => setConfirming(false)}>Batal</button>
              </div>
            </>
          ) : (
            <>
              {editing ? <button type="button" className="text-link muted" onClick={() => setConfirming(true)}>Hapus</button> : <span />}
              <div className="job-links">
                <button type="button" className="text-link" onClick={onClose}>Batal</button>
                <button type="submit" form="job-form" className="btn btn-lime">{editing ? 'Simpan perubahan' : 'Simpan lamaran'}</button>
              </div>
            </>
          )}
        </footer>
      </aside>
    </>
  );
}

function Lintasan({ jobs, next }) {
  const count = (list) => jobs.filter((j) => list.includes(j.status)).length;
  const tes = count(['tes', 'wawancara', 'offering']);
  const interview = count(['wawancara', 'offering']);
  const offering = count(['offering']);
  const pct = (n) => (jobs.length ? Math.round((n / jobs.length) * 100) : 0);

  const perDay = {};
  jobs.forEach((j) => { perDay[j.appliedDate] = (perDay[j.appliedDate] || 0) + 1; });
  const ahead = next && next.days > 0 && next.days <= 14 ? next.days : 0;
  const cells = Array.from({ length: 60 + ahead }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i - 59);
    const key = toDateKey(d);
    const mark = i === 59 || (ahead > 0 && i === 59 + ahead);
    return { key, cls: mark ? 'mark' : `l${Math.min(4, perDay[key] || 0)}` };
  });
  const months = [...new Set(cells.map((c) => fmt(c.key, { month: 'short' })))];

  return (
    <section className="cpns-sec-grid">
      <div className="cpns-sec-title"><h2 className="t-28">Lintasan lamaran</h2></div>
      <div className="cpns-sec-body">
        <h3 className="t-28 tabular">Dari {jobs.length} lamaran, {interview} sampai wawancara dan {offering} sudah offering</h3>
        <div>
          <div className="job-ribbon" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }} aria-label="Aktivitas lamaran 60 hari terakhir">
            {cells.map((c) => <span key={c.key} className={c.cls} title={`${fmt(c.key, { day: 'numeric', month: 'short' })}: ${perDay[c.key] || 0} lamaran`} />)}
          </div>
          <div className="job-row t-12 muted job-legend">
            <span>{months.join('  ·  ')}</span>
            <span className="job-ribbon">
              {[0, 1, 2, 3, 4].map((n) => <Fragment key={n}><span className={`l${n}`} />{n === 4 ? '4+ lamaran per hari' : n}</Fragment>)}
            </span>
          </div>
          <p className="t-12 muted">Kotak lime: hari ini{ahead ? ` dan jadwal ${shortDay(next.job.nextDate)}` : ''}.</p>
        </div>
        <div className="job-funnel">
          {[['Dilamar', jobs.length], ['Sampai tes', tes], ['Sampai wawancara', interview], ['Offering', offering]].map(([label, n], i) => (
            <div key={label}>
              <strong className="t-14 tabular">{label} {n}{i ? ` (${pct(n)}%)` : ''}</strong>
              <div><span style={{ width: `${pct(n)}%` }} /></div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function JobTrackerView({ jobs = [], quickAddTrigger = 0, onClearQuickAdd }) {
  const [search, setSearch] = useState('');
  const [portalFilter, setPortalFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('kanban');
  const [drawer, setDrawer] = useState(null);
  const [dragging, setDragging] = useState(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const openAdd = useCallback(() => setDrawer(emptyForm()), []);
  const openEdit = (job) => setDrawer({
    ...emptyForm(),
    ...Object.fromEntries(Object.entries(job).filter(([, v]) => v)),
  });
  const close = useCallback(() => setDrawer(null), []);

  useEffect(() => {
    if (quickAddTrigger > 0) {
      openAdd();
      onClearQuickAdd?.();
    }
  }, [quickAddTrigger, openAdd, onClearQuickAdd]);

  const q = search.trim().toLowerCase();
  const filtered = jobs.filter((j) =>
    (!q || j.company.toLowerCase().includes(q) || j.position.toLowerCase().includes(q)) &&
    (portalFilter === 'ALL' || j.portal === portalFilter));
  const portals = [...new Set(jobs.map((j) => j.portal).filter(Boolean))];

  const next = useMemo(() => jobs
    .filter((j) => j.nextDate && j.status !== 'rejected')
    .map((job) => ({ job, days: getDaysRemaining(job.nextDate) }))
    .filter((x) => x.days !== null && x.days >= 0)
    .sort((a, b) => a.days - b.days)[0], [jobs]);

  const save = async (form) => {
    const company = form.company.trim();
    const position = form.position.trim();
    if (!company || !position) return;
    const payload = {
      company, position,
      portal: form.portal.trim() || 'Lainnya',
      status: form.status,
      appliedDate: form.appliedDate,
      nextDate: form.nextDate,
      jobUrl: form.jobUrl.trim(),
      notes: form.notes.trim(),
      updatedAt: new Date().toISOString(),
    };
    if (form.id) await db.jobs.update(form.id, payload);
    else await db.jobs.add(payload);
    close();
  };

  const remove = async () => {
    if (!drawer?.id) return;
    await db.jobs.delete(drawer.id);
    close();
  };

  const moveStage = (id, status) => db.jobs.update(id, { status, updatedAt: new Date().toISOString() });

  const dragEnd = async ({ active, over }) => {
    setDragging(null);
    if (!over) return;
    const job = jobs.find((j) => j.id === Number(active.id));
    if (job && job.status !== over.id && COLUMNS.some((c) => c.id === over.id)) await moveStage(job.id, over.id);
  };

  return (
    <>
      <section className="hero-band cpns-hero cpns-fullbleed -mt-8">
        <div className="daun-container hero-grid">
          <div className="hero-left">
            <div className="t-200 countdown-num">{next ? next.days : jobs.length}</div>
            <p className="t-17 tabular">
              {next ? `${next.days === 0 ? 'hari, jadwalnya hari ini' : 'hari lagi'}: ${labelOf(next.job.status).toLowerCase()}, ${shortDay(next.job.nextDate)}` : 'lamaran tercatat'}
            </p>
          </div>
          <div className="hero-right">
            <h1 className="t-48">{next ? `${labelOf(next.job.status)} di ${next.job.company}` : 'Belum ada jadwal terdekat'}</h1>
            <p className="t-17">
              {next ? `Posisi ${next.job.position}, lamaran via ${next.job.portal}.` : 'Isi jadwal tahap berikutnya pada lamaran agar hitung mundurnya muncul di sini.'}
            </p>
            <div className="hero-actions">
              <button type="button" className="btn btn-lime" onClick={openAdd}>Tambah lamaran</button>
              {next && <button type="button" className="btn btn-outline-light" onClick={() => openEdit(next.job)}>Buka lamaran ini</button>}
            </div>
          </div>
        </div>
      </section>

      <div className="job-main">
        <div className="job-tabs">
          <div role="tablist" aria-label="Tampilan lamaran">
            {[['kanban', 'Papan'], ['table', 'Tabel']].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={viewMode === id} onClick={() => setViewMode(id)}>{label}</button>
            ))}
          </div>
          <div>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari perusahaan atau posisi" aria-label="Cari perusahaan atau posisi" />
            <select value={portalFilter} onChange={(e) => setPortalFilter(e.target.value)} aria-label="Filter portal">
              <option value="ALL">Semua portal</option>
              {portals.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>

        {viewMode === 'kanban' ? (
          <DndContext sensors={sensors} onDragStart={(e) => setDragging(e.active.data.current?.job || null)} onDragEnd={dragEnd} onDragCancel={() => setDragging(null)}>
            <div className="job-board">
              {COLUMNS.map((col) => (
                <Column key={col.id} column={col} dragging={dragging} jobs={filtered.filter((j) => j.status === col.id)} onSelect={openEdit} onMoveStage={moveStage} />
              ))}
            </div>
            <DragOverlay>
              {dragging && (
                <div className="job-overlay">
                  <strong className="t-14">{dragging.company}</strong>
                  <div className="t-14">{dragging.position}</div>
                  <div className="t-12 muted">{dragging.portal}</div>
                </div>
              )}
            </DragOverlay>
          </DndContext>
        ) : (
          <div className="job-table">
            <table>
              <thead>
                <tr>{['Perusahaan', 'Posisi', 'Portal', 'Tanggal apply', 'Tahap', 'Catatan'].map((h) => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {filtered.map((job) => (
                  <tr key={job.id} onClick={() => openEdit(job)}>
                    <td><button type="button" className="job-company">{job.company}</button></td>
                    <td>{job.position}</td>
                    <td>{job.portal}</td>
                    <td className="tabular">{job.appliedDate}</td>
                    <td>{labelOf(job.status)}</td>
                    <td className="job-cell-note">{job.notes || '-'}</td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={6} className="muted">Belum ada data lamaran yang cocok.</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        <Lintasan jobs={jobs} next={next} />
      </div>

      {drawer && <Drawer initial={drawer} onClose={close} onSave={save} onDelete={remove} />}
    </>
  );
}