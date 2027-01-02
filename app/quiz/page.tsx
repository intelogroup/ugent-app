'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
  FlagIcon,
  PauseIcon,
  PlayIcon,
} from '@heroicons/react/24/outline';
import { useWatch, buildQuizSnapshot } from '@/lib/watch-context';
import {
  createQuizProgress,
  recordAnswer,
  countCorrect,
  countIncorrect,
  countAnswered,
} from '@/lib/quiz-lifecycle';
import { Button, Figure, MarginMark, QuizSkeleton } from '@/components/ui';
import { AnswerRow } from '@/components/quiz/AnswerRow';
import { splitStemAsk } from '@/lib/quiz-presentation';

interface AnswerOption {
  text: string;
  isCorrect: boolean;
}

interface Question {
  id: string;
  text: string;
  options: AnswerOption[];
  explanation: string;
  subject: string;
  system: string;
  difficulty: string;
  images?: { url: string; caption?: string }[];
}

interface QuizAttempt {
  timestamp: number;
  subject: string | null;
  system: string | null;
  total: number;
  correct: number;
  timeSpentSeconds: number;
}

function postQuizActivity(body: { activity?: unknown; attempt?: QuizAttempt }): Promise<boolean> {
  return fetch('/api/quiz-activity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
    .then((res) => res.ok)
    .catch(() => false);
}

// Renders inside DashboardLayout so useWatch() resolves against the
// WatchProvider DashboardLayout mounts, not a disconnected instance above it.
function QuizActivitySync({
  questions,
  currentQuestion,
  currentIndex,
  isSubmitted,
  selectedIndex,
  correctCount,
  answeredCount,
}: {
  questions: Question[];
  currentQuestion: Question | undefined;
  currentIndex: number;
  isSubmitted: boolean;
  selectedIndex: number | null;
  correctCount: number;
  answeredCount: number;
}) {
  const { watchEnabled, setActivity } = useWatch();

  useEffect(() => {
    if (!currentQuestion) return;
    const snapshot = buildQuizSnapshot(
      currentQuestion,
      currentIndex + 1,
      questions.length,
      isSubmitted,
      selectedIndex !== null,
      isSubmitted ? (currentQuestion.options[selectedIndex!]?.isCorrect ?? null) : null,
      correctCount,
      answeredCount,
      selectedIndex
    );
    // Persisted to Supabase (quiz_live_activity) unconditionally so an
    // in-progress quiz is observable server-side; local Clea awareness
    // stays gated on watch mode.
    postQuizActivity({ activity: snapshot });
    if (!watchEnabled) return;
    setActivity(snapshot);
    return () => setActivity(null);
  }, [watchEnabled, questions, currentQuestion, currentIndex, isSubmitted, selectedIndex, correctCount, answeredCount, setActivity]);

  return null;
}

export function QuizContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const subject = searchParams.get('subject');
  const system = searchParams.get('system');
  const limit = searchParams.get('limit') || '20';
  // Ruling 7: timed, exam-shaped is the default mode; tutor is one tap
  // away on Create Test. Mode changes the clock's presentation only —
  // grading, timing state, and attempt persistence are identical.
  const mode = searchParams.get('mode') === 'tutor' ? 'tutor' : 'timed';

  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [progress, setProgress] = useState(createQuizProgress());
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [elapsedTime, setElapsedTime] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [attemptError, setAttemptError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (subject) params.set('subject', subject);
    if (system) params.set('system', system);
    params.set('limit', limit);
    fetch(`/api/quiz-data?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => setQuestions(data.questions));
  }, [subject, system, limit]);

  useEffect(() => {
    if (isPaused || !questions) return;
    timerRef.current = setInterval(() => setElapsedTime((t) => t + 1), 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPaused, questions]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const currentQuestion = questions?.[currentIndex];
  const isLastQuestion = questions ? currentIndex === questions.length - 1 : false;

  const correctCount = countCorrect(progress);
  const answeredCount = countAnswered(progress);

  // Timed mode counts down the exam budget (90 seconds per question — the
  // same pace Create Test quotes); tutor mode counts up. Display only:
  // elapsedTime, the recorded attempt time, is untouched by mode.
  const budgetSeconds = questions ? questions.length * 90 : 0;
  const remainingSeconds = budgetSeconds - elapsedTime;
  const timerText =
    mode === 'timed'
      ? remainingSeconds >= 0
        ? formatTime(remainingSeconds)
        : `+${formatTime(-remainingSeconds)}`
      : formatTime(elapsedTime);
  const timerLabel = mode === 'timed' ? (remainingSeconds >= 0 ? 'left' : 'over') : 'elapsed';

  const handleSubmit = () => {
    if (selectedIndex === null || !currentQuestion) return;
    const isCorrect = currentQuestion.options[selectedIndex]?.isCorrect ?? false;
    setProgress((p) => recordAnswer(p, currentQuestion.id, isCorrect, selectedIndex));
    setIsSubmitted(true);
  };

  const [isSaving, setIsSaving] = useState(false);

  const finishQuiz = () => {
    if (!questions || isSaving) return;
    setIsSaving(true);
    const attempt = {
      timestamp: Date.now(),
      subject,
      system,
      total: countAnswered(progress),
      correct: countCorrect(progress),
      timeSpentSeconds: elapsedTime,
    };
    postQuizActivity({ attempt })
      .then((ok) => {
        if (!ok) {
          setAttemptError('Could not save this attempt. Your score may not be recorded.');
          setIsSaving(false);
          return;
        }
        router.push('/dashboard');
      })
      .catch(() => {
        setAttemptError('Could not save this attempt. Your score may not be recorded.');
        setIsSaving(false);
      });
  };

  const handleNext = () => {
    if (!questions) return;
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1);
      setSelectedIndex(null);
      setIsSubmitted(false);
    } else {
      finishQuiz();
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex((i) => i - 1);
      setSelectedIndex(null);
      setIsSubmitted(false);
    }
  };

  const toggleFlag = () => {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(currentIndex)) next.delete(currentIndex);
      else next.add(currentIndex);
      return next;
    });
  };

  if (!questions) {
    return (
      <DashboardLayout>
        <div className="mx-auto w-full max-w-[720px]">
          <QuizSkeleton />
        </div>
      </DashboardLayout>
    );
  }

  if (questions.length === 0) {
    return (
      <DashboardLayout>
        <div className="mx-auto flex min-h-96 w-full max-w-[720px] flex-col items-center justify-center text-center">
          <p className="text-body font-semibold text-ink">No questions match this filter</p>
          <p className="mt-1 text-ui text-text-muted">Try a broader subject or system selection.</p>
          <Button className="mt-5" onClick={() => router.push('/create-test')}>
            Create New Test
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  const isFlagged = flagged.has(currentIndex);
  const stem = currentQuestion ? splitStemAsk(currentQuestion.text) : null;
  const wasCorrect = isSubmitted && selectedIndex !== null
    ? (currentQuestion?.options[selectedIndex]?.isCorrect ?? false)
    : false;

  return (
    <DashboardLayout>
      <QuizActivitySync
        questions={questions}
        currentQuestion={currentQuestion}
        currentIndex={currentIndex}
        isSubmitted={isSubmitted}
        selectedIndex={selectedIndex}
        correctCount={correctCount}
        answeredCount={answeredCount}
      />
      <div className="mx-auto w-full max-w-[720px]">
        {/* Quiet chrome (study §10): one subdued line + a 4px progress
            bar. The mid-quiz Correct/Incorrect counters are gone — the
            verdict panel carries that information after each answer. */}
        <div className="mb-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-ui text-text-muted">
              <span className="font-semibold text-ink">
                Question {currentIndex + 1} of {questions.length}
              </span>
              {' · '}
              {subject || system || 'Mixed'}
              {' · '}
              {mode === 'timed' ? 'Timed' : 'Tutor'}
            </p>
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 text-ui tabular-nums ${
                  mode === 'timed' && remainingSeconds < 0 ? 'font-semibold text-danger' : 'text-text-muted'
                }`}
              >
                <ClockIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {timerText}
                <span className="text-caption">{timerLabel}</span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsPaused(!isPaused)}
                className="!min-h-9"
              >
                {isPaused ? (
                  <>
                    <PlayIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    Resume
                  </>
                ) : (
                  <>
                    <PauseIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    Pause
                  </>
                )}
              </Button>
            </div>
          </div>
          {/* Video-rules audit V9 (Rule 42, the product's own blue
              contract at globals.css:39): the progress head wore the
              action blue on a non-pressable element and read as a
              draggable thumb. It is gone; the ink fill's edge marks
              position. */}
          <div className="relative mt-3 h-1 overflow-hidden rounded-full bg-neutral-200">
            <div
              className="h-full rounded-full bg-ink transition-all duration-300"
              style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
            />
          </div>
        </div>

        {currentQuestion && (
          <div>
            <div className="mb-4 flex items-start justify-between gap-3">
              <p className="text-micro font-semibold uppercase text-text-muted">
                {currentQuestion.difficulty || 'Medium'}
              </p>
              <button
                type="button"
                onClick={toggleFlag}
                aria-pressed={isFlagged}
                aria-label={isFlagged ? 'Unflag question' : 'Flag question'}
                className={`pressable grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors ${
                  isFlagged ? 'bg-action-tint text-action' : 'text-text-muted hover:bg-sunken'
                }`}
              >
                <FlagIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {stem && (
              <p className="text-reading text-ink">
                {stem.ask ? (
                  <>
                    {stem.body} <span className="font-semibold">{stem.ask}</span>
                  </>
                ) : (
                  stem.body
                )}
              </p>
            )}

            {currentQuestion.images && currentQuestion.images.length > 0 && (
              <div className="mt-5 space-y-4">
                {currentQuestion.images.map((img, i) => (
                  <Figure
                    key={i}
                    src={img.url}
                    alt={img.caption || `Question image ${i + 1}`}
                    caption={img.caption}
                    figureLabel={`Figure ${i + 1}`}
                  />
                ))}
              </div>
            )}

            <div className="mt-6 space-y-2">
              {currentQuestion.options.map((option, index) => (
                <AnswerRow
                  key={index}
                  letter={String.fromCharCode(65 + index)}
                  text={option.text}
                  selected={selectedIndex === index}
                  submitted={isSubmitted}
                  isCorrect={option.isCorrect}
                  onSelect={() => setSelectedIndex(index)}
                />
              ))}
            </div>

            {!isSubmitted ? (
              <Button
                className="mt-6 w-full"
                onClick={handleSubmit}
                disabled={selectedIndex === null}
              >
                Submit Answer
              </Button>
            ) : (
              <div className="mt-8 space-y-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    {wasCorrect ? (
                      <CheckCircleIcon className="h-6 w-6 text-emerald-500" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <XCircleIcon className="h-6 w-6 text-danger" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <h3 className="font-display text-display-sm font-medium text-ink">
                      {wasCorrect ? 'Correct' : 'Incorrect'}
                    </h3>
                    <MarginMark />
                  </div>
                  {currentQuestion.explanation && (
                    <p className="mt-3 text-reading text-ink">{currentQuestion.explanation}</p>
                  )}
                </div>

                <div className="flex gap-3">
                  <Button
                    variant="secondary"
                    onClick={handlePrevious}
                    disabled={currentIndex === 0}
                  >
                    <ArrowLeftIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    Previous
                  </Button>
                  <Button className="flex-1" onClick={handleNext} loading={isSaving}>
                    {isLastQuestion ? 'Complete Quiz' : 'Next Question'}
                    <ArrowRightIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                </div>
                {attemptError && (
                  <p className="rounded-lg bg-danger-tint p-3 text-ui text-danger">{attemptError}</p>
                )}
              </div>
            )}
          </div>
        )}

        {isPaused && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="card w-full max-w-md shadow-float" style={{ borderRadius: 'var(--radius-float)' }}>
              <div className="text-center">
                <PauseIcon className="mx-auto mb-4 h-6 w-6 text-ink" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="mb-2">Quiz Paused</h2>
                <p className="mb-6 text-body text-text-muted">Progress in this session is kept until you leave.</p>
                <div className="flex gap-3">
                  <Button variant="secondary" className="flex-1" onClick={() => router.push('/dashboard')}>
                    Exit Quiz
                  </Button>
                  <Button className="flex-1" onClick={() => setIsPaused(false)}>
                    <PlayIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    Resume
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default function QuizPage() {
  return (
    <Suspense
      fallback={
        <DashboardLayout>
          <div className="mx-auto w-full max-w-[720px]">
            <QuizSkeleton />
          </div>
        </DashboardLayout>
      }
    >
      <QuizContent />
    </Suspense>
  );
}
