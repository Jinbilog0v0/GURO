import React, { useState } from 'react';
import { Calculator, BookOpen, Trophy, TrendingUp, Lock, Play, Rocket, ShoppingBag, Sparkles, X, Clock, ArrowLeft, Flame, GraduationCap, Star, Inbox, Calendar } from 'lucide-react';
import { SubjectCard } from './SubjectCard';
import { StatCard } from './StatCard';
import { StudentProfile } from './StudentProfile';
import { LeaveClassroomModal } from './LeaveClassroomModal';

interface DashboardStepProps {
    userName: string;
    email?: string;
    selectedGrade: number;
    onBack: () => void;
    onSelectSubject: (subject: string) => void;
    mathTopics?: string[];
    englishTopics?: string[];
    mathProgress?: number;
    englishProgress?: number;
    stats?: {
        lessonsCompleted: number;
        averageScore: number;
        streak: number;
    };
    parentAccessCode?: string;
    inShell?: boolean;
    isEnglishLocked?: boolean;
    englishLockReason?: string;
    
    // Gamification & Rewards
    stars: number;
    avatarEmoji: string;
    activeOutfit: string;
    ownedOutfits: string[];
    xpPoints: number;
    onPurchaseOutfit: (key: string, cost: number) => boolean;
    onEquipOutfit: (key: string) => void;
    onSelectAvatarEmoji: (emoji: string) => void;
    
    // Recommendation Engine
    recommendedLesson: { subject: string; topic: string; reason: string } | null;
    lastActivity: { subject: string; topic: string; gradeLevel: number; score: number; totalQuestions: number } | null;
    onResumeQuiz: (subject: string, topic: string) => void;

    // Time Limits
    dailyMinutesUsed: number;
    dailyTimeLimit: number;
    isTimeLimitExceeded: boolean;

    // Classroom Connection & Academic Term
    classroomCode?: string;
    teacherName?: string;
    sectionName?: string;
    schoolYear?: string;
    term?: string;
    onJoinClassroom?: (code: string) => Promise<boolean>;
    onLeaveClassroom?: () => void;
    activeSubjects?: string[];
}

const OUTFIT_OPTIONS = [
    { key: 'default', label: 'Classic Companion', emoji: '🦉', cost: 0 },
    { key: 'graduation_cap', label: 'Scholar Cap', emoji: '🎓', cost: 20 },
    { key: 'detective_hat', label: 'Detective Gear', emoji: '🕵️‍♂️', cost: 35 },
    { key: 'wizard_cape', label: 'Magic Wizard Cape', emoji: '🧙‍♂️', cost: 50 },
    { key: 'crown', label: 'Crown of Mastery', emoji: '👑', cost: 75 },
    { key: 'superhero_cape', label: 'Super Learning Hero', emoji: '🦸', cost: 100 },
    { key: 'party_hat', label: 'Fiesta Party Hat', emoji: '🥳', cost: 120 },
    { key: 'astronaut_helmet', label: 'Space Visor', emoji: '🧑‍🚀', cost: 150 },
    { key: 'artist_beret', label: 'Artist Beret', emoji: '🎨', cost: 180 },
    { key: 'scientist_goggles', label: 'Lab Goggles', emoji: '🔬', cost: 200 },
];

const EMOJI_AVATARS = [
    '🦉', '🦊', '🐼', '🦁', '🦄', '🚀', '🐬', '🐝',
    '🐯', '🐶', '🐱', '🤖', '👾', '🦖', '🐸', '🎓'
];

