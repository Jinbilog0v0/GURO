import React, { useState, useEffect } from 'react';
import { ArrowLeft, BookOpen, Calculator, ChevronRight, Lightbulb, ListChecks, AlignLeft, Volume2, Square, Sparkles, CheckCircle2, ChevronLeft, HelpCircle, XCircle, Target, Clock } from 'lucide-react';

interface LearningCompetency {
    id: string;
    melcCode?: string;
    description: string;
    bloomLevel?: string;
}

interface Definition {
    term: string;
    definition: string;
    examples: string[];
    imageUrl?: string;
    competencyId?: string;
}

interface RefresherQuestion {
    questionText: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    competencyId?: string;
}

interface StudyContent {
    introduction: string;
    competencies?: LearningCompetency[];
    prerequisites?: string[];
    definitions: Definition[];
    summary: string[];
    refresherQuiz?: RefresherQuestion[];
    imageUrl?: string;
}

export interface StudyCheckpoints {
    readCompleted: boolean;
    quickCheckByCompetency: Record<string, { correct: number; total: number }>;
}

interface StudyContentStepProps {
    subject: 'Mathematics' | 'English';
    gradeLevel: number;
    topic: string;
    studyContent: StudyContent | null;
    quizTimeMinutes?: number;
    onStartQuiz: (checkpoints?: StudyCheckpoints) => void;
    onBack: () => void;
    avatarEmoji?: string;
    outfitEmoji?: string;
}

interface Slide {
    type: 'intro' | 'definition' | 'refresher' | 'summary' | 'completed';
    title: string;
    data: any;
    refresherIndex?: number;
    imageUrl?: string;
}

