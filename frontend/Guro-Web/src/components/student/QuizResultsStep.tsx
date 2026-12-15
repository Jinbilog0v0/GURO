import React, { useState, useEffect } from 'react';
import { Trophy, Star, RefreshCw, LayoutDashboard, CheckCircle2, XCircle, Zap, ArrowLeft, Lightbulb, Lock, Target } from 'lucide-react';

interface AnsweredQuestion {
    questionText: string;
    selectedOption: string;
    correctOption: string;
    explanationEn: string;
    isCorrect: boolean;
    competencyId?: string;
}

interface LearningCompetency {
    id: string;
    melcCode?: string;
    description: string;
    bloomLevel?: string;
}

interface QuizResultsStepProps {
    correctAnswersCount: number;
    totalQuestionsCount: number;
    topicName?: string;
    subject?: string;
    earnedXP?: number;
    answeredQuestions?: AnsweredQuestion[];
    competencies?: LearningCompetency[];
    studyCheckpoints?: {
        readCompleted: boolean;
        quickCheckByCompetency: Record<string, { correct: number; total: number }>;
    };
    showQuizAnswers?: boolean;
    onBackToSubjects: () => void;
    onTryAgain: () => void;
    onSelectPrerequisite?: (topic: string, grade: number) => void;
    onStudyReview?: () => void;
}

const LESSON_SEQUENCE: Record<string, { grade: number; topic: string }[]> = {
  Mathematics: [
    { grade: 4, topic: 'Fractions' },
    { grade: 5, topic: 'Decimals' },
    { grade: 6, topic: 'Algebraic Equations' }
  ],
  English: [
    { grade: 4, topic: 'Figurative Language' },
    { grade: 5, topic: 'Short Story Comprehension' },
    { grade: 5, topic: 'Adjectives' },
    { grade: 6, topic: 'Idiomatic Expressions' }
  ]
};

export function evaluateWebRemediation(scorePct: number, subjectName?: string, currentTopicName?: string) {
  if (scorePct >= 75) {
    return {
      instruction: 'advance',
      title: 'Mastery Achieved!',
      message: `Outstanding job! You scored ${scorePct}%. You have demonstrated solid mastery (>= 75% DepEd passing standard) and are ready to advance.`,
    };
  } else if (scorePct >= 50) {
    return {
      instruction: 'scaffold_review',
      title: 'Guided Micro-Review',
      message: `You scored ${scorePct}%. You are close to mastery! Review key concepts for "${currentTopicName || 'this topic'}" before retrying.`,
    };
  } else {
    const seq = subjectName ? LESSON_SEQUENCE[subjectName] : undefined;
    const currentIndex = seq && currentTopicName ? seq.findIndex((item) => item.topic === currentTopicName) : -1;
    const prereq = seq && currentIndex > 0 ? seq[currentIndex - 1] : undefined;

    return {
      instruction: 'prerequisite_return',
      targetLesson: prereq,
      title: 'Foundational Re-Routing',
      message: prereq
        ? `You scored ${scorePct}%. We detected foundational gaps. Reviewing "${prereq.topic}" (Grade ${prereq.grade}) will rebuild essential prerequisite skills before retrying ${currentTopicName || 'this topic'}.`
        : `You scored ${scorePct}%. Step back to review foundational building blocks for "${currentTopicName || 'this topic'}".`,
    };
  }
}

const STAR_THRESHOLDS = [
    { min: 75, stars: 3, label: 'Excellent!', labelFil: 'Napakahusay!', color: 'text-amber-500' },
    { min: 60, stars: 2, label: 'Good Job!', labelFil: 'Magaling!', color: 'text-blue-500' },
    { min: 0, stars: 1, label: 'Keep Trying!', labelFil: 'Huwag Sumuko!', color: 'text-zinc-500' },
];

