import React, { useMemo } from 'react';
import {
    Trophy, Flame, Calculator, BookOpen, Zap, Star,
    Clock, TrendingUp, CheckCircle2, AlertCircle, Activity, Award,
    Shield, Rocket, RotateCcw,
} from 'lucide-react';

interface ProgressEvent {
    eventId: string;
    subject: string;
    gradeLevel: number;
    topic: string;
    score: number;
    totalQuestions: number;
    difficulty?: string;
    timestamp: string;
}

interface ProgressViewProps {
    studentProgress: ProgressEvent[];
    streakCount?: number;
    xpPoints?: number;
}

const SUBJECTS = ['Mathematics', 'English'] as const;
const GRADES = [4, 5, 6] as const;

const BADGE_INFO: Record<string, { icon: React.ComponentType<any>; color: string; label: string; desc: string }> = {
    first_step:         { icon: Award, color: '#3B82F6', label: 'First Step',         desc: 'Completed your first lesson' },
    perfect_score:      { icon: CheckCircle2, color: '#10B981', label: 'Perfect 100%',       desc: 'Got 100% on any quiz' },
    math_wizard:        { icon: Calculator, color: '#F59E0B', label: 'Math Wizard',        desc: 'Perfect score in Mathematics' },
    english_champion:   { icon: BookOpen, color: '#8B5CF6', label: 'English Champ',      desc: 'Perfect score in English' },
    streak_starter:     { icon: Flame, color: '#EF4444', label: 'Streak Starter',     desc: '3-day study streak' },
    streak_master:      { icon: Zap, color: '#EAB308', label: 'Streak Master',      desc: '5-day study streak' },
    foundation_builder: { icon: Shield, color: '#14B8A6', label: 'Foundation Builder', desc: 'Passed a quiz at Easy tier (75%+)' },
    tier_climber:       { icon: TrendingUp, color: '#0EA5E9', label: 'Tier Climber',       desc: 'Leveled up your adaptive tier (75%+)' },
    difficult_master:   { icon: Trophy, color: '#EC4899', label: 'Peak Challenger',    desc: 'Mastered a Difficult tier quiz (75%+)' },
    comeback_kid:       { icon: RotateCcw, color: '#F97316', label: 'Comeback Kid',       desc: 'Passed a topic after a prior <75% attempt' },
    growth_spurt:       { icon: Rocket, color: '#22C55E', label: 'Growth Spurt',       desc: 'Improved a topic score by 20%+ points' },
    persistent_learner: { icon: Star, color: '#6366F1', label: 'Keep Going',         desc: 'Completed 3+ distinct topics' },
};

function deriveWebBadges(progress: ProgressEvent[], streak: number): string[] {
    const badges: string[] = [];
    if (progress.length > 0) badges.push('first_step');
    if (progress.some(p => p.score === p.totalQuestions)) {
        badges.push('perfect_score');
        if (progress.some(p => p.score === p.totalQuestions && (p.subject === 'Mathematics' || p.subject === 'Math'))) badges.push('math_wizard');
        if (progress.some(p => p.score === p.totalQuestions && p.subject === 'English')) badges.push('english_champion');
    }
    if (streak >= 3) badges.push('streak_starter');
    if (streak >= 5) badges.push('streak_master');

    const passedLogs = progress.filter(p => p.totalQuestions > 0 && (p.score / p.totalQuestions) * 100 >= 75);
    if (passedLogs.some(p => p.difficulty === 'Easy')) badges.push('foundation_builder');
    if (passedLogs.some(p => (p.difficulty || 'Average') === 'Easy' || (p.difficulty || 'Average') === 'Average')) {
        badges.push('tier_climber');
    }
    if (passedLogs.some(p => p.difficulty === 'Difficult')) badges.push('difficult_master');

    // Resilience & growth across chronological attempts per topic
    const sorted = [...progress].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const topicBestOrMin: Record<string, { hadFail: boolean; minPct: number }> = {};
    let hasComeback = false;
    let hasGrowth = false;
    const uniqueTopics = new Set<string>();

    for (const p of sorted) {
        if (p.totalQuestions <= 0) continue;
        const key = `${p.subject}_${p.gradeLevel}_${p.topic}`;
        uniqueTopics.add(key);
        const pct = Math.round((p.score / p.totalQuestions) * 100);
        const state = topicBestOrMin[key];
        if (state) {
            if (state.hadFail && pct >= 75) hasComeback = true;
            if (pct - state.minPct >= 20) hasGrowth = true;
            state.hadFail = state.hadFail || pct < 75;
            state.minPct = Math.min(state.minPct, pct);
        } else {
            topicBestOrMin[key] = { hadFail: pct < 75, minPct: pct };
        }
    }

    if (hasComeback) badges.push('comeback_kid');
    if (hasGrowth) badges.push('growth_spurt');
    if (uniqueTopics.size >= 3) badges.push('persistent_learner');

    return badges;
}

