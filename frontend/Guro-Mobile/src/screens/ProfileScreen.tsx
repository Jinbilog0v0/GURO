/**
 * ProfileScreen — Me tab.
 * Avatar display, outfit shop, sound toggle, classroom link/unlink,
 * and PIN-protected access to Parent Portal and Teacher Console.
 */

import React, { useState } from 'react';
import {
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Alert,
  Switch,
  Modal,
  Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAppStore } from '../store/useAppStore';
import * as Network from 'expo-network';
import { getTeacherDerivedPin, getParentAccessCode } from '../utils/security';
import {
  Settings,
  Users,
  Rocket,
  LogOut,
  Link,
  School,
  Volume2,
  ChevronRight,
  Star,
  Key,
  Copy,
} from 'lucide-react-native';

import { Colors } from '../theme/colors';
import { Fonts, FontSizes } from '../theme/typography';
import { Spacing, Radius } from '../theme/spacing';
import { GlassCard } from '../components/ui/GlassCard';
import { SectionHeader } from '../components/ui/SectionHeader';
import { PinPad } from '../components/shared/PinPad';
import { ThemedTextInput } from '../components/ui/ThemedTextInput';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { SyncBadge } from '../components/shared/SyncBadge';
import { styles } from '../styles/ProfileScreen.styles';
import { getAppVersionFooter } from '../constants/appVersion';
import { toast } from '../components';

type PinTarget = 'teacher' | 'parent' | 'parent-setup';

const OUTFIT_OPTIONS = [
  { key: 'default', label: 'Classic', emoji: '🦉', cost: 0 },
  { key: 'graduation_cap', label: 'Scholar Cap', emoji: '🎓', cost: 20 },
  { key: 'detective_hat', label: 'Detective', emoji: '🕵️‍♂️', cost: 35 },
  { key: 'space_visor', label: 'Astronaut', emoji: '🧑‍🚀', cost: 50 },
  { key: 'wizard_cape', label: 'Wizard', emoji: '🧙‍♂️', cost: 65 },
  { key: 'crown', label: 'Royalty', emoji: '👑', cost: 80 },
  { key: 'superhero_cape', label: 'Super Hero', emoji: '🦸', cost: 100 },
  { key: 'party_hat', label: 'Party Hat', emoji: '🥳', cost: 120 },
  { key: 'artist_beret', label: 'Artist', emoji: '🎨', cost: 150 },
  { key: 'scientist_goggles', label: 'Lab Goggles', emoji: '🔬', cost: 180 },
];

