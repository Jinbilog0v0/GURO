import React, { useState } from 'react';
import {
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore, resolveServerUrl } from '../store/useAppStore';
import { Colors } from '../theme/colors';
import { Spacing, Radius } from '../theme/spacing';
import { Fonts, FontSizes } from '../theme/typography';
import { GlassCard } from '../components/ui/GlassCard';
import { PrimaryButton, SecondaryButton, DangerButton } from '../components/ui/Buttons';
import { SectionHeader } from '../components/ui/SectionHeader';
import { ThemedTextInput } from '../components/ui/ThemedTextInput';
import { Checkbox } from '../components/ui/Checkbox';
import { Badge } from '../components/ui/Badge';
import { SyncBadge } from '../components/shared/SyncBadge';
import { toast } from '../components';
import { EducationalImagePicker } from '../components/ui/EducationalImagePicker';
import { styles } from '../styles/TeacherDashboard.styles';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  BookOpen,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Send,
  AlertTriangle,
  Calendar,
  FileText,
  Target,
} from 'lucide-react-native';

interface CompetencyDraft {
  id: string;
  melcCode: string;
  description: string;
  bloomLevel: string;
}

interface QuestionDraft {
  id: string;
  competencyId?: string;
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  feedback: string;
  imageUrl?: string;
}

function emptyQuestion(competencyId = 'C1'): QuestionDraft {
  return {
    id: Math.random().toString(36).slice(2, 9),
    competencyId,
    questionText: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    feedback: '',
    imageUrl: '',
  };
}

