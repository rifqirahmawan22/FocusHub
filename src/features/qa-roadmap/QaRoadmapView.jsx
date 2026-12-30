import React, { useState, useMemo, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check } from 'lucide-react';
import { db, recordStreakActivity } from '../../db/database';
import { formatRelativeDays, getDaysRemaining, formatTargetDate } from '../../utils/dateUtils';
import './qaRoadmap.css';

const TYPES = [
  { id: 'practice', label: 'Catatan praktik atau test case', short: 'Catatan praktik', hint: 'Contoh: Skenario login positif dan negatif WebUI' },
  { id: 'error_solution', label: 'Log error dan solusi', short: 'Error dan solusi', hint: 'Contoh: ElementClickInterceptedException pada tombol Submit' },
];
const EMPTY = { type: 'practice', title: '', content: '', snippet: '' };

export default function QaRoadmapView({ qaTopics = [], qaLogs = [], onTriggerFocus }) {
  const [selectedId, setSelectedId] = useState(null);
  const [openModules, setOpenModules] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [copiedId, setCopiedId] = useState(null);
  const detailRef = useRef(null);
  const targets = useLiveQuery(() => db.settings.get('targets'), [])?.value;

  const modules = useMemo(() => {
    const map = new Map();
    qaTopics.forEach((t) => {
      if (!map.has(t.moduleOrder)) map.set(t.moduleOrder, { order: t.moduleOrder, name: t.moduleName, items: [], done: 0 });
      const m = map.get(t.moduleOrder);
      m.items.push(t);
      if (t.completed) m.done += 1;
    });
    return [...map.values()].sort((a, b) => a.order - b.order);
  }, [qaTopics]);

  const total = qaTopics.length;
  const done = qaTopics.filter((t) => t.completed).length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  const active = qaTopics.find((t) => t.id === selectedId) || qaTopics[0] || null;
  const logs = active
    ? qaLogs.filter((l) => l.topicId === active.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    : [];
  const current = [...modules].reverse().find((m) => m.done > 0 && m.done < m.items.length)
    || modules.find((m) => m.done < m.items.length);

  const daysLeft = getDaysRemaining(targets?.qaDate);
  const days = daysLeft === null ? null : Math.max(0, daysLeft);

  const pin = (order, open) => setOpenModules((p) => ({ ...p, [order]: open }));
  const select = (topic) => { setSelectedId(topic.id); pin(topic.moduleOrder, true); };

  const toggle = async (topic) => {
    pin(topic.moduleOrder, true);
    await db.qaTopics.update(topic.id, { completed: !topic.completed, updatedAt: new Date().toISOString() });
      if (!topic.completed) await recordStreakActivity({ source: 'qa' });
  };

  const openForm = () => {
    setShowForm(true);
    requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const save = async (e) => {
    e.preventDefault();
    if (!active || !form.title.trim()) return;
    await db.qaLogs.add({
      topicId: active.id,
      type: form.type,
      title: form.title.trim(),
      content: form.content.trim(),
      codeSnippet: form.snippet.trim(),
      createdAt: new Date().toISOString(),
    });
    await recordStreakActivity({ source: 'qa' });
    setForm((f) => ({ ...EMPTY, type: f.type }));
    setShowForm(false);
  };

  const copy = async (log) => {
    try {
      await navigator.clipboard.writeText(log.codeSnippet);
      setCopiedId(log.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      window.alert('Gagal menyalin. Salin teksnya secara manual.');
    }
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const field = (key, label, Tag, props) => (
    <label className="qa-field">
      <span>{label}</span>
      <Tag value={form[key]} onChange={set(key)} {...props} />
    </label>
  );

  return (
    <>
      <section className="hero-band cpns-hero cpns-fullbleed -mt-8">
        <div className="daun-container hero-grid">
          <div className="hero-left">
            <div className="t-200 countdown-num">{days ?? '--'}</div>
            <p className="t-17 tabular">
              {days === null ? 'Tanggal target belum diatur' : `hari menuju target siap kerja, ${formatTargetDate(targets.qaDate)}`}
            </p>
          </div>
          <div className="hero-right">
            <h1 className="t-48 tabular">
              {done} dari {total} materi selesai, sisa {total - done}{days === null ? '' : ` dalam ${days} hari`}
            </h1>
            <p className="t-17">
              {current ? `Modul ${current.order} sedang berjalan: ${current.name}.` : 'Semua materi sudah selesai.'}
            </p>
            <div className="hero-actions">
              <button type="button" className="btn btn-lime" onClick={openForm} disabled={!active}>Tambah catatan</button>
              {onTriggerFocus && <button type="button" className="btn btn-outline-light" onClick={onTriggerFocus}>Mode fokus</button>}
            </div>
          </div>
        </div>
      </section>

      <div className="qa-main">
        <section className="cpns-sec-grid">
          <div className="cpns-sec-title"><h2 className="t-28">Lintasan materi</h2></div>
          <div className="cpns-sec-body">
            <div className="qa-ribbon">
              <div className="qa-groups">
                {modules.map((m) => (
                  <div key={m.order}>
                    <div className="qa-cells">
                      {m.items.map((t) => <span key={t.id} className={t.completed ? 'on' : ''} title={t.title} />)}
                    </div>
                    <span className="t-12 muted">Modul {m.order}</span>
                  </div>
                ))}
              </div>
              <div className="qa-ready">
                <span className="t-14">Kesiapan kerja</span>
                <span className="t-48 katalon-text tabular">{percent}%</span>
              </div>
            </div>
          </div>
        </section>

        <div className="qa-columns">
          <section className="qa-curriculum">
            <h2 className="t-28">Kurikulum</h2>
            {modules.map((m) => {
              const open = openModules[m.order] ?? (m.order === current?.order || m.order === active?.moduleOrder);
              const complete = m.done === m.items.length;
              return (
                <div key={m.order} className="qa-module">
                  <div className="qa-row">
                    <div>
                      <span className="t-14 muted">Modul {m.order}</span>
                      <h3 className="t-17 qa-bold">{m.name}</h3>
                    </div>
                    <div className="qa-meta">
                      <span className="t-14 tabular">{m.done} dari {m.items.length} selesai</span>
                      <span className="qa-inline">
                        {complete && <><i className="qa-mark"><Check size={10} /></i><strong className="t-14">Selesai</strong></>}
                        <button type="button" className="text-link qa-small" aria-expanded={open} onClick={() => pin(m.order, !open)}>
                          {open ? 'Tutup' : 'Buka'}
                        </button>
                      </span>
                    </div>
                  </div>
                  {open && m.items.map((t) => {
                    const count = qaLogs.filter((l) => l.topicId === t.id).length;
                    return (
                      <div key={t.id} className={`qa-topic ${t.completed ? 'done' : ''} ${active?.id === t.id ? 'selected' : ''}`} onClick={() => select(t)}>
                        <button type="button" className="qa-box" aria-pressed={Boolean(t.completed)}
                          aria-label={`Tandai ${t.title}`} onClick={(e) => { e.stopPropagation(); toggle(t); }}>
                          {t.completed && <Check size={12} strokeWidth={3} />}
                        </button>
                        <div className="qa-grow">
                          <div className="qa-row">
                            <button type="button" className="qa-title">{t.title}</button>
                            {count > 0 && <span className="t-12 muted qa-nowrap">{count} catatan</span>}
                          </div>
                          <p className="t-14 qa-desc">{t.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>

          <section className="qa-detail" ref={detailRef}>
            {!active ? <p className="t-14 muted">Belum ada materi.</p> : (
              <>
                <div className="qa-row qa-head">
                  <div>
                    <span className="t-14 muted">Modul {active.moduleOrder}: {active.moduleName}</span>
                    <h2 className="t-28">{active.title}</h2>
                    <p className="t-17">{active.description}</p>
                  </div>
                  {!showForm && logs.length > 0 && <button type="button" className="btn btn-lime" onClick={openForm}>Tambah catatan</button>}
                </div>

                {showForm && (
                  <form className="qa-form" onSubmit={save}>
                    <div className="qa-seg" role="radiogroup" aria-label="Jenis catatan">
                      {TYPES.map((o) => (
                        <button key={o.id} type="button" role="radio" aria-checked={form.type === o.id}
                          onClick={() => setForm((f) => ({ ...f, type: o.id }))}>{o.label}</button>
                      ))}
                    </div>
                    {field('title', 'Judul', 'input', { required: true, autoFocus: true, placeholder: TYPES.find((o) => o.id === form.type).hint })}
                    {field('content', 'Isi catatan', 'textarea', { rows: 3, placeholder: 'Tulis hasil test case, langkah reproduksi, atau akar masalah dan solusinya' })}
                    {field('snippet', 'Snippet Groovy, XPath, atau keyword Katalon (opsional)', 'textarea', { rows: 4, className: 'qa-mono' })}
                    <div className="qa-inline">
                      <button type="submit" className="btn btn-lime">Simpan catatan</button>
                      <button type="button" className="text-link" onClick={() => setShowForm(false)}>Batal</button>
                    </div>
                  </form>
                )}

                {logs.length === 0 ? !showForm && (
                  <div className="qa-empty">
                    <h3 className="t-28">Belum ada catatan</h3>
                    <p className="t-17">Tambahkan catatan setelah latihan di Katalon Studio: hasil test case, atau error yang sudah Anda pecahkan.</p>
                    <button type="button" className="btn btn-lime" onClick={openForm}>Tambah catatan</button>
                  </div>
                ) : (
                  <div>
                    <h3 className="t-17 qa-bold qa-count">Catatan topik ini ({logs.length})</h3>
                    {logs.map((log) => (
                      <article key={log.id} className="qa-note">
                        <div className="qa-row">
                          <span className="qa-inline">
                            <strong className="t-14">{(TYPES.find((o) => o.id === log.type) || TYPES[0]).short}</strong>
                            <span className="t-12 muted">{formatRelativeDays(log.createdAt)}</span>
                          </span>
                          <button type="button" className="text-link muted qa-small" onClick={() => db.qaLogs.delete(log.id)}>Hapus</button>
                        </div>
                        <h4 className="t-17 qa-bold">{log.title}</h4>
                        {log.content && <p className="t-14 qa-pre">{log.content}</p>}
                        {log.codeSnippet && (
                          <div className="qa-code">
                            <div className="qa-row">
                              <span className="t-12 muted">Groovy / locator</span>
                              <button type="button" className="text-link qa-small" onClick={() => copy(log)}>
                                {copiedId === log.id ? 'Tersalin' : 'Salin'}
                              </button>
                            </div>
                            <pre className="qa-mono qa-pre">{log.codeSnippet}</pre>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}