export function ProfileScreen() {
  const navigation = useNavigation<any>();

  const currentUser         = useAppStore((s) => s.currentUser);
  const guestName           = useAppStore((s) => s.guestName);
  const avatarEmoji         = useAppStore((s) => s.avatarEmoji);
  const mascotOutfit        = useAppStore((s) => s.mascotOutfit || 'default');
  const ownedOutfits        = useAppStore((s) => s.ownedOutfits || ['default']);
  const virtualStars        = useAppStore((s) => s.virtualStars || 0);
  const soundEffectsEnabled = useAppStore((s) => s.soundEffectsEnabled);
  const setSoundEffectsEnabled = useAppStore((s) => s.setSoundEffectsEnabled);
  const appMode             = useAppStore((s) => s.appMode);
  const classroomId         = useAppStore((s) => s.classroomId);
  const teacherName         = useAppStore((s) => s.teacherName);
  const setClassroomId      = useAppStore((s) => s.setClassroomId);
  const fetchItemBankFromServer = useAppStore((s) => s.fetchItemBankFromServer);
  const parentPin           = useAppStore((s) => s.parentPin);
  const setParentPin        = useAppStore((s) => s.setParentPin);
  const studentId           = useAppStore((s) => s.studentId);
  const logoutFromCloud     = useAppStore((s) => s.logoutFromCloud);
  const preferredGrade      = useAppStore((s) => s.preferredGrade || 4);
  const setMascotOutfit     = useAppStore((s) => s.setMascotOutfit);
  const purchaseOutfit      = useAppStore((s) => s.purchaseOutfit);
  const serverUrlFromStore  = useAppStore((s) => s.serverUrl);

  const [pinVisible,  setPinVisible]  = useState(false);
  const [pinTarget,   setPinTarget]   = useState<PinTarget>('teacher');
  const [classModal,  setClassModal]  = useState(false);
  const [classCode,   setClassCode]   = useState('');
  const [isLinking,   setIsLinking]   = useState(false);
  const [resetPinModal, setResetPinModal] = useState(false);
  const [resetCodeInput, setResetCodeInput] = useState('');

  // Custom Modal states
  const [unlinkModalVisible, setUnlinkModalVisible] = useState(false);
  const [unlinkChallenge, setUnlinkChallenge] = useState('');
  const [unlinkTyped, setUnlinkTyped] = useState('');
  const [outfitToBuy, setOutfitToBuy] = useState<{ key: string; label: string; cost: number } | null>(null);
  const [logoutModalVisible, setLogoutModalVisible] = useState(false);
  const [teacherForgotPinNotice, setTeacherForgotPinNotice] = useState(false);

  const studentName = guestName ?? currentUser?.name ?? 'Explorer';
  const studentAccessCode =
    (currentUser as any)?.parent_access_token ||
    getParentAccessCode(studentId || currentUser?.userId || guestName || 'STUDENT');
  const outfitEmoji = mascotOutfit !== 'default' ? (OUTFIT_OPTIONS.find(o => o.key === mascotOutfit)?.emoji || '') : '';

  // ── PIN ─────────────────────────────────────────────────────────────────────
  const openTeacherPin = () => { setPinTarget('teacher');               setPinVisible(true); };
  const openParentPin  = () => { setPinTarget(parentPin ? 'parent' : 'parent-setup'); setPinVisible(true); };

  const handlePinSubmit = async (pin: string): Promise<boolean> => {
    if (pinTarget === 'teacher') {
      const derived = getTeacherDerivedPin(classroomId, studentId);
      if (pin !== derived) return false;
      setPinVisible(false);
      navigation.navigate('TeacherDashboard');
      return true;
    }
    if (pinTarget === 'parent') {
      if (pin !== parentPin) return false;
      setPinVisible(false);
      navigation.navigate('ParentDashboard');
      return true;
    }
    // parent-setup: save new PIN
    setParentPin(pin);
    setPinVisible(false);
    navigation.navigate('ParentDashboard');
    return true;
  };

  const handleForgotPin = () => {
    if (pinTarget === 'teacher') {
      setPinVisible(false);
      setTeacherForgotPinNotice(true);
    } else if (pinTarget === 'parent') {
      setPinVisible(false);
      setResetPinModal(true);
    }
  };

  const pinConfig: Record<PinTarget, { title: string; subtitle: string }> = {
    teacher:       { title: 'Teacher Access',   subtitle: 'Enter the teacher PIN to continue.' },
    parent:        { title: 'Parent Portal',     subtitle: 'Enter your parent PIN to continue.' },
    'parent-setup':{ title: 'Create Parent PIN', subtitle: 'Set a 4-digit PIN to protect the parent portal.' },
  };

  // ── Classroom ────────────────────────────────────────────────────────────────
  const handleLinkClassroom = async () => {
    const trimmed = classCode.trim();
    if (!trimmed) { toast.error('Please type a classroom invite code first.'); return; }

    // O10: Pre-check connectivity before attempting server fetch
    try {
      const netState = await Network.getNetworkStateAsync();
      const isOnline = netState.isConnected && netState.isInternetReachable !== false;
      if (!isOnline) {
        toast.error("You're offline. Connect to the internet to link a classroom.");
        return;
      }
    } catch {
      // Proceed and let fetch handle it
    }

    setIsLinking(true);
    try {
      let code = trimmed;
      let serverUrl = serverUrlFromStore || process.env.EXPO_PUBLIC_API_URL || 'https://neoguro.app';
      
      const firstAtIndex = trimmed.indexOf('@');
      if (firstAtIndex !== -1) {
        code = trimmed.substring(0, firstAtIndex);
        serverUrl = trimmed.substring(firstAtIndex + 1);
      }

      const normalizedCode = code.trim().toUpperCase();
      const codeRegex = /^[A-Z]{3,4}-G[4-6]-[A-Z0-9]{3}$/i;
      if (!codeRegex.test(normalizedCode)) {
        throw new Error('Invalid classroom code format. Use format like ENG-G6-ZE3');
      }
      const ok = await fetchItemBankFromServer(serverUrl, normalizedCode);
      if (ok) {
        setClassroomId(normalizedCode);
        // Pair student on server as a classroom member
        try {
          const activeStudentId = useAppStore.getState().studentId || 'GUEST';
          const activeGrade = useAppStore.getState().preferredGrade || 4;
          const base = serverUrl.replace(/\/+$/, '');
          await fetch(`${base}/api/classroom/pair`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(useAppStore.getState().token ? { Authorization: `Bearer ${useAppStore.getState().token}` } : {}),
            },
            body: JSON.stringify({ studentId: activeStudentId, classroomId: normalizedCode, gradeLevel: activeGrade }),
          });
        } catch {}
        setClassModal(false);
        setClassCode('');
        toast.success(`Classroom "${normalizedCode}" connected successfully.`);
      } else {
        toast.error('Could not connect. Check the code and your internet connection.');
      }
    } catch (e: any) {
      toast.error(e.message ?? 'Something went wrong.');
    } finally {
      setIsLinking(false);
    }
  };

  const handleUnlinkClassroom = () => {
    const words = ['LEAVE', 'EXIT', 'CONFIRM', 'CHANGE'];
    const word = words[Math.floor(Math.random() * words.length)];
    const digits = Math.floor(1000 + Math.random() * 9000);
    setUnlinkChallenge(`${word}-${digits}`);
    setUnlinkTyped('');
    setUnlinkModalVisible(true);
  };

  // ── Outfit ───────────────────────────────────────────────────────────────────
  const handleOutfitPress = (key: string, cost: number) => {
    const owned = ownedOutfits.includes(key);
    if (owned) { setMascotOutfit(key); return; }
    if (virtualStars < cost) {
      toast.error(`You need ${cost} stars to unlock this.`);
      return;
    }
    const label = OUTFIT_OPTIONS.find(o => o.key === key)?.label || key;
    setOutfitToBuy({ key, label, cost });
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.headerBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>GURO Profile</Text>
          <Text style={styles.headerSubtitle}>Account &amp; learning preferences.</Text>
        </View>
        <SyncBadge gradeLevel={preferredGrade} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Avatar card */}
        <GlassCard padding={Spacing.lg} style={{ alignItems: 'center', gap: Spacing.md }}>
          <View style={{ position: 'relative', width: 80, height: 80, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 64 }}>{avatarEmoji}</Text>
            {outfitEmoji ? (
              <Text style={{ fontSize: 28, position: 'absolute', top: -8, right: -8 }}>
                {outfitEmoji}
              </Text>
            ) : null}
          </View>
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text style={{ fontFamily: Fonts.display, fontSize: FontSizes.xl, color: Colors.textMain }}>
              {studentName}
            </Text>
            {currentUser?.email && (
              <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.sm, color: Colors.textMuted }}>
                {currentUser.email}
              </Text>
            )}
            <TouchableOpacity
              onPress={() => {
                Clipboard.setString(studentAccessCode);
                toast.success('6-digit student code copied!');
              }}
              activeOpacity={0.75}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                marginTop: 6,
                paddingHorizontal: Spacing.md,
                paddingVertical: 5,
                borderRadius: Radius.full,
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                borderWidth: 1,
                borderColor: 'rgba(245, 158, 11, 0.3)',
              }}
              accessibilityLabel={`Student code ${studentAccessCode}`}
            >
              <Key size={13} color="#D97706" />
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: '#B45309', letterSpacing: 1.5 }}>
                Code: {studentAccessCode}
              </Text>
              <Copy size={12} color="#D97706" />
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Star size={14} color="#F59E0B" fill="#F59E0B" />
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.sm, color: '#F59E0B' }}>
                {virtualStars} Stars
              </Text>
            </View>
            {classroomId && (
              <View style={{
                flexDirection: 'row', alignItems: 'center', gap: 4,
                backgroundColor: Colors.accentPrimaryDeep,
                paddingHorizontal: Spacing.sm, paddingVertical: 3,
                borderRadius: Radius.full,
              }}>
                <School size={12} color={Colors.accentPrimary} />
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.accentPrimary }}>
                  {classroomId.split('@')[0]}
                </Text>
              </View>
            )}
          </View>
        </GlassCard>

        {/* Outfit shop */}
        <SectionHeader title="Mascot Outfit Shop" subtitle="Dress up your companion using Stars." />
        <View style={{ flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap' }}>
          {OUTFIT_OPTIONS.map(({ key, label, emoji, cost }) => {
            const owned  = ownedOutfits.includes(key);
            const active = mascotOutfit === key;
            const canAfford = virtualStars >= cost;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => handleOutfitPress(key, cost)}
                activeOpacity={0.75}
                style={[
                  styles.outfitCard,
                  active && styles.outfitCardActive,
                  !owned && !canAfford && { opacity: 0.45 },
                ]}
              >
                <Text style={{ fontSize: 30 }}>{emoji}</Text>
                <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.xs, color: Colors.textMain, textAlign: 'center' }}>
                  {label}
                </Text>
                {!owned && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.textMuted }}>
                      {cost}
                    </Text>
                    <Star size={10} color={Colors.textMuted} fill={Colors.textMuted} />
                  </View>
                )}
                {owned && active && (
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.xs, color: Colors.success }}>
                    Equipped
                  </Text>
                )}
                {owned && !active && (
                  <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.textMuted }}>
                    Wear
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Quick settings */}
        <SectionHeader title="Settings" subtitle="Quick preferences." />
        <GlassCard padding={Spacing.lg} style={{ gap: Spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
              <Volume2 size={18} color={Colors.textMuted} />
              <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.sm, color: Colors.textMain }}>
                Sound Effects
              </Text>
            </View>
            <Switch
              value={soundEffectsEnabled}
              onValueChange={setSoundEffectsEnabled}
              trackColor={{ false: Colors.border, true: Colors.accentPrimary }}
              thumbColor={Colors.white}
            />
          </View>
          <View style={{ height: 1, backgroundColor: Colors.border }} />
          <TouchableOpacity
            onPress={() => navigation.navigate('Settings')}
            activeOpacity={0.75}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
              <Settings size={18} color={Colors.textMuted} />
              <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.sm, color: Colors.textMain }}>
                Full Settings
              </Text>
            </View>
            <ChevronRight size={16} color={Colors.textDark} />
          </TouchableOpacity>
        </GlassCard>

        {/* Classroom */}
        <SectionHeader title="My Classroom Connection" subtitle="Link to your teacher's classroom." />
        <GlassCard padding={Spacing.lg}>
          {classroomId ? (
            <View style={{ gap: Spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <School size={20} color={Colors.accentPrimary} />
                <View style={{ flex: 1, gap: 2 }}>
                  {teacherName ? (
                    <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.sm, color: Colors.textMain }}>
                      Teacher: <Text style={{ color: Colors.accentPrimary }}>{teacherName}</Text>
                    </Text>
                  ) : null}
                  <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.textMuted }}>
                    Classroom Code: {classroomId}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={handleUnlinkClassroom} activeOpacity={0.75} style={{ alignSelf: 'flex-start' }}>
                <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.sm, color: Colors.dangerText }}>
                  Unlink Classroom
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => setClassModal(true)}
              activeOpacity={0.75}
              style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}
            >
              <Link size={18} color={Colors.accentPrimary} />
              <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.sm, color: Colors.accentPrimary }}>
                Link a Classroom
              </Text>
            </TouchableOpacity>
          )}
        </GlassCard>

        {/* Adult portals */}
        <SectionHeader title="Adult Portals" subtitle="Access requires a PIN." />
        <View style={{ gap: Spacing.sm }}>
          <TouchableOpacity onPress={openParentPin} activeOpacity={0.75}>
            <GlassCard padding={Spacing.lg} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <Users size={22} color={Colors.accentPrimary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.md, color: Colors.textMain }}>
                  Parent Portal
                </Text>
                <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.sm, color: Colors.textMuted }}>
                  Manage parental controls
                </Text>
              </View>
              <ChevronRight size={16} color={Colors.textDark} />
            </GlassCard>
          </TouchableOpacity>

          <TouchableOpacity onPress={openTeacherPin} activeOpacity={0.75}>
            <GlassCard padding={Spacing.lg} style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <Rocket size={22} color={Colors.accentSecondary} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: Fonts.bodySemiBold, fontSize: FontSizes.md, color: Colors.textMain }}>
                  Teacher Console
                </Text>
                <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.sm, color: Colors.textMuted }}>
                  View classroom tools
                </Text>
              </View>
              <ChevronRight size={16} color={Colors.textDark} />
            </GlassCard>
          </TouchableOpacity>
        </View>

        {/* Logout — U6: Specific confirmation copy + always navigate to Login */}
        <TouchableOpacity
          onPress={() => setLogoutModalVisible(true)}
          activeOpacity={0.75}
        >
          <GlassCard
            padding={Spacing.lg}
            style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderColor: Colors.dangerBorder }}
          >
            <LogOut size={22} color={Colors.dangerText} />
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.md, color: Colors.dangerText }}>
              Log Out
            </Text>
          </GlassCard>
        </TouchableOpacity>

        <View style={{ alignItems: 'center', marginTop: Spacing.md, marginBottom: Spacing.xs }}>
          <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.xs, color: Colors.textMuted }}>
            {getAppVersionFooter()}
          </Text>
        </View>

        <View style={{ height: Spacing['3xl'] }} />
      </ScrollView>

      {/* PIN modal */}
      <PinPad
        visible={pinVisible}
        title={pinConfig[pinTarget].title}
        subtitle={pinConfig[pinTarget].subtitle}
        onSubmit={handlePinSubmit}
        onCancel={() => setPinVisible(false)}
        onForgotPin={pinTarget !== 'parent-setup' ? handleForgotPin : undefined}
      />

      {/* Classroom linking modal */}
      {classModal && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalWrapper}>
            <GlassCard padding={Spacing['2xl']} style={{ gap: Spacing.md }}>
              <SectionHeader
                title="Link Classroom"
                subtitle="Enter the invite code your teacher shared."
              />
              <ThemedTextInput
                label="Classroom Code"
                value={classCode}
                onChangeText={setClassCode}
                placeholder="e.g. ENG-G6-ZE3"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <PrimaryButton label="Link Classroom" onPress={handleLinkClassroom} loading={isLinking} />
              <SecondaryButton
                label="Cancel"
                onPress={() => { setClassModal(false); setClassCode(''); }}
              />
            </GlassCard>
          </View>
        </View>
      )}

      {/* Reset PIN modal */}
      {resetPinModal && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalWrapper}>
            <GlassCard padding={Spacing['2xl']} style={{ gap: Spacing.md }}>
              <SectionHeader
                title="Reset Parent PIN"
                subtitle="Enter the 6-digit Parent Access Code (found on your web dashboard) to reset your parent PIN."
              />
              <ThemedTextInput
                label="Parent Access Code"
                value={resetCodeInput}
                onChangeText={setResetCodeInput}
                placeholder="e.g. 123456"
                keyboardType="numeric"
                maxLength={6}
              />
              <PrimaryButton
                label="Verify & Reset PIN"
                onPress={() => {
                  const expected = getParentAccessCode(studentId);
                  if (resetCodeInput.trim() === expected) {
                    setParentPin(null);
                    setResetPinModal(false);
                    setResetCodeInput('');
                    toast.success('Parent PIN has been reset. Please set a new one.');
                  } else {
                    toast.error('Invalid access code. Please try again.');
                  }
                }}
              />
              <SecondaryButton
                label="Cancel"
                onPress={() => {
                  setResetPinModal(false);
                  setResetCodeInput('');
                }}
              />
            </GlassCard>
          </View>
        </View>
      )}

      {/* Unlink Classroom Verification Modal (Random Text Confirmation) */}
      <Modal
        visible={unlinkModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setUnlinkModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: Spacing.lg }}>
          <GlassCard padding={Spacing.lg} style={{ gap: Spacing.md }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.lg, color: Colors.textMain }}>
              Leave Classroom?
            </Text>
            <Text style={{ fontFamily: Fonts.body, fontSize: FontSizes.sm, color: Colors.textMuted, lineHeight: 20 }}>
              To prevent accidentally leaving your classroom, type the verification text below exactly as shown:
            </Text>
            <View style={{ paddingVertical: 12, paddingHorizontal: 16, borderRadius: Radius.md, backgroundColor: 'rgba(239,68,68,0.08)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.25)', alignItems: 'center' }}>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: FontSizes.lg, color: Colors.danger, letterSpacing: 2 }}>
                {unlinkChallenge}
              </Text>
            </View>
            <ThemedTextInput
              label="Verification Text"
              placeholder={`Type ${unlinkChallenge} to confirm`}
              value={unlinkTyped}
              onChangeText={setUnlinkTyped}
              autoCapitalize="characters"
            />
            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              <SecondaryButton
                label="Cancel"
                onPress={() => setUnlinkModalVisible(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="Confirm Leave"
                disabled={unlinkTyped.trim().toUpperCase() !== unlinkChallenge}
                onPress={() => {
                  setClassroomId(null);
                  setUnlinkModalVisible(false);
                  toast.success('Classroom unlinked.');
                }}
                style={{ flex: 1, backgroundColor: Colors.danger }}
              />
            </View>
          </GlassCard>
        </View>
      </Modal>

      {/* Buy Outfit Dialog */}
      <ConfirmDialog
        visible={!!outfitToBuy}
        title={`Unlock ${outfitToBuy?.label || 'Outfit'}?`}
        message={`Cost: ${outfitToBuy?.cost || 0} stars. Equip your mascot with this unique outfit!`}
        confirmText="Purchase & Equip"
        cancelText="Cancel"
        variant="warning"
        icon={Star}
        onConfirm={() => {
          if (outfitToBuy) {
            if (purchaseOutfit(outfitToBuy.key, outfitToBuy.cost)) {
              toast.success(`Unlocked ${outfitToBuy.label}!`);
            } else {
              toast.error('Not enough stars!');
            }
            setOutfitToBuy(null);
          }
        }}
        onCancel={() => setOutfitToBuy(null)}
      />

      {/* Log Out Dialog */}
      <ConfirmDialog
        visible={logoutModalVisible}
        title="Log Out of GURO?"
        message="Your learning progress is safely saved on this device and will sync when you reconnect."
        confirmText="Log Out"
        cancelText="Cancel"
        variant="danger"
        icon={LogOut}
        onConfirm={() => {
          setLogoutModalVisible(false);
          logoutFromCloud();
          navigation.replace('Login');
        }}
        onCancel={() => setLogoutModalVisible(false)}
      />

      {/* Teacher Forgot PIN Notice */}
      <ConfirmDialog
        visible={teacherForgotPinNotice}
        title="Teacher Security Console"
        message="To access the Teacher Console, please use the correct classroom PIN.\n\nIf you have forgotten it, verify it on your web administration dashboard under your classroom settings."
        confirmText="Got it"
        hideCancel={true}
        variant="primary"
        icon={School}
        onConfirm={() => setTeacherForgotPinNotice(false)}
        onCancel={() => setTeacherForgotPinNotice(false)}
      />
    </SafeAreaView>
  );
}