function ScoreRing({ percentage, size = 140 }: { percentage: number; size?: number }) {
    const [animatedPct, setAnimatedPct] = useState(0);
    const radius = (size - 16) / 2;
    const circumference = 2 * Math.PI * radius;
    const strokeDash = circumference - (animatedPct / 100) * circumference;

    useEffect(() => {
        const timeout = setTimeout(() => setAnimatedPct(percentage), 120);
        return () => clearTimeout(timeout);
    }, [percentage]);

    const ringColor =
        percentage >= 75 ? '#10B981' : percentage >= 50 ? '#3B82F6' : '#F59E0B';

    return (
        <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="-rotate-90">
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="#E4E4E7"
                    strokeWidth={10}
                />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={ringColor}
                    strokeWidth={10}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDash}
                    style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(0.34,1.56,0.64,1)' }}
                />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-black text-zinc-800 leading-none">{percentage}%</span>
                <span className="text-xs font-bold text-zinc-400 mt-0.5">Score</span>
            </div>
        </div>
    );
}

function StarRow({ stars }: { stars: number }) {
    return (
        <div className="flex items-center gap-1.5 justify-center">
            {[1, 2, 3].map((n) => (
                <Star
                    key={n}
                    className={`size-7 transition-all duration-500 ${
                        n <= stars
                            ? 'text-amber-400 fill-amber-400 scale-110'
                            : 'text-zinc-200 fill-zinc-200'
                    }`}
                    style={{ transitionDelay: `${(n - 1) * 150}ms` }}
                />
            ))}
        </div>
    );
}

