import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../constants/theme';
import { fetchProfile } from '../../services/auth';
import { useAuth } from '../../store/AuthContext';

const LT_LOGO = require('../../assets/lt-logo.png');

function formatDate(ymd) {
  if (!ymd) return '—';
  const d = new Date(`${ymd}T12:00:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function employmentLabel(code) {
  if (code === 'INTERN') return 'Intern';
  if (code === 'FULL_TIME') return 'Full time';
  return code || '—';
}

function ProfileRow({ icon, label, value }) {
  if (value == null || value === '') return null;
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
    </View>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, profile, logout, setUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = await fetchProfile();
      setUser((prev) => (prev ? { ...prev, profile: p } : prev));
    } catch {
      // keep cached profile
    } finally {
      setLoading(false);
    }
  }, [setUser]);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const p = profile || user?.profile;
  const photo = p?.profile_photo_url;
  const name = p?.full_name || user?.full_name || 'Employee';

  const onLogout = () => {
    Alert.alert('Sign out', 'After sign-out you can sign in again with your password or biometrics.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Profile</Text>
        <Text style={styles.headerSub}>Learnmore Technologies</Text>
      </View>

      {loading && !p ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        >
          <View style={styles.heroCard}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarLetter}>{name.charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.empId}>{p?.employee_id || '—'}</Text>
            {p?.designation ? <Text style={styles.designation}>{p.designation}</Text> : null}
          </View>

          <Text style={styles.sectionTitle}>Work details</Text>
          <View style={styles.card}>
            <ProfileRow icon="mail-outline" label="Email" value={p?.email || user?.email} />
            <ProfileRow icon="call-outline" label="Mobile" value={p?.mobile} />
            <ProfileRow icon="business-outline" label="Department" value={p?.department} />
            <ProfileRow icon="briefcase-outline" label="Designation" value={p?.designation} />
            <ProfileRow icon="people-outline" label="Employment type" value={employmentLabel(p?.employment_type)} />
            <ProfileRow icon="calendar-outline" label="Joining date" value={formatDate(p?.joining_date)} />
            <ProfileRow
              icon="checkmark-circle-outline"
              label="Account status"
              value={p?.is_active === false ? 'Inactive' : 'Active'}
            />
          </View>

          <Text style={styles.sectionTitle}>Company</Text>
          <View style={styles.card}>
            <View style={styles.companyRow}>
              <Image source={LT_LOGO} style={styles.logoSmall} resizeMode="contain" />
              <View>
                <Text style={styles.companyName}>Learnmore Technologies</Text>
                <Text style={styles.companyTag}>SmartAttend · Employee app</Text>
              </View>
            </View>
          </View>

          <Pressable style={styles.logoutBtn} onPress={onLogout}>
            <Ionicons name="log-out-outline" size={22} color="#fff" />
            <Text style={styles.logoutText}>Logout</Text>
          </Pressable>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: colors.text },
  headerSub: { fontSize: 13, color: colors.textMuted, marginTop: 2, fontWeight: '600' },
  scroll: { padding: 16, paddingBottom: 40 },
  heroCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatar: { width: 96, height: 96, borderRadius: 48, marginBottom: 12 },
  avatarPlaceholder: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarLetter: { fontSize: 36, fontWeight: '800', color: colors.primary },
  name: { fontSize: 20, fontWeight: '800', color: colors.text, textAlign: 'center' },
  empId: { fontSize: 14, fontWeight: '700', color: colors.primary, marginTop: 4 },
  designation: { fontSize: 14, color: colors.textMuted, marginTop: 6, textAlign: 'center' },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    marginBottom: 8,
    marginLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowBody: { flex: 1 },
  rowLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600', marginBottom: 2 },
  rowValue: { fontSize: 15, color: colors.text, fontWeight: '600', lineHeight: 22 },
  companyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  logoSmall: { width: 44, height: 44 },
  companyName: { fontWeight: '800', color: colors.text, fontSize: 15 },
  companyTag: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 8,
  },
  logoutText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});