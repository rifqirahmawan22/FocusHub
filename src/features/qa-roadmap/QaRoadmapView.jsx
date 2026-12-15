import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  Circle,
  ChevronDown,
  ChevronRight,
  Plus,
  Bug,
  Code2,
  FileText,
  Trash2,
  Copy,
  Check,
} from 'lucide-react';
import { Card, Badge, ProgressBar } from '../../components/ui/Primitives';
import { db } from '../../db/database';
import { formatRelativeDays } from '../../utils/dateUtils';

export default function QaRoadmapView({ qaTopics = [], qaLogs = [] }) {
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [expandedModules, setExpandedModules] = useState({ 1: true, 2: true, 3: true });

  const [showLogForm, setShowLogForm] = useState(false);
  const [logType, setLogType] = useState('practice');
  const [logTitle, setLogTitle] = useState('');
  const [logContent, setLogContent] = useState('');
  const [logSnippet, setLogSnippet] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const completedCount = qaTopics.filter((t) => t.completed).length;
  const readinessPercent =
    qaTopics.length > 0 ? Math.round((completedCount / qaTopics.length) * 100) : 0;

  const modules = useMemo(() => {
    const map = new Map();
    qaTopics.forEach((topic) => {
      if (!map.has(topic.moduleOrder)) {
        map.set(topic.moduleOrder, {
          moduleOrder: topic.moduleOrder,
          moduleName: topic.moduleName,
          items: [],
        });
      }
      map.get(topic.moduleOrder).items.push(topic);
    });
    return Array.from(map.values()).sort((a, b) => a.moduleOrder - b.moduleOrder);
  }, [qaTopics]);

  const activeTopic =
    qaTopics.find((t) => t.id === selectedTopicId) || qaTopics[0] || null;

  const topicLogs = useMemo(() => {
    if (!activeTopic) return [];
    return qaLogs
      .filter((l) => l.topicId === activeTopic.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [qaLogs, activeTopic]);

  const toggleTopicComplete = async (topic, e) => {
    e.stopPropagation();
    await db.qaTopics.update(topic.id, {
      completed: !topic.completed,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddLog = async (e) => {
    e.preventDefault();
    if (!activeTopic || !logTitle.trim()) return;

    await db.qaLogs.add({
      topicId: activeTopic.id,
      type: logType,
      title: logTitle.trim(),
      content: logContent.trim(),
      codeSnippet: logSnippet.trim(),
      createdAt: new Date().toISOString(),
    });

    setLogTitle('');
    setLogContent('');
    setLogSnippet('');
    setShowLogForm(false);
  };

  const handleCopySnippet = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="success">QA &amp; Katalon Readiness</Badge>
              <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                {completedCount} dari {qaTopics.length} materi selesai
              </span>
            </div>
            <h2 className="font-headline text-xl font-semibold text-on-surface">
              Kurikulum Software QA &amp; Katalon Studio
            </h2>
          </div>

          <div className="sm:w-72 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-on-surface-variant">Kesiapan Kerja</span>
              <span className="font-bold text-primary tabular-nums">{readinessPercent}%</span>
            </div>
            <ProgressBar value={readinessPercent} colorClass="bg-primary" />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 space-y-3">
          {modules.map((mod) => {
            const isExpanded = expandedModules[mod.moduleOrder] ?? true;
            const modDone = mod.items.filter((i) => i.completed).length;

            return (
              <Card key={mod.moduleOrder} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedModules((prev) => ({
                      ...prev,
                      [mod.moduleOrder]: !isExpanded,
                    }))
                  }
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-surface-container-low transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 text-on-surface-variant shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-on-surface-variant shrink-0" />
                    )}
                    <span className="font-mono text-xs font-bold text-primary">
                      0{mod.moduleOrder}
                    </span>
                    <span className="text-sm font-bold text-on-surface truncate">
                      {mod.moduleName}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-on-surface-variant shrink-0 tabular-nums">
                    {modDone}/{mod.items.length}
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-outline-variant divide-y divide-outline-variant">
                    {mod.items.map((topic) => {
                      const isSelected = activeTopic?.id === topic.id;
                      const logCount = qaLogs.filter((l) => l.topicId === topic.id).length;

                      return (
                        <div
                          key={topic.id}
                          onClick={() => setSelectedTopicId(topic.id)}
                          className={`flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-primary-container/40 border-l-4 border-l-primary'
                              : 'hover:bg-surface-container-low/60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => toggleTopicComplete(topic, e)}
                            className="mt-0.5 shrink-0 text-on-surface-variant hover:text-primary"
                            title={topic.completed ? 'Tandai belum selesai' : 'Tandai selesai'}
                          >
                            {topic.completed ? (
                              <CheckCircle2 className="h-5 w-5 text-primary" />
                            ) : (
                              <Circle className="h-5 w-5" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-sm font-bold ${
                                  topic.completed
                                    ? 'text-on-surface-variant line-through'
                                    : 'text-on-surface'
                                }`}
                              >
                                {topic.title}
                              </span>
                              {logCount > 0 && (
                                <Badge variant="slate" className="shrink-0">
                                  {logCount} log
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-on-surface-variant leading-relaxed">
                              {topic.description}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            );
          })}
        </div>

        <div className="lg:col-span-6 lg:sticky lg:top-24">
          <Card className="p-5 space-y-4">
            {activeTopic ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-4">
                  <div>
                    <Badge variant="primary">{activeTopic.moduleName}</Badge>
                    <h3 className="mt-2 font-headline text-xl font-semibold text-on-surface">
                      {activeTopic.title}
                    </h3>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      {activeTopic.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowLogForm((v) => !v)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-primary text-on-primary hover:opacity-90 px-3 py-2 text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Catatan
                  </button>
                </div>

                {showLogForm && (
                  <form
                    onSubmit={handleAddLog}
                    className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4"
                  >
                    <div className="flex items-center gap-2">
                      {[
                        { id: 'practice', label: 'Catatan Praktik / Test Case', icon: FileText },
                        { id: 'error_solution', label: 'Log Error & Solusi', icon: Bug },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLogType(opt.id)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                            logType === opt.id
                              ? 'border-primary bg-primary-container text-on-primary-container'
                              : 'border-outline-variant bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          <opt.icon className="h-3.5 w-3.5" />
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      required
                      value={logTitle}
                      onChange={(e) => setLogTitle(e.target.value)}
                      placeholder={
                        logType === 'error_solution'
                          ? 'Misal: ElementClickInterceptedException pada tombol Submit'
                          : 'Misal: Skenario Login Positif & Negatif WebUI'
                      }
                      className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    />

                    <textarea
                      rows={3}
                      value={logContent}
                      onChange={(e) => setLogContent(e.target.value)}
                      placeholder="Tuliskan hasil test case, langkah reproduksi, atau akar masalah & solusinya..."
                      className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    />

                    <textarea
                      rows={3}
                      value={logSnippet}
                      onChange={(e) => setLogSnippet(e.target.value)}
                      placeholder="Snippet Groovy / XPath / Katalon Keyword (opsional)"
                      className="w-full rounded-lg border border-outline-variant bg-surface-container px-3 py-2 font-mono text-xs text-primary focus:border-primary focus:outline-none"
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowLogForm(false)}
                        className="rounded-lg px-3 py-1.5 text-xs font-bold text-on-surface-variant hover:bg-surface-container"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="rounded-lg bg-primary text-on-primary hover:opacity-90 px-3.5 py-1.5 text-xs font-bold"
                      >
                        Simpan Log
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {topicLogs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-outline-variant py-10 text-center text-xs text-on-surface-variant">
                      Belum ada catatan praktik atau error log untuk topik ini.
                      <br />
                      Klik <strong>+ Tambah Catatan</strong> setelah latihan di Katalon Studio.
                    </div>
                  ) : (
                    topicLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl border border-outline-variant bg-surface-container-low/60 p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant={log.type === 'error_solution' ? 'error' : 'success'}>
                              {log.type === 'error_solution' ? 'Error & Solusi' : 'Praktik'}
                            </Badge>
                            <span className="text-[11px] text-on-surface-variant">
                              {formatRelativeDays(log.createdAt)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => db.qaLogs.delete(log.id)}
                            className="text-on-surface-variant hover:text-error p-1"
                            title="Hapus Log"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <h4 className="text-sm font-bold text-on-surface">{log.title}</h4>
                        {log.content && (
                          <p className="text-xs text-on-surface-variant whitespace-pre-line leading-relaxed">
                            {log.content}
                          </p>
                        )}

                        {log.codeSnippet && (
                          <div className="rounded-lg border border-outline-variant bg-surface-container p-3">
                            <div className="mb-1.5 flex items-center justify-between text-[10px] text-on-surface-variant">
                              <span className="inline-flex items-center gap-1 font-mono">
                                <Code2 className="h-3 w-3 text-primary" />
                                Groovy / Locator Snippet
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopySnippet(log.id, log.codeSnippet)}
                                className="inline-flex items-center gap-1 hover:text-on-surface"
                              >
                                {copiedId === log.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-success" />
                                    Tersalin
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Salin
                                  </>
                                )}
                              </button>
                            </div>
                            <pre className="overflow-x-auto font-mono text-xs text-primary">
                              {log.codeSnippet}
                            </pre>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-on-surface-variant">Pilih salah satu topik di sebelah kiri.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