export const StudyContentStep: React.FC<StudyContentStepProps> = ({
    subject,
    gradeLevel,
    topic,
    studyContent,
    quizTimeMinutes = 5,
    onStartQuiz,
    onBack,
    avatarEmoji = '🦉',
    outfitEmoji = '',
}) => {
    const isMath = subject === 'Mathematics';
    const accentClass = isMath ? 'bg-[#11428E]' : 'bg-purple-600';
    const accentText = isMath ? 'text-[#11428E]' : 'text-purple-600';
    const accentBorder = isMath ? 'border-[#11428E]/20' : 'border-purple-500/20';
    const accentBg = isMath ? 'bg-[#11428E]/8' : 'bg-purple-500/8';

    const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [selectedRefresherOpt, setSelectedRefresherOpt] = useState<Record<number, string>>({});
    const [refresherChecked, setRefresherChecked] = useState<Record<number, boolean>>({});

    // Build the dynamic slide list based on study guide definitions & quizzes
    const slides = React.useMemo(() => {
        if (!studyContent) return [];
        const list: Slide[] = [];

        // 1. Introduction Slide
        if (studyContent.introduction) {
            list.push({
                type: 'intro',
                title: 'Introduction',
                data: studyContent.introduction,
                imageUrl: studyContent.imageUrl || undefined,
            });
        }

        // 2. Interleave Definitions and Refresher Questions
        const definitions = studyContent.definitions || [];
        const refreshers = studyContent.refresherQuiz || [];
        const maxLen = Math.max(definitions.length, refreshers.length);

        for (let i = 0; i < maxLen; i++) {
            if (i < definitions.length) {
                list.push({
                    type: 'definition',
                    title: `Concept: ${definitions[i].term}`,
                    data: definitions[i],
                    imageUrl: definitions[i].imageUrl || undefined,
                });
            }
            if (i < refreshers.length) {
                list.push({
                    type: 'refresher',
                    title: `Quick Check!`,
                    data: refreshers[i],
                    refresherIndex: i,
                });
            }
        }

        // 3. Summary Slide
        if (studyContent.summary && studyContent.summary.length > 0) {
            list.push({
                type: 'summary',
                title: 'Key Takeaways',
                data: studyContent.summary,
            });
        }

        // 4. Lesson Completed Slide
        list.push({
            type: 'completed',
            title: 'Lesson Completed!',
            data: null,
        });

        return list;
    }, [studyContent]);

    // Handle voice synthesis on slide change
    useEffect(() => {
        if (typeof window !== 'undefined' && window.speechSynthesis) {
            window.speechSynthesis.cancel();
            setIsSpeaking(false);
        }
    }, [currentSlideIndex]);

    const toggleSpeech = () => {
        if (typeof window === 'undefined' || !window.speechSynthesis) return;

        if (isSpeaking) {
            window.speechSynthesis.cancel();
            setIsSpeaking(false);
            return;
        }

        const currentSlide = slides[currentSlideIndex];
        if (!currentSlide) return;

        let text = '';
        if (currentSlide.type === 'intro') {
            text = `Introduction. ${currentSlide.data}`;
        } else if (currentSlide.type === 'definition') {
            const def = currentSlide.data as Definition;
            text = `${def.term}. ${def.definition}. For example, ${def.examples.join(', ')}`;
        } else if (currentSlide.type === 'refresher') {
            const q = currentSlide.data as RefresherQuestion;
            text = `Quick Check. ${q.questionText}. Is it ${q.options.join(', or ')}?`;
        } else if (currentSlide.type === 'summary') {
            text = `Let's summarize. ${currentSlide.data.join('. ')}`;
        } else if (currentSlide.type === 'completed') {
            text = `Congratulations! You have completed the interactive lesson. You are now ready to take the quiz!`;
        }

        if (!text) return;

        setIsSpeaking(true);
        const utterance = new SpeechSynthesisUtterance(text);
        const storedRate = localStorage.getItem('guro_student_speech_rate');
        utterance.rate = storedRate ? parseFloat(storedRate) : 0.9;
        const storedVoice = localStorage.getItem('guro_student_guide_voice');
        let pitch = 1.0;
        if (storedVoice === 'robot') {
            pitch = 0.65;
        } else if (storedVoice === 'owl') {
            pitch = 1.25;
        }
        utterance.pitch = pitch;
        utterance.lang = 'en-US';
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
    };

    if (!studyContent || slides.length === 0) {
        return (
            <div
                className="min-h-screen w-full flex flex-col items-center justify-center p-6 text-center select-none"
                style={{ background: 'var(--bg-main)' }}
            >
                <div className="glass-panel rounded-3xl p-10 flex flex-col items-center gap-4 max-w-md">
                    <BookOpen className="size-12 text-[var(--text-dark)] animate-pulse" strokeWidth={1.5} />
                    <h2 className="text-xl font-bold text-[var(--text-main)]">Guide Unavailable</h2>
                    <p className="text-[var(--text-muted)] text-sm">
                        No study material exists for this topic yet. Go straight to the quiz to test your skills!
                    </p>
                    <div className="w-full rounded-2xl p-3.5 bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-left">
                        <Clock className="size-4 text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-xs text-[var(--text-main)] leading-relaxed">
                            <strong>Timed Quiz Notice:</strong> Once you start, a countdown timer of <strong>{quizTimeMinutes} minutes</strong> will begin. Stay focused so you don&apos;t run out of time!
                        </p>
                    </div>
                    <button
                        onClick={() => onStartQuiz()}
                        className="btn btn-primary w-full py-3 mt-2 flex items-center justify-center gap-2 cursor-pointer font-bold"
                    >
                        Start Quiz <ChevronRight className="size-4" />
                    </button>
                </div>
            </div>
        );
    }

    const currentSlide = slides[currentSlideIndex];
    const progressPercent = ((currentSlideIndex + 1) / slides.length) * 100;

    const getBuddyComment = () => {
        if (!currentSlide) return "Let's learn together!";
        switch (currentSlide.type) {
            case 'intro':
                return "Let's read this introduction first to get a quick overview!";
            case 'definition':
                return `Here's an important key term: "${currentSlide.data.term}". Let's check out its definition and examples!`;
            case 'refresher':
                return "Time for a quick refresher! Try to answer this question to check your understanding. You've got this!";
            case 'summary':
                return "Amazing! Here is a summary of what we just covered. Let's read through the main points to wrap up!";
            case 'completed':
                return "Perfect! We've completed the study slides. Now, let's start the quiz to test your mastery!";
            default:
                return "Let's keep going, you are doing awesome!";
        }
    };

    return (
        <div
            className="min-h-screen w-full flex flex-col items-center p-3 sm:p-6 md:p-12 relative overflow-y-auto select-none fade-in pb-16"
            style={{ background: 'var(--bg-main)' }}
        >
            {/* Ambient blurs */}
            <div className="absolute -bottom-48 left-1/2 -translate-x-1/2 size-96 rounded-full blur-[160px] pointer-events-none" style={{ background: 'rgba(17,66,142,0.10)' }} />
            <div className="absolute -top-48 right-1/4 size-80 rounded-full blur-[160px] pointer-events-none" style={{ background: 'rgba(160,19,34,0.07)' }} />

            {/* Header controls */}
            <div className="w-full max-w-4xl flex items-center justify-between mb-4 sm:mb-6 mt-2 sm:mt-8 relative z-10">
                <button
                    onClick={onBack}
                    className="flex items-center gap-1.5 px-3 py-1.5 glass-panel rounded-full text-[var(--text-muted)] hover:text-[var(--text-main)] transition-all font-semibold text-xs cursor-pointer"
                >
                    <ArrowLeft className="size-3.5" strokeWidth={2.5} />
                    Exit Lesson
                </button>
                <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-white font-bold text-xs ${accentClass}`}>
                    {isMath ? <Calculator className="size-3.5" /> : <BookOpen className="size-3.5" />}
                    {subject} · Grade {gradeLevel}
                </div>
            </div>

            {/* Two-column layout on desktop: Slide Viewer + Buddy Mascot */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-6 sm:gap-8 w-full max-w-4xl relative z-10 flex-1 justify-center">
                {/* Left/Main Column: Slide Viewer */}
                <div className="flex-1 w-full flex flex-col gap-4 sm:gap-6 max-w-2xl justify-center">
                {/* Step indicator progress bar */}
                <div className="flex flex-col gap-2">
                    <div className="flex justify-between items-center text-xs font-bold text-[var(--text-muted)]">
                        <span className="uppercase tracking-widest text-[10px] truncate max-w-[200px]">{topic}</span>
                        <span>Slide {currentSlideIndex + 1} of {slides.length}</span>
                    </div>
                    <div className="h-3 w-full bg-zinc-200/60 rounded-full overflow-hidden p-0.5 border border-zinc-300/10">
                        <div
                            className={`h-full rounded-full transition-all duration-300 ${accentClass}`}
                            style={{ width: `${progressPercent}%` }}
                        />
                    </div>
                </div>

                {/* Card Container with slide animations */}
                <div className="glass-panel rounded-2xl sm:rounded-[32px] p-4 sm:p-7 md:p-9 border border-[var(--border-color)] flex flex-col gap-5 min-h-[380px] justify-between relative shadow-lg">
                    {/* Read Aloud Button */}
                    <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
                        <button
                            type="button"
                            onClick={toggleSpeech}
                            className={`px-3 py-1 text-xs font-bold rounded-full border transition-all cursor-pointer flex items-center gap-1.5 ${isSpeaking 
                                ? 'bg-purple-500/20 border-purple-400 text-purple-700 dark:text-purple-300 font-bold scale-105' 
                                : 'bg-[var(--bg-main)] border-[var(--border-color)] text-[var(--text-muted)] hover:bg-[var(--bg-card)]'}`}
                        >
                            {isSpeaking ? <Square className="size-3 fill-current" /> : <Volume2 className="size-3" />}
                            <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                        </button>
                    </div>

                    {/* Slide Content Dispatcher */}
                    <div className="flex-1 pr-14 sm:pr-16">
                        {currentSlide.type === 'intro' && (
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center gap-2.5">
                                    <div className={`p-2.5 rounded-2xl ${accentClass}`}>
                                        <AlignLeft className="size-5 text-white" />
                                    </div>
                                    <h2 className="font-extrabold text-[var(--text-main)] text-lg">{currentSlide.title}</h2>
                                </div>
                                {currentSlide.data.competencyId && studyContent?.competencies && (() => {
                                    const matched = studyContent.competencies.find(c => c.id === currentSlide.data.competencyId);
                                    if (!matched) return null;
                                    return (
                                        <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--text-muted)] bg-[var(--bg-main)]/70 border border-[var(--border-color)] rounded-xl px-3 py-1.5">
                                            <Target className={`size-3.5 shrink-0 ${accentText}`} />
                                            <span className="truncate">Goal {matched.id}: {matched.description}</span>
                                        </div>
                                    );
                                })()}
                                <p className="text-[var(--text-main)] text-sm sm:text-base leading-relaxed font-medium mt-2 max-w-prose">
                                    {currentSlide.data}
                                </p>
                                {studyContent?.competencies && studyContent.competencies.length > 0 && (
                                    <div className={`rounded-2xl p-4 border ${accentBorder} ${accentBg} flex flex-col gap-2.5 mt-2`}>
                                        <div className="flex items-center gap-2">
                                            <Target className={`size-4 shrink-0 ${accentText}`} />
                                            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-main)]">
                                                Lesson Goals (Expected Outcomes)
                                            </span>
                                        </div>
                                        <ul className="flex flex-col gap-2">
                                            {studyContent.competencies.map((comp) => (
                                                <li key={comp.id} className="flex items-start gap-2 text-xs sm:text-sm text-[var(--text-main)]">
                                                    <span className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-extrabold text-white ${accentClass}`}>
                                                        {comp.id}
                                                    </span>
                                                    <div className="flex-1">
                                                        <span className="font-medium leading-relaxed">{comp.description}</span>
                                                        {(comp.melcCode || comp.bloomLevel) && (
                                                            <div className="flex items-center gap-2 mt-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                                                                {comp.melcCode && <span>MELC: {comp.melcCode}</span>}
                                                                {comp.bloomLevel && <span>Level: {comp.bloomLevel}</span>}
                                                            </div>
                                                        )}
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                {studyContent?.prerequisites && studyContent.prerequisites.length > 0 && (
                                    <div className="flex items-center gap-2 flex-wrap mt-1">
                                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                                            Builds on:
                                        </span>
                                        {studyContent.prerequisites.map((pre, pIdx) => (
                                            <span key={pIdx} className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                                {pre}
                                            </span>
                                        ))}
                                    </div>
                                )}
                                {currentSlide.imageUrl && (
                                    <div className="w-full max-h-[220px] rounded-2xl overflow-hidden bg-[var(--bg-main)] border border-[var(--border-color)] flex items-center justify-center p-3 mt-4">
                                        <img 
                                            src={currentSlide.imageUrl} 
                                            alt="Visualization" 
                                            className="max-h-[190px] w-auto object-contain rounded-lg shadow-sm"
                                            onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = 'none'; }}
                                        />
                                    </div>
                                )}
                            </div>
                        )}

                        {currentSlide.type === 'definition' && (
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center gap-2.5">
                                    <div className={`p-2.5 rounded-2xl ${accentClass}`}>
                                        <Lightbulb className="size-5 text-white" />
                                    </div>
                                    <h2 className="font-extrabold text-[var(--text-main)] text-lg">{currentSlide.title}</h2>
                                </div>
                                {currentSlide.data.competencyId && studyContent?.competencies && (() => {
                                    const matched = studyContent.competencies.find(c => c.id === currentSlide.data.competencyId);
                                    if (!matched) return null;
                                    return (
                                        <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--text-muted)] bg-[var(--bg-main)]/70 border border-[var(--border-color)] rounded-xl px-3 py-1.5">
                                            <Target className={`size-3.5 shrink-0 ${accentText}`} />
                                            <span className="truncate">Goal {matched.id}: {matched.description}</span>
                                        </div>
                                    );
                                })()}
                                <div className={`rounded-2xl p-5 border mt-2 ${accentBorder} ${accentBg} flex flex-col gap-2`}>
                                    <p className={`font-extrabold text-lg ${accentText}`}>{currentSlide.data.term}</p>
                                    <p className="text-[var(--text-main)] text-sm sm:text-base leading-relaxed font-medium max-w-prose">
                                        {currentSlide.data.definition}
                                    </p>
                                </div>
                                {currentSlide.imageUrl && (
                                    <div className="w-full max-h-[220px] rounded-2xl overflow-hidden bg-[var(--bg-main)] border border-[var(--border-color)] flex items-center justify-center p-3 mt-2">
                                        <img 
                                            src={currentSlide.imageUrl} 
                                            alt="Concept Visualization" 
                                            className="max-h-[190px] w-auto object-contain rounded-lg shadow-sm"
                                            onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = 'none'; }}
                                        />
                                    </div>
                                )}
                                {currentSlide.data.examples && currentSlide.data.examples.length > 0 && (
                                    <div className="flex flex-col gap-2 mt-2">
                                        <span className="text-[10px] font-extrabold text-[var(--text-muted)] uppercase tracking-widest">Examples</span>
                                        <div className="flex flex-col gap-1.5">
                                            {currentSlide.data.examples.map((ex: string, eIdx: number) => (
                                                <div key={eIdx} className="flex items-start gap-2 bg-[var(--bg-main)]/60 border border-[var(--border-color)] p-2 rounded-xl">
                                                    <ChevronRight className={`size-4 mt-0.5 shrink-0 ${accentText}`} />
                                                    <span className="text-xs sm:text-sm text-[var(--text-muted)] font-bold">{ex}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {currentSlide.type === 'refresher' && (
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2.5 rounded-2xl bg-amber-500 text-white">
                                        <HelpCircle className="size-5" />
                                    </div>
                                    <h2 className="font-extrabold text-[var(--text-main)] text-lg">{currentSlide.title}</h2>
                                </div>
                                {currentSlide.data.competencyId && studyContent?.competencies && (() => {
                                    const matched = studyContent.competencies.find(c => c.id === currentSlide.data.competencyId);
                                    if (!matched) return null;
                                    return (
                                        <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--text-muted)] bg-[var(--bg-main)]/70 border border-[var(--border-color)] rounded-xl px-3 py-1.5">
                                            <Target className={`size-3.5 shrink-0 ${accentText}`} />
                                            <span className="truncate">Goal {matched.id}: {matched.description}</span>
                                        </div>
                                    );
                                })()}
                                <p className="text-[var(--text-main)] text-sm sm:text-base font-extrabold leading-snug mt-2">
                                    {currentSlide.data.questionText}
                                </p>
                                
                                <div className="flex flex-col gap-3 mt-3">
                                    {currentSlide.data.options.map((opt: string) => {
                                        const rIdx = currentSlide.refresherIndex ?? 0;
                                        const selected = selectedRefresherOpt[rIdx];
                                        const hasChecked = refresherChecked[rIdx];
                                        const isOptSelected = selected === opt;
                                        
                                        let optClass = "border-[var(--border-color)] text-[var(--text-main)] bg-[var(--bg-card)] hover:bg-[var(--bg-main)] hover:scale-[1.01] hover:-translate-y-0.5 active:scale-[0.98] active:translate-y-0";
                                        if (hasChecked) {
                                            if (opt === currentSlide.data.correctAnswer) {
                                                optClass = "bg-emerald-500/15 border-emerald-400 text-emerald-700 dark:text-emerald-300 font-extrabold";
                                            } else if (isOptSelected) {
                                                optClass = "bg-rose-500/15 border-rose-400 text-rose-700 dark:text-rose-300 font-bold";
                                            } else {
                                                optClass = "border-[var(--border-color)] text-[var(--text-muted)] bg-[var(--bg-card)]/40 opacity-50";
                                            }
                                        } else if (isOptSelected) {
                                            optClass = "bg-amber-500/15 border-amber-400 text-amber-700 dark:text-amber-300 font-bold";
                                        }

                                        return (
                                            <button
                                                key={opt}
                                                type="button"
                                                disabled={hasChecked}
                                                onClick={() => {
                                                    setSelectedRefresherOpt(prev => ({ ...prev, [rIdx]: opt }));
                                                }}
                                                className={`py-3.5 px-5 rounded-2xl border text-sm font-bold text-left transition-all duration-200 ${optClass} ${!hasChecked && 'cursor-pointer'}`}
                                            >
                                                {opt}
                                            </button>
                                        );
                                    })}
                                </div>

                                {refresherChecked[currentSlide.refresherIndex ?? 0] && (
                                    <div className={`mt-2 p-4 rounded-2xl border text-xs sm:text-sm leading-relaxed flex items-start gap-2.5 ${
                                        selectedRefresherOpt[currentSlide.refresherIndex ?? 0] === currentSlide.data.correctAnswer
                                            ? 'bg-emerald-50/50 border-emerald-200 text-emerald-800' 
                                            : 'bg-rose-50/50 border-rose-200 text-rose-800'
                                    }`}>
                                        {selectedRefresherOpt[currentSlide.refresherIndex ?? 0] === currentSlide.data.correctAnswer ? (
                                            <CheckCircle2 className="size-5 shrink-0 text-emerald-600 mt-0.5" />
                                        ) : (
                                            <XCircle className="size-5 shrink-0 text-rose-600 mt-0.5" />
                                        )}
                                        <div>
                                            <p className="font-extrabold mb-1">
                                                {selectedRefresherOpt[currentSlide.refresherIndex ?? 0] === currentSlide.data.correctAnswer ? 'Correct!' : 'Keep learning!'}
                                            </p>
                                            <p className="font-medium text-zinc-600">{currentSlide.data.explanation}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {currentSlide.type === 'summary' && (
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center gap-2.5">
                                    <div className={`p-2.5 rounded-2xl ${accentClass}`}>
                                        <ListChecks className="size-5 text-white" />
                                    </div>
                                    <h2 className="font-extrabold text-[var(--text-main)] text-lg">{currentSlide.title}</h2>
                                </div>
                                {currentSlide.data.competencyId && studyContent?.competencies && (() => {
                                    const matched = studyContent.competencies.find(c => c.id === currentSlide.data.competencyId);
                                    if (!matched) return null;
                                    return (
                                        <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--text-muted)] bg-[var(--bg-main)]/70 border border-[var(--border-color)] rounded-xl px-3 py-1.5">
                                            <Target className={`size-3.5 shrink-0 ${accentText}`} />
                                            <span className="truncate">Goal {matched.id}: {matched.description}</span>
                                        </div>
                                    );
                                })()}
                                <ul className="flex flex-col gap-3.5 mt-3">
                                    {currentSlide.data.map((point: string, idx: number) => (
                                        <li key={idx} className="flex items-start gap-3 bg-[var(--bg-main)]/50 border border-[var(--border-color)] p-3 rounded-2xl">
                                            <div className={`mt-1.5 size-2 rounded-full shrink-0 ${accentClass}`} />
                                            <span className="text-sm text-[var(--text-muted)] font-semibold leading-relaxed">{point}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {currentSlide.type === 'completed' && (
                            <div className="flex flex-col items-center text-center justify-center gap-5 mt-6 py-4">
                                <div className="size-16 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500 animate-bounce">
                                    <CheckCircle2 className="size-10" />
                                </div>
                                <div className="flex flex-col gap-2">
                                    <h2 className="font-black text-2xl text-[var(--text-main)] flex items-center gap-1.5 justify-center">
                                        You are Ready! <Sparkles className="size-5 text-amber-500" />
                                    </h2>
                                    <p className="text-sm text-[var(--text-muted)] font-semibold max-w-sm leading-relaxed">
                                        You completed all interactive checkpoints in the guide. Good luck on your Diagnostic challenge!
                                    </p>
                                </div>
                                <div className="w-full max-w-md rounded-2xl p-4 bg-amber-500/10 border border-amber-500/25 flex items-start gap-3 text-left">
                                    <Clock className="size-5 text-amber-500 shrink-0 mt-0.5" />
                                    <div className="flex flex-col gap-0.5">
                                        <span className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                                            Timed Quiz Notice ({quizTimeMinutes} Minutes)
                                        </span>
                                        <p className="text-xs text-[var(--text-main)] leading-relaxed">
                                            Once you click <strong>Start Quiz</strong>, a countdown timer of <strong>{quizTimeMinutes} minutes</strong> will begin. Stay focused so you don&apos;t run out of time!
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Step Navigation Controls */}
                    <div className="flex justify-between items-center gap-4 border-t border-[var(--border-color)] pt-5 mt-5">
                        <button
                            type="button"
                            onClick={() => {
                                if (currentSlideIndex > 0) {
                                    setCurrentSlideIndex(currentSlideIndex - 1);
                                } else {
                                    onBack();
                                }
                            }}
                            className="px-4 py-3 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-main)] glass-panel hover:bg-[var(--bg-main)] border border-[var(--border-color)] rounded-xl transition-all cursor-pointer flex items-center gap-1 active:scale-[0.98]"
                        >
                            <ChevronLeft className="size-4" />
                            Back
                        </button>

                        {currentSlide.type === 'completed' ? (
                            <button
                                type="button"
                                onClick={() => {
                                    const quickCheckByCompetency: Record<string, { correct: number; total: number }> = {};
                                    (studyContent?.refresherQuiz || []).forEach((rq, rIdx) => {
                                        const cid = rq.competencyId;
                                        if (!cid) return;
                                        if (!quickCheckByCompetency[cid]) {
                                            quickCheckByCompetency[cid] = { correct: 0, total: 0 };
                                        }
                                        quickCheckByCompetency[cid].total += 1;
                                        if (refresherChecked[rIdx] && selectedRefresherOpt[rIdx] === rq.correctAnswer) {
                                            quickCheckByCompetency[cid].correct += 1;
                                        }
                                    });
                                    onStartQuiz({ readCompleted: true, quickCheckByCompetency });
                                }}
                                className="px-6 py-3 text-sm font-extrabold text-white bg-gradient-to-r from-emerald-500 to-[#11428E] hover:opacity-90 rounded-xl shadow-md transition-all flex items-center gap-1.5 active:scale-[0.98] cursor-pointer"
                            >
                                Start Quiz
                                <ChevronRight className="size-4" />
                            </button>
                        ) : currentSlide.type === 'refresher' ? (
                            (() => {
                                const rIdx = currentSlide.refresherIndex ?? 0;
                                const selected = selectedRefresherOpt[rIdx];
                                const hasChecked = refresherChecked[rIdx];
                                
                                if (!hasChecked) {
                                    return (
                                        <button
                                            type="button"
                                            disabled={!selected}
                                            onClick={() => {
                                                setRefresherChecked(prev => ({ ...prev, [rIdx]: true }));
                                                try {
                                                    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
                                                    if (AudioContextClass) {
                                                        const ctx = new AudioContextClass();
                                                        setTimeout(() => ctx.close(), 1000);
                                                        const now = ctx.currentTime;
                                                        
                                                        if (selected === currentSlide.data.correctAnswer) {
                                                            const playNote = (freq: number, startTime: number, duration: number) => {
                                                                const osc = ctx.createOscillator();
                                                                const gain = ctx.createGain();
                                                                osc.type = 'triangle';
                                                                osc.frequency.setValueAtTime(freq, startTime);
                                                                gain.gain.setValueAtTime(0, startTime);
                                                                gain.gain.linearRampToValueAtTime(0.12, startTime + 0.05);
                                                                gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
                                                                osc.connect(gain);
                                                                gain.connect(ctx.destination);
                                                                osc.start(startTime);
                                                                osc.stop(startTime + duration);
                                                            };
                                                            playNote(659.25, now, 0.3);        // E5
                                                            playNote(880.00, now + 0.08, 0.4);  // A5
                                                            playNote(1046.50, now + 0.16, 0.5); // C6
                                                        } else {
                                                            const playBuzz = (startFreq: number, endFreq: number, startTime: number, duration: number) => {
                                                                const osc = ctx.createOscillator();
                                                                const gain = ctx.createGain();
                                                                osc.type = 'triangle';
                                                                osc.frequency.setValueAtTime(startFreq, startTime);
                                                                osc.frequency.linearRampToValueAtTime(endFreq, startTime + duration);
                                                                gain.gain.setValueAtTime(0, startTime);
                                                                gain.gain.linearRampToValueAtTime(0.08, startTime + 0.03);
                                                                gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
                                                                osc.connect(gain);
                                                                gain.connect(ctx.destination);
                                                                osc.start(startTime);
                                                                osc.stop(startTime + duration);
                                                            };
                                                            playBuzz(220, 147, now, 0.15); // A3 to D3
                                                            playBuzz(196, 131, now + 0.10, 0.25); // G3 to C3
                                                        }
                                                    }
                                                } catch (e) {}
                                            }}
                                            className={`px-5 py-3 text-xs font-bold text-white rounded-xl transition-all flex items-center gap-1 active:scale-[0.98] ${
                                                !selected
                                                    ? 'bg-amber-300 cursor-not-allowed'
                                                    : 'bg-amber-500 hover:bg-amber-600 cursor-pointer'
                                            }`}
                                        >
                                            Check Answer
                                            <ChevronRight className="size-4" />
                                        </button>
                                    );
                                } else {
                                    return (
                                        <button
                                            type="button"
                                            onClick={() => setCurrentSlideIndex(currentSlideIndex + 1)}
                                            className={`px-5 py-3 text-xs font-bold text-white rounded-xl transition-all flex items-center gap-1 active:scale-[0.98] cursor-pointer ${accentClass}`}
                                        >
                                            Next Slide
                                            <ChevronRight className="size-4" />
                                        </button>
                                    );
                                }
                            })()
                        ) : (
                            <button
                                type="button"
                                onClick={() => setCurrentSlideIndex(currentSlideIndex + 1)}
                                className={`px-5 py-3 text-xs font-bold text-white rounded-xl transition-all flex items-center gap-1 active:scale-[0.98] cursor-pointer ${accentClass}`}
                            >
                                Next Slide
                                <ChevronRight className="size-4" />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Right/Sidebar Column: Buddy Mascot */}
            {avatarEmoji && (
                <div className="w-full lg:w-56 shrink-0 flex flex-row lg:flex-col items-center lg:items-stretch gap-4 bg-[var(--bg-card)]/80 border border-[var(--border-color)] p-5 rounded-3xl backdrop-blur-md shadow-md lg:self-center">
                    <div className="relative size-16 lg:size-20 flex items-center justify-center bg-[var(--bg-main)] border border-[var(--border-color)] rounded-2xl shadow-sm shrink-0 self-center">
                        <span className="text-4xl lg:text-5xl">{avatarEmoji}</span>
                        {outfitEmoji && (
                            <span className="absolute -top-2 -right-2 text-xl lg:text-2xl drop-shadow-md">
                                {outfitEmoji}
                            </span>
                        )}
                    </div>
                    <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                        <span className="text-[10px] font-black text-[var(--text-muted)] uppercase tracking-widest text-center lg:text-left">Study Buddy</span>
                        <div className={`relative border p-3.5 rounded-2xl text-[12px] font-bold leading-relaxed shadow-sm ${
                            isMath 
                                ? 'bg-sky-500/10 border-sky-500/20 text-sky-700 dark:text-sky-300' 
                                : 'bg-purple-500/10 border-purple-500/20 text-purple-700 dark:text-purple-300'
                        }`}>
                            <div className={`hidden lg:block absolute -left-1.5 top-7 w-3 h-3 border-l border-b rotate-45 transform ${
                                isMath 
                                    ? 'bg-sky-50 dark:bg-sky-950 border-sky-200 dark:border-sky-800' 
                                    : 'bg-purple-50 dark:bg-purple-950 border-purple-200 dark:border-purple-800'
                            }`} />
                            <p className="text-center lg:text-left">{getBuddyComment()}</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    </div>
    );
};
