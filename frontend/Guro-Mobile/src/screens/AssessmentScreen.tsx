/**
 * AssessmentScreen.tsx
 * GURO Design System — fully themed assessment / quiz screen.
 * All logic (question loading, shuffling, handleOptionSelect, handleSubmit,
 * handleNext, score tracking, recordProgress, bilingual feedback,
 * forcedBilingual toggle) is preserved unchanged.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Modal,
  PanResponder,
  Animated,
  LayoutAnimation,
  Alert,
  Image,
} from 'react-native';
import {
  Trophy,
  Calculator,
  BookOpen,
  Download,
  CheckCircle2,
  XCircle,
  Award,
  Lock,
  Flame,
  Square,
  Volume2,
  Check,
  X,
  Inbox,
  ChevronDown,
  ChevronUp,
  WifiOff,
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  Trash2,
  Lightbulb,
  Target,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  BarChart3,
  Rocket,
  Clock,
} from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { useAppStore, Question } from '../store/useAppStore';
import itemBankData from '../../assets/item_bank.json';
import { shuffle, MASTERY_THRESHOLD, evaluateRemediationRouting, resolveAdaptiveTier } from '../utils/engine';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import Svg, { Path, Circle } from 'react-native-svg';

// ── Design System ──────────────────────────────────────────────────────────────
import { Colors } from '../theme/colors';
import { Fonts, FontSizes } from '../theme/typography';
import { Spacing, Radius } from '../theme/spacing';
import { GlassCard } from '../components/ui/GlassCard';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { Badge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ConfettiEffect } from '../components/ui/ConfettiEffect';
import { playCorrectSound, playIncorrectSound, playFanfareSound } from '../utils/soundEffects';
import { styles } from '../styles/AssessmentScreen.styles';


// ─────────────────────────────────────────────────────────────────────────────

type Props = NativeStackScreenProps<RootStackParamList, 'Assessment'>;

const getSlicePath = (index: number, total: number) => {
  const radius = 95;
  const center = 100;
  const startAngle = (index * 360) / total - 90;
  const endAngle = ((index + 1) * 360) / total - 90;
  
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const x1 = center + radius * Math.cos(rad(startAngle));
  const y1 = center + radius * Math.sin(rad(startAngle));
  const x2 = center + radius * Math.cos(rad(endAngle));
  const y2 = center + radius * Math.sin(rad(endAngle));
  
  const largeArc = 0;
  return `M ${center} ${center} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
};

const matchColors = [
  { bg: 'rgba(6, 182, 212, 0.08)', border: '#06B6D4', text: '#0891B2', badgeBg: 'rgba(6, 182, 212, 0.15)' },
  { bg: 'rgba(217, 70, 239, 0.08)', border: '#D946EF', text: '#C026D3', badgeBg: 'rgba(217, 70, 239, 0.15)' },
  { bg: 'rgba(245, 158, 11, 0.08)', border: '#F59E0B', text: '#D97706', badgeBg: 'rgba(245, 158, 11, 0.15)' },
  { bg: 'rgba(244, 63, 94, 0.08)', border: '#F43F5E', text: '#E11D48', badgeBg: 'rgba(244, 63, 94, 0.15)' },
  { bg: 'rgba(16, 185, 129, 0.08)', border: '#10B981', text: '#059669', badgeBg: 'rgba(16, 185, 129, 0.15)' },
];

export const normalizeQuestion = (raw: any, index: number = 0): Question => {
  if (!raw || typeof raw !== 'object') {
    return {
      id: `q-${index}-${Date.now()}`,
      questionText: 'Question not available',
      options: ['True', 'False'],
      correctAnswer: 'True',
      feedback: { en: 'No feedback available.', fil: 'Walang paliwanag.' },
      type: 'multiple-choice',
    };
  }

  const id = String(raw.id || `q-${index}-${Date.now()}`);
  const questionText = String(
    raw.questionText !== undefined && raw.questionText !== null
      ? raw.questionText
      : (raw.question !== undefined && raw.question !== null ? raw.question : (raw.prompt || raw.text || ''))
  ).trim();

  let options: string[] = [];
  if (Array.isArray(raw.options) && raw.options.length > 0) {
    options = raw.options.map((opt: any) => String(opt).trim());
  } else if (raw.choices && Array.isArray(raw.choices)) {
    options = raw.choices.map((opt: any) => String(opt).trim());
  } else if (raw.type === 'true-false') {
    options = ['True', 'False'];
  } else {
    options = ['Option A', 'Option B', 'Option C', 'Option D'];
  }

  const correctAnswer = String(
    raw.correctAnswer !== undefined && raw.correctAnswer !== null
      ? raw.correctAnswer
      : (raw.answer !== undefined && raw.answer !== null ? raw.answer : (options[0] || ''))
  ).trim();

  let feedback = raw.feedback;
  if (!feedback && raw.explanation) {
    feedback = {
      en: typeof raw.explanation === 'string' ? raw.explanation : JSON.stringify(raw.explanation),
      fil: typeof raw.explanation === 'string' ? raw.explanation : JSON.stringify(raw.explanation),
    };
  } else if (typeof feedback === 'string') {
    feedback = { en: feedback, fil: feedback };
  } else if (!feedback || typeof feedback !== 'object') {
    feedback = { en: 'Good effort!', fil: 'Magaling na pagsisikap!' };
  }

  let type = raw.type;
  if (!type || type === 'multiple-choice') {
    if (raw.matchingPairs && Object.keys(raw.matchingPairs).length > 0) {
      type = 'drag-drop-matching';
    } else if (
      questionText.includes('[[blank]]') ||
      questionText.includes('____') ||
      questionText.includes('______')
    ) {
      type = 'fill-in-the-blank';
    } else if (
      options.length === 2 &&
      ((options[0] === 'True' && options[1] === 'False') ||
        (options[0] === 'False' && options[1] === 'True'))
    ) {
      type = 'true-false';
    } else {
      type = 'multiple-choice';
    }
  }

  return {
    ...raw,
    id,
    questionText,
    question: questionText,
    options,
    correctAnswer,
    answer: correctAnswer,
    feedback,
    explanation: typeof feedback === 'object' && feedback ? feedback.en : String(feedback || ''),
    type,
    matchingPairs: raw.matchingPairs || undefined,
    imageUrl: raw.imageUrl || raw.image_url || undefined,
  };
};

export const isQuestionAnswerCorrect = (selected: string | null, q: any): boolean => {
  if (!selected || !q) return false;
  const target = (q.correctAnswer ?? q.answer ?? '').toString().trim();
  return selected.trim().toLowerCase() === target.toLowerCase();
};

export function AssessmentScreen({ route, navigation }: Props) {
  const { subject, gradeLevel, topic, assessmentType = 'practice' } = route.params;
  const studyCheckpoints = (route.params as any)?.studyCheckpoints as
    | { readCompleted?: boolean; quickCheckByCompetency?: Record<string, { correct: number; total: number }> }
    | undefined;

  // ── Store ──────────────────────────────────────────────────────────────────
  const itemBank = useAppStore((state) => state.itemBank);
  const addLog = useAppStore((state) => state.addLog);
  const recordProgress = useAppStore((state) => state.recordProgress);
  const studentProgress = useAppStore((state) => state.studentProgress) || [];
  const preTestLog = Array.isArray(studentProgress)
    ? studentProgress.find(
        (p) => p.subject === subject && p.gradeLevel === gradeLevel && p.topic === topic && p.assessmentType === 'pre-test'
      )
    : undefined;

  const adaptiveTiers = useAppStore((state) => state.adaptiveTiers || {});
  const subjectTiers = useAppStore((state) => state.subjectTiers || {});
  const topicKey = `${subject}_${gradeLevel}_${topic}`;
  const currentTier = resolveAdaptiveTier(adaptiveTiers, subjectTiers, subject, gradeLevel, topic);

  // ── Active-minutes tracker ─────────────────────────────────────────────────
  useEffect(() => {
    const interval = setInterval(() => {
      useAppStore.getState().trackActiveMinutes(0.25);
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  // ── Question loading ───────────────────────────────────────────────────────
  const getQuestions = (): Question[] => {
    const effectiveBank = itemBank || (itemBankData as any);
    if (!effectiveBank) return [];

    // 1. Subject lookup with aliases and case-insensitivity
    let subjectKey = subject;
    if (!effectiveBank[subjectKey]) {
      const foundKey = Object.keys(effectiveBank).find(
        (k) => k.toLowerCase() === subject.toLowerCase()
      );
      if (foundKey) {
        subjectKey = foundKey;
      } else if (subject.toLowerCase().includes('math')) {
        subjectKey = Object.keys(effectiveBank).find((k) => k.toLowerCase().includes('math')) || subject;
      } else if (subject.toLowerCase().includes('eng')) {
        subjectKey = Object.keys(effectiveBank).find((k) => k.toLowerCase().includes('eng')) || subject;
      } else if (subject.toLowerCase().includes('sci')) {
        subjectKey = Object.keys(effectiveBank).find((k) => k.toLowerCase().includes('sci')) || subject;
      }
    }
    const subjectData = effectiveBank[subjectKey];
    if (!subjectData) return [];

    // 2. Grade lookup
    const gradeKey = gradeLevel.toString();
    const gradeData = subjectData[gradeKey] || subjectData[parseInt(gradeKey, 10)];
    if (!gradeData) return [];

    // 3. Topic lookup with case-insensitivity
    let topicData = gradeData[topic];
    if (!topicData) {
      const cleanTopic = topic.trim().toLowerCase();
      const foundTopicKey = Object.keys(gradeData).find(
        (k) => k.trim().toLowerCase() === cleanTopic
      );
      if (foundTopicKey) {
        topicData = gradeData[foundTopicKey];
      }
    }
    if (!topicData) return [];

    const candidateQuestions: any[] = [];

    // Check direct questions array
    if (Array.isArray(topicData.questions) && topicData.questions.length > 0) {
      candidateQuestions.push(...topicData.questions);
    } else if (Array.isArray(topicData) && topicData.length > 0) {
      candidateQuestions.push(...topicData);
    }

    // Check current tier
    const diffData = topicData[currentTier];
    if (diffData) {
      if (Array.isArray(diffData)) {
        candidateQuestions.push(...diffData);
      } else if (typeof diffData === 'object') {
        Object.keys(diffData).forEach((cat) => {
          if (Array.isArray(diffData[cat])) {
            candidateQuestions.push(...diffData[cat]);
          }
        });
      }
    }

    // If candidateQuestions has fewer than 5 items, gather only from allowed adjacent tiers
    // (Easy students are shielded from Difficult questions so they stay in their accessible level)
    if (candidateQuestions.length < 5) {
      const allTiers = ['Easy', 'Average', 'Difficult'];
      const fallbackOrder =
        currentTier === 'Easy'
          ? ['Average']
          : currentTier === 'Average'
          ? ['Easy', 'Difficult']
          : ['Average', 'Easy'];

      fallbackOrder.forEach((tier) => {
        if (candidateQuestions.length >= 5) return;
        const tierNode = topicData[tier];
        if (!tierNode) return;
        if (Array.isArray(tierNode)) {
          candidateQuestions.push(...tierNode);
        } else if (typeof tierNode === 'object') {
          Object.keys(tierNode).forEach((cat) => {
            if (Array.isArray(tierNode[cat])) {
              candidateQuestions.push(...tierNode[cat]);
            }
          });
        }
      });

      // Also gather from any other keys (excluding studyContent, questions, and tier keys)
      if (candidateQuestions.length < 5) {
        Object.keys(topicData).forEach((key) => {
          if (key === 'studyContent' || key === 'questions' || allTiers.includes(key)) return;
          const extraNode = topicData[key];
          if (Array.isArray(extraNode)) {
            candidateQuestions.push(...extraNode);
          } else if (extraNode && typeof extraNode === 'object') {
            Object.keys(extraNode).forEach((cat) => {
              if (Array.isArray(extraNode[cat])) {
                candidateQuestions.push(...extraNode[cat]);
              }
            });
          }
        });
      }
    }

    // Deduplicate and normalize
    const seen = new Set<string>();
    const uniqueQuestions: Question[] = [];
    candidateQuestions.forEach((q, idx) => {
      const norm = normalizeQuestion(q, idx);
      const key = norm.id || norm.questionText;
      if (!seen.has(key) && norm.questionText.length > 0) {
        seen.add(key);
        uniqueQuestions.push(norm);
      }
    });

    return uniqueQuestions;
  };

  const [questions, setQuestions] = useState<Question[]>(() => {
    const rawQuestions = getQuestions();
    return shuffle(rawQuestions).map((q) => ({
      ...q,
      options: shuffle(q.options || []),
    }));
  });

  // Re-populate questions if itemBank loads asynchronously
  useEffect(() => {
    if (questions.length === 0) {
      const rawQuestions = getQuestions();
      if (rawQuestions.length > 0) {
        setQuestions(
          shuffle(rawQuestions).map((q) => ({
            ...q,
            options: shuffle(q.options || []),
          }))
        );
      }
    }
  }, [itemBank]);

  // ── Quiz state ─────────────────────────────────────────────────────────────
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const showQuizAnswers = useAppStore((state) => state.showQuizAnswers ?? true);
  const [showAnswerReview, setShowAnswerReview] = useState(false);
  const [levelUpLevel, setLevelUpLevel] = useState<number | null>(null);
  const [shadedSlices, setShadedSlices] = useState<number[]>([]);
  const [foundationalReviewTarget, setFoundationalReviewTarget] = useState<{ targetLesson: { topic: string; grade: number; subject?: string }; topicKey: string } | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);

  // ── Quiz Countdown Timer ────────────────────────────────────────────────────
  const initialQuizDuration = Math.min(900, Math.max(180, (questions.length || 5) * 60));
  const [timeRemainingSeconds, setTimeRemainingSeconds] = useState<number>(initialQuizDuration);
  const startTimeRef = useRef<number>(Date.now());
  const timerSubmittedRef = useRef<boolean>(false);

  interface AnswerLogEntry {
    questionText: string;
    selectedOption: string;
    correctAnswer: string;
    explanation: string;
    isCorrect: boolean;
    competencyId?: string;
  }
  const [answerLog, setAnswerLog] = useState<AnswerLogEntry[]>([]);

  const currentQuestion = (questions[currentIndex] || null) as any;

  // ── Matching challenge states ────────────────────────────────────────────────
  const [currentMatches, setCurrentMatches] = useState<Record<string, string>>({});
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [rightOptionsShuffled, setRightOptionsShuffled] = useState<string[]>([]);
  const [leftOptionsShuffled, setLeftOptionsShuffled] = useState<string[]>([]);

  // ── Bubbly Spelling (letter-pop) states ──────────────────────────────────────
  const [spelledLetters, setSpelledLetters] = useState<string[]>([]);
  const [letterPool, setLetterPool] = useState<Array<{ id: string; letter: string; selected: boolean }>>([]);

  // ── Swipe Card pan states ──────────────────────────────────────────────────
  const pan = useRef(new Animated.ValueXY()).current;
  
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => {
        const isSwipeType = questions[currentIndex]?.type === 'swipe-card';
        return !isAnswered && !selectedOption && isSwipeType;
      },
      onMoveShouldSetPanResponder: () => {
        const isSwipeType = questions[currentIndex]?.type === 'swipe-card';
        return !isAnswered && !selectedOption && isSwipeType;
      },
      onPanResponderMove: (e, gestureState) => {
        pan.setValue({ x: gestureState.dx, y: gestureState.dy });
      },
      onPanResponderRelease: (e, gestureState) => {
        const threshold = 100;
        const currentQ = questions[currentIndex];
        if (gestureState.dx > threshold) {
          const rightOpt = currentQ?.options?.[1];
          if (rightOpt) {
            handleOptionSelect(rightOpt);
            Animated.timing(pan, {
              toValue: { x: 320, y: gestureState.dy },
              duration: 200,
              useNativeDriver: false,
            }).start(() => {
              Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
            });
          } else {
            Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
          }
        } else if (gestureState.dx < -threshold) {
          const leftOpt = currentQ?.options?.[0];
          if (leftOpt) {
            handleOptionSelect(leftOpt);
            Animated.timing(pan, {
              toValue: { x: -320, y: gestureState.dy },
              duration: 200,
              useNativeDriver: false,
            }).start(() => {
              Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
            });
          } else {
            Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
          }
        } else {
          Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
        }
      },
    })
  ).current;

  const handleMobileButtonSelect = (option: string, isRight: boolean) => {
    handleOptionSelect(option);
    Animated.timing(pan, {
      toValue: { x: isRight ? 320 : -320, y: 0 },
      duration: 250,
      useNativeDriver: false,
    }).start(() => {
      Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
    });
  };

  useEffect(() => {
    setSelectedLeft(null);
    setCurrentMatches({});
    setShadedSlices([]);
    pan.setValue({ x: 0, y: 0 });
    if (currentQuestion && currentQuestion.type === 'drag-drop-matching' && currentQuestion.matchingPairs) {
      const left = Object.keys(currentQuestion.matchingPairs);
      const right = Object.values(currentQuestion.matchingPairs) as string[];
      setLeftOptionsShuffled([...left].sort(() => Math.random() - 0.5));
      setRightOptionsShuffled([...right].sort(() => Math.random() - 0.5));
    }
    if (currentQuestion && currentQuestion.type === 'letter-pop') {
      const word = (currentQuestion.correctAnswer || '').toUpperCase();
      const chars = word.split('');
      const poolChars = chars.filter((c: string) => c !== ' ');
      
      const shuffled = poolChars
        .map((char: string, index: number) => ({ id: `letter-${char}-${index}-${Math.random().toString(36).substring(2, 5)}`, letter: char, selected: false }))
        .sort(() => Math.random() - 0.5);
      
      setLetterPool(shuffled);
      setSpelledLetters([]);
    }
  }, [currentIndex, currentQuestion]);

  const handleLeftSelect = (item: string) => {
    if (isAnswered) return;
    
    // Tap a matched item to undo/remove it
    if (currentMatches[item]) {
      const nextMatches = { ...currentMatches };
      delete nextMatches[item];
      setCurrentMatches(nextMatches);
      setSelectedOption(null);
      return;
    }

    // Tap selected left item again to deselect
    if (selectedLeft === item) {
      setSelectedLeft(null);
      return;
    }

    setSelectedLeft(item);
  };

  const checkAllMatched = (newMatches: Record<string, string>) => {
    if (currentQuestion && currentQuestion.matchingPairs && Object.keys(newMatches).length === Object.keys(currentQuestion.matchingPairs).length) {
      const isAllCorrect = Object.keys(currentQuestion.matchingPairs).every(
        (key) => newMatches[key] === currentQuestion.matchingPairs?.[key]
      );
      if (isAllCorrect) {
        setSelectedOption(currentQuestion.correctAnswer);
      } else {
        setSelectedOption('Incorrect Matching');
      }
    } else {
      setSelectedOption(null);
    }
  };

  const handleRightSelect = (item: string) => {
    if (isAnswered) return;

    const matchedLeftKey = Object.keys(currentMatches).find(key => currentMatches[key] === item);

    if (!selectedLeft) {
      // Tap matched item to undo/remove it
      if (matchedLeftKey) {
        const nextMatches = { ...currentMatches };
        delete nextMatches[matchedLeftKey];
        setCurrentMatches(nextMatches);
        setSelectedOption(null);
      }
      return;
    }

    // If this right item is already matched to another left item, remove that old match first
    const nextMatches = { ...currentMatches };
    if (matchedLeftKey) {
      delete nextMatches[matchedLeftKey];
    }

    nextMatches[selectedLeft] = item;
    setCurrentMatches(nextMatches);
    setSelectedLeft(null);
    checkAllMatched(nextMatches);
  };

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleOptionSelect = (option: string) => {
    if (isAnswered) return;
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.spring);
    } catch (e) {
      console.warn(e);
    }
    setSelectedOption(option);
  };

  // ── Speech State (must be declared before any early-return to satisfy Rules of Hooks) ──
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      Speech.stop();
    };
  }, []);

  useEffect(() => {
    Speech.stop();
    setIsSpeaking(false);
  }, [currentIndex]);

  // ── Error state: no questions ──────────────────────────────────────────────
  if (questions.length === 0) {
    return (
      <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
        <View style={styles.centeredContainer}>
          <GlassCard style={styles.errorCard}>
            <Inbox size={32} color="#94A3B8" style={{ marginBottom: 12, alignSelf: 'center' }} />
            <Text style={styles.errorTitle}>No Questions Found</Text>
            <Text style={styles.errorBody}>
              There are no questions available for{' '}
              <Text style={styles.errorHighlight}>{topic}</Text> in Grade{' '}
              {gradeLevel} {subject}.
            </Text>
            <SecondaryButton
              label="Go Back"
              onPress={() => navigation.goBack()}
              style={styles.errorBtn}
            />
          </GlassCard>
        </View>
      </SafeAreaView>
    );
  }

  const progress = (currentIndex + (isAnswered ? 1 : 0)) / (questions.length || 1);
  const isLastQuestion = currentIndex + 1 === questions.length;
  const isCorrect = isQuestionAnswerCorrect(selectedOption, currentQuestion);

  // ── Speech Handlers ────────────────────────────────────────────────────────
  const toggleSpeech = () => {
    if (isSpeaking) {
      Speech.stop();
      setIsSpeaking(false);
    } else {
      if (!currentQuestion) return;
      setIsSpeaking(true);
      const optionsText = (currentQuestion.options || [])
        .map((opt: string, idx: number) => `Option ${String.fromCharCode(65 + idx)}: ${opt}`)
        .join('. ');
      const rawQText = String(currentQuestion.questionText || currentQuestion.question || '');
      const cleanQuestionText = rawQText
        .replace(/\[\[blank\]\]/g, ' blank ')
        .replace(/_+/g, ' blank ');
      const textToSpeak = `${cleanQuestionText}. ${optionsText}`;
      const rate = useAppStore.getState().speechRate || 1.0;
      const guide = useAppStore.getState().voiceGuideTheme || 'astronaut';
      let pitch = 1.0;
      if (guide === 'robot') pitch = 0.65;
      else if (guide === 'owl') pitch = 1.25;

      Speech.speak(textToSpeak, {
        rate,
        pitch,
        onDone: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
        onStopped: () => setIsSpeaking(false),
      });
    }
  };

  const handleSubmit = () => {
    if (!selectedOption || isAnswered || !currentQuestion) return;
    const correct = isQuestionAnswerCorrect(selectedOption, currentQuestion);
    if (correct) setScore((prev) => prev + 1);
    Haptics.notificationAsync(
      correct
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Error,
    ).catch(() => {});
    setIsAnswered(true);
    setAnswerLog((prev) => [
      ...prev,
      {
        questionText: currentQuestion.questionText || currentQuestion.question || 'Question',
        selectedOption: selectedOption,
        correctAnswer: currentQuestion.correctAnswer || currentQuestion.answer || '',
        explanation:
          typeof currentQuestion.feedback === 'object' && currentQuestion.feedback !== null
            ? (currentQuestion.feedback.en || currentQuestion.explanation || '')
            : String(currentQuestion.feedback || currentQuestion.explanation || ''),
        isCorrect: correct,
        competencyId: currentQuestion.competencyId,
      },
    ]);
    addLog(`Submitted answer for ${currentQuestion.id || 'question'}. Correct: ${correct}`);

    // Dynamic voice feedback and sound effects
    const soundEnabled = useAppStore.getState().soundEffectsEnabled;
    if (soundEnabled) {
      if (correct) {
        setShowConfetti(true);
        playCorrectSound();
      } else {
        setShowConfetti(false);
        playIncorrectSound();
      }

      // 2. Play speech feedback after a tiny delay so it doesn't overlap the sound effect
      setTimeout(() => {
        const guide = useAppStore.getState().voiceGuideTheme || 'astronaut';
        const rate = useAppStore.getState().speechRate || 1.0;
        let pitch = 1.0;
        let text = '';
        
        if (guide === 'robot') pitch = 0.65;
        else if (guide === 'owl') pitch = 1.25;
        
        if (correct) {
          const successes = ["Excellent!", "Correct!", "Nice job!", "You got it!"];
          text = successes[Math.floor(Math.random() * successes.length)];
        } else {
          const tries = ["Try again next time!", "Let's review this later!", "Keep going, you'll get it!", "Not quite, but good effort!"];
          text = tries[Math.floor(Math.random() * tries.length)];
        }
        
        Speech.stop();
        Speech.speak(text, { rate, pitch });
      }, 300);
    }
  };

  // Finalize quiz results and record progress
  const finishAssessment = (finalScore: number) => {
    const isPerfect = finalScore === questions.length;
    const earnedXP = finalScore * 10 + (isPerfect ? 50 : 0);
    const oldXp = useAppStore.getState().xpPoints || 0;
    const newXp = oldXp + earnedXP;
    const oldLevel = Math.floor(oldXp / 100) + 1;
    const newLevel = Math.floor(newXp / 100) + 1;
    if (newLevel > oldLevel) {
      setLevelUpLevel(newLevel);
    }
    recordProgress({
      subject,
      gradeLevel,
      topic,
      score: finalScore,
      totalQuestions: questions.length,
      difficulty: currentTier,
      assessmentType,
    });

    // Adaptive progression & continuous failure routing
    const percentage = Math.round((finalScore / questions.length) * 100);
    const remediation = evaluateRemediationRouting(percentage, subject, gradeLevel, topic, currentTier);
    
    // Update store active difficulty tier (both per-topic and carried-over subject tier)
    const state = useAppStore.getState();
    let targetTier = remediation.tier;

    if (percentage < 75) {
      let nextFailures = 1;
      if (typeof state.incrementConsecutiveFailures === 'function') {
        nextFailures = state.incrementConsecutiveFailures(topicKey);
      }
      // Step down one tier on repeated borderline failures (2+ times < 75%)
      if (nextFailures >= 2 && targetTier === currentTier && currentTier !== 'Easy') {
        targetTier = currentTier === 'Difficult' ? 'Average' : 'Easy';
      }
      if (nextFailures >= 3 && remediation.targetLesson) {
        setFoundationalReviewTarget({
          targetLesson: remediation.targetLesson,
          topicKey,
        });
      }
    } else {
      if (typeof state.resetConsecutiveFailures === 'function') {
        state.resetConsecutiveFailures(topicKey);
      }
    }

    if (typeof state.setAdaptiveTier === 'function') {
      state.setAdaptiveTier(topicKey, targetTier);
    }
    if (typeof state.setSubjectTier === 'function') {
      state.setSubjectTier(subject, targetTier);
    }
    setQuizFinished(true);
    if (percentage >= MASTERY_THRESHOLD) {
      playFanfareSound();
    }
    addLog(
      `Completed quiz for topic "${topic}". Final Score: ${finalScore}/${questions.length}`,
    );
  };

  // Timer countdown with background/drift check
  useEffect(() => {
    if (quizFinished) return;
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const remaining = Math.max(0, initialQuizDuration - elapsed);
      setTimeRemainingSeconds(remaining);
      if (remaining <= 0 && !timerSubmittedRef.current) {
        timerSubmittedRef.current = true;
        clearInterval(interval);
        Alert.alert('⏱️ Time Up!', 'The countdown timer has expired. Submitting your current answers.');
        finishAssessment(score);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [quizFinished, initialQuizDuration, score]);

  const handleNext = () => {
    setShowConfetti(false);
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex(currentIndex + 1);
      setSelectedOption(null);
      setIsAnswered(false);
      pan.setValue({ x: 0, y: 0 });
    } else {
      finishAssessment(score);
    }
  };

  const handleTryAgain = () => {
    const rawQuestions = getQuestions();
    const shuffled = shuffle(rawQuestions).map((q) => ({
      ...q,
      options: shuffle(q.options),
    }));
    setQuestions(shuffled);
    setCurrentIndex(0);
    setSelectedOption(null);
    setIsAnswered(false);
    setScore(0);
    setQuizFinished(false);
    setShowAnswerReview(false);
    setLevelUpLevel(null);
    setShowConfetti(false);
    setShadedSlices([]);
    setAnswerLog([]);
    setCurrentMatches({});
    setSelectedLeft(null);
    setRightOptionsShuffled([]);
    setLeftOptionsShuffled([]);
    pan.setValue({ x: 0, y: 0 });
    setSpelledLetters([]);
    const nextQ = shuffled[0];
    if (nextQ && (nextQ.type as string) === 'letter-pop') {
      const letters = shuffle((nextQ.correctAnswer || '').replace(/\s+/g, '').split(''));
      setLetterPool(letters.map((char, index) => ({ id: `${char}-${index}-${Math.random()}`, letter: char, selected: false })));
    }
    startTimeRef.current = Date.now();
    setTimeRemainingSeconds(Math.min(900, Math.max(180, (shuffled.length || 5) * 60)));
    timerSubmittedRef.current = false;
  };

  // ── Quiz finished screen ───────────────────────────────────────────────────
  if (quizFinished) {
    const finalScore = score;
    const percentage = Math.round((finalScore / questions.length) * 100);
    const passed = percentage >= MASTERY_THRESHOLD;
    // O2: Check for unsynced progress to show 'not yet sent to teacher' notice
    const unsyncedCount = (useAppStore.getState().studentProgress || []).filter((p) => !p.synced).length;

    return (
      <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
        {passed && <ConfettiEffect active={passed} count={50} />}
        <ScrollView
          contentContainerStyle={styles.finishedScroll}
          showsVerticalScrollIndicator={false}
        >
          <GlassCard style={styles.finishedCard}>
            {/* Celebration header */}
            {passed ? (
              <View style={{ alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Trophy size={48} color="#EAB308" style={{ marginBottom: 4 }} />
                <Badge label="Passed!" variant="success" style={styles.finishedBadge} />
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.sm, color: Colors.success, textAlign: 'center' }}>
                  Amazing work! You passed this topic.
                </Text>
              </View>
            ) : (
              <View style={{ alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <BookOpen size={48} color={Colors.accentPrimary} style={{ marginBottom: 4 }} />
                <Badge label="Keep Practicing" variant="warning" style={styles.finishedBadge} />
              </View>
            )}

            {/* O2: Unsynced score notice — shown when result hasn't reached teacher yet */}
            {unsyncedCount > 0 && (
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: 'rgba(245,158,11,0.08)',
                borderWidth: 1,
                borderColor: 'rgba(245,158,11,0.2)',
                borderRadius: Radius.md,
                padding: Spacing.sm,
                marginBottom: Spacing.sm,
              }}>
                <WifiOff size={14} color={Colors.warning} />
                <Text style={{ flex: 1, fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.warning, lineHeight: 16 }}>
                  Score saved on your device. It will be sent to your teacher once you're back online.
                </Text>
              </View>
            )}

            {/* Assessment Type Indicator Badge */}
            <View style={{ marginBottom: Spacing.xs }}>
              <Badge
                label={
                  assessmentType === 'pre-test'
                    ? 'Diagnostic Pre-Test'
                    : assessmentType === 'post-test'
                    ? 'Summative Post-Test'
                    : 'Practice Quiz'
                }
                variant={
                  assessmentType === 'pre-test'
                    ? 'info'
                    : assessmentType === 'post-test'
                    ? 'success'
                    : 'neutral'
                }
              />
            </View>

            <Text style={styles.finishedTopic}>{topic}</Text>
            <Text style={styles.finishedSubLabel}>
              {subject} · Grade {gradeLevel}
            </Text>

            <View style={styles.scoreRow}>
              <Text style={styles.scoreDisplay}>
                {finalScore}
                <Text style={styles.scoreDivider}>/{questions.length}</Text>
              </Text>
            </View>

            <Text
              style={[
                styles.percentageText,
                { color: passed ? Colors.success : Colors.warning },
              ]}
            >
              {percentage}%
            </Text>

            <View style={styles.progressBarContainer}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${percentage}%` as `${number}%`,
                    backgroundColor: passed ? Colors.success : Colors.warning,
                  },
                ]}
              />
            </View>

            {/* Diagnostic Pre-Test vs Post-Test Growth Banner */}
            {assessmentType === 'pre-test' ? (
              <View
                style={{
                  marginVertical: Spacing.sm,
                  padding: Spacing.md,
                  backgroundColor: 'rgba(6, 182, 212, 0.08)',
                  borderWidth: 1,
                  borderColor: 'rgba(6, 182, 212, 0.25)',
                  borderRadius: Radius.md,
                  gap: 4,
                  width: '100%',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={14} color={Colors.accentPrimary} />
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.accentPrimary }}>
                    Diagnostic Baseline Saved
                  </Text>
                </View>
                <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.textMain, lineHeight: 17 }}>
                  Now study the concept slides and take the Summative Post-Test to measure your score gain!
                </Text>
              </View>
            ) : assessmentType === 'post-test' && preTestLog ? (
              (() => {
                const prePercent = Math.round((preTestLog.score / preTestLog.totalQuestions) * 100);
                const gain = percentage - prePercent;
                const normalizedGain = prePercent < 100 ? Math.round(((percentage - prePercent) / (100 - prePercent)) * 100) : gain;
                return (
                  <View
                    style={{
                      marginVertical: Spacing.sm,
                      padding: Spacing.md,
                      backgroundColor: gain >= 0 ? 'rgba(16, 185, 129, 0.08)' : 'rgba(245, 158, 11, 0.08)',
                      borderWidth: 1,
                      borderColor: gain >= 0 ? 'rgba(16, 185, 129, 0.25)' : 'rgba(245, 158, 11, 0.25)',
                      borderRadius: Radius.md,
                      gap: 4,
                      width: '100%',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        {gain >= 0 ? (
                          <TrendingUp size={13} color={Colors.success} />
                        ) : (
                          <BarChart3 size={13} color={Colors.warning} />
                        )}
                        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: gain >= 0 ? Colors.success : Colors.warning }}>
                          {gain >= 0 ? 'Learning Gain Measured!' : 'Assessment Comparison'}
                        </Text>
                      </View>
                      <Badge
                        label={`${gain >= 0 ? '+' : ''}${gain}% Growth`}
                        variant={gain >= 0 ? 'success' : 'warning'}
                      />
                    </View>
                    <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.textMain, lineHeight: 17 }}>
                      Pre-Test: {prePercent}% &rarr; Post-Test: {percentage}% ({normalizedGain >= 0 ? `Normalized Gain: ${normalizedGain}%` : 'Keep reviewing!'})
                    </Text>
                  </View>
                );
              })()
            ) : null}

            {/* Goal & Competency Mastery Breakdown */}
            {(() => {
              const bankData = (itemBank || itemBankData) as any;
              const competencies = bankData?.[subject]?.[String(gradeLevel)]?.[topic]?.studyContent?.competencies;
              if (!Array.isArray(competencies) || competencies.length === 0 || !answerLog.some((a) => a.competencyId)) {
                return null;
              }
              const stats = competencies
                .map((comp: any) => {
                  const matching = answerLog.filter((a) => a.competencyId === comp.id);
                  if (matching.length === 0) return null;
                  const correctCount = matching.filter((a) => a.isCorrect).length;
                  const pct = Math.round((correctCount / matching.length) * 100);
                  return { comp, correctCount, total: matching.length, pct };
                })
                .filter(Boolean) as { comp: any; correctCount: number; total: number; pct: number }[];
              if (stats.length === 0) return null;
              return (
                <View
                  style={{
                    marginTop: Spacing.md,
                    padding: Spacing.md,
                    backgroundColor: 'rgba(17, 66, 142, 0.05)',
                    borderWidth: 1,
                    borderColor: 'rgba(17, 66, 142, 0.15)',
                    borderRadius: Radius.md,
                    gap: 8,
                    width: '100%',
                  }}
                >
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.accentPrimary }}>
                    GOAL & COMPETENCY MASTERY
                  </Text>
                  {stats.map(({ comp, correctCount, total, pct }) => (
                    <View key={comp.id} style={{ gap: 2 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.xs, color: Colors.textMain, flex: 1 }}>
                          [{comp.id}] {comp.description}
                        </Text>
                        <Text
                          style={{
                            fontFamily: Fonts.bodyBold,
                            fontSize: FontSizes.xs,
                            color: pct >= 75 ? Colors.success : pct >= 50 ? Colors.warning : Colors.danger,
                          }}
                        >
                          {correctCount}/{total} ({pct}%) · {pct >= 75 ? 'Met ✓' : 'Needs Review'}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: Fonts.body, fontSize: 10, color: Colors.textMuted }}>
                        {[
                          comp.melcCode ? `MELC: ${comp.melcCode}` : null,
                          studyCheckpoints?.readCompleted ? 'Reading: Covered ✓' : null,
                          studyCheckpoints?.quickCheckByCompetency?.[comp.id]
                            ? `Quick Check: ${studyCheckpoints.quickCheckByCompetency[comp.id].correct}/${studyCheckpoints.quickCheckByCompetency[comp.id].total}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join('  •  ')}
                      </Text>
                    </View>
                  ))}
                </View>
              );
            })()}

            {/* Actionable Remediation & Prerequisite Return Card */}
            {(() => {
              const remediation = evaluateRemediationRouting(percentage, subject, gradeLevel, topic, currentTier);
              const isPrereq = remediation.instruction === 'prerequisite_return';
              const isScaffold = remediation.instruction === 'scaffold_review';
              const cardBg = passed
                ? 'rgba(16, 185, 129, 0.08)'
                : isPrereq
                ? 'rgba(239, 68, 68, 0.08)'
                : 'rgba(245, 158, 11, 0.08)';
              const cardBorder = passed
                ? 'rgba(16, 185, 129, 0.25)'
                : isPrereq
                ? 'rgba(239, 68, 68, 0.25)'
                : 'rgba(245, 158, 11, 0.25)';
              const titleColor = passed
                ? Colors.success
                : isPrereq
                ? Colors.danger
                : Colors.warning;

              return (
                <View
                  style={{
                    marginVertical: Spacing.md,
                    padding: Spacing.md,
                    backgroundColor: cardBg,
                    borderWidth: 1,
                    borderColor: cardBorder,
                    borderRadius: Radius.md,
                    gap: 6,
                    width: '100%',
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {passed ? (
                      <Trophy size={14} color={titleColor} />
                    ) : isPrereq ? (
                      <BookOpen size={14} color={titleColor} />
                    ) : (
                      <Lightbulb size={14} color={titleColor} />
                    )}
                    <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: titleColor }}>
                      {remediation.feedbackTitle}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.textMain, lineHeight: 17 }}>
                    {remediation.feedbackMessage}
                  </Text>

                  {isPrereq && remediation.targetLesson && (
                    <TouchableOpacity
                      onPress={() => {
                        navigation.replace('Study', {
                          subject,
                          gradeLevel: remediation.targetLesson!.grade,
                          topic: remediation.targetLesson!.topic,
                        });
                      }}
                      activeOpacity={0.8}
                      style={{
                        marginTop: 6,
                        backgroundColor: Colors.danger,
                        paddingVertical: 10,
                        paddingHorizontal: 14,
                        borderRadius: Radius.sm,
                        alignItems: 'center',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Target size={14} color={Colors.white} />
                        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.white }}>
                          Return to Prerequisite: {remediation.targetLesson.topic} (Grade {remediation.targetLesson.grade})
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}

                  {isScaffold && (
                    <TouchableOpacity
                      onPress={() => {
                        navigation.replace('Study', {
                          subject,
                          gradeLevel,
                          topic,
                        });
                      }}
                      activeOpacity={0.8}
                      style={{
                        marginTop: 6,
                        backgroundColor: Colors.warning,
                        paddingVertical: 10,
                        paddingHorizontal: 14,
                        borderRadius: Radius.sm,
                        alignItems: 'center',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Lightbulb size={14} color="#000000" />
                        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: '#000000' }}>
                          Start Guided Study Review: {topic}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })()}

            {passed ? (
              <View style={{ width: '100%', gap: 10, marginTop: Spacing['2xl'] }}>
                <PrimaryButton
                  label="Back to Topics"
                  onPress={() => navigation.goBack()}
                  style={{ width: '100%' }}
                />
                <SecondaryButton
                  label="Try Again"
                  onPress={handleTryAgain}
                  style={{ width: '100%' }}
                />
              </View>
            ) : (
              <View style={{ width: '100%', gap: 10, marginTop: Spacing['2xl'] }}>
                <PrimaryButton
                  label="Try Again"
                  onPress={handleTryAgain}
                  style={{ width: '100%' }}
                />
                <SecondaryButton
                  label="Back to Topics"
                  onPress={() => navigation.goBack()}
                  style={{ width: '100%' }}
                />
              </View>
            )}

            {/* Answer Review Toggle / Lock Notice */}
            {answerLog.length > 0 && (
              !showQuizAnswers ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    marginTop: 4,
                    backgroundColor: Colors.bgInput,
                    borderRadius: Radius.md,
                    borderWidth: 1,
                    borderColor: Colors.border,
                  }}
                >
                  <Lock size={14} color={Colors.textMuted} />
                  <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.textMuted }}>
                    Detailed answer review is locked by the teacher.
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => setShowAnswerReview((v) => !v)}
                  activeOpacity={0.75}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 10,
                    marginTop: 4,
                  }}
                >
                  <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.sm, color: Colors.accentPrimary }}>
                    {showAnswerReview ? 'Hide' : 'Review My Answers'}
                  </Text>
                  {showAnswerReview
                    ? <ChevronUp size={16} color={Colors.accentPrimary} />
                    : <ChevronDown size={16} color={Colors.accentPrimary} />
                  }
                </TouchableOpacity>
              )
            )}
          </GlassCard>

          {/* Level-up celebration modal — C2: replaced hardcoded colors/fonts with design tokens */}
          {levelUpLevel !== null && (
            <Modal
              visible={true}
              transparent
              animationType="fade"
              onRequestClose={() => setLevelUpLevel(null)}
            >
              <View style={{ flex: 1, backgroundColor: 'rgba(6, 9, 19, 0.72)', alignItems: 'center', justifyContent: 'center', padding: Spacing.lg }}>
                <View style={{
                  width: '100%',
                  maxWidth: 360,
                  borderRadius: Radius['2xl'],
                  overflow: 'hidden',
                  backgroundColor: Colors.accentPrimary,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 8 },
                  shadowOpacity: 0.3,
                  shadowRadius: 24,
                  elevation: 16,
                }}>
                  <View style={{ backgroundColor: '#EAB308', paddingVertical: 20, alignItems: 'center' }}>
                    <Award size={48} color={Colors.accentPrimary} />
                  </View>
                  <View style={{ padding: Spacing.xl, alignItems: 'center', gap: Spacing.md }}>
                    <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: '#EAB308', textTransform: 'uppercase', letterSpacing: 1.5 }}>
                      Level Up!
                    </Text>
                    <Text style={{ fontFamily: Fonts.display, fontSize: 42, color: Colors.white, lineHeight: 48 }}>
                      Level {levelUpLevel}
                    </Text>
                    <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.sm, color: 'rgba(255,255,255,0.80)', textAlign: 'center', lineHeight: 20 }}>
                      Incredible! You've reached a new level. Keep learning and keep growing!
                    </Text>
                    <TouchableOpacity
                      onPress={() => setLevelUpLevel(null)}
                      activeOpacity={0.85}
                      accessibilityLabel="Continue"
                      accessibilityRole="button"
                      style={{
                        marginTop: Spacing.sm,
                        backgroundColor: '#EAB308',
                        paddingVertical: Spacing.md,
                        paddingHorizontal: 40,
                        borderRadius: Radius.md,
                        alignSelf: 'stretch',
                        alignItems: 'center',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Rocket size={18} color={Colors.accentPrimary} />
                        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.md, color: Colors.accentPrimary }}>
                          Awesome!
                        </Text>
                      </View>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )}

          {/* Answer review list */}
          {showAnswerReview && answerLog.map((entry, idx) => (
            <GlassCard key={idx} padding={16} style={{ gap: 10, marginTop: Spacing.sm }}>
              {/* Header: Question Badge, Text, Status Pill */}
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, flex: 1 }}>
                  <View style={{
                    backgroundColor: 'rgba(99, 102, 241, 0.12)',
                    borderRadius: Radius.sm,
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    marginTop: 2,
                  }}>
                    <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 10, color: Colors.accentPrimary }}>
                      Q{idx + 1}
                    </Text>
                  </View>
                  <Text style={{ flex: 1, fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.textMain, lineHeight: 18 }}>
                    {entry.questionText}
                  </Text>
                </View>
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: Radius.lg,
                  backgroundColor: entry.isCorrect ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                  borderWidth: 1,
                  borderColor: entry.isCorrect ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)',
                }}>
                  {entry.isCorrect
                    ? <Check size={12} color={Colors.success} strokeWidth={3} />
                    : <X size={12} color={Colors.danger} strokeWidth={3} />
                  }
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 10, color: entry.isCorrect ? Colors.success : Colors.danger }}>
                    {entry.isCorrect ? 'Correct' : 'Review'}
                  </Text>
                </View>
              </View>

              {/* Option details */}
              <View style={{ gap: 6, paddingTop: 4 }}>
                {!entry.isCorrect && (
                  <View style={{
                    backgroundColor: 'rgba(239, 68, 68, 0.08)',
                    borderWidth: 1,
                    borderColor: 'rgba(239, 68, 68, 0.2)',
                    borderRadius: Radius.sm,
                    padding: 8,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}>
                    <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 11, color: Colors.danger }}>
                      Your choice:
                    </Text>
                    <Text style={{ fontFamily: Fonts.bodyMedium, fontSize: 11, color: Colors.danger, textDecorationLine: 'line-through' }}>
                      {entry.selectedOption}
                    </Text>
                  </View>
                )}
                <View style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  borderWidth: 1,
                  borderColor: 'rgba(16, 185, 129, 0.2)',
                  borderRadius: Radius.sm,
                  padding: 8,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}>
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 11, color: Colors.success }}>
                    Correct answer:
                  </Text>
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 11, color: Colors.success }}>
                    {entry.correctAnswer}
                  </Text>
                </View>
              </View>

              {/* Explanation box */}
              {entry.explanation ? (
                <View style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.08)',
                  borderLeftWidth: 3,
                  borderLeftColor: Colors.warning,
                  borderRadius: Radius.sm,
                  padding: 10,
                  gap: 4,
                  marginTop: 2,
                }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Sparkles size={12} color={Colors.warning} />
                    <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 10, color: Colors.warning, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      Explanation & Key Concept
                    </Text>
                  </View>
                  <Text style={{ fontFamily: Fonts.bodyMedium, fontSize: 11, color: Colors.textMain, lineHeight: 16 }}>
                    {entry.explanation}
                  </Text>
                </View>
              ) : null}
            </GlassCard>
          ))}
        </ScrollView>

        {/* Foundational Review Recommendation Dialog */}
        <ConfirmDialog
          visible={!!foundationalReviewTarget}
          title="Foundational Review Recommended"
          message={
            foundationalReviewTarget
              ? `You've had a few tough attempts at "${topic}". Would you like to review "${foundationalReviewTarget.targetLesson.topic}" (Grade ${foundationalReviewTarget.targetLesson.grade}) to build up your core skills first?`
              : ''
          }
          confirmText={foundationalReviewTarget ? `Review ${foundationalReviewTarget.targetLesson.topic}` : 'Review'}
          cancelText="Keep Trying Here"
          variant="primary"
          icon={BookOpen}
          onConfirm={() => {
            if (foundationalReviewTarget) {
              const { targetLesson, topicKey } = foundationalReviewTarget;
              const state = useAppStore.getState();
              if (typeof state.resetConsecutiveFailures === 'function') {
                state.resetConsecutiveFailures(topicKey);
              }
              setFoundationalReviewTarget(null);
              navigation.replace('Study', {
                subject,
                gradeLevel: targetLesson.grade,
                topic: targetLesson.topic,
              });
            }
          }}
          onCancel={() => setFoundationalReviewTarget(null)}
        />
      </SafeAreaView>
    );
  }

  // ── Option style helper ────────────────────────────────────────────────────
  const getOptionStyle = (option: string) => {
    const isThisSelected = selectedOption !== null && (option === selectedOption || option.trim().toLowerCase() === selectedOption.trim().toLowerCase());
    const isThisCorrect = isQuestionAnswerCorrect(option, currentQuestion);

    if (!isAnswered) {
      return {
        container: [
          styles.optionBase,
          isThisSelected ? styles.optionSelected : styles.optionDefault,
        ],
        text: [styles.optionText, isThisSelected && styles.optionTextSelected],
        badge: isThisSelected ? styles.optionLetterBadgeSelected : undefined,
        badgeText: isThisSelected ? styles.optionLetterActive : undefined,
      };
    }
    if (isThisCorrect) {
      return {
        container: [styles.optionBase, styles.optionCorrect],
        text: [styles.optionText, styles.optionTextCorrect],
        badge: styles.optionLetterBadgeCorrect,
        badgeText: styles.optionLetterActive,
      };
    }
    if (isThisSelected) {
      return {
        container: [styles.optionBase, styles.optionWrong],
        text: [styles.optionText, styles.optionTextWrong],
        badge: styles.optionLetterBadgeWrong,
        badgeText: styles.optionLetterActive,
      };
    }
    return {
      container: [styles.optionBase, styles.optionDefault],
      text: [styles.optionText],
      badge: undefined,
      badgeText: undefined,
    };
  };

  // ── Feedback text ──────────────────────────────────────────────────────────
  const feedbackText =
    typeof currentQuestion?.feedback === 'object' && currentQuestion?.feedback !== null
      ? (currentQuestion.feedback.en || currentQuestion.explanation || '')
      : (currentQuestion?.feedback || currentQuestion?.explanation || '');

  const comboStreak = (() => {
    let streak = 0;
    for (let i = answerLog.length - 1; i >= 0; i--) {
      if (answerLog[i].isCorrect) streak++;
      else break;
    }
    return streak;
  })();

  // ── Main render ────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
      <ConfettiEffect active={showConfetti} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={styles.headerMeta}>
            <View style={styles.headerMetaBadges}>
              <Badge label={subject} variant="indigo" />
              <Badge
                label={`Grade ${gradeLevel}`}
                variant="indigo"
                style={styles.headerBadgeGap}
              />
              {comboStreak >= 2 && (
                <Badge
                  label={`${comboStreak}x Combo`}
                  icon={Flame}
                  variant="warning"
                  style={styles.headerBadgeGap}
                />
              )}
              {/* Quiz Countdown Timer Badge */}
              <View
                accessibilityLabel={`Time remaining: ${Math.floor(timeRemainingSeconds / 60)} minutes ${timeRemainingSeconds % 60} seconds`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: Radius.full,
                  backgroundColor: timeRemainingSeconds <= 30
                    ? 'rgba(239, 68, 68, 0.12)'
                    : timeRemainingSeconds <= 60
                    ? 'rgba(245, 158, 11, 0.12)'
                    : 'rgba(17, 66, 142, 0.08)',
                  borderWidth: 1,
                  borderColor: timeRemainingSeconds <= 30
                    ? 'rgba(239, 68, 68, 0.35)'
                    : timeRemainingSeconds <= 60
                    ? 'rgba(245, 158, 11, 0.35)'
                    : 'rgba(17, 66, 142, 0.20)',
                }}
              >
                <Clock
                  size={12}
                  color={timeRemainingSeconds <= 30 ? Colors.danger : timeRemainingSeconds <= 60 ? Colors.warning : Colors.accentPrimary}
                />
                <Text
                  style={{
                    fontFamily: Fonts.mono,
                    fontSize: FontSizes.xs,
                    color: timeRemainingSeconds <= 30 ? Colors.danger : timeRemainingSeconds <= 60 ? Colors.warning : Colors.accentPrimary,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {`${Math.floor(timeRemainingSeconds / 60).toString().padStart(2, '0')}:${(timeRemainingSeconds % 60).toString().padStart(2, '0')}`}
                </Text>
              </View>
            </View>
            <View style={styles.questionCounterPill}>
              <Text style={styles.questionCounterCurrent}>{currentIndex + 1}</Text>
              <Text style={styles.questionCounterTotal}> / {questions.length}</Text>
            </View>
          </View>
          <Text style={styles.headerTopic}>{topic}</Text>

          {/* Progress bar */}
          <View style={styles.progressBarContainer}>
            <View
              style={[
                styles.progressBarFill,
                {
                  width: `${Math.max(6, Math.round(progress * 100))}%` as `${number}%`,
                  backgroundColor: Colors.accentPrimary,
                },
              ]}
            />
          </View>
        </View>

        {/* ── Question card ── */}
        <GlassCard style={styles.questionCard}>
          <View style={styles.questionCardHeader}>
            <Text style={[styles.questionLabel, styles.questionLabelNoMargin]}>QUESTION</Text>
            <TouchableOpacity
              onPress={toggleSpeech}
              style={[
                styles.listenButton,
                {
                  backgroundColor: isSpeaking ? Colors.accentPrimaryDeep : Colors.bgInput,
                  borderColor: isSpeaking ? Colors.accentPrimary : Colors.border,
                }
              ]}
              accessibilityLabel="Listen to question"
            >
              {isSpeaking ? (
                <Square size={14} color={Colors.accentPrimary} fill={Colors.accentPrimary} />
              ) : (
                <Volume2 size={14} color={Colors.textMuted} />
              )}
              <Text style={[
                styles.listenButtonText,
                { color: isSpeaking ? Colors.accentPrimary : Colors.textMuted, marginLeft: 4 }
              ]}>
                {isSpeaking ? 'Stop' : 'Listen'}
              </Text>
            </TouchableOpacity>
          </View>
          {currentQuestion.type === 'fill-in-the-blank' && ((currentQuestion.questionText || currentQuestion.question || '').includes('[[blank]]') || (currentQuestion.questionText || currentQuestion.question || '').includes('______') || (currentQuestion.questionText || currentQuestion.question || '').includes('____')) ? (
            (() => {
              const qText = currentQuestion.questionText || currentQuestion.question || '';
              const delimiter = qText.includes('[[blank]]')
                ? '[[blank]]'
                : (qText.includes('______') ? '______' : '____');
              const parts = qText.split(delimiter);
              return (
                <Text style={styles.questionText}>
                  {parts[0]}
                  <Text style={{ textDecorationLine: 'underline', color: Colors.accentPrimary, fontFamily: Fonts.display }}>
                    {selectedOption ? ` ${selectedOption} ` : ' ______ '}
                  </Text>
                  {parts[1]}
                </Text>
              );
            })()
          ) : (
            <Text style={styles.questionText}>
              {currentQuestion.questionText || currentQuestion.question || 'Select the correct answer:'}
            </Text>
          )}
          {currentQuestion.imageUrl && (
            <View style={styles.illustrationContainer}>
              <Image 
                source={{ uri: currentQuestion.imageUrl }} 
                style={styles.illustration} 
                resizeMode="contain" 
              />
            </View>
          )}
        </GlassCard>

        {/* ── Options ── */}
        <View style={styles.optionsContainer}>
          {currentQuestion.type === 'drag-drop-matching' ? (
            <View style={{ marginVertical: 10, width: '100%' }}>
              <Text style={{ fontFamily: Fonts.bodyMedium, fontSize: FontSizes.sm, color: Colors.textMuted, textAlign: 'center', marginBottom: 12 }}>
                Tap a word on the left, then tap its match on the right! (Tap a matched word to undo)
              </Text>
              
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
                {/* Left Column (Terms) */}
                <View style={{ flex: 1, gap: 10 }}>
                  <Text style={{ fontFamily: Fonts.display, fontSize: FontSizes.sm, color: Colors.accentPrimary, textAlign: 'center', marginBottom: 4 }}>Term</Text>
                  {leftOptionsShuffled
                    .filter((item) => !currentMatches[item])
                    .map((item, idx) => {
                      const isSelected = selectedLeft === item;
                      return (
                        <TouchableOpacity
                          key={`left-${idx}`}
                          disabled={isAnswered}
                          onPress={() => handleLeftSelect(item)}
                          style={{
                            backgroundColor: isSelected ? 'rgba(99, 102, 241, 0.15)' : Colors.bgCard,
                            borderWidth: 1.5,
                            borderBottomWidth: 3,
                            borderColor: isSelected ? Colors.accentPrimary : Colors.border,
                            borderRadius: Radius.md || 12,
                            paddingVertical: 8,
                            paddingHorizontal: 10,
                            alignItems: 'center',
                            justifyContent: 'center',
                            opacity: 1,
                          }}
                        >
                          <Text style={{ textAlign: 'center', fontFamily: Fonts.bodyBold, fontSize: FontSizes.sm, color: isSelected ? Colors.accentPrimary : Colors.textMain }}>
                            {item}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                </View>

                {/* Right Column (Matches) */}
                <View style={{ flex: 1, gap: 10 }}>
                  <Text style={{ fontFamily: Fonts.display, fontSize: FontSizes.sm, color: Colors.accentSecondary, textAlign: 'center', marginBottom: 4 }}>Match</Text>
                  {rightOptionsShuffled
                    .filter((item) => !Object.values(currentMatches).includes(item))
                    .map((item, idx) => {
                      let btnColor: string = Colors.bgCard;
                      let borderColor: string = Colors.border;
                      let textColor: string = Colors.textMain;

                      if (!selectedLeft) {
                        btnColor = Colors.bgCard;
                        borderColor = Colors.border;
                        textColor = Colors.textMuted;
                      } else {
                        btnColor = Colors.bgCard;
                        borderColor = Colors.border;
                        textColor = Colors.textMain;
                      }

                      return (
                        <TouchableOpacity
                          key={`right-${idx}`}
                          disabled={isAnswered}
                          onPress={() => handleRightSelect(item)}
                          style={{
                            backgroundColor: btnColor,
                            borderWidth: 1.5,
                            borderBottomWidth: 3,
                            borderColor: borderColor,
                            borderRadius: Radius.md || 12,
                            paddingVertical: 8,
                            paddingHorizontal: 10,
                            alignItems: 'center',
                            justifyContent: 'center',
                            opacity: !selectedLeft ? 0.6 : 1,
                          }}
                        >
                          <Text style={{ textAlign: 'center', fontFamily: Fonts.bodyBold, fontSize: FontSizes.sm, color: textColor }}>
                            {item}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>

              {/* Display current matches */}
              {Object.keys(currentMatches).length > 0 && (
                <View style={{ marginTop: 24, backgroundColor: Colors.bgInput, padding: 14, borderRadius: Radius.md || 12, borderWidth: 1, borderColor: Colors.border }}>
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.textMuted, marginBottom: 8, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Your Matches
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                    {Object.keys(currentMatches).map((key, idx) => {
                      const config = matchColors[idx % matchColors.length];
                      return (
                        <View 
                          key={idx} 
                          style={{ 
                            flexDirection: 'row', 
                            alignItems: 'center', 
                            backgroundColor: config.bg, 
                            borderWidth: 2, 
                            borderBottomWidth: 4,
                            borderColor: config.border, 
                            borderRadius: Radius.md || 12, 
                            paddingHorizontal: 10, 
                            paddingVertical: 6,
                            gap: 6
                          }}
                        >
                          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: config.text }}>
                            {key} ↔ {currentMatches[key]}
                          </Text>
                          {!isAnswered && (
                            <TouchableOpacity
                              onPress={() => {
                                const nextMatches = { ...currentMatches };
                                delete nextMatches[key];
                                setCurrentMatches(nextMatches);
                                setSelectedOption(null);
                              }}
                              style={{ marginLeft: 4 }}
                            >
                              <X size={14} color={Colors.danger} />
                            </TouchableOpacity>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          ) : currentQuestion.type === 'true-false' ? (
            <View style={{ flexDirection: 'row', gap: 12, width: '100%', marginVertical: 10 }}>
              {['True', 'False'].map((option, idx) => {
                const isSelected = selectedOption === option;
                const isCorrect = isQuestionAnswerCorrect(option, currentQuestion);
                const isWrong = isSelected && !isCorrect;

                let btnColor: string = Colors.bgCard;
                let borderColor: string = Colors.border;
                let textColor: string = Colors.textMain;

                if (isAnswered) {
                  if (isCorrect) {
                    btnColor = 'rgba(16, 185, 129, 0.08)';
                    borderColor = Colors.success;
                    textColor = Colors.success;
                  } else if (isWrong) {
                    btnColor = 'rgba(239, 68, 68, 0.08)';
                    borderColor = Colors.danger;
                    textColor = Colors.danger;
                  } else {
                    btnColor = Colors.bgCard;
                    borderColor = Colors.border;
                    textColor = Colors.textMuted;
                  }
                } else if (isSelected) {
                  if (option === 'True') {
                    btnColor = 'rgba(16, 185, 129, 0.12)';
                    borderColor = '#10B981';
                    textColor = '#10B981';
                  } else {
                    btnColor = 'rgba(244, 63, 94, 0.12)';
                    borderColor = '#F43F5E';
                    textColor = '#F43F5E';
                  }
                }

                return (
                  <TouchableOpacity
                    key={option}
                    disabled={isAnswered}
                    onPress={() => handleOptionSelect(option)}
                    activeOpacity={isAnswered ? 1 : 0.75}
                    style={{
                      flex: 1,
                      backgroundColor: btnColor,
                      borderWidth: 1.5,
                      borderBottomWidth: 3,
                      borderColor: borderColor,
                      borderRadius: Radius.md || 12,
                      paddingVertical: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <View style={{ height: 20, justifyContent: 'center', alignItems: 'center' }}>
                      {option === 'True' ? (
                        <ThumbsUp size={20} color={textColor} />
                      ) : (
                        <ThumbsDown size={20} color={textColor} />
                      )}
                    </View>
                    <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.sm, color: textColor }}>
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : currentQuestion.type === 'swipe-card' ? (
            <View style={{ alignItems: 'center', width: '100%', marginVertical: 10 }}>
              {/* Category Indicators */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginBottom: 16 }}>
                <View style={{
                  padding: 10,
                  borderRadius: 12,
                  borderWidth: 2,
                  borderColor: selectedOption === currentQuestion.options[0] ? Colors.accentPrimary : Colors.border,
                  backgroundColor: selectedOption === currentQuestion.options[0] ? 'rgba(99, 102, 241, 0.08)' : Colors.bgCard,
                  alignItems: 'center',
                  minWidth: 110,
                }}>
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 10, color: Colors.textMuted, textTransform: 'uppercase' }}>◀ Swipe Left</Text>
                  <Text style={{ fontFamily: Fonts.display, fontSize: FontSizes.base, color: Colors.accentPrimary, marginTop: 4 }}>
                    {currentQuestion.options[0]}
                  </Text>
                </View>
                
                <View style={{
                  padding: 10,
                  borderRadius: 12,
                  borderWidth: 2,
                  borderColor: selectedOption === currentQuestion.options[1] ? Colors.accentSecondary : Colors.border,
                  backgroundColor: selectedOption === currentQuestion.options[1] ? 'rgba(6, 182, 212, 0.08)' : Colors.bgCard,
                  alignItems: 'center',
                  minWidth: 110,
                }}>
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 10, color: Colors.textMuted, textTransform: 'uppercase' }}>Swipe Right ▶</Text>
                  <Text style={{ fontFamily: Fonts.display, fontSize: FontSizes.base, color: Colors.accentSecondary, marginTop: 4 }}>
                    {currentQuestion.options[1]}
                  </Text>
                </View>
              </View>

              {/* Swipe Deck Card */}
              <View style={{ height: 180, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
                <Animated.View
                  {...panResponder.panHandlers}
                  style={{
                    transform: [
                      { translateX: pan.x },
                      { translateY: pan.y },
                      {
                        rotate: pan.x.interpolate({
                          inputRange: [-200, 0, 200],
                          outputRange: ['-12deg', '0deg', '12deg'],
                        })
                      }
                    ],
                    width: 170,
                    height: 170,
                    borderRadius: 24,
                    borderWidth: 3,
                    borderColor: isAnswered 
                      ? isQuestionAnswerCorrect(selectedOption, currentQuestion)
                        ? Colors.success 
                        : Colors.danger
                      : selectedOption
                        ? Colors.accentPrimary
                        : Colors.border,
                    backgroundColor: Colors.bgCard,
                    padding: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    elevation: 5,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.1,
                    shadowRadius: 6,
                  }}
                >
                  {currentQuestion.imageUrl ? (
                    <View style={{ width: 100, height: 60, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border, marginBottom: 8 }}>
                      <Image 
                        source={{ uri: currentQuestion.imageUrl }} 
                        style={{ width: '100%', height: '100%' }} 
                        resizeMode="cover" 
                      />
                    </View>
                  ) : (
                    <Sparkles size={24} color={Colors.accentPrimary} style={{ marginBottom: 8, alignSelf: 'center' }} />
                  )}
                  <Text style={{
                    fontFamily: Fonts.bodyBold,
                    fontSize: FontSizes.sm,
                    color: Colors.textMain,
                    textAlign: 'center',
                    lineHeight: 18,
                    marginBottom: selectedOption ? 16 : 0,
                  }}>
                    {currentQuestion.questionText || currentQuestion.question || 'Swipe to categorize'}
                  </Text>

                  {selectedOption && (
                    <View style={{
                      position: 'absolute',
                      bottom: 12,
                      backgroundColor: isAnswered 
                        ? (isQuestionAnswerCorrect(selectedOption, currentQuestion) ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)')
                        : 'rgba(99, 102, 241, 0.08)',
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: isAnswered
                        ? (isQuestionAnswerCorrect(selectedOption, currentQuestion) ? Colors.success : Colors.danger)
                        : Colors.accentPrimary,
                    }}>
                      <Text style={{
                        fontSize: 9,
                        fontFamily: Fonts.bodyBold,
                        color: isAnswered
                          ? (isQuestionAnswerCorrect(selectedOption, currentQuestion) ? Colors.success : Colors.danger)
                          : Colors.accentPrimary,
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                      }}>
                        Selected: {selectedOption}
                      </Text>
                    </View>
                  )}
                </Animated.View>
              </View>

              {/* Manual Selection Action Buttons */}
              {!isAnswered && (
                <View style={{ flexDirection: 'row', gap: 40, marginTop: 20 }}>
                  <TouchableOpacity
                    onPress={() => handleMobileButtonSelect(currentQuestion.options[0], false)}
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: 25,
                      borderWidth: 2,
                      borderColor: selectedOption === currentQuestion.options[0] ? Colors.accentPrimary : Colors.border,
                      backgroundColor: selectedOption === currentQuestion.options[0] ? 'rgba(99, 102, 241, 0.15)' : 'rgba(99, 102, 241, 0.05)',
                      alignItems: 'center',
                      justifyContent: 'center',
                      elevation: 2,
                    }}
                  >
                    <ChevronLeft size={24} color={Colors.accentPrimary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleMobileButtonSelect(currentQuestion.options[1], true)}
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: 25,
                      borderWidth: 2,
                      borderColor: selectedOption === currentQuestion.options[1] ? Colors.accentSecondary : Colors.border,
                      backgroundColor: selectedOption === currentQuestion.options[1] ? 'rgba(6, 182, 212, 0.15)' : 'rgba(6, 182, 212, 0.05)',
                      alignItems: 'center',
                      justifyContent: 'center',
                      elevation: 2,
                    }}
                  >
                    <ChevronRight size={24} color={Colors.accentSecondary} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ) : currentQuestion.type === 'fraction-builder' ? (
            <View style={{ alignItems: 'center', width: '100%', marginVertical: 10, gap: 15 }}>
              <GlassCard style={{ padding: 12, alignItems: 'center', justifyContent: 'center', width: 180, height: 180, borderRadius: 24, borderWidth: 1, borderColor: Colors.border }}>
                <Svg width="150" height="150" viewBox="0 0 200 200">
                  {Array.from({ length: parseInt(currentQuestion.options[1] || '4') }).map((_, idx) => {
                    const denominator = parseInt(currentQuestion.options[1] || '4');
                    const isShaded = shadedSlices.includes(idx);
                    const path = getSlicePath(idx, denominator);
                    
                    let fillColor = '#FFFFFF';
                    let strokeColor = '#E2E8F0';
                    
                    if (isAnswered) {
                      const correctNum = parseInt(currentQuestion.options[0] || '0');
                      const selectedNum = shadedSlices.length;
                      if (selectedNum === correctNum) {
                        fillColor = isShaded ? '#10B981' : 'rgba(16, 185, 129, 0.08)';
                        strokeColor = '#10B981';
                      } else {
                        fillColor = isShaded ? '#EF4444' : 'rgba(239, 68, 68, 0.08)';
                        strokeColor = '#EF4444';
                      }
                    } else if (isShaded) {
                      fillColor = '#F59E0B';
                      strokeColor = '#D97706';
                    }

                    return (
                      <Path
                        key={idx}
                        d={path}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth="2.5"
                        onPress={() => {
                          if (isAnswered) return;
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                          
                          const nextShaded = isShaded 
                            ? shadedSlices.filter(i => i !== idx)
                            : [...shadedSlices, idx];
                          
                          try {
                            LayoutAnimation.configureNext(LayoutAnimation.Presets.spring);
                          } catch (e) {}
                          setShadedSlices(nextShaded);
                          setSelectedOption(nextShaded.length.toString());
                        }}
                      />
                    );
                  })}
                  <Circle cx="100" cy="100" r="30" fill={Colors.bgCard} stroke={Colors.border} strokeWidth="2" />
                </Svg>
              </GlassCard>

              {/* Numerical label */}
              <View style={{ alignItems: 'center', gap: 4 }}>
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 12, color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 1 }}>
                  Shaded Fraction
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontFamily: Fonts.display, fontSize: 28, color: shadedSlices.length > 0 ? '#F59E0B' : Colors.textMain }}>
                    {shadedSlices.length}
                  </Text>
                  <Text style={{ fontFamily: Fonts.display, fontSize: 28, color: Colors.textMuted }}>
                    /
                  </Text>
                  <Text style={{ fontFamily: Fonts.display, fontSize: 28, color: Colors.textMain }}>
                    {currentQuestion.options[1] || '4'}
                  </Text>
                </View>
              </View>
            </View>
          ) : currentQuestion.type === 'letter-pop' ? (
            <View style={{ width: '100%', alignItems: 'center', marginVertical: 10, gap: 20 }}>
              {/* Target Word Spelled Display */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, minHeight: 65, alignItems: 'center' }}>
                {(currentQuestion.correctAnswer || '').split('').map((char: string, idx: number) => {
                  if (char === ' ') {
                    return <View key={`space-${idx}`} style={{ width: 15 }} />;
                  }

                  // Find which spelled letter index corresponds to this slot
                  const nonSpaceIndex = (currentQuestion.correctAnswer || '')
                    .substring(0, idx)
                    .split('')
                    .filter((c: string) => c !== ' ').length;
                  
                  const letter = spelledLetters[nonSpaceIndex];

                  return (
                    <TouchableOpacity
                      key={`slot-${idx}`}
                      disabled={isAnswered || !letter}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                        const updatedSpelled = [...spelledLetters];
                        // Find the letter pool item that corresponds to the removed letter
                        const poolItem = letterPool.find(item => item.letter === letter && item.selected);
                        if (poolItem) {
                          poolItem.selected = false;
                          setLetterPool([...letterPool]);
                        }
                        // Remove from spelledLetters by index
                        updatedSpelled.splice(nonSpaceIndex, 1);
                        setSpelledLetters(updatedSpelled);
                        setSelectedOption(updatedSpelled.join(''));
                      }}
                      style={{
                        width: 40,
                        height: 44,
                        borderRadius: 12,
                        borderWidth: 2,
                        borderBottomWidth: 5,
                        borderColor: isAnswered
                          ? letter === (currentQuestion.correctAnswer || '').replace(/\s+/g, '')[nonSpaceIndex]
                            ? Colors.success
                            : Colors.danger
                          : letter
                            ? Colors.accentPrimary
                            : Colors.border,
                        backgroundColor: isAnswered
                          ? letter === (currentQuestion.correctAnswer || '').replace(/\s+/g, '')[nonSpaceIndex]
                            ? 'rgba(16, 185, 129, 0.08)'
                            : 'rgba(239, 68, 68, 0.08)'
                          : letter
                            ? 'rgba(99, 102, 241, 0.08)'
                            : 'transparent',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{
                        fontFamily: Fonts.display,
                        fontSize: FontSizes.xl,
                        color: isAnswered
                          ? letter === (currentQuestion.correctAnswer || '').replace(/\s+/g, '')[nonSpaceIndex]
                            ? Colors.success
                            : Colors.danger
                          : Colors.textMain,
                      }}>
                        {letter || ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Bubbly Letter Bank */}
              <View style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: 12,
                padding: 15,
                backgroundColor: Colors.bgInput,
                borderRadius: 24,
                borderWidth: 1,
                borderColor: Colors.border,
                width: '100%',
              }}>
                {letterPool.map((item) => {
                  return (
                    <TouchableOpacity
                      key={item.id}
                      disabled={isAnswered || item.selected}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                        // Add to spelled
                        const nextSpelled = [...spelledLetters, item.letter];
                        item.selected = true;
                        setLetterPool([...letterPool]);
                        setSpelledLetters(nextSpelled);
                        setSelectedOption(nextSpelled.join(''));
                      }}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        borderWidth: 1.5,
                        borderBottomWidth: item.selected ? 1.5 : 4,
                        borderColor: item.selected ? 'transparent' : Colors.accentPrimary,
                        backgroundColor: item.selected ? Colors.bgInput : Colors.bgCard,
                        alignItems: 'center',
                        justifyContent: 'center',
                        transform: [{ translateY: item.selected ? 2 : 0 }],
                        shadowColor: Colors.accentPrimary,
                        shadowOffset: { width: 0, height: item.selected ? 0 : 2 },
                        shadowOpacity: item.selected ? 0 : 0.2,
                        shadowRadius: 2,
                        elevation: item.selected ? 0 : 3,
                      }}
                    >
                      <Text style={{
                        fontFamily: Fonts.display,
                        fontSize: FontSizes.md,
                        color: item.selected ? Colors.textMuted : Colors.textMain,
                      }}>
                        {item.letter}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Clear/Reset Action */}
              {!isAnswered && spelledLetters.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                    setLetterPool(letterPool.map(item => ({ ...item, selected: false })));
                    setSpelledLetters([]);
                    setSelectedOption(null);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingVertical: 8,
                    paddingHorizontal: 16,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: Colors.dangerBorder,
                    backgroundColor: 'rgba(239, 68, 68, 0.05)',
                  }}
                >
                  <Trash2 size={14} color={Colors.dangerText} />
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.dangerText }}>
                    Reset Spelling
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            (currentQuestion.options || []).map((option: string, idx: number) => {
              const optionStyle = getOptionStyle(option);
              return (
                <TouchableOpacity
                  key={`${currentQuestion.id || 'q'}-opt-${idx}`}
                  onPress={() => handleOptionSelect(option)}
                  activeOpacity={isAnswered ? 1 : 0.75}
                  style={optionStyle.container}
                  accessibilityRole="radio"
                  accessibilityLabel={`Option ${idx + 1}: ${option}`}
                  accessibilityState={{ selected: selectedOption === option }}
                >
                  <View style={[styles.optionLetterBadge, optionStyle.badge]}>
                    <Text style={[styles.optionLetter, optionStyle.badgeText]}>
                      {String.fromCharCode(65 + idx)}
                    </Text>
                  </View>
                  <Text style={optionStyle.text}>{option}</Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {/* ── Feedback card (shown after submit) ── */}
        {isAnswered && (
          <GlassCard style={[
            styles.feedbackCard,
            isCorrect ? styles.feedbackCardCorrect : styles.feedbackCardWrong
          ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              {isCorrect ? (
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(22, 163, 74, 0.15)', alignItems: 'center', justifyContent: 'center' }}>
                  <Check size={15} color={Colors.success} strokeWidth={3} />
                </View>
              ) : (
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(220, 38, 38, 0.15)', alignItems: 'center', justifyContent: 'center' }}>
                  <X size={15} color={Colors.danger} strokeWidth={3} />
                </View>
              )}
              <Text style={[
                styles.feedbackResultTitle,
                isCorrect ? styles.feedbackResultTitleCorrect : styles.feedbackResultTitleWrong,
                { marginBottom: 0 }
              ]}>
                {isCorrect ? 'Correct!' : 'Incorrect'}
              </Text>
            </View>
            <Text style={styles.feedbackText}>{feedbackText}</Text>
          </GlassCard>
        )}

        {/* ── Action buttons ── */}
        <View style={styles.actionsRow}>
          {!isAnswered ? (
            <>
              <PrimaryButton
                label="Submit Answer"
                onPress={handleSubmit}
                disabled={!selectedOption}
                style={styles.actionBtn}
              />
              {/* U2: Helper text shown when no answer is selected so children understand what to do */}
              {!selectedOption && (
                <Text style={{ fontFamily: Fonts.bodyMedium, fontSize: FontSizes.xs, color: Colors.textMuted, textAlign: 'center', marginTop: 8 }}>
                  Select an answer above to continue
                </Text>
              )}
            </>
          ) : (
            <PrimaryButton
              label={isLastQuestion ? 'Finish Quiz' : 'Next Question'}
              onPress={handleNext}
              style={styles.actionBtn}
            />
          )}
        </View>

        {/* Spacer for bottom safe-area */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Foundational Review Recommendation Dialog */}
      <ConfirmDialog
        visible={!!foundationalReviewTarget}
        title="Foundational Review Recommended"
        message={
          foundationalReviewTarget
            ? `You've had a few tough attempts at "${topic}". Would you like to review "${foundationalReviewTarget.targetLesson.topic}" (Grade ${foundationalReviewTarget.targetLesson.grade}) to build up your core skills first?`
            : ''
        }
        confirmText={foundationalReviewTarget ? `Review ${foundationalReviewTarget.targetLesson.topic}` : 'Review'}
        cancelText="Keep Trying Here"
        variant="primary"
        icon={BookOpen}
        onConfirm={() => {
          if (foundationalReviewTarget) {
            const { targetLesson, topicKey } = foundationalReviewTarget;
            const state = useAppStore.getState();
            if (typeof state.resetConsecutiveFailures === 'function') {
              state.resetConsecutiveFailures(topicKey);
            }
            setFoundationalReviewTarget(null);
            navigation.replace('Study', {
              subject,
              gradeLevel: targetLesson.grade,
              topic: targetLesson.topic,
            });
          }
        }}
        onCancel={() => setFoundationalReviewTarget(null)}
      />
    </SafeAreaView>
  );
}