export const DashboardStep: React.FC<DashboardStepProps> = ({
    userName = 'Explorer',
    email,
    selectedGrade = 4,
    onBack,
    onSelectSubject,
    mathTopics = [],
    englishTopics = [],
    mathProgress = 65,
    englishProgress = 72,
    stats = {
        lessonsCompleted: 12,
        averageScore: 85,
        streak: 5
    },
    parentAccessCode,
    inShell = false,
    isEnglishLocked = false,
    englishLockReason,
    
    // Gamification
    stars = 0,
    avatarEmoji = '🚀',
    activeOutfit = 'default',
    ownedOutfits = ['default'],
    xpPoints = 0,
    onPurchaseOutfit,
    onEquipOutfit,
    onSelectAvatarEmoji,

    // Recommendation
    recommendedLesson,
    lastActivity,
    onResumeQuiz,

    // Time Limits
    dailyMinutesUsed = 0,
    dailyTimeLimit = 0,
    isTimeLimitExceeded = false,

    // Classroom Connection & Academic Term
    classroomCode = '',
    teacherName = '',
    sectionName = '',
    schoolYear = '2026-2027',
    term = 'Quarter 1',
    onJoinClassroom,
    onLeaveClassroom,
    activeSubjects = ['Mathematics', 'English'],
}) => {
    const [isShopOpen, setIsShopOpen] = useState(false);
    const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
    const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
    const [joinCodeInput, setJoinCodeInput] = useState('');
    const [isJoining, setIsJoining] = useState(false);
    const [mascotMessage, setMascotMessage] = useState('');

    React.useEffect(() => {
        const msgs = [
            "You're doing amazing! Ready to learn something new today?",
            "Learning is a superpower, and you're doing great!",
            "Stuck on a topic? Review the concept cards anytime!",
            "Each correct answer is a step closer to mastery! Keep going!",
            "Don't forget to visit the Mascot Shop to dress me up!",
            "Consistency is key! Let's keep our daily streak alive!",
            "Make sure to read the lesson guides carefully, they have cool illustrations!",
            "You're leveling up fast! Keep it up, explorer!"
        ];
        const randomMsg = msgs[Math.floor(Math.random() * msgs.length)];
        setMascotMessage(randomMsg);
    }, []);

    const handleJoinSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!joinCodeInput.trim() || !onJoinClassroom) return;
        setIsJoining(true);
        const success = await onJoinClassroom(joinCodeInput);
        setIsJoining(false);
        if (success) {
            setJoinCodeInput('');
        }
    };

    // Levels
    const level = Math.floor(xpPoints / 100) + 1;
    const xpInLevel = xpPoints % 100;

    const equippedOutfit = OUTFIT_OPTIONS.find(o => o.key === activeOutfit);

    return (
        <div className={`w-full flex flex-col items-center p-6 md:p-10 bg-[var(--bg-main)] relative overflow-hidden select-none ${inShell ? 'min-h-[calc(100vh-56px)]' : 'min-h-screen'}`}>
            {/* Background blurs */}
            <div className="absolute -bottom-48 left-1/2 -translate-x-1/2 size-96 bg-[var(--accent-primary-glow)] rounded-full blur-[160px]" />
            <div className="absolute -top-48 right-1/4 size-96 bg-purple-500/5 rounded-full blur-[160px]" />

            {/* Top Navigation Row — hidden inside shell (shell header handles this) */}
            {!inShell && (
                <div className="absolute top-6 left-6 right-6 md:top-10 md:left-10 md:right-10 flex items-center justify-between z-20 w-[calc(100%-48px)] max-w-5xl">
                    <div className="flex items-center gap-3">
                        <button
                            onClick={onBack}
                            className="flex items-center gap-2 px-5 py-2.5 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-full shadow-md text-[var(--text-main)] hover:bg-[var(--bg-main)] transition-all hover:scale-[1.02] active:scale-[0.98] font-semibold text-sm cursor-pointer"
                        >
                            <ArrowLeft className="size-4 text-[var(--text-muted)]" strokeWidth={2.5} />
                            Back
                        </button>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="px-4 py-2 rounded-full shadow-md font-bold text-xs tracking-tight border bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200/60 dark:border-sky-800/60 flex items-center gap-1.5" title="Active School Year & Academic Term">
                            <Calendar className="size-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                            <span>S.Y. {schoolYear} • {term}</span>
                        </div>
                        <div className={`px-5 py-2.5 rounded-full shadow-md font-bold text-sm tracking-tight border ${
                            selectedGrade === 4 ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800/60' :
                            selectedGrade === 5 ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200/60 dark:border-blue-800/60' :
                            selectedGrade === 6 ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200/60 dark:border-purple-800/60' :
                            'bg-[var(--bg-card)] text-[var(--text-main)] border-[var(--border-color)]'
                        }`}>
                            Grade {selectedGrade}
                        </div>
                        <StudentProfile
                            userName={userName}
                            email={email}
                            parentAccessCode={parentAccessCode}
                        />
                    </div>
                </div>
            )}

            <div className={`flex w-full max-w-5xl flex-col gap-6 sm:gap-8 relative z-10 ${inShell ? 'mt-0' : 'mt-4 sm:mt-16'}`}>
                
                {/* Time Limit Exceeded Warning */}
                {isTimeLimitExceeded && (
                    <div className="w-full flex flex-col gap-1.5 p-4 sm:p-5 bg-red-500/10 border border-red-500/20 rounded-2xl sm:rounded-3xl animate-bounce">
                        <div className="flex items-center gap-2 text-red-600 font-extrabold text-sm">
                            <Clock className="size-4 shrink-0" />
                            <span>DAILY SCREEN TIME LIMIT REACHED</span>
                        </div>
                        <p className="text-xs font-semibold text-[var(--text-muted)]">
                            You have used {Math.round(dailyMinutesUsed)} / {dailyTimeLimit} minutes today. Rest up and come back tomorrow!
                        </p>
                    </div>
                )}

                {/* Integrated Mascot Hero & XP Card */}
                <div className="w-full bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600 rounded-2xl sm:rounded-[32px] p-4 sm:p-6 md:p-8 text-white relative shadow-xl shadow-blue-500/10 flex flex-col md:flex-row items-center gap-5 sm:gap-6 overflow-hidden">
                    <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none select-none">
                        <GraduationCap className="size-60 -mr-10 -mt-10" />
                    </div>
                    
                    {/* Clickable mascot avatar capsule */}
                    <button
                        onClick={() => setIsEmojiPickerOpen(true)}
                        className="relative size-20 sm:size-24 md:size-28 flex items-center justify-center bg-white/20 backdrop-blur-md rounded-2xl sm:rounded-[24px] border-2 border-white/30 shadow-lg shrink-0 hover:scale-105 transition-all duration-300 cursor-pointer group/avatar"
                        title="Change Avatar Emoji"
                    >
                        <span className="text-6xl select-none animate-bounce">{avatarEmoji}</span>
                        {equippedOutfit && equippedOutfit.key !== 'default' && (
                            <span className="absolute -top-3 -right-3 text-3xl drop-shadow-md">
                                {equippedOutfit.emoji}
                            </span>
                        )}
                        <div className="absolute -bottom-2 px-2.5 py-0.5 bg-amber-500 text-[9px] font-black text-white rounded-full uppercase tracking-wider shadow-md">
                            Change
                        </div>
                    </button>
                    
                    <div className="flex-1 text-center md:text-left w-full flex flex-col justify-center">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="bg-white/25 text-white font-extrabold text-[10px] uppercase tracking-widest px-3 py-1 rounded-full">
                                        Student Dashboard
                                    </span>
                                </div>
                                <h1 className="text-2xl md:text-3xl font-black mt-2 text-white">
                                    Welcome back, {userName}!
                                </h1>
                            </div>
                            
                            {/* Mascot Shop button */}
                            <button 
                                onClick={() => setIsShopOpen(true)}
                                className="self-center sm:self-auto flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 font-extrabold text-xs text-white rounded-xl shadow-md transition-all cursor-pointer hover:scale-[1.02] shrink-0"
                            >
                                <ShoppingBag className="size-3.5 shrink-0" />
                                <span>Mascot Shop</span>
                            </button>
                        </div>
                        
                        <p className="text-xs md:text-sm font-bold text-blue-100/90 mt-2 leading-relaxed">
                            Complete challenges, earn stars, and custom-style your companion companion!
                        </p>

                        <div className="mt-3 relative bg-white/10 border border-white/20 rounded-2xl p-3 text-xs font-extrabold leading-normal text-white flex items-center gap-2 max-w-xl">
                            <Sparkles className="size-3.5 text-amber-300 shrink-0" />
                            <p className="margin-0 text-left">
                                <span className="text-amber-300">Companion Guide: </span>
                                "{mascotMessage}"
                            </p>
                        </div>
                        
                        {/* XP Progress Bar inside Welcome Box */}
                        <div className="mt-4 w-full flex flex-col gap-1.5 bg-white/10 p-3.5 rounded-2xl border border-white/15">
                            <div className="flex justify-between items-center text-xs font-extrabold text-white">
                                <span className="flex items-center gap-1.5">
                                    <Sparkles className="size-3.5 text-amber-300 animate-pulse" />
                                    Level {level} Explorer
                                </span>
                                <span>{xpInLevel} / 100 XP</span>
                            </div>
                            <div className="w-full bg-white/20 rounded-full h-2.5 overflow-hidden border border-white/5">
                                <div className="h-full bg-gradient-to-r from-amber-400 to-amber-300 rounded-full transition-all duration-500" style={{ width: `${xpInLevel}%` }} />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Classroom Pairing Card */}
                <div className="w-full glass-panel rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col md:flex-row items-stretch md:items-center justify-between border border-[var(--border-color)] shadow-sm gap-4">
                    <div className="flex flex-col gap-1.5 flex-1">
                        <h3 className="text-base sm:text-lg font-black text-[var(--text-main)] flex items-center gap-2">
                            <GraduationCap className="size-5 text-[#11428E] shrink-0" />
                            <span>My Classroom Connection</span>
                        </h3>
                        <div className="text-xs font-semibold text-[var(--text-muted)] flex flex-wrap items-center gap-2">
                            {classroomCode ? (
                                <>
                                    <span>Class Code: <strong className="text-[#11428E]">{classroomCode}</strong></span>
                                    {teacherName ? (
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#11428E]/10 text-[#3b82f6] font-bold text-[11px] border border-[#11428E]/20">
                                            Teacher: {teacherName}
                                        </span>
                                    ) : null}
                                    {sectionName ? (
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 font-bold text-[11px] border border-emerald-500/20">
                                            Sec: {sectionName}
                                        </span>
                                    ) : null}
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 font-bold text-[11px] border border-purple-500/20">
                                        <Calendar className="size-3 shrink-0" />
                                        <span>Term: {term} (S.Y. {schoolYear})</span>
                                    </span>
                                </>
                            ) : (
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span>Not connected to any classroom.</span>
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/10 text-sky-600 font-bold text-[11px] border border-sky-500/20">
                                        <Calendar className="size-3 shrink-0" />
                                        <span>Current Term: {term} (S.Y. {schoolYear})</span>
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-3 w-full md:w-auto justify-end">
                        {classroomCode ? (
                            <button
                                onClick={() => setIsLeaveModalOpen(true)}
                                className="w-full sm:w-auto px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-2xl shadow-md transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
                            >
                                Leave Class
                            </button>
                        ) : (
                            <form onSubmit={handleJoinSubmit} className="flex flex-col sm:flex-row gap-2 sm:gap-2.5 w-full md:w-auto">
                                <input
                                    type="text"
                                    placeholder="Code (e.g. MAT-G4-RIZAL)"
                                    value={joinCodeInput}
                                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                                    className="bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-main)] px-4 py-2.5 rounded-2xl font-bold text-xs focus:outline-none w-full md:w-[180px]"
                                    required
                                />
                                <button
                                    type="submit"
                                    disabled={isJoining}
                                    className="px-5 py-2.5 bg-[#11428E] hover:bg-[#0c316b] text-white font-extrabold text-xs rounded-2xl shadow-md transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] shrink-0 disabled:opacity-50 text-center"
                                >
                                    {isJoining ? 'Joining...' : 'Join Class'}
                                </button>
                            </form>
                        )}
                    </div>
                </div>

                {/* Recommendations Columns (Today's Pick & Last Activity) */}
                {(recommendedLesson || lastActivity) && (
                    <div className="grid w-full grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Recommended Lesson */}
                        {recommendedLesson && (
                            <div className="glass-panel rounded-3xl p-6 flex flex-col justify-between border border-[var(--border-color)] shadow-sm gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[10px] font-black uppercase text-[#11428E] tracking-widest flex items-center gap-1.5">
                                        <Sparkles className="size-3 text-amber-500 animate-spin" />
                                        <span>TODAY'S PICK</span>
                                    </span>
                                    <h3 className="text-lg font-black text-[var(--text-main)] truncate">{recommendedLesson.topic}</h3>
                                    <p className="text-xs font-semibold text-[var(--text-muted)]">{recommendedLesson.subject} · Grade {selectedGrade}</p>
                                </div>
                                <button
                                    disabled={isTimeLimitExceeded}
                                    onClick={() => onResumeQuiz(recommendedLesson.subject, recommendedLesson.topic)}
                                    className="w-full flex items-center justify-center gap-2 py-3 bg-[#11428E] hover:bg-[#0c316b] text-white font-extrabold text-sm rounded-2xl shadow-sm transition-all cursor-pointer hover:scale-[1.01] disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Rocket className="size-4" />
                                    <span>Start Practice</span>
                                </button>
                            </div>
                        )}

                        {/* Continue Learning */}
                        {lastActivity && (
                            <div className="glass-panel rounded-3xl p-6 flex flex-col justify-between border border-[var(--border-color)] shadow-sm gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <span className="text-[10px] font-black uppercase text-purple-600 tracking-widest flex items-center gap-1.5">
                                        <Play className="size-3 text-purple-500 fill-purple-500" />
                                        <span>CONTINUE LEARNING</span>
                                    </span>
                                    <h3 className="text-lg font-black text-[var(--text-main)] truncate">{lastActivity.topic}</h3>
                                    <p className="text-xs font-semibold text-[var(--text-muted)]">
                                        {lastActivity.subject} · Score: {Math.round((lastActivity.score / lastActivity.totalQuestions) * 100)}%
                                    </p>
                                </div>
                                <button
                                    disabled={isTimeLimitExceeded}
                                    onClick={() => onResumeQuiz(lastActivity.subject, lastActivity.topic)}
                                    className="w-full flex items-center justify-center gap-2 py-3 bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-sm rounded-2xl shadow-sm transition-all cursor-pointer hover:scale-[1.01] disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Play className="size-4 fill-white" />
                                    <span>Resume Lesson</span>
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* English lock banner */}
                {isEnglishLocked && (
                    <div className="w-full flex items-start gap-3 px-5 py-4 bg-amber-500/15 border border-amber-500/25 rounded-2xl text-sm">
                        <Lock className="size-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                        <div>
                            <p className="font-extrabold text-amber-800 dark:text-amber-200">English is locked</p>
                            <p className="text-amber-700 dark:text-amber-300 text-xs font-semibold mt-0.5">{englishLockReason}</p>
                        </div>
                    </div>
                )}

                {/* Subjects & Stats Section */}
                {activeSubjects.length === 1 ? (
                    <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 w-full px-1 items-stretch">
                        {/* Left Column: The single subject card (3/5 width) */}
                        <div className="lg:col-span-3 flex flex-col justify-stretch">
                            {activeSubjects.includes('Mathematics') && (
                                <SubjectCard
                                    title="Mathematics"
                                    description="Fractions, Decimals, Algebra & More"
                                    progress={mathProgress}
                                    topics={mathTopics}
                                    Icon={Calculator}
                                    variant="blue"
                                    onClick={isTimeLimitExceeded ? () => {} : () => onSelectSubject('Mathematics')}
                                />
                            )}
                            {activeSubjects.includes('English') && (
                                <div className="relative h-full flex flex-col justify-stretch">
                                    {isEnglishLocked && (
                                        <div className="absolute inset-0 z-10 rounded-[32px] bg-zinc-50/70 dark:bg-zinc-950/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 cursor-not-allowed border border-dashed border-zinc-200 dark:border-zinc-800">
                                            <Lock className="size-8 text-zinc-400 dark:text-zinc-500" />
                                            <span className="text-sm font-black text-zinc-500 dark:text-zinc-400">English Locked</span>
                                        </div>
                                    )}
                                    <SubjectCard
                                        title="English"
                                        description="Grammar, Stories, Figures of Speech"
                                        progress={englishProgress}
                                        topics={englishTopics}
                                        Icon={BookOpen}
                                        variant="purple"
                                        onClick={isEnglishLocked || isTimeLimitExceeded ? () => {} : () => onSelectSubject('English')}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Right Column: 2x2 Grid of the 4 stats boxes (2/5 width) */}
                        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <StatCard
                                value={stats.lessonsCompleted}
                                labelEn="Lessons Completed"
                                Icon={Trophy}
                                iconColor="text-amber-500"
                            />
                            <StatCard
                                value={`${stats.averageScore}%`}
                                labelEn="Average Score"
                                Icon={TrendingUp}
                                iconColor="text-emerald-500"
                            />
                            <StatCard
                                value={stats.streak}
                                labelEn="Daily Streak"
                                Icon={Flame}
                                iconColor="text-orange-500"
                            />
                            <div className="glass-panel rounded-2xl p-5 border border-[var(--border-color)] flex items-center justify-between shadow-sm relative overflow-hidden group">
                                <div className="flex flex-col">
                                    <span className="text-2xl font-black text-[var(--text-main)]">{stars}</span>
                                    <span className="text-xs font-extrabold text-[var(--text-muted)]">Stars Collected</span>
                                </div>
                                <div className="size-10 bg-amber-500/10 rounded-xl flex items-center justify-center shrink-0">
                                    <Star className="size-5 text-amber-500 fill-amber-500 animate-pulse shrink-0" />
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Subjects Dual Grid Layout */}
                        <div className="grid w-full grid-cols-1 md:grid-cols-2 gap-8 px-1">
                            {activeSubjects.includes('Mathematics') && (
                                <SubjectCard
                                    title="Mathematics"
                                    description="Fractions, Decimals, Algebra & More"
                                    progress={mathProgress}
                                    topics={mathTopics}
                                    Icon={Calculator}
                                    variant="blue"
                                    onClick={isTimeLimitExceeded ? () => {} : () => onSelectSubject('Mathematics')}
                                />
                            )}
                            {activeSubjects.includes('English') && (
                                <div className="relative">
                                    {isEnglishLocked && (
                                        <div className="absolute inset-0 z-10 rounded-[32px] bg-zinc-50/70 dark:bg-zinc-950/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 cursor-not-allowed border border-dashed border-zinc-200 dark:border-zinc-800">
                                            <Lock className="size-8 text-zinc-400 dark:text-zinc-500" />
                                            <span className="text-sm font-black text-zinc-500 dark:text-zinc-400">English Locked</span>
                                        </div>
                                    )}
                                    <SubjectCard
                                        title="English"
                                        description="Grammar, Stories, Figures of Speech"
                                        progress={englishProgress}
                                        topics={englishTopics}
                                        Icon={BookOpen}
                                        variant="purple"
                                        onClick={isEnglishLocked || isTimeLimitExceeded ? () => {} : () => onSelectSubject('English')}
                                    />
                                </div>
                            )}
                            {activeSubjects.length === 0 && (
                                <div className="col-span-full w-full text-center py-10 bg-[var(--bg-card)] border border-dashed border-[var(--border-color)] rounded-3xl">
                                    <Inbox className="size-10 text-[var(--text-muted)] mx-auto mb-3" />
                                    <p className="font-extrabold text-[var(--text-main)]">No Active Subjects</p>
                                    <p className="text-[var(--text-muted)] text-xs mt-1">Your teacher has not activated any subjects for your grade level yet.</p>
                                </div>
                            )}
                        </div>

                        {/* Statistical Cards Row */}
                        <div className="grid w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 px-1">
                            <StatCard
                                value={stats.lessonsCompleted}
                                labelEn="Lessons Completed"
                                Icon={Trophy}
                                iconColor="text-amber-500"
                            />
                            <StatCard
                                value={`${stats.averageScore}%`}
                                labelEn="Average Score"
                                Icon={TrendingUp}
                                iconColor="text-emerald-500"
                            />
                            <StatCard
                                value={stats.streak}
                                labelEn="Daily Streak"
                                Icon={Flame}
                                iconColor="text-orange-500"
                            />
                            <div className="glass-panel rounded-2xl p-5 border border-[var(--border-color)] flex items-center justify-between shadow-sm relative overflow-hidden group">
                                <div className="flex flex-col">
                                    <span className="text-2xl font-black text-[var(--text-main)]">{stars}</span>
                                    <span className="text-xs font-extrabold text-[var(--text-muted)]">Stars Collected</span>
                                </div>
                                <div className="size-10 bg-amber-500/10 rounded-xl flex items-center justify-center shrink-0">
                                    <Star className="size-5 text-amber-500 fill-amber-500 animate-pulse shrink-0" />
                                </div>
                            </div>
                        </div>
                    </>
                )}

            </div>

            {/* Avatar Emoji Picker Modal */}
            {isEmojiPickerOpen && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
                    <div className="glass-panel w-full max-w-sm rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col gap-4 sm:gap-5 border border-[var(--border-color)] shadow-2xl relative fade-in">
                        <button 
                            onClick={() => setIsEmojiPickerOpen(false)}
                            className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 p-1 hover:bg-[var(--bg-input)] rounded-full transition-all cursor-pointer"
                        >
                            <X className="size-5 text-[var(--text-muted)]" />
                        </button>
                        <h3 className="text-base sm:text-lg font-black text-[var(--text-main)]">Choose Avatar Emoji</h3>
                        <div className="grid grid-cols-4 gap-2 sm:gap-3 max-h-[60vh] overflow-y-auto p-1">
                            {EMOJI_AVATARS.map(emoji => (
                                <button
                                    key={emoji}
                                    onClick={() => {
                                        onSelectAvatarEmoji(emoji);
                                        setIsEmojiPickerOpen(false);
                                    }}
                                    className={`p-2.5 sm:p-3 text-3xl sm:text-4xl rounded-xl sm:rounded-2xl bg-[var(--bg-input)] hover:scale-105 border transition-all cursor-pointer flex items-center justify-center ${
                                        avatarEmoji === emoji ? 'border-[#11428E] bg-[#11428E]/5' : 'border-[var(--border-color)]'
                                    }`}
                                >
                                    {emoji}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Shop Modal */}
            {isShopOpen && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
                    <div className="glass-panel w-full max-w-md rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col gap-4 sm:gap-6 border border-[var(--border-color)] shadow-2xl relative fade-in max-h-[90vh]">
                        <button 
                            onClick={() => setIsShopOpen(false)}
                            className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 p-1 hover:bg-[var(--bg-input)] rounded-full transition-all cursor-pointer"
                        >
                            <X className="size-5 text-[var(--text-muted)]" />
                        </button>
                        
                        <div className="flex flex-col gap-1 pr-6">
                            <h3 className="text-lg sm:text-xl font-black text-[var(--text-main)] flex items-center gap-2">
                                <ShoppingBag className="size-5 text-amber-500 shrink-0" />
                                <span>Mascot Outfit Shop</span>
                            </h3>
                            <p className="text-xs font-bold text-[var(--text-muted)]">Dress up your companion. Purchase gear using Stars.</p>
                        </div>

                        <div className="flex items-center justify-between px-3.5 py-2.5 sm:px-4 sm:py-3 bg-[var(--bg-input)] rounded-2xl border border-[var(--border-color)]">
                            <span className="text-xs sm:text-sm font-extrabold text-[var(--text-muted)]">Your Balance</span>
                            <span className="text-sm sm:text-base font-black text-amber-600 flex items-center gap-1.5">
                                <Star className="size-4 text-amber-500 fill-amber-500 shrink-0" /> {stars}
                            </span>
                        </div>

                        <div className="flex flex-col gap-3 max-h-[300px] overflow-y-auto pr-1">
                            {OUTFIT_OPTIONS.map((outfit) => {
                                const isOwned = ownedOutfits.includes(outfit.key);
                                const isEquipped = activeOutfit === outfit.key;

                                return (
                                    <div key={outfit.key} className="flex items-center justify-between p-3.5 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl gap-3 hover:-translate-y-0.5 transition-all duration-300">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="text-3xl shrink-0">{outfit.emoji}</span>
                                            <div className="min-w-0">
                                                <h4 className="text-sm font-extrabold text-[var(--text-main)] truncate">{outfit.label}</h4>
                                                <p className="text-xs font-bold text-[var(--text-muted)] flex items-center gap-1">
                                                    {isOwned ? (
                                                        'Purchased'
                                                    ) : (
                                                        <>
                                                            <span>{outfit.cost}</span>
                                                            <Star className="size-3.5 text-amber-500 fill-amber-500 shrink-0" />
                                                            <span>Stars</span>
                                                        </>
                                                    )}
                                                </p>
                                            </div>
                                        </div>

                                        {isEquipped ? (
                                            <span className="px-3 py-1.5 bg-[#11428E]/10 border border-[#11428E]/25 text-[10px] font-black text-[#11428E] uppercase tracking-wider rounded-xl">
                                                Equipped
                                            </span>
                                        ) : isOwned ? (
                                            <button
                                                onClick={() => onEquipOutfit(outfit.key)}
                                                className="px-4.5 py-2.5 bg-[#11428E] hover:bg-[#0c316b] text-white font-extrabold text-xs rounded-xl shadow-sm transition-all cursor-pointer hover:scale-[1.02]"
                                            >
                                                Equip
                                            </button>
                                        ) : (
                                            <button
                                                disabled={stars < outfit.cost}
                                                onClick={() => {
                                                    const success = onPurchaseOutfit(outfit.key, outfit.cost);
                                                    if (!success) {
                                                        // Fallback alert
                                                    }
                                                }}
                                                className="px-4.5 py-2.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold text-xs rounded-xl shadow-sm transition-all cursor-pointer hover:scale-[1.02]"
                                            >
                                                Buy
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
            <LeaveClassroomModal
                isOpen={isLeaveModalOpen}
                classroomCode={classroomCode}
                onClose={() => setIsLeaveModalOpen(false)}
                onConfirm={() => onLeaveClassroom?.()}
            />
        </div>
    );
};