function ScoreBar({ pct, color }: { pct: number; color: string }) {
    return (
        <div className="w-full bg-[var(--bg-main)] border border-[var(--border-color)] rounded-full h-2 overflow-hidden">
            <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${pct}%`, backgroundColor: color }}
            />
        </div>
    );
}

export const ProgressView: React.FC<ProgressViewProps> = ({
    studentProgress,
    streakCount = 0,
    xpPoints = 0,
}) => {
    const level = Math.floor(xpPoints / 100) + 1;
    const xpInLevel = xpPoints % 100;

    // 7-day activity calendar
    const weekActivity = useMemo(() => Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        const dateStr = d.toISOString().split('T')[0];
        const label = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
        const isToday = i === 6;
        const active = studentProgress.some(p => p.timestamp.startsWith(dateStr));
        return { label, active, isToday };
    }), [studentProgress]);

    // Subject × grade breakdown
    const subjectBreakdown = useMemo(() => {
        const result: { key: string; subject: string; grade: number; avg: number; attempts: number }[] = [];
        for (const subject of SUBJECTS) {
            for (const grade of GRADES) {
                const logs = studentProgress.filter(p => p.subject === subject && p.gradeLevel === grade);
                if (logs.length === 0) continue;
                const avg = Math.round(logs.reduce((a, p) => a + (p.score / p.totalQuestions) * 100, 0) / logs.length);
                result.push({ key: `${subject}-${grade}`, subject, grade, avg, attempts: logs.length });
            }
        }
        return result;
    }, [studentProgress]);

    // Recent activity (last 6, newest first)
    const recentActivity = useMemo(() =>
        [...studentProgress]
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
            .slice(0, 6),
        [studentProgress]
    );

    // Totals
    const totalQuizzes = studentProgress.length;
    const overallAvg = totalQuizzes > 0
        ? Math.round(studentProgress.reduce((a, p) => a + (p.score / p.totalQuestions) * 100, 0) / totalQuizzes)
        : 0;

    // Badges
    const unlockedBadges = useMemo(() => deriveWebBadges(studentProgress, streakCount), [studentProgress, streakCount]);

    const scoreColor = (avg: number) =>
        avg >= 80 ? '#16A34A' : avg >= 60 ? '#2563EB' : '#E8890C';

    return (
        <div className="min-h-[calc(100vh-56px)] w-full bg-[var(--bg-main)] p-6 md:p-10">
            <div className="max-w-4xl mx-auto flex flex-col gap-6">

                {/* Page header */}
                <div className="w-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 rounded-[32px] p-6 text-white shadow-xl shadow-blue-500/10 flex items-center gap-5 relative overflow-hidden">
                    <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none select-none">
                        <Trophy className="size-48 -mr-8 -mt-8" />
                    </div>
                    <div className="size-14 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/30 shrink-0 animate-pulse">
                        <Trophy className="size-8 text-amber-300 fill-amber-300" />
                    </div>
                    <div>
                        <h1 className="text-xl md:text-2xl font-black text-white">My Learning Quest Room</h1>
                        <p className="text-xs font-bold text-blue-50/90 mt-0.5">Check out your levels, streak calendar, and earned trophies!</p>
                    </div>
                </div>

                {/* Summary stat cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[
                        { icon: <Trophy className="size-5 text-amber-500" />, value: totalQuizzes, label: 'Quizzes Done' },
                        { icon: <TrendingUp className="size-5 text-emerald-500" />, value: `${overallAvg}%`, label: 'Overall Avg' },
                        { icon: <Flame className="size-5 text-orange-500" />, value: streakCount, label: 'Day Streak' },
                        { icon: <Zap className="size-5 text-amber-400" />, value: xpPoints, label: 'Total XP' },
                    ].map(({ icon, value, label }) => (
                        <div key={label} className="bg-[var(--bg-card)] rounded-3xl p-5 shadow-md border border-[var(--border-color)] flex flex-col gap-2 transition-transform hover:scale-105 duration-200 cursor-default">
                            <div className="size-9 bg-[var(--bg-main)] rounded-xl flex items-center justify-center border border-[var(--border-color)] w-fit p-2">{icon}</div>
                            <span className="text-3xl font-black text-[var(--text-main)] mt-1">{value}</span>
                            <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider">{label}</span>
                        </div>
                    ))}
                </div>

                {/* XP level bar */}
                <div className="bg-[var(--bg-card)] rounded-2xl p-5 shadow-sm border border-[var(--border-color)] flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Star className="size-5 text-amber-400 fill-amber-400" />
                            <span className="font-extrabold text-[var(--text-main)]">Level {level} Explorer</span>
                        </div>
                        <span className="text-xs font-bold text-[var(--text-muted)]">{xpInLevel} / 100 XP</span>
                    </div>
                    <div className="w-full bg-[var(--bg-main)] rounded-full h-3 overflow-hidden border border-[var(--border-color)]">
                        <div
                            className="h-full rounded-full bg-gradient-to-r from-[#11428E] to-[#A01322] transition-all duration-700"
                            style={{ width: `${xpInLevel}%` }}
                        />
                    </div>
                </div>

                {/* 7-day activity */}
                <div className="bg-[var(--bg-card)] rounded-2xl p-5 shadow-sm border border-[var(--border-color)] flex flex-col gap-4">
                    <div className="flex items-center gap-2">
                        <Activity className="size-4 text-[var(--accent-primary-text)]" />
                        <h2 className="font-extrabold text-[var(--text-main)] text-sm">This Week</h2>
                        <span className="text-xs text-[var(--text-muted)] ml-1">Days you studied</span>
                    </div>
                    <div className="grid grid-cols-7 gap-2">
                        {weekActivity.map((day, i) => (
                            <div key={i} className="flex flex-col items-center gap-1.5">
                                <div className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all ${
                                    day.active
                                        ? 'bg-[#11428E] border-[#11428E]'
                                        : day.isToday
                                        ? 'border-[var(--accent-primary-text)]/40 bg-[var(--accent-primary-text)]/10'
                                        : 'bg-[var(--bg-main)] border-[var(--border-color)]'
                                }`}>
                                    {day.active && <Flame className="size-4 text-white" />}
                                    {!day.active && day.isToday && <Clock className="size-3.5 text-[var(--accent-primary-text)]" />}
                                </div>
                                <span className={`text-[10px] font-bold ${day.active ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>
                                    {day.label}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Subject breakdown */}
                <div className="bg-[var(--bg-card)] rounded-2xl p-5 shadow-sm border border-[var(--border-color)] flex flex-col gap-4">
                    <div className="flex items-center gap-2">
                        <TrendingUp className="size-4 text-[var(--accent-primary-text)]" />
                        <h2 className="font-extrabold text-[var(--text-main)] text-sm">Subject Progress</h2>
                        <span className="text-xs text-[var(--text-muted)] ml-1">Avg score per subject & grade</span>
                    </div>
                    {subjectBreakdown.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 py-6 text-center">
                            <Trophy className="size-8 text-[var(--text-muted)] opacity-50" />
                            <p className="text-sm text-[var(--text-muted)]">Complete lessons to see your scores here!</p>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-4">
                            {subjectBreakdown.map(({ key, subject, grade, avg, attempts }) => (
                                <div key={key} className="flex flex-col gap-2">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            {subject === 'Mathematics'
                                                ? <Calculator className="size-4 text-[var(--accent-primary-text)]" />
                                                : <BookOpen className="size-4 text-purple-400" />
                                            }
                                            <span className="text-sm font-semibold text-[var(--text-main)]">{subject} · Grade {grade}</span>
                                            <span className="text-[11px] text-[var(--text-muted)]">{attempts} attempt{attempts !== 1 ? 's' : ''}</span>
                                        </div>
                                        <span className="text-sm font-extrabold" style={{ color: scoreColor(avg) }}>
                                            {avg}%
                                        </span>
                                    </div>
                                    <ScoreBar pct={avg} color={scoreColor(avg)} />
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Recent activity */}
                {recentActivity.length > 0 && (
                    <div className="bg-[var(--bg-card)] rounded-2xl p-5 shadow-sm border border-[var(--border-color)] flex flex-col gap-4">
                        <div className="flex items-center gap-2">
                            <Clock className="size-4 text-[var(--accent-primary-text)]" />
                            <h2 className="font-extrabold text-[var(--text-main)] text-sm">Recent Activity</h2>
                        </div>
                        <div className="flex flex-col divide-y divide-[var(--border-color)]">
                            {recentActivity.map((p, i) => {
                                const pct = Math.round((p.score / p.totalQuestions) * 100);
                                const passed = pct >= 75;
                                const dateStr = new Date(p.timestamp).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
                                return (
                                    <div key={i} className="flex items-center justify-between py-3">
                                        <div className="flex items-center gap-3">
                                            {passed
                                                ? <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                                                : <AlertCircle className="size-4 text-amber-500 shrink-0" />
                                            }
                                            <div>
                                                <p className="text-sm font-semibold text-[var(--text-main)] leading-tight">{p.topic}</p>
                                                <p className="text-[11px] text-[var(--text-muted)]">{p.subject} · G{p.gradeLevel} · {dateStr}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className={`text-sm font-extrabold ${passed ? 'text-emerald-500' : 'text-amber-500'}`}>
                                                {pct}%
                                            </span>
                                            <span className="text-xs text-[var(--text-muted)]">{p.score}/{p.totalQuestions}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Badge showcase */}
                <div className="bg-[var(--bg-card)] rounded-2xl p-5 shadow-sm border border-[var(--border-color)] flex flex-col gap-4">
                    <div className="flex items-center gap-2">
                        <Trophy className="size-4 text-amber-500" />
                        <h2 className="font-extrabold text-[var(--text-main)] text-sm">Badges</h2>
                        <span className="text-xs text-[var(--text-muted)] ml-1">Complete goals to earn them</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {Object.entries(BADGE_INFO).map(([key, info]) => {
                            const unlocked = unlockedBadges.includes(key);
                            return (
                                <div
                                    key={key}
                                    className={`flex flex-col items-center gap-1.5 p-4 rounded-2xl border transition-all ${
                                        unlocked
                                            ? 'bg-amber-500/10 border-amber-500/20'
                                            : 'bg-[var(--bg-main)] border-[var(--border-color)] opacity-45'
                                    }`}
                                >
                                    <div className="size-10 flex items-center justify-center mb-1">
                                        <info.icon className="size-8" style={{ color: unlocked ? info.color : '#A1A1AA' }} />
                                    </div>
                                    <span className="text-xs font-extrabold text-[var(--text-main)] text-center">{info.label}</span>
                                    <span className="text-[10px] text-[var(--text-muted)] text-center leading-snug">{info.desc}</span>
                                    {!unlocked && (
                                        <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider mt-0.5">Locked</span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

            </div>
        </div>
    );
};