export const QuizResultsStep: React.FC<QuizResultsStepProps> = ({
    correctAnswersCount,
    totalQuestionsCount,
    topicName,
    subject,
    earnedXP,
    answeredQuestions = [],
    competencies = [],
    studyCheckpoints,
    showQuizAnswers = true,
    onBackToSubjects,
    onTryAgain,
    onSelectPrerequisite,
    onStudyReview,
}) => {
    const [starsVisible, setStarsVisible] = useState(false);

    const percentage = Math.round((correctAnswersCount / totalQuestionsCount) * 100);
    const tier = STAR_THRESHOLDS.find((t) => percentage >= t.min) ?? STAR_THRESHOLDS[2];
    const isPassed = percentage >= 75;

    useEffect(() => {
        const t = setTimeout(() => setStarsVisible(true), 300);
        return () => clearTimeout(t);
    }, []);

    return (
        <div className="min-h-screen bg-[var(--bg-main)] flex flex-col items-center justify-center p-4 sm:p-6 lg:p-12 animate-in fade-in duration-300">
            <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* LEFT COLUMN: Overview Card & Actions (5 columns on desktop) */}
                <div className="lg:col-span-5 flex flex-col gap-4">
                    <div className="bg-[var(--bg-card)] rounded-[32px] border border-[var(--border-color)] p-6 sm:p-8 flex flex-col items-center text-center shadow-xl gap-6 relative overflow-hidden">
                        {/* Background subtle tint */}
                        <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-amber-500/10 to-transparent pointer-events-none" />

                        {/* XP earned pill */}
                        {earnedXP !== undefined && earnedXP > 0 && (
                            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-black border border-amber-500/20 shadow-xs">
                                <Zap className="size-3.5 fill-amber-400" />
                                <span>+{earnedXP} XP Earned</span>
                            </div>
                        )}

                        {/* Animated Score Ring */}
                        <ScoreRing percentage={percentage} />

                        {/* Stars */}
                        <div
                            className={`flex flex-col items-center gap-2 transition-all duration-500 ${starsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}
                        >
                            <StarRow stars={tier.stars} />
                            <div className="text-center">
                                <h1 className={`text-2xl font-black tracking-tight ${tier.color}`}>{tier.label}</h1>
                                <p className="text-sm font-medium text-[var(--text-muted)]">{tier.labelFil}</p>
                            </div>
                        </div>

                        {/* Score fraction */}
                        <div className="flex flex-col items-center gap-1 w-full bg-[var(--bg-main)] border border-[var(--border-color)] rounded-2xl py-4">
                            <span className="text-4xl font-black text-[var(--text-main)]">
                                {correctAnswersCount}
                                <span className="text-2xl text-[var(--text-muted)] font-bold">/{totalQuestionsCount}</span>
                            </span>
                            <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-widest">Correct Answers</span>
                            {topicName && (
                                <span className="text-xs font-semibold text-[var(--text-muted)] mt-0.5">{topicName}</span>
                            )}
                        </div>

                        {/* Actionable Remediation & Prerequisite Return Card */}
                        {(() => {
                            const remediation = evaluateWebRemediation(percentage, subject, topicName);
                            const isPrereq = remediation.instruction === 'prerequisite_return';
                            const isScaffold = remediation.instruction === 'scaffold_review';

                            const cardBg = isPassed
                                ? 'bg-emerald-500/10 border-emerald-500/30'
                                : isPrereq
                                ? 'bg-red-500/10 border-red-500/30'
                                : 'bg-amber-500/10 border-amber-500/30';

                            const titleColor = isPassed
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : isPrereq
                                ? 'text-red-700 dark:text-red-300'
                                : 'text-amber-700 dark:text-amber-300';

                            return (
                                <div className={`w-full p-4 rounded-2xl border ${cardBg} flex flex-col gap-2 text-left`}>
                                    <span className={`text-xs font-extrabold ${titleColor}`}>{remediation.title}</span>
                                    <p className="text-xs text-[var(--text-main)] leading-relaxed font-medium">
                                        {remediation.message}
                                    </p>
                                    {isPrereq && remediation.targetLesson && onSelectPrerequisite && (
                                        <button
                                            onClick={() => onSelectPrerequisite(remediation.targetLesson!.topic, remediation.targetLesson!.grade)}
                                            className="mt-1 w-full py-2.5 px-3 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                        >
                                            <ArrowLeft className="size-3.5 shrink-0" />
                                            Return to Prerequisite: {remediation.targetLesson.topic} (Grade {remediation.targetLesson.grade})
                                        </button>
                                    )}
                                    {isScaffold && onStudyReview && (
                                        <button
                                            onClick={onStudyReview}
                                            className="mt-1 w-full py-2.5 px-3 text-xs font-bold text-zinc-800 bg-amber-200 hover:bg-amber-300 rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                        >
                                            <Lightbulb className="size-3.5 shrink-0" />
                                            Start Guided Study Review: {topicName}
                                        </button>
                                    )}
                                </div>
                            );
                        })()}

                        {/* Action buttons */}
                        <div className="w-full flex flex-col gap-3">
                            {isPassed ? (
                                <>
                                    <button
                                        onClick={onBackToSubjects}
                                        className="w-full py-3.5 text-sm font-bold text-white bg-gradient-to-r from-[#11428E] to-[#A01322] hover:opacity-90 rounded-2xl shadow-md transition-all active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
                                    >
                                        <LayoutDashboard className="size-4" />
                                        Back to Dashboard
                                    </button>
                                    <button
                                        onClick={onTryAgain}
                                        className="w-full py-3.5 text-sm font-bold text-[var(--text-main)] bg-[var(--bg-main)] border border-[var(--border-color)] hover:bg-[var(--bg-card)] rounded-2xl transition-all active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
                                    >
                                        <RefreshCw className="size-4" />
                                        Try Again
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button
                                        onClick={onTryAgain}
                                        className="w-full py-3.5 text-sm font-bold text-white bg-gradient-to-r from-[#11428E] to-[#A01322] hover:opacity-90 rounded-2xl shadow-md transition-all active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
                                    >
                                        <RefreshCw className="size-4" />
                                        Try Again
                                    </button>
                                    <button
                                        onClick={onBackToSubjects}
                                        className="w-full py-3.5 text-sm font-bold text-[var(--text-main)] bg-[var(--bg-main)] border border-[var(--border-color)] hover:bg-[var(--bg-card)] rounded-2xl transition-all active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
                                    >
                                        <LayoutDashboard className="size-4" />
                                        Back to Dashboard
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* RIGHT COLUMN: Detailed Answer Breakdown (7 columns on desktop) */}
                <div className="lg:col-span-7 flex flex-col gap-4">
                    {/* Competency-Level Mastery Breakdown (when aligned competencies exist) */}
                    {competencies.length > 0 && answeredQuestions.some(q => q.competencyId) && (() => {
                        const stats = competencies
                            .map((comp) => {
                                const matching = answeredQuestions.filter(q => q.competencyId === comp.id);
                                if (matching.length === 0) return null;
                                const correct = matching.filter(q => q.isCorrect).length;
                                const pct = Math.round((correct / matching.length) * 100);
                                return { comp, correct, total: matching.length, pct };
                            })
                            .filter(Boolean) as { comp: LearningCompetency; correct: number; total: number; pct: number }[];
                        if (stats.length === 0) return null;
                        return (
                            <div className="bg-[var(--bg-card)] rounded-[24px] border border-[var(--border-color)] shadow-lg p-5 flex flex-col gap-3">
                                <div className="flex items-center gap-2">
                                    <Target className="size-4 text-[#11428E]" />
                                    <h3 className="text-sm font-extrabold text-[var(--text-main)]">
                                        Goal &amp; Competency Mastery
                                    </h3>
                                </div>
                                <div className="flex flex-col gap-2.5">
                                    {stats.map(({ comp, correct, total, pct }) => (
                                        <div key={comp.id} className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] flex flex-col gap-1.5">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-start gap-2">
                                                    <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-[#11428E]/15 text-[#11428E]">
                                                        {comp.id}
                                                    </span>
                                                    <span className="text-xs font-semibold text-[var(--text-main)] leading-snug">
                                                        {comp.description}
                                                    </span>
                                                </div>
                                                <span className={`shrink-0 text-xs font-extrabold tabular-nums ${pct >= 75 ? 'text-emerald-600' : pct >= 50 ? 'text-amber-600' : 'text-rose-600'}`}>
                                                    {correct}/{total} ({pct}%) · {pct >= 75 ? 'Met ✓' : 'Needs Review'}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 flex-wrap text-[10px] font-bold text-[var(--text-muted)]">
                                                {comp.melcCode && <span>MELC: {comp.melcCode}</span>}
                                                {studyCheckpoints?.readCompleted && (
                                                    <span className="text-emerald-600 dark:text-emerald-400">Reading: Covered ✓</span>
                                                )}
                                                {studyCheckpoints?.quickCheckByCompetency?.[comp.id] && (
                                                    <span>
                                                        Quick Check: {studyCheckpoints.quickCheckByCompetency[comp.id].correct}/{studyCheckpoints.quickCheckByCompetency[comp.id].total}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })()}
                    {answeredQuestions.length > 0 && (
                        <div className="bg-[var(--bg-card)] rounded-[32px] border border-[var(--border-color)] shadow-xl overflow-hidden">
                            {!showQuizAnswers ? (
                                <div className="flex flex-col items-center justify-center p-8 sm:p-12 text-center gap-3 bg-[var(--bg-main)]/50">
                                    <div className="p-3 bg-amber-500/10 text-amber-600 rounded-full border border-amber-500/20">
                                        <Lock className="size-6" />
                                    </div>
                                    <h3 className="text-base font-bold text-[var(--text-main)]">Quiz Answers Hidden by Teacher</h3>
                                    <p className="text-xs text-[var(--text-muted)] max-w-sm">
                                        Your teacher has configured this assessment to conceal question answers and explanations to maintain testing integrity.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {/* Header bar */}
                                    <div className="w-full flex items-center justify-between px-6 py-5 bg-[var(--bg-main)] border-b border-[var(--border-color)]">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-2xl">
                                                <Trophy className="size-5" />
                                            </div>
                                            <div className="flex flex-col">
                                                <h2 className="text-base font-extrabold text-[var(--text-main)]">Answer Breakdown &amp; Analysis</h2>
                                                <p className="text-xs text-[var(--text-muted)] font-medium">Review your answers and learn key concepts</p>
                                            </div>
                                        </div>
                                        <span className="px-3 py-1 text-xs font-black bg-[var(--bg-card)] text-[var(--text-main)] rounded-full border border-[var(--border-color)]">
                                            {answeredQuestions.length} Questions
                                        </span>
                                    </div>

                                    <ReviewBreakdownList answeredQuestions={answeredQuestions} />
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

function ReviewBreakdownList({ answeredQuestions }: { answeredQuestions: AnsweredQuestion[] }) {
    const [filter, setFilter] = useState<'all' | 'correct' | 'incorrect'>('all');

    const incorrectCount = answeredQuestions.filter((q) => !q.isCorrect).length;
    const correctCount = answeredQuestions.filter((q) => q.isCorrect).length;

    const filtered = answeredQuestions.filter((q) => {
        if (filter === 'correct') return q.isCorrect;
        if (filter === 'incorrect') return !q.isCorrect;
        return true;
    });

    return (
        <div className="flex flex-col gap-4 p-5 bg-[var(--bg-card)]/50 border-t border-[var(--border-color)]">
            {/* Filter Tabs */}
            <div className="flex items-center gap-2">
                <button
                    onClick={() => setFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        filter === 'all'
                            ? 'bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 shadow-sm'
                            : 'bg-[var(--bg-card)] text-[var(--text-main)] border border-[var(--border-color)] hover:bg-[var(--bg-main)]'
                    }`}
                >
                    All ({answeredQuestions.length})
                </button>
                {incorrectCount > 0 && (
                    <button
                        onClick={() => setFilter('incorrect')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            filter === 'incorrect'
                                ? 'bg-red-600 text-white shadow-sm'
                                : 'bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30 hover:bg-red-500/20'
                        }`}
                    >
                        Needs Review ({incorrectCount})
                    </button>
                )}
                <button
                    onClick={() => setFilter('correct')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        filter === 'correct'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20'
                    }`}
                >
                    Correct ({correctCount})
                </button>
            </div>

            {/* Questions List */}
            <div className="flex flex-col gap-3.5">
                {filtered.map((item, idx) => (
                    <div
                        key={idx}
                        className={`p-4 rounded-2xl border shadow-sm flex flex-col gap-3 text-left transition-all ${
                            item.isCorrect ? 'bg-[var(--bg-card)] border-[var(--border-color)]' : 'bg-red-500/5 border-red-500/30'
                        }`}
                    >
                        {/* Card Header */}
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5">
                                <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-lg bg-[var(--bg-main)] text-[var(--text-main)] border border-[var(--border-color)] shrink-0 mt-0.5">
                                    Q{idx + 1}
                                </span>
                                <p className="text-xs font-bold text-[var(--text-main)] leading-snug">{item.questionText}</p>
                            </div>
                            {item.isCorrect ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
                                    <CheckCircle2 className="size-3" /> Correct
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/30 shrink-0">
                                    <XCircle className="size-3" /> Needs Review
                                </span>
                            )}
                        </div>

                        {/* Answer Choices Comparison */}
                        <div className="flex flex-col gap-2 pt-1">
                            {!item.isCorrect && (
                                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-medium text-red-700 dark:text-red-300">
                                    <span className="font-extrabold text-red-600 dark:text-red-400 shrink-0">Your Choice:</span>
                                    <span className="line-through font-semibold text-red-800 dark:text-red-200">{item.selectedOption}</span>
                                </div>
                            )}
                            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                <span className="font-extrabold text-emerald-700 dark:text-emerald-400 shrink-0">Correct Answer:</span>
                                <span className="font-bold text-emerald-800 dark:text-emerald-200">{item.correctOption}</span>
                            </div>
                        </div>

                        {/* Explanation Box */}
                        {item.explanationEn && (
                            <div className="p-3 rounded-xl bg-amber-500/10 border-l-4 border-amber-400 text-xs flex flex-col gap-1">
                                <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-extrabold text-[11px]">
                                    <Zap className="size-3.5 fill-amber-400 text-amber-500" />
                                    <span>Explanation & Key Concept</span>
                                </div>
                                <p className="leading-relaxed font-medium text-[var(--text-main)] pl-0.5">{item.explanationEn}</p>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}
