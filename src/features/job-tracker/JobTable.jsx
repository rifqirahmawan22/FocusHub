import React, { useState } from 'react';
import { formatRelativeDays, formatShortDateId, toDateKey } from '../../utils/dateUtils';
import './jobExtra.css';

const STAGES = [['offering', 'Offering', 4], ['wawancara', 'Wawancara', 3], ['tes', 'Tes', 2], ['applied', 'Applied', 1], ['rejected', 'Ditolak', 0]];
const info = (id) => STAGES.find((x) => x[0] === id) || STAGES[3];

export default function JobTable({ jobs, onEdit, onMove }) {
  const [stage, setStage] = useState('all');
  const today = toDateKey();
  const due = (j) => (j.status !== 'rejected' && j.nextDate >= today ? j.nextDate : '9999');
  const rows = jobs
    .filter((j) => stage === 'all' || j.status === stage)
    .sort((a, b) => due(a).localeCompare(due(b)) || info(b.status)[2] - info(a.status)[2]);
  const summary = STAGES.map(([id, label]) => [rows.filter((j) => j.status === id).length, label])
    .filter(([n]) => n).map((x) => x.join(' ')).join(', ');

  return (
    <section>
      <div className="tbl-meta">
        <p className="t-14 tabular">Menampilkan <strong>{rows.length}</strong> lamaran{summary && ` — ${summary}`}</p>
        <span className="t-12 muted">Diurutkan dari jadwal terdekat dan tahap tertinggi</span>
        <select className="job-move" value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Filter tahap">
          <option value="all">Semua tahap</option>
          {STAGES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      <div className="job-table tbl">
        <table>
          <thead><tr>{['Perusahaan & Posisi', 'Tahap', 'Portal', 'Jadwal / Batas', 'Diperbarui', 'Aksi'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((job) => {
              const [, label, step] = info(job.status);
              return (
                <tr key={job.id} onClick={() => onEdit(job)}>
                  <td>
                    <button type="button" className="job-company">{job.company}</button>
                    <div>{job.position}</div>
                    {job.notes && <div className="t-12 muted tbl-note">{job.notes}</div>}
                  </td>
                  <td>
                    <strong>{label}</strong>
                    <div className="job-track">{step ? [1, 2, 3, 4].map((n) => <i key={n} className={n <= step ? 'on' : ''} />) : <b />}</div>
                  </td>
                  <td>{job.portal || '-'}{job.appliedDate && <div className="t-12 muted">Apply {formatShortDateId(job.appliedDate)}</div>}</td>
                  <td>{job.nextDate ? <div className="job-deadline"><span />{formatShortDateId(job.nextDate)}</div> : <span className="muted">—</span>}</td>
                  <td className="muted tabular">{formatRelativeDays(job.updatedAt || job.appliedDate)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="tbl-actions">
                      <button type="button" className="text-link job-small" onClick={() => onEdit(job)}>Ubah</button>
                      {job.status !== 'rejected' && (
                        <select className="job-move" value={job.status} aria-label="Pindah tahap" onChange={(e) => onMove(job.id, e.target.value)}>
                          {STAGES.map(([id, l]) => <option key={id} value={id}>{id === job.status ? 'Pindah tahap' : l}</option>)}
                        </select>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={6} className="muted">Belum ada data lamaran yang cocok.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}