export function TeacherLessonBuilderScreen() {
  const currentUser = useAppStore((state) => state.currentUser);
  const activeSchoolYear = useAppStore((state) => state.activeSchoolYear || '2026-2027');
  const activeTerm = useAppStore((state) => state.activeTerm || 'Quarter 1');
  const serverUrlFromStore = useAppStore((state) => state.serverUrl);
  const serverUrl = serverUrlFromStore || process.env.EXPO_PUBLIC_API_URL || 'https://neoguro.app';

  const [subject, setSubject] = useState<'Mathematics' | 'English'>('Mathematics');
  const [grade, setGrade] = useState<number>(4);
  const [topic, setTopic] = useState('');
  const [studyIntro, setStudyIntro] = useState('');
  const [prerequisitesText, setPrerequisitesText] = useState('');
  const [competencies, setCompetencies] = useState<CompetencyDraft[]>([
    { id: 'C1', melcCode: '', description: '', bloomLevel: 'Understanding' },
  ]);
  const [lessonImage, setLessonImage] = useState('');
  const [attachedDocName, setAttachedDocName] = useState('');
  const [attachedDocType, setAttachedDocType] = useState<'pdf' | 'pptx' | ''>('');
  const [extractingDoc, setExtractingDoc] = useState(false);
  const [questions, setQuestions] = useState<QuestionDraft[]>([emptyQuestion()]);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const classroomId = currentUser?.classroomId || useAppStore((state) => state.classroomId);

  const updateQuestion = (id: string, patch: Partial<QuestionDraft>) => {
    setQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, ...patch } : q)),
    );
  };

  const updateOption = (id: string, idx: number, value: string) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== id) return q;
        const opts = [...q.options] as [string, string, string, string];
        opts[idx] = value;
        return { ...q, options: opts };
      }),
    );
  };

  const addQuestion = () => {
    if (questions.length >= 20) {
      toast.warning('Maximum of 20 questions per lesson.');
      return;
    }
    setQuestions((prev) => [...prev, emptyQuestion()]);
  };

  const removeQuestion = (id: string) => {
    if (questions.length === 1) {
      toast.warning('At least one question is required.');
      return;
    }
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    setSelectedQuestionIds((prev) => prev.filter((i) => i !== id));
  };

  const toggleSelectQuestion = (id: string) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedQuestionIds.length === questions.length) {
      setSelectedQuestionIds([]);
    } else {
      setSelectedQuestionIds(questions.map((q) => q.id));
    }
  };

  const deleteSelectedQuestions = () => {
    if (selectedQuestionIds.length === 0) return;
    if (selectedQuestionIds.length === questions.length) {
      deleteAllQuestions();
      return;
    }
    setQuestions((prev) => prev.filter((q) => !selectedQuestionIds.includes(q.id)));
    setSelectedQuestionIds([]);
    toast.success(`Removed ${selectedQuestionIds.length} question(s).`);
  };

  const deleteAllQuestions = () => {
    setQuestions([emptyQuestion()]);
    setSelectedQuestionIds([]);
    toast.success('Reset questions to 1 clean slot.');
  };

  const handlePickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-powerpoint',
        ],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setExtractingDoc(true);
        toast.info('Extracting content from document...');

        const base64Str = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const isPptx = asset.name.toLowerCase().endsWith('.pptx');
        const detectedType: 'pdf' | 'pptx' = isPptx ? 'pptx' : 'pdf';

        const resolvedUrl = resolveServerUrl(serverUrl);
        const res = await fetch(`${resolvedUrl}/api/lesson/extract-document`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${useAppStore.getState().token}`,
          },
          body: JSON.stringify({
            fileBase64: base64Str,
            fileName: asset.name,
            fileType: detectedType,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          setAttachedDocName(asset.name);
          setAttachedDocType(detectedType);

          if (!topic.trim() && data.suggestedTopic) {
            setTopic(data.suggestedTopic);
          }

          if (data.text) {
            if (!studyIntro.trim()) {
              setStudyIntro(data.text);
            } else {
              setStudyIntro((prev) => `${prev}\n\n--- Extracted from ${asset.name} ---\n${data.text}`);
            }
          }
          const slidesMsg = data.slidesCount ? ` (${data.slidesCount} slides)` : '';
          toast.success(`Extracted content from ${asset.name}${slidesMsg}!`);
        } else {
          const errData = await res.json().catch(() => ({}));
          toast.error(errData.error || 'Failed to extract content from file.');
        }
      }
    } catch (err: any) {
      toast.error(err.message || 'Error reading document file.');
    } finally {
      setExtractingDoc(false);
    }
  };

  const handleClearDocument = () => {
    setAttachedDocName('');
    setAttachedDocType('');
  };

  const validateAndSubmit = async () => {
    if (!topic.trim()) {
      toast.error('Please enter a lesson topic.');
      return;
    }
    if (!classroomId) {
      toast.warning('An active classroom code is required to save this lesson.');
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.questionText.trim()) {
        toast.error(`Question ${i + 1}: question text cannot be empty.`);
        return;
      }
      const filled = q.options.filter((o) => o.trim().length > 0);
      if (filled.length < 2) {
        toast.error(`Question ${i + 1}: at least 2 options are required.`);
        return;
      }
      if (!q.options[q.correctIndex]?.trim()) {
        toast.error(`Question ${i + 1}: the marked correct answer is empty.`);
        return;
      }
    }

    const validCompetencies = competencies
      .filter((c) => c.description.trim())
      .map((c) => ({
        id: c.id,
        ...(c.melcCode.trim() ? { melcCode: c.melcCode.trim() } : {}),
        description: c.description.trim(),
        bloomLevel: c.bloomLevel || 'Understanding',
      }));

    const parsedPrerequisites = prerequisitesText
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    const payload = {
      classroomId,
      subject,
      grade,
      topic: topic.trim(),
      studyContent: (studyIntro.trim() || lessonImage.trim() || attachedDocName || validCompetencies.length > 0)
        ? {
            introduction: studyIntro.trim(),
            ...(validCompetencies.length > 0 ? { competencies: validCompetencies } : {}),
            ...(parsedPrerequisites.length > 0 ? { prerequisites: parsedPrerequisites } : {}),
            imageUrl: lessonImage.trim() || undefined,
            vocabulary: [],
            summary: [],
            attachedDocument: attachedDocName ? {
              fileName: attachedDocName,
              fileType: attachedDocType,
            } : undefined,
          }
        : null,
       questions: questions.map((q, i) => {
        const isFIB = q.questionText.includes('[[blank]]');
        return {
          id: `MANUAL-${q.id}`,
          ...(q.competencyId ? { competencyId: q.competencyId } : {}),
          questionText: q.questionText.trim(),
          options: q.options.filter((o) => o.trim()),
          correctAnswer: q.options[q.correctIndex].trim(),
          difficulty: 'Average',
          category: 'Figures of Speech',
          type: isFIB ? 'fill-in-the-blank' : 'multiple-choice',
          imageUrl: q.imageUrl?.trim() || undefined,
          feedback: { en: q.feedback.trim() || 'Review the lesson content and try again.', fil: '' },
        };
      }),
    };

    setSubmitting(true);
    try {
      const resolvedUrl = resolveServerUrl(serverUrl);
      const res = await fetch(`${resolvedUrl}/api/classroom/update-lesson`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${useAppStore.getState().token}`,
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        toast.success(`"${topic.trim()}" lesson saved to classroom bank!`);
        setTopic('');
        setStudyIntro('');
        setLessonImage('');
        setAttachedDocName('');
        setAttachedDocType('');
        setQuestions([emptyQuestion()]);
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || `Server error: ${res.status}`);
      }
    } catch (e: any) {
      toast.error(e.message || 'Network error saving lesson.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {/* ── Header (Sticky, Full-Width Edge-to-Edge) ── */}
      <View style={styles.header}>
        <View style={styles.headerAccentLine} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.sm }}>
          <View style={styles.headerLeft}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={styles.screenTitle}>Manual Lesson Builder</Text>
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
            <Text style={styles.screenSubtitle}>Create Lesson Manually</Text>
          </View>
          <View style={styles.headerRight}>
            <Badge label="Teacher" variant="indigo" style={styles.roleBadge} />
            <SyncBadge />
          </View>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >

          {!classroomId && (
            <GlassCard style={[styles.section, { borderColor: Colors.warningBorder, backgroundColor: Colors.warningGlow }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <AlertTriangle size={16} color={Colors.warning} />
                <Text style={{ fontFamily: Fonts.bodyBold, color: Colors.warning, fontSize: FontSizes.sm }}>
                  Active Classroom Required
                </Text>
              </View>
              <Text style={{ fontFamily: Fonts.body, color: Colors.textMuted, fontSize: FontSizes.xs }}>
                Link this teacher account to a classroom first so lessons can be saved to your private bank.
              </Text>
            </GlassCard>
          )}

          {/* Course Config */}
          <GlassCard style={styles.section}>
            <SectionHeader
              title={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                  <BookOpen size={20} color={Colors.accentPrimary} />
                  <Text style={{ fontFamily: Fonts.display, fontSize: FontSizes.xl, color: Colors.textMain }}>Step 1: Lesson Metadata</Text>
                </View>
              }
              subtitle="Set subject, grade, and topic"
            />

            {/* Subject */}
            <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.sm, color: Colors.textMuted, marginBottom: Spacing.xs, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Subject
            </Text>
            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md }}>
              {(['Mathematics', 'English'] as const).map((sub) => {
                const active = subject === sub;
                return (
                  <TouchableOpacity
                    key={sub}
                    onPress={() => setSubject(sub)}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: Spacing.md,
                      backgroundColor: active ? Colors.accentPrimaryDeep : Colors.bgInput,
                      borderRadius: Radius.md,
                      borderWidth: 1,
                      borderColor: active ? Colors.accentPrimary : Colors.border,
                    }}
                  >
                    <Text style={{ fontFamily: active ? Fonts.bodyBold : Fonts.bodySemiBold, color: active ? Colors.accentPrimary : Colors.textMuted }}>
                      {sub}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Grade */}
            <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.sm, color: Colors.textMuted, marginBottom: Spacing.xs, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Grade Level
            </Text>
            <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md }}>
              {([4, 5, 6] as const).map((g) => {
                const active = grade === g;
                return (
                  <TouchableOpacity
                    key={g}
                    onPress={() => setGrade(g)}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: Spacing.md,
                      backgroundColor: active ? Colors.accentPrimaryDeep : Colors.bgInput,
                      borderRadius: Radius.md,
                      borderWidth: 1,
                      borderColor: active ? Colors.accentPrimary : Colors.border,
                    }}
                  >
                    <Text style={{ fontFamily: active ? Fonts.bodyBold : Fonts.bodySemiBold, color: active ? Colors.accentPrimary : Colors.textMuted }}>
                      Grade {g}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Reference Document Import (PDF / PPTX) */}
            <View style={{ marginBottom: Spacing.md }}>
              <TouchableOpacity
                onPress={handlePickDocument}
                disabled={extractingDoc}
                activeOpacity={0.75}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  paddingVertical: Spacing.md,
                  backgroundColor: 'rgba(17,66,142,0.04)',
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: Colors.accentPrimary,
                  borderRadius: Radius.md,
                  opacity: extractingDoc ? 0.6 : 1,
                }}
              >
                <FileText size={18} color={Colors.accentPrimary} />
                <Text style={{ fontFamily: Fonts.bodyBold, color: Colors.accentPrimary }}>
                  {extractingDoc ? 'Extracting Slide Content...' : attachedDocName ? 'Change Reference Document' : 'Upload PDF or PowerPoint (.pptx)'}
                </Text>
              </TouchableOpacity>
            </View>

            {attachedDocName !== '' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: attachedDocType === 'pptx' ? 'rgba(234,88,12,0.08)' : 'rgba(17,66,142,0.06)', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.sm, marginBottom: Spacing.md, borderWidth: 1, borderColor: attachedDocType === 'pptx' ? 'rgba(234,88,12,0.2)' : 'rgba(17,66,142,0.1)' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <View style={{
                    backgroundColor: attachedDocType === 'pptx' ? 'rgba(234,88,12,0.2)' : 'rgba(17,66,142,0.15)',
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    borderRadius: 4,
                  }}>
                    <Text style={{
                      fontFamily: Fonts.bodyBold,
                      fontSize: 9,
                      color: attachedDocType === 'pptx' ? '#C2410C' : Colors.accentPrimary,
                      textTransform: 'uppercase',
                    }}>
                      {attachedDocType || 'DOC'}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.xs, color: Colors.textMain, flex: 1 }} numberOfLines={1}>
                    {attachedDocName}
                  </Text>
                </View>
                <TouchableOpacity onPress={handleClearDocument} style={{ padding: 4 }}>
                  <Trash2 size={16} color={Colors.danger} />
                </TouchableOpacity>
              </View>
            )}

            <ThemedTextInput
              label="Lesson Topic *"
              placeholder="e.g. Adding Dissimilar Fractions"
              value={topic}
              onChangeText={setTopic}
              containerStyle={styles.inputSpacing}
            />

            <ThemedTextInput
              label="Study Guide Introduction (optional)"
              placeholder="Provide a brief intro students read before attempting the quiz…"
              value={studyIntro}
              onChangeText={setStudyIntro}
              multiline
              numberOfLines={4}
              style={styles.textArea}
              containerStyle={styles.inputSpacing}
            />

            <EducationalImagePicker
              label="Lesson Summary Visualization"
              value={lessonImage}
              onChange={setLessonImage}
              defaultPrompt={topic || 'Lesson Visual'}
              subject={subject}
              grade={grade}
              context="intro"
            />

            <ThemedTextInput
              label="Prerequisite Topics (Optional, comma-separated)"
              placeholder="e.g. Whole Numbers, Basic Addition"
              value={prerequisitesText}
              onChangeText={setPrerequisitesText}
            />

            {/* Lesson Goals / DepEd MELCs */}
            <View style={{ marginTop: Spacing.sm, padding: Spacing.md, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: 'rgba(17,66,142,0.03)', gap: Spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Target size={14} color={Colors.accentPrimary} />
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.textMain }}>
                    LESSON GOALS / DEPED MELCS
                  </Text>
                </View>
                {competencies.length < 5 && (
                  <TouchableOpacity
                    onPress={() =>
                      setCompetencies((prev) => [
                        ...prev,
                        { id: `C${prev.length + 1}`, melcCode: '', description: '', bloomLevel: 'Understanding' },
                      ])
                    }
                  >
                    <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.accentPrimary }}>
                      + Add Goal
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {competencies.map((comp, cIdx) => (
                <View key={comp.id} style={{ padding: Spacing.sm, borderRadius: Radius.sm, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bgCard, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Badge label={comp.id} variant="indigo" />
                    {competencies.length > 1 && (
                      <TouchableOpacity onPress={() => setCompetencies((prev) => prev.filter((_, i) => i !== cIdx))}>
                        <Trash2 size={14} color={Colors.danger} />
                      </TouchableOpacity>
                    )}
                  </View>
                  <ThemedTextInput
                    label="MELC Code (Optional)"
                    placeholder="e.g. M4NS-IIa-1"
                    value={comp.melcCode}
                    onChangeText={(val) =>
                      setCompetencies((prev) => prev.map((item, i) => (i === cIdx ? { ...item, melcCode: val } : item)))
                    }
                  />
                  <ThemedTextInput
                    label="Expected Outcome"
                    placeholder="At the end of this lesson, students are expected to..."
                    value={comp.description}
                    onChangeText={(val) =>
                      setCompetencies((prev) => prev.map((item, i) => (i === cIdx ? { ...item, description: val } : item)))
                    }
                  />
                </View>
              ))}
            </View>
          </GlassCard>

          {/* Questions */}
          <SectionHeader
            title={`Step 2: Item Bank Questions (${questions.length})`}
            subtitle="Tap a letter bubble to mark the correct answer"
          />

          {/* Batch Question Actions */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: Spacing.sm }}>
            <Checkbox
              checked={selectedQuestionIds.length === questions.length && questions.length > 0}
              onPress={toggleSelectAll}
              label={selectedQuestionIds.length === questions.length ? 'Deselect All' : 'Select All'}
              containerStyle={{
                backgroundColor: 'rgba(17,66,142,0.06)',
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: Radius.md,
                borderWidth: 1,
                borderColor: 'rgba(17,66,142,0.15)',
                minHeight: 40,
              }}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {selectedQuestionIds.length > 0 && (
                <TouchableOpacity
                  onPress={deleteSelectedQuestions}
                  activeOpacity={0.7}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: 'rgba(239,68,68,0.1)',
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: 'rgba(239,68,68,0.25)',
                  }}
                >
                  <Trash2 size={13} color={Colors.danger} />
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 11, color: Colors.danger }}>
                    Delete ({selectedQuestionIds.length})
                  </Text>
                </TouchableOpacity>
              )}

              {questions.length > 1 && (
                <TouchableOpacity
                  onPress={deleteAllQuestions}
                  activeOpacity={0.7}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                  }}
                >
                  <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: 11, color: Colors.dangerText }}>
                    Delete All
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {questions.map((q, qIdx) => (
            <GlassCard key={q.id} style={[styles.section, { marginBottom: Spacing.md }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Checkbox
                    checked={selectedQuestionIds.includes(q.id)}
                    onPress={() => toggleSelectQuestion(q.id)}
                    accessibilityLabel={`Select question ${qIdx + 1}`}
                  />
                  <Badge label={`Q${qIdx + 1}`} variant="indigo" />
                </View>
                <TouchableOpacity onPress={() => removeQuestion(q.id)} activeOpacity={0.75}>
                  <Trash2 size={16} color={Colors.danger} />
                </TouchableOpacity>
              </View>

              {competencies.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: Spacing.sm }}>
                  <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: 11, color: Colors.textMuted }}>
                    Aligned Goal:
                  </Text>
                  {competencies.map((comp) => {
                    const active = (q.competencyId || competencies[0]?.id) === comp.id;
                    return (
                      <TouchableOpacity
                        key={comp.id}
                        onPress={() => updateQuestion(q.id, { competencyId: comp.id })}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: Radius.full,
                          borderWidth: 1,
                          borderColor: active ? Colors.accentPrimary : Colors.border,
                          backgroundColor: active ? Colors.accentPrimaryDeep : Colors.bgInput,
                        }}
                      >
                        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 11, color: active ? Colors.accentPrimary : Colors.textMuted }}>
                          {comp.id}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <ThemedTextInput
                label="Question Text *"
                placeholder="Type the question here…"
                value={q.questionText}
                onChangeText={(v) => updateQuestion(q.id, { questionText: v })}
                multiline
                numberOfLines={3}
                containerStyle={{ marginBottom: Spacing.md }}
              />

              <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.sm, color: Colors.textMuted, marginBottom: Spacing.xs }}>
                Answer Options — tap a letter to mark correct
              </Text>
              {q.options.map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                const isCorrect = q.correctIndex === idx;
                return (
                  <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm }}>
                    <TouchableOpacity
                      onPress={() => updateQuestion(q.id, { correctIndex: idx })}
                      activeOpacity={0.75}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: isCorrect ? Colors.success : Colors.bgInput,
                        borderWidth: 1,
                        borderColor: isCorrect ? Colors.success : Colors.border,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isCorrect
                        ? <CheckCircle2 size={16} color={Colors.white} />
                        : <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.sm, color: Colors.textMain }}>{letter}</Text>
                      }
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                      <ThemedTextInput
                        placeholder={`Option ${letter}`}
                        value={opt}
                        onChangeText={(v) => updateOption(q.id, idx, v)}
                        containerStyle={{ marginBottom: 0 }}
                      />
                    </View>
                  </View>
                );
              })}

              <ThemedTextInput
                label="Feedback (optional)"
                placeholder="Hint or explanation shown after answering…"
                value={q.feedback}
                onChangeText={(v) => updateQuestion(q.id, { feedback: v })}
                containerStyle={{ marginTop: Spacing.sm, marginBottom: Spacing.sm }}
              />

              <EducationalImagePicker
                label="Question Visualization / Diagram (Optional)"
                value={q.imageUrl || ''}
                onChange={(v) => updateQuestion(q.id, { imageUrl: v })}
                defaultPrompt={`${topic}: ${q.questionText || 'Question visual'}`}
                subject={subject}
                grade={grade}
                context="question"
              />
            </GlassCard>
          ))}

          <SecondaryButton
            label="Add Another Question"
            icon={<Plus size={16} color={Colors.textMuted} style={{ marginRight: 6 }} />}
            onPress={addQuestion}
            style={{ marginBottom: Spacing.md }}
          />

          <PrimaryButton
            label={`Commit ${questions.length} Question${questions.length !== 1 ? 's' : ''} to Classroom`}
            icon={<Send size={16} color={Colors.white} style={{ marginRight: 6 }} />}
            onPress={validateAndSubmit}
            loading={submitting}
            style={{ marginBottom: Spacing.xl }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
