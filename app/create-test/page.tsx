'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { CheckIcon, ChevronDownIcon, MinusIcon, PlusIcon } from '@heroicons/react/24/outline';
import { Button, SegmentedControl } from '@/components/ui';

interface Filters {
  subjects: string[];
  systems: string[];
  subjectCounts?: Record<string, number>;
  systemCounts?: Record<string, number>;
  total: number;
}

type Mode = 'timed' | 'tutor';
type CountPreset = '10' | '20' | '40' | 'custom';

// Ruling 7: timed, exam-shaped is the default mode, and its preset is a
// full 40-question block; tutor mode defaults to a 20-question set.
const MODE_DEFAULT_COUNT: Record<Mode, number> = { timed: 40, tutor: 20 };

export default function CreateTest() {
  const router = useRouter();
  const [filters, setFilters] = useState<Filters | null>(null);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedSystems, setSelectedSystems] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>('timed');
  const [countPreset, setCountPreset] = useState<CountPreset>('40');
  const [questionCount, setQuestionCount] = useState(MODE_DEFAULT_COUNT.timed);
  const [query, setQuery] = useState('');
  // Residuals 7c: the two filter groups collapse independently so the
  // builder opens as two counted sections, not a ~35-row wall. Selection
  // state is untouched — collapsing only hides rows.
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({ 'Organ system': true });

  useEffect(() => {
    fetch('/api/quiz-data?mode=filters')
      .then((res) => res.json())
      .then(setFilters);
  }, []);

  const toggleSubject = (name: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]
    );
  };

  const toggleSystem = (name: string) => {
    setSelectedSystems((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]
    );
  };

  // Switching mode re-seeds the count with that mode's preset — the
  // pre-selected value is the recommendation (study §8).
  const selectMode = (next: Mode) => {
    setMode(next);
    setCountPreset(String(MODE_DEFAULT_COUNT[next]) as CountPreset);
    setQuestionCount(MODE_DEFAULT_COUNT[next]);
  };

  const selectCountPreset = (preset: CountPreset) => {
    setCountPreset(preset);
    if (preset !== 'custom') setQuestionCount(Number(preset));
  };

  const editCustomCount = (count: number) => {
    setCountPreset('custom');
    setQuestionCount(count);
  };

  const handleCreateTest = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (selectedSubjects.length) params.set('subject', selectedSubjects.join(','));
    if (selectedSystems.length) params.set('system', selectedSystems.join(','));
    params.set('limit', String(questionCount));
    params.set('mode', mode);
    router.push(`/quiz?${params.toString()}`);
  };

  const estimatedMinutes = Math.max(1, Math.round(questionCount * 1.5));

  if (!filters) {
    return (
      <DashboardLayout>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="text-center">
            <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-ink/25 border-t-ink" />
            <p className="text-sm text-text-muted">Loading question bank</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // Filters arrive canonicalized from lib/taxonomy.ts (via the quiz-data
  // filters route) — one label per subject/system, rendered verbatim.
  // Deslop P2 (SS6.03): the builder is three zones on canvas — recipe,
  // ruled filter lists with counts, sticky summary. No glass, no
  // checkbox wall, no floating "filters selected" pill: the selection
  // state lives in the summary and the sticky Start bar only.
  const needle = query.trim().toLowerCase();
  const visibleSubjects = needle
    ? filters.subjects.filter((s) => s.toLowerCase().includes(needle))
    : filters.subjects;
  const visibleSystems = needle
    ? filters.systems.filter((s) => s.toLowerCase().includes(needle))
    : filters.systems;

  const summaryScope = [
    selectedSubjects.length === 1 ? selectedSubjects[0] : null,
    selectedSystems.length === 1 ? selectedSystems[0] : null,
  ].filter(Boolean).join(' · ') || 'Mixed';

  const renderRow = (
    name: string,
    count: number | undefined,
    isSelected: boolean,
    onToggle: (name: string) => void
  ) => (
    <button
      key={name}
      type="button"
      onClick={() => onToggle(name)}
      aria-pressed={isSelected}
      className={`pressable flex min-h-12 w-full items-center gap-3 px-2 text-left transition-colors duration-100 ${
        isSelected ? 'bg-action-tint' : 'hover:bg-sunken'
      }`}
    >
      {/* Checkbox square, not a radio circle (Video-rules audit V1,
          Rule 32 signify): multi-select must look multi-select. The
          theme's --radius-md is 10px, which renders a 20px box fully
          round; rounded-sm (6px) is the true square the audit specs.
          Fill stays the filled accent check of deslop §6.03. */}
      <span
        className={`grid h-5 w-5 flex-shrink-0 place-items-center rounded-sm border ${
          isSelected ? 'border-action bg-action' : 'border-neutral-300 bg-background-primary'
        }`}
      >
        {isSelected && <CheckIcon className="h-4 w-4 text-white" strokeWidth={2} />}
      </span>
      <span className="text-sm font-medium text-ink">{name}</span>
      {typeof count === 'number' && (
        <span className="ml-auto text-micro tabular-nums text-text-muted">
          {count.toLocaleString()}
        </span>
      )}
    </button>
  );

  const filterGroup = (
    title: string,
    caption: string,
    names: string[],
    counts: Record<string, number> | undefined,
    selected: string[],
    onToggle: (name: string) => void,
    onClear: () => void
  ) => {
    // Searching always expands: a collapsed group must never hide a match.
    const isCollapsed = needle ? false : (collapsedGroups[title] ?? false);
    const totalCount = counts
      ? names.reduce((sum, name) => sum + (counts[name] ?? 0), 0)
      : undefined;
    return (
      <section>
        <div className="mb-1 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCollapsedGroups((prev) => ({ ...prev, [title]: !isCollapsed }))}
            aria-expanded={!isCollapsed}
            className="pressable flex min-w-0 items-center gap-2 text-left"
          >
            <span>
              <h2 className="text-base font-semibold tracking-tight text-ink">{title}</h2>
              <p className="mt-0.5 text-xs text-text-muted">
                {caption} · <span className="tabular-nums">{names.length} options</span>
                {typeof totalCount === 'number' && (
                  <> · <span className="tabular-nums">{totalCount.toLocaleString()} questions</span></>
                )}
                {selected.length > 0 && (
                  <> · <span className="font-semibold tabular-nums text-ink">{selected.length} selected</span></>
                )}
              </p>
            </span>
            <ChevronDownIcon
              className={`h-4 w-4 shrink-0 text-text-muted transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
          {selected.length > 0 && (
            <Button variant="ghost" size="sm" onClick={onClear}>Clear</Button>
          )}
        </div>
        {!isCollapsed && (
          <div className="divide-y divide-hairline border-y border-hairline">
            {names.length === 0 ? (
              <p className="px-2 py-4 text-sm text-text-muted">No matches for “{query}”.</p>
            ) : (
              names.map((name) => renderRow(name, counts?.[name], selected.includes(name), onToggle))
            )}
          </div>
        )}
      </section>
    );
  };

  return (
    <DashboardLayout>
      <form onSubmit={handleCreateTest} className="workspace-page pb-44 lg:pb-0">
        <header className="workspace-header">
          <div>
            <p className="workspace-eyebrow">Question bank</p>
            <h1 className="workspace-title">Build a test</h1>
            <p className="workspace-subtitle">Choose any subjects and systems, or leave both open for a mixed set from {filters.total.toLocaleString()} questions.</p>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)_300px]">
          {/* Zone 1 — the recipe: mode, count, time define the test. */}
          <div className="lg:sticky lg:top-0 lg:self-start">
            <p className="text-micro font-semibold uppercase text-text-muted">Test recipe</p>
            <div className="mt-4">
              <span className="mb-2 block text-xs font-semibold text-text-muted">Mode</span>
              <SegmentedControl<Mode>
                ariaLabel="Test mode"
                value={mode}
                onChange={selectMode}
                options={[
                  { value: 'timed', label: 'Timed', description: 'Exam pace · countdown' },
                  { value: 'tutor', label: 'Tutor', description: 'Practice pace · elapsed' },
                ]}
              />
            </div>
            <div className="mt-5">
              <span className="mb-2 block text-xs font-semibold text-text-muted">Questions</span>
              <SegmentedControl<CountPreset>
                ariaLabel="Question count"
                size="sm"
                value={countPreset}
                onChange={selectCountPreset}
                options={[
                  { value: '10', label: '10' },
                  { value: '20', label: '20' },
                  { value: '40', label: '40' },
                  { value: 'custom', label: 'Custom' },
                ]}
              />
              {countPreset === 'custom' && (
                <div className="mt-3 flex h-11 items-center rounded-lg bg-background-primary p-1 shadow-card">
                  <button type="button" aria-label="Remove one question" onClick={() => editCustomCount(Math.max(1, questionCount - 1))} className="pressable grid h-9 w-9 place-items-center rounded-lg text-text-muted hover:bg-sunken">
                    <MinusIcon className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <input
                    aria-label="Number of questions"
                    type="number"
                    value={questionCount}
                    onChange={(e) => editCustomCount(Number(e.target.value))}
                    min={1}
                    max={100}
                    className="min-w-0 flex-1 bg-transparent text-center text-sm font-bold text-ink outline-none"
                  />
                  <button type="button" aria-label="Add one question" onClick={() => editCustomCount(Math.min(100, questionCount + 1))} className="pressable grid h-9 w-9 place-items-center rounded-lg text-text-muted hover:bg-sunken">
                    <PlusIcon className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              )}
            </div>
            <p className="mt-5 text-sm text-text-muted">
              {mode === 'timed' ? 'Time budget' : 'Estimated time'}:{' '}
              <span className="font-semibold tabular-nums text-ink">{estimatedMinutes} min</span>
            </p>
          </div>

          {/* Zone 2 — filters as ruled lists with counts. */}
          <div className="space-y-8">
            <div>
              <label htmlFor="filter-search" className="mb-2 block text-xs font-semibold text-text-muted">
                Search subjects and systems
              </label>
              <input
                id="filter-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Cardiology"
                className="h-11 w-full rounded-lg border border-hairline bg-background-primary px-3 text-sm text-ink outline-none placeholder:text-text-subtle focus:border-action"
              />
            </div>
            {filterGroup('Subject', 'Discipline or foundational science', visibleSubjects, filters.subjectCounts, selectedSubjects, toggleSubject, () => setSelectedSubjects([]))}
            {filterGroup('Organ system', 'Clinical system focus', visibleSystems, filters.systemCounts, selectedSystems, toggleSystem, () => setSelectedSystems([]))}
          </div>

          {/* Zone 3 — live summary + Start, sticky on desktop. */}
          <aside className="hidden lg:block">
            <div className="sticky top-0 rounded-2xl bg-background-primary p-5 shadow-card">
              <p className="text-micro font-semibold uppercase text-text-muted">Summary</p>
              <dl className="my-5 space-y-3 border-y border-hairline py-4 text-xs">
                <div className="flex items-start justify-between gap-3"><dt className="text-text-muted">Subject</dt><dd className="max-w-[170px] text-right font-semibold text-ink">{selectedSubjects.length === 0 ? 'Mixed' : selectedSubjects.length === 1 ? selectedSubjects[0] : `${selectedSubjects.length} selected`}</dd></div>
                <div className="flex items-start justify-between gap-3"><dt className="text-text-muted">System</dt><dd className="max-w-[170px] text-right font-semibold text-ink">{selectedSystems.length === 0 ? 'Mixed' : selectedSystems.length === 1 ? selectedSystems[0] : `${selectedSystems.length} selected`}</dd></div>
                <div className="flex items-center justify-between"><dt className="text-text-muted">Mode</dt><dd className="font-semibold text-ink">{mode === 'timed' ? 'Timed' : 'Tutor'}</dd></div>
                <div className="flex items-center justify-between"><dt className="text-text-muted">{mode === 'timed' ? 'Time budget' : 'Estimated time'}</dt><dd className="font-semibold tabular-nums text-ink">{estimatedMinutes} min</dd></div>
              </dl>
              <Button type="submit" className="w-full">
                Start · {questionCount} questions, ~{estimatedMinutes} min
              </Button>
            </div>
          </aside>
        </div>

        {/* Phone: the summary collapses to one line above a sticky Start
            bar. The bar docks ABOVE Clea's bottom dock (h-14 + safe area,
            CleaChat) so neither fixed bar ever covers the other. */}
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-3 border-t border-hairline bg-background-primary px-4 py-3 lg:hidden">
          <p className="min-w-0 flex-1 truncate text-sm text-text-muted">
            {summaryScope} · <span className="font-semibold tabular-nums text-ink">{questionCount} Q · {estimatedMinutes} min</span>
          </p>
          <Button type="submit">Start</Button>
        </div>
      </form>
    </DashboardLayout>
  );
}
