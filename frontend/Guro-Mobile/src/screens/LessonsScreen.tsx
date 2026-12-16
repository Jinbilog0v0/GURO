/**
 * LessonsScreen — Browse topics by subject and grade.
 * Shows per-topic progress. Tapping a topic goes to Study → Assessment.
 */

import React, { useState, useEffect } from 'react';
import {
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAppStore } from '../store/useAppStore';
import { Inbox, Lock, WifiOff, Calendar, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react-native';
import { isLessonLocked, LESSON_SEQUENCE } from '../utils/engine';

import { Colors } from '../theme/colors';
import { Fonts, FontSizes } from '../theme/typography';
import { Spacing, Radius } from '../theme/spacing';
import { GlassCard } from '../components/ui/GlassCard';
import { LessonCard } from '../components/ui/LessonCard';
import { SectionHeader } from '../components/ui/SectionHeader';
import { SyncBadge } from '../components/shared/SyncBadge';
import { styles } from '../styles/LessonsScreen.styles';
import { toast } from '../components';
import itemBankData from '../../assets/item_bank.json';

const GRADES = [4, 5, 6] as const;
type Grade = (typeof GRADES)[number];

const SUBJECTS = ['Mathematics', 'English'] as const;
type Subject = string;

export function LessonsScreen() {
  const navigation = useNavigation<any>();

  const itemBank = useAppStore((s) => s.itemBank);
  const studentProgress = useAppStore((s) => s.studentProgress);
  const parentalControls = useAppStore((s) => s.parentalControls);
  const dailyMinutesUsed = useAppStore((s) => s.dailyMinutesUsed);
  const preferredGrade = useAppStore((s) => s.preferredGrade || 4);
  const classroomId = useAppStore((s) => s.classroomId);
  const appMode = useAppStore((s) => s.appMode);
  const subjectTiers = useAppStore((s) => s.subjectTiers);
  const currentAdaptiveTier = subjectTiers?.[selectedSubject] || 'Average';

  const activeSubjects = useAppStore((s) => s.activeSubjects || ['Mathematics', 'English']);
  const activeSchoolYear = useAppStore((s) => s.activeSchoolYear || '2026-2027');
  const activeTerm = useAppStore((s) => s.activeTerm || 'Quarter 1');
  const availableSubjects: Subject[] = (
    classroomId
      ? (activeSubjects || []).filter((s): s is Subject => s === 'Mathematics' || s === 'English')
      : Array.from(new Set(['Mathematics', 'English', ...(activeSubjects || [])])).filter(
          (s): s is Subject => s === 'Mathematics' || s === 'English',
        )
  );

  const [selectedSubject, setSelectedSubject] = useState<Subject>(availableSubjects[0] || 'Mathematics');

  useEffect(() => {
    if (availableSubjects.length > 0 && !availableSubjects.includes(selectedSubject)) {
      setSelectedSubject(availableSubjects[0]);
    }
  }, [availableSubjects.join(','), selectedSubject]);

  const isTimeLimitExceeded =
    parentalControls.dailyTimeLimit > 0 && dailyMinutesUsed >= parentalControls.dailyTimeLimit;

  const getMathAverageScore = (grade: number): number => {
    const logs = studentProgress.filter(
      (p) => (p.subject === 'Mathematics' || p.subject === 'Math') && p.gradeLevel === grade,
    );
    if (logs.length === 0) return 0;
    const sum = logs.reduce((acc, p) => acc + (p.score / p.totalQuestions) * 100, 0);
    return Math.round(sum / logs.length);
  };

  const isEnglishLocked = (gradeLevel: number): boolean => {
    if (selectedSubject !== 'English' || classroomId || !parentalControls.mathBeforeEnglish) return false;
    const mathLogs = studentProgress.filter(
      (p) => (p.subject === 'Mathematics' || p.subject === 'Math') && p.gradeLevel === gradeLevel,
    );
    if (mathLogs.length === 0) return false;
    const mathScore = getMathAverageScore(gradeLevel);
    return mathScore < 80;
  };

  const effectiveBank =
    itemBank && Object.keys(itemBank).length > 0 ? itemBank : (itemBankData as any);

  useEffect(() => {
    const storeState = useAppStore.getState();
    if (classroomId && typeof storeState.fetchItemBankFromServer === 'function') {
      const serverUrl = storeState.serverUrl || process.env.EXPO_PUBLIC_API_URL || 'https://neoguro.app';
      storeState.fetchItemBankFromServer(serverUrl, classroomId).catch(() => {});
    }
  }, [classroomId]);

  const getTopics = (): { gradeLevel: number; topic: string }[] => {
    if (!effectiveBank || !effectiveBank[selectedSubject]) return [];
    const result: { gradeLevel: number; topic: string }[] = [];
    const targetGrade = preferredGrade.toString();
    const gradeData = effectiveBank[selectedSubject][targetGrade];
    if (gradeData) {
      for (const topic of Object.keys(gradeData)) {
        if (topic === 'studyContent') continue;
        result.push({ gradeLevel: preferredGrade, topic });
      }
    }
    // If no lessons for preferred grade, check other grades in effectiveBank
    if (result.length === 0) {
      const grades = ['4', '5', '6'];
      for (const g of grades) {
        const otherData = effectiveBank[selectedSubject][g];
        if (otherData) {
          for (const topic of Object.keys(otherData)) {
            if (topic === 'studyContent') continue;
            result.push({ gradeLevel: parseInt(g, 10), topic });
          }
        }
      }
    }

    // Compute progress-aware sorting:
    // 0 = unlocked & needs work (<75% or unattempted), 1 = mastered (>=75%), 2 = locked
    result.sort((a, b) => {
      const aProgLocked = isLessonLocked(selectedSubject, a.gradeLevel, a.topic, studentProgress, preferredGrade, effectiveBank) || isEnglishLocked(a.gradeLevel);
      const bProgLocked = isLessonLocked(selectedSubject, b.gradeLevel, b.topic, studentProgress, preferredGrade, effectiveBank) || isEnglishLocked(b.gradeLevel);

      const getBest = (gr: number, top: string): number | null => {
        const logs = studentProgress.filter(
          (p) =>
            (p.subject === selectedSubject || (selectedSubject === 'Mathematics' && p.subject === 'Math')) &&
            p.gradeLevel === gr &&
            p.topic === top,
        );
        if (logs.length === 0) return null;
        return Math.round(Math.max(...logs.map((l) => (l.score / l.totalQuestions) * 100)));
      };

      const aBest = getBest(a.gradeLevel, a.topic);
      const bBest = getBest(b.gradeLevel, b.topic);

      const aTier = aProgLocked ? 2 : aBest !== null && aBest >= 75 ? 1 : 0;
      const bTier = bProgLocked ? 2 : bBest !== null && bBest >= 75 ? 1 : 0;
      if (aTier !== bTier) return aTier - bTier;

      const aData = effectiveBank[selectedSubject]?.[a.gradeLevel.toString()]?.[a.topic];
      const bData = effectiveBank[selectedSubject]?.[b.gradeLevel.toString()]?.[b.topic];
      const aOrder = aData?.studyContent?.orderIndex !== undefined ? Number(aData.studyContent.orderIndex) : 999;
      const bOrder = bData?.studyContent?.orderIndex !== undefined ? Number(bData.studyContent.orderIndex) : 999;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.topic.localeCompare(b.topic);
    });

    return result;
  };

  const getTopicStats = (gradeLevel: number, topic: string): { completionPercent: number; bestScore: number | null } => {
    const logs = studentProgress.filter(
      (p) => {
        const isMatchSubj = p.subject === selectedSubject || (selectedSubject === 'Mathematics' && p.subject === 'Math');
        return isMatchSubj && p.gradeLevel === gradeLevel && p.topic === topic;
      },
    );
    if (logs.length === 0) return { completionPercent: 0, bestScore: null };
    const scores = logs.map((l) => (l.score / l.totalQuestions) * 100);
    const best = Math.round(Math.max(...scores));
    return { completionPercent: best, bestScore: best };
  };

  const getQuestionCount = (gradeLevel: number, topic: string): number => {
    const effectiveBank = itemBank || (itemBankData as any);
    const topicData = effectiveBank?.[selectedSubject]?.[gradeLevel.toString()]?.[topic];
    if (!topicData) return 0;
    let count = 0;
    for (const key of Object.keys(topicData)) {
      if (key === 'studyContent') continue;
      const diffData = topicData[key] as Record<string, unknown[]>;
      if (diffData && typeof diffData === 'object') {
        for (const cat of Object.values(diffData)) {
          if (Array.isArray(cat)) count += cat.length;
        }
      }
    }
    return count;
  };

  const handleTopicPress = (gradeLevel: number, topic: string) => {
    if (isTimeLimitExceeded) {
      toast.warning("Time's Up! You've reached your daily screen time limit. Come back tomorrow!");
      return;
    }
    if (isEnglishLocked(gradeLevel)) {
      const mathScore = getMathAverageScore(gradeLevel);
      toast.warning(
        `Keep Practising Maths! Score at least 80% in Grade ${gradeLevel} Mathematics to unlock English. Current score: ${mathScore}%`,
      );
      return;
    }
    if (isLessonLocked(selectedSubject, gradeLevel, topic, studentProgress, preferredGrade, itemBank)) {
      const seq = LESSON_SEQUENCE[selectedSubject];
      let prevLessonText = '';

      // Check if we have a custom chronological sequence in the itemBank
      let customSequence: { subject: string; gradeLevel: number; topic: string; orderIndex: number }[] = [];
      if (itemBank) {
        for (const sub of Object.keys(itemBank)) {
          const subData = itemBank[sub];
          if (subData && typeof subData === 'object') {
            for (const gr of Object.keys(subData)) {
              const grData = subData[gr];
              if (grData && typeof grData === 'object') {
                for (const top of Object.keys(grData)) {
                  const topicData = grData[top];
                  if (topicData?.studyContent?.orderIndex !== undefined) {
                    customSequence.push({
                      subject: sub,
                      gradeLevel: parseInt(gr, 10),
                      topic: top,
                      orderIndex: topicData.studyContent.orderIndex,
                    });
                  }
                }
              }
            }
          }
        }
        customSequence.sort((a, b) => a.orderIndex - b.orderIndex);
      }

      if (customSequence.length > 0) {
        const index = customSequence.findIndex(
          (item) => item.subject === selectedSubject && item.gradeLevel === gradeLevel && item.topic === topic
        );
        if (index > 0) {
          const prevLesson = customSequence[index - 1];
          prevLessonText = `Complete Grade ${prevLesson.gradeLevel} ${prevLesson.topic} (${prevLesson.subject}) first!`;
        }
      } else {
        const index = seq.findIndex((item) => item.grade === gradeLevel && item.topic === topic);
        if (index > 0) {
          const prevLesson = seq[index - 1];
          prevLessonText = `Complete Grade ${prevLesson.grade} ${prevLesson.topic} first!`;
        }
      }

      toast.warning(prevLessonText || "This lesson is locked.");
      return;
    }
    navigation.navigate('Study', { subject: selectedSubject, gradeLevel, topic });
  };

  const [currentPage, setCurrentPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const PAGE_SIZE = 5;

  const topics = getTopics();

  // Compute progress-based "Recommended Next" topic for the selected subject (matches StudentDashboard)
  const recommendedLesson = (() => {
    const effectiveBank = itemBank || (itemBankData as any);
    let improvable: { gradeLevel: number; topic: string; bestScore: number | null } | null = null;
    let unattempted: { gradeLevel: number; topic: string; bestScore: number | null } | null = null;

    for (const item of topics) {
      const isProgLocked = isLessonLocked(selectedSubject, item.gradeLevel, item.topic, studentProgress, preferredGrade, effectiveBank);
      const isEngLocked = isEnglishLocked(item.gradeLevel);
      if (isProgLocked || isEngLocked) continue;

      const { bestScore } = getTopicStats(item.gradeLevel, item.topic);
      if (bestScore === null) {
        if (!unattempted) unattempted = { ...item, bestScore: null };
      } else if (bestScore >= 40 && bestScore < 80) {
        if (!improvable) improvable = { ...item, bestScore };
      }
    }
    return improvable ?? unattempted;
  })();

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedSubject, preferredGrade, studentProgress.length]);

  const totalPages = Math.ceil(topics.length / PAGE_SIZE) || 1;
  const displayedTopics = showAll
    ? topics
    : topics.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {/* Header — O1: SyncBadge added */}
      <View style={styles.headerBar}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={styles.headerTitle}>GURO Lessons</Text>
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: 'rgba(17,66,142,0.08)',
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: 'rgba(17,66,142,0.15)',
            }}>
              <Calendar size={11} color={Colors.accentPrimary} />
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 10, color: Colors.accentPrimary }}>
                S.Y. {activeSchoolYear} • {activeTerm}
              </Text>
            </View>
          </View>
          <Text style={styles.headerSubtitle}>Select a topic to begin learning.</Text>
        </View>
        <SyncBadge gradeLevel={preferredGrade} />
      </View>

      {/* Subject tabs + Adaptive Level badge on the right */}
      {availableSubjects.length > 0 ? (
        <View style={[styles.subjectTabRow, { alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
            {availableSubjects.map((subj) => {
              const active = subj === selectedSubject;
              return (
                <TouchableOpacity
                  key={subj}
                  onPress={() => setSelectedSubject(subj)}
                  activeOpacity={0.75}
                  style={[styles.subjectTab, active && styles.subjectTabActive]}
                  accessibilityLabel={subj}
                >
                  <Text style={[styles.subjectTabText, active && styles.subjectTabTextActive]}>
                    {subj}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: Colors.border,
            backgroundColor: Colors.bgCard,
          }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 11, color: Colors.textMain }}>
              Adaptive Level:
            </Text>
            <Text style={{
              fontFamily: Fonts.bodyBold,
              fontSize: 11,
              color:
                currentAdaptiveTier === 'Easy'
                  ? Colors.success
                  : currentAdaptiveTier === 'Difficult'
                  ? Colors.danger
                  : Colors.warning,
            }}>
              {currentAdaptiveTier}
            </Text>
          </View>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* English lock notice */}
        {isEnglishLocked(preferredGrade) && (
          <GlassCard padding={Spacing.md} style={{ borderColor: Colors.warningBorder, gap: Spacing.xs, marginBottom: Spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs }}>
              <Lock size={16} color={Colors.warning} />
              <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.sm, color: Colors.warning }}>
                English is locked
              </Text>
            </View>
            <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.sm, color: Colors.textMuted }}>
              Score 80%+ in Grade {preferredGrade} Mathematics to unlock.
              Your Maths score: {getMathAverageScore(preferredGrade)}%
            </Text>
          </GlassCard>
        )}

        {/* Recommended Next card (updates dynamically with studentProgress) */}
        {recommendedLesson && (
          <TouchableOpacity
            onPress={() => handleTopicPress(recommendedLesson.gradeLevel, recommendedLesson.topic)}
            activeOpacity={0.85}
            style={{ marginBottom: Spacing.md }}
          >
            <GlassCard padding={Spacing.md} style={{ borderColor: 'rgba(17,66,142,0.22)', backgroundColor: 'rgba(17,66,142,0.04)', gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={14} color={Colors.accentPrimary} />
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.accentPrimary, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Recommended Next
                  </Text>
                </View>
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.accentPrimary }}>
                  {recommendedLesson.bestScore !== null ? `Improve (${recommendedLesson.bestScore}%) →` : 'Start →'}
                </Text>
              </View>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.md, color: Colors.textMain }}>
                {recommendedLesson.topic}
              </Text>
              <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.textMuted }}>
                Grade {recommendedLesson.gradeLevel} · {selectedSubject}
              </Text>
            </GlassCard>
          </TouchableOpacity>
        )}

        <SectionHeader
          title={`${selectedSubject} Topics`}
          subtitle={
            topics.length === 0
              ? 'No topics available'
              : showAll
              ? `${topics.length} topics total`
              : `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, topics.length)} of ${topics.length}`
          }
          right={
            topics.length > PAGE_SIZE ? (
              <TouchableOpacity
                onPress={() => setShowAll(!showAll)}
                activeOpacity={0.7}
                style={{
                  backgroundColor: showAll ? Colors.accentPrimary : 'rgba(17,66,142,0.08)',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: Radius.full,
                  borderWidth: 1,
                  borderColor: showAll ? Colors.accentPrimary : 'rgba(17,66,142,0.15)',
                }}
              >
                <Text
                  style={{
                    fontFamily: Fonts.bodyBold,
                    fontSize: FontSizes.xs,
                    color: showAll ? Colors.white : Colors.accentPrimary,
                  }}
                >
                  {showAll ? 'Paginate' : `See All (${topics.length})`}
                </Text>
              </TouchableOpacity>
            ) : null
          }
        />

        {topics.length === 0 ? (
          // O3: Differentiated empty states by context
          !classroomId ? (
            <GlassCard variant="subtle" padding={Spacing.xl} style={{ alignItems: 'center', gap: Spacing.sm }}>
              <Inbox size={40} color={Colors.textMuted} />
              <Text style={styles.emptyTitle}>No Classroom Linked</Text>
              <Text style={styles.emptySubtitle}>
                Ask your teacher for an invite code and enter it on the Home tab to load your lessons.
              </Text>
            </GlassCard>
          ) : appMode === 'offline' ? (
            <GlassCard variant="subtle" padding={Spacing.xl} style={{ alignItems: 'center', gap: Spacing.sm }}>
              <WifiOff size={40} color={Colors.textMuted} />
              <Text style={styles.emptyTitle}>No Lessons Available Offline</Text>
              <Text style={styles.emptySubtitle}>
                Connect to the internet to download your lessons from your teacher.
              </Text>
            </GlassCard>
          ) : (
            <GlassCard variant="subtle" padding={Spacing.xl} style={{ alignItems: 'center', gap: Spacing.sm }}>
              <Inbox size={40} color={Colors.textMuted} />
              <Text style={styles.emptyTitle}>
                {activeSubjects.length === 0 ? 'No Active Subjects' : 'No Topics Yet'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {activeSubjects.length === 0
                  ? 'Your teacher has not activated any subjects for your grade level yet.'
                  : "Pull down to refresh and load your teacher's activities."}
              </Text>
            </GlassCard>
          )
        ) : (
          <View style={{ gap: Spacing.sm }}>
            {displayedTopics.map(({ gradeLevel, topic }) => {
              const { completionPercent, bestScore } = getTopicStats(gradeLevel, topic);
              const questionCount = getQuestionCount(gradeLevel, topic);
              const isProgLocked = isLessonLocked(selectedSubject, gradeLevel, topic, studentProgress, preferredGrade, itemBank);
              const isEngLocked = isEnglishLocked(gradeLevel);
              const isLocked = isProgLocked || isEngLocked;

              let lockReason = undefined;
              if (isEngLocked) {
                const mathScore = getMathAverageScore(gradeLevel);
                lockReason = `Reach 80% in Math first (${mathScore}% now)`;
              } else if (isProgLocked) {
                // Find custom chronological sequence
                let customSequence: { subject: string; gradeLevel: number; topic: string; orderIndex: number }[] = [];
                if (itemBank) {
                  for (const sub of Object.keys(itemBank)) {
                    const subData = itemBank[sub];
                    if (subData && typeof subData === 'object') {
                      for (const gr of Object.keys(subData)) {
                        const grData = subData[gr];
                        if (grData && typeof grData === 'object') {
                          for (const top of Object.keys(grData)) {
                            const topicData = grData[top];
                            if (topicData?.studyContent?.orderIndex !== undefined) {
                              customSequence.push({
                                subject: sub,
                                gradeLevel: parseInt(gr, 10),
                                topic: top,
                                orderIndex: topicData.studyContent.orderIndex,
                              });
                            }
                          }
                        }
                      }
                    }
                  }
                  customSequence.sort((a, b) => a.orderIndex - b.orderIndex);
                }

                if (customSequence.length > 0) {
                  const index = customSequence.findIndex(
                    (item) => item.subject === selectedSubject && item.gradeLevel === gradeLevel && item.topic === topic
                  );
                  if (index > 0) {
                    const prevLesson = customSequence[index - 1];
                    lockReason = `Complete ${prevLesson.topic} first`;
                  } else {
                    lockReason = 'Locked';
                  }
                } else {
                  const seq = LESSON_SEQUENCE[selectedSubject];
                  const index = seq.findIndex((item) => item.grade === gradeLevel && item.topic === topic);
                  if (index > 0) {
                    const prevLesson = seq[index - 1];
                    lockReason = `Complete Grade ${prevLesson.grade} ${prevLesson.topic} first`;
                  } else {
                    lockReason = 'Locked';
                  }
                }
              }

              return (
                <LessonCard
                  key={topic}
                  topic={topic}
                  subject={selectedSubject}
                  gradeLevel={gradeLevel}
                  completionPercent={completionPercent}
                  bestScore={bestScore}
                  questionCount={questionCount}
                  isLocked={isLocked}
                  lockReason={lockReason}
                  onPress={() => handleTopicPress(gradeLevel, topic)}
                  accessibilityLabel={`Start ${topic}`}
                />
              );
            })}
          </View>
        )}

        {/* ── Pagination Controls ── */}
        {!showAll && totalPages > 1 && (
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: Spacing.sm,
            marginTop: Spacing.xs,
          }}>
            <TouchableOpacity
              onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: Radius.md,
                backgroundColor: currentPage === 1 ? Colors.bgInput : '#EEF4FF',
                borderWidth: 1,
                borderColor: currentPage === 1 ? Colors.border : '#D0E1FD',
                opacity: currentPage === 1 ? 0.45 : 1,
              }}
            >
              <ChevronLeft size={16} color={currentPage === 1 ? Colors.textDark : Colors.accentPrimary} />
              <Text style={{
                fontFamily: Fonts.bodyBold,
                fontSize: FontSizes.xs,
                color: currentPage === 1 ? Colors.textDark : Colors.accentPrimary,
              }}>
                Previous
              </Text>
            </TouchableOpacity>

            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: Colors.bgInput,
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: Radius.full,
              borderWidth: 1,
              borderColor: Colors.border,
            }}>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.textMain, fontVariant: ['tabular-nums'] }}>
                Page {currentPage} of {totalPages}
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: Radius.md,
                backgroundColor: currentPage === totalPages ? Colors.bgInput : '#EEF4FF',
                borderWidth: 1,
                borderColor: currentPage === totalPages ? Colors.border : '#D0E1FD',
                opacity: currentPage === totalPages ? 0.45 : 1,
              }}
            >
              <Text style={{
                fontFamily: Fonts.bodyBold,
                fontSize: FontSizes.xs,
                color: currentPage === totalPages ? Colors.textDark : Colors.accentPrimary,
              }}>
                Next
              </Text>
              <ChevronRight size={16} color={currentPage === totalPages ? Colors.textDark : Colors.accentPrimary} />
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: Spacing['3xl'] }} />
      </ScrollView>
    </SafeAreaView>
  );
}
