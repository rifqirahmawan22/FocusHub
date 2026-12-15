import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  DragOverlay,
} from '@dnd-kit/core';
import {
  Plus,
  Search,
  ExternalLink,
  Calendar,
  LayoutGrid,
  Table as TableIcon,
  Trash2,
  GripVertical,
} from 'lucide-react';
import { Card, Badge, SlideOverDrawer } from '../../components/ui/Primitives';
import { db } from '../../db/database';
import { formatRelativeDays } from '../../utils/dateUtils';

const COLUMNS = [
  { id: 'applied', label: 'Applied', badge: 'slate', dot: 'bg-outline' },
  { id: 'tes', label: 'Tes', badge: 'primary', dot: 'bg-primary' },
  { id: 'wawancara', label: 'Wawancara', badge: 'warning', dot: 'bg-warning' },
  { id: 'offering', label: 'Offering', badge: 'success', dot: 'bg-success' },
  { id: 'rejected', label: 'Rejected', badge: 'error', dot: 'bg-error' },
];

const PORTAL_SUGGESTIONS = ['LinkedIn', 'JobStreet', 'Kalibrr', 'Glints', 'Tech in Asia', 'Karirhub', 'Company Web'];

function DraggableJobCard({ job, onSelect, onMoveStage }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: String(job.id),
    data: { job },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-lg border border-outline-variant bg-surface-container p-3.5 shadow-sm transition-colors hover:border-primary ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div onClick={() => onSelect(job)} className="min-w-0 flex-1 cursor-pointer">
          <div className="flex items-center gap-1.5">
            <Badge variant="primary">{job.portal || 'Portal'}</Badge>
            <span className="text-[11px] text-on-surface-variant">
              {formatRelativeDays(job.appliedDate)}
            </span>
          </div>
          <h4 className="mt-2 text-sm font-bold text-on-surface truncate">{job.company}</h4>
          <p className="text-xs text-on-surface-variant truncate">{job.position}</p>
        </div>

        <button
          type="button"
          {...listeners}
          {...attributes}
          className="cursor-grab active:cursor-grabbing rounded p-1 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
          title="Seret untuk pindahkan kolom"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      </div>

      {job.notes && (
        <p
          onClick={() => onSelect(job)}
          className="mt-2 cursor-pointer text-[11px] text-on-surface-variant line-clamp-2 border-t border-outline-variant pt-2"
        >
          {job.notes}
        </p>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 pt-1">
        <select
          value={job.status}
          onChange={(e) => onMoveStage(job.id, e.target.value)}
          className="rounded border border-outline-variant bg-surface-container-low px-2 py-1 text-[11px] font-bold text-on-surface focus:border-primary focus:outline-none"
        >
          {COLUMNS.map((c) => (
            <option key={c.id} value={c.id}>
              → {c.label}
            </option>
          ))}
        </select>

        {job.jobUrl && (
          <a
            href={job.jobUrl}
            target="_blank"
            rel="noreferrer"
            className="text-on-surface-variant hover:text-primary p-1"
            title="Buka Link Lowongan"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}

function KanbanColumn({ column, jobs, onSelect, onMoveStage }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col rounded-xl border p-3 min-h-[420px] transition-colors ${
        isOver
          ? 'border-primary bg-primary-container/30'
          : 'border-outline-variant bg-surface-container-low'
      }`}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${column.dot}`} />
          <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface">
            {column.label}
          </h3>
        </div>
        <span className="rounded-full bg-surface-container border border-outline-variant px-2 py-0.5 font-mono text-xs font-bold text-on-surface-variant tabular-nums">
          {jobs.length}
        </span>
      </div>

      <div className="space-y-2.5 flex-1">
        {jobs.map((job) => (
          <DraggableJobCard
            key={job.id}
            job={job}
            onSelect={onSelect}
            onMoveStage={onMoveStage}
          />
        ))}
        {jobs.length === 0 && (
          <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-outline-variant text-[11px] text-on-surface-variant">
            Kosong — seret kartu ke sini
          </div>
        )}
      </div>
    </div>
  );
}

export default function JobTrackerView({ jobs = [], quickAddTrigger = 0, onClearQuickAdd }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [portalFilter, setPortalFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('kanban');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [activeDragJob, setActiveDragJob] = useState(null);

  const [company, setCompany] = useState('');
  const [position, setPosition] = useState('');
  const [portal, setPortal] = useState('LinkedIn');
  const [status, setStatus] = useState('applied');
  const [appliedDate, setAppliedDate] = useState(new Date().toISOString().split('T')[0]);
  const [jobUrl, setJobUrl] = useState('');
  const [notes, setNotes] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const openAddDrawer = useCallback(() => {
    setEditingJob(null);
    setCompany('');
    setPosition('QA Engineer');
    setPortal('LinkedIn');
    setStatus('applied');
    setAppliedDate(new Date().toISOString().split('T')[0]);
    setJobUrl('');
    setNotes('');
    setDrawerOpen(true);
  }, []);

  useEffect(() => {
    if (quickAddTrigger > 0) {
      openAddDrawer();
      onClearQuickAdd?.();
    }
  }, [quickAddTrigger, openAddDrawer, onClearQuickAdd]);

  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      const matchesSearch =
        !searchQuery.trim() ||
        j.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
        j.position.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesPortal = portalFilter === 'ALL' || j.portal === portalFilter;
      return matchesSearch && matchesPortal;
    });
  }, [jobs, searchQuery, portalFilter]);

  const totalCount = jobs.length;
  const tesOrMore = jobs.filter((j) =>
    ['tes', 'wawancara', 'offering'].includes(j.status)
  ).length;
  const interviewOrMore = jobs.filter((j) =>
    ['wawancara', 'offering'].includes(j.status)
  ).length;
  const tesRate = totalCount > 0 ? Math.round((tesOrMore / totalCount) * 100) : 0;
  const interviewRate = totalCount > 0 ? Math.round((interviewOrMore / totalCount) * 100) : 0;

  const uniquePortals = useMemo(() => {
    const set = new Set(jobs.map((j) => j.portal).filter(Boolean));
    return Array.from(set);
  }, [jobs]);

  const openEditDrawer = (job) => {
    setEditingJob(job);
    setCompany(job.company || '');
    setPosition(job.position || '');
    setPortal(job.portal || 'LinkedIn');
    setStatus(job.status || 'applied');
    setAppliedDate(job.appliedDate || new Date().toISOString().split('T')[0]);
    setJobUrl(job.jobUrl || '');
    setNotes(job.notes || '');
    setDrawerOpen(true);
  };

  const handleSaveJob = async (e) => {
    e.preventDefault();
    if (!company.trim() || !position.trim()) return;

    const payload = {
      company: company.trim(),
      position: position.trim(),
      portal: portal.trim() || 'Lainnya',
      status,
      appliedDate,
      jobUrl: jobUrl.trim(),
      notes: notes.trim(),
      updatedAt: new Date().toISOString(),
    };

    if (editingJob?.id) {
      await db.jobs.update(editingJob.id, payload);
    } else {
      await db.jobs.add(payload);
    }
    setDrawerOpen(false);
  };

  const handleDeleteJob = async () => {
    if (editingJob?.id) {
      await db.jobs.delete(editingJob.id);
      setDrawerOpen(false);
    }
  };

  const handleMoveStage = async (jobId, newStatus) => {
    await db.jobs.update(jobId, {
      status: newStatus,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDragStart = (event) => {
    setActiveDragJob(event.active?.data?.current?.job || null);
  };

  const handleDragEnd = async (event) => {
    setActiveDragJob(null);
    const { active, over } = event;
    if (!over) return;
    const jobId = Number(active.id);
    const targetColumn = over.id;
    const job = jobs.find((j) => j.id === jobId);
    if (job && job.status !== targetColumn && COLUMNS.some((c) => c.id === targetColumn)) {
      await handleMoveStage(jobId, targetColumn);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-4 lg:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs">
              <span className="text-on-surface-variant">Total Apply: </span>
              <strong className="font-mono text-on-surface">{totalCount}</strong>
            </div>
            <div className="rounded-lg bg-primary-container text-on-primary-container px-3 py-1.5 text-xs">
              <span>Tembus Tes: </span>
              <strong className="font-mono">{tesRate}%</strong>
            </div>
            <div className="rounded-lg bg-warning-container text-on-warning-container px-3 py-1.5 text-xs">
              <span>Tembus Wawancara: </span>
              <strong className="font-mono">{interviewRate}%</strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-on-surface-variant" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari perusahaan / posisi..."
                className="rounded-lg border border-outline-variant bg-surface-container-low pl-8 pr-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none w-48"
              />
            </div>

            <select
              value={portalFilter}
              onChange={(e) => setPortalFilter(e.target.value)}
              className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="ALL">Semua Portal</option>
              {uniquePortals.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-outline-variant bg-surface-container-low p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`rounded p-1.5 ${
                  viewMode === 'kanban'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
                title="Tampilan Kanban"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`rounded p-1.5 ${
                  viewMode === 'table'
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
                title="Tampilan Tabel"
              >
                <TableIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={openAddDrawer}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-on-primary hover:opacity-90 px-4 py-2 text-xs font-bold"
            >
              <Plus className="h-4 w-4" />
              Tambah Lamaran
            </button>
          </div>
        </div>
      </Card>

      {viewMode === 'kanban' ? (
        <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
            {COLUMNS.map((col) => (
              <KanbanColumn
                key={col.id}
                column={col}
                jobs={filteredJobs.filter((j) => j.status === col.id)}
                onSelect={openEditDrawer}
                onMoveStage={handleMoveStage}
              />
            ))}
          </div>

          <DragOverlay>
            {activeDragJob ? (
              <div className="rounded-lg border border-primary bg-surface-container p-3.5 shadow-2xl w-64">
                <Badge variant="primary">{activeDragJob.portal}</Badge>
                <h4 className="mt-2 text-sm font-bold text-on-surface">
                  {activeDragJob.company}
                </h4>
                <p className="text-xs text-on-surface-variant">{activeDragJob.position}</p>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-outline-variant bg-surface-container-low text-on-surface-variant uppercase">
              <tr>
                <th className="px-4 py-3">Perusahaan</th>
                <th className="px-4 py-3">Posisi</th>
                <th className="px-4 py-3">Sumber Portal</th>
                <th className="px-4 py-3">Tanggal Apply</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredJobs.map((job) => {
                const col = COLUMNS.find((c) => c.id === job.status) || COLUMNS[0];
                return (
                  <tr
                    key={job.id}
                    onClick={() => openEditDrawer(job)}
                    className="cursor-pointer hover:bg-surface-container-low/60"
                  >
                    <td className="px-4 py-3 font-bold text-on-surface">{job.company}</td>
                    <td className="px-4 py-3 text-on-surface-variant">{job.position}</td>
                    <td className="px-4 py-3">
                      <Badge variant="primary">{job.portal}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-on-surface-variant">{job.appliedDate}</td>
                    <td className="px-4 py-3">
                      <Badge variant={col.badge}>{col.label}</Badge>
                    </td>
                    <td className="px-4 py-3 text-on-surface-variant max-w-xs truncate">
                      {job.notes || '-'}
                    </td>
                  </tr>
                );
              })}
              {filteredJobs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-on-surface-variant">
                    Belum ada data lamaran yang cocok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}

      <SlideOverDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingJob ? 'Detail & Update Lamaran' : 'Tambah Lamaran Baru'}
        subtitle="Catat sumber portal, posisi, dan progres tahapan rekrutmen"
      >
        <form onSubmit={handleSaveJob} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">
              Nama Perusahaan *
            </label>
            <input
              type="text"
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Contoh: PT Teknologi Nusantara"
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">
              Posisi yang Dilamar *
            </label>
            <input
              type="text"
              required
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              placeholder="Contoh: QA Automation Engineer (Katalon)"
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Sumber Web / Portal
              </label>
              <input
                type="text"
                list="portal-list"
                value={portal}
                onChange={(e) => setPortal(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
              <datalist id="portal-list">
                {PORTAL_SUGGESTIONS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Tanggal Apply
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-on-surface-variant pointer-events-none" />
                <input
                  type="date"
                  value={appliedDate}
                  onChange={(e) => setAppliedDate(e.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-low pl-8 pr-2 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">
              Tahap Saat Ini
            </label>
            <div className="grid grid-cols-3 gap-2">
              {COLUMNS.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setStatus(col.id)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition-colors ${
                    status === col.id
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:border-primary/50'
                  }`}
                >
                  {col.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">
              Link Lowongan (Opsional)
            </label>
            <input
              type="url"
              value={jobUrl}
              onChange={(e) => setJobUrl(e.target.value)}
              placeholder="https://linkedin.com/jobs/..."
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-on-surface-variant mb-1">
              Catatan Tahapan (Jadwal Tes, Interview, Tech Stack)
            </label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catat kontak HR, jadwal wawancara user, atau poin evaluasi..."
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
            {editingJob ? (
              <button
                type="button"
                onClick={handleDeleteJob}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-error hover:bg-error-container"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg px-4 py-2 text-xs font-bold text-on-surface-variant hover:bg-surface-container-low"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-primary text-on-primary hover:opacity-90 px-4 py-2 text-xs font-bold"
              >
                {editingJob ? 'Simpan Perubahan' : 'Simpan Lamaran'}
              </button>
            </div>
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
