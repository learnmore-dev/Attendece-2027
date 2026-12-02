import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import ConfirmDialog from '../../components/ConfirmDialog';
import StatCard from '../../components/StatCard';
import {
  checkIn,
  checkOut,
  getLeaveBalances,
  getMonthlySummary,
  getTodayAttendance,
} from '../../services/attendance';
import { useAuth } from '../../store/AuthContext';
import { colors, statusColors } from '../../constants/theme';

function statusLabel(status) {
  if (!status) return 'Not checked in';
  const map = {
    PRESENT: 'Present',
    HALF_DAY: 'Half day',
    LEAVE: 'Leave',
    PENDING: 'Pending checkout',
    ABSENT: 'Absent',
    WEEK_OFF: 'Week off',
    HOLIDAY: 'Holiday',
  };
  return map[status] || status;
}

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function workingDuration(checkInIso, checkOutIso) {
  if (!checkInIso) return '0h 0m';
  const start = new Date(checkInIso).getTime();
  const end = checkOutIso ? new Date(checkOutIso).getTime() : Date.now();
  const mins = Math.max(0, Math.floor((end - start) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

export default function HomeScreen() {
  const { user, profile, logout } = useAuth();
  const [now, setNow] = useState(new Date());
  const [today, setToday] = useState(null);
  const [summary, setSummary] = useState(null);
  const [balances, setBalances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const d = new Date();
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    try {
      const [t, s, b] = await Promise.all([
        getTodayAttendance(),
        getMonthlySummary(month, year),
        getLeaveBalances(year, month),
      ]);
      setToday(t);
      setSummary(s);
      setBalances(b);
    } catch (e) {
      setError(e.message || 'Failed to load dashboard');
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000 * 30);
    return () => clearInterval(id);
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const runCheckIn = async () => {
    setActionLoading(true);
    try {
      const record = await checkIn();
      setToday(record);
      await load();
    } catch (e) {
      setError(e.message || 'Check-in failed');
    } finally {
      setActionLoading(false);
      setConfirm(null);
    }
  };

  const runCheckOut = async () => {
    setActionLoading(true);
    try {
      const record = await checkOut();
      setToday(record);
      await load();
    } catch (e) {
      setError(e.message || 'Check-out failed');
    } finally {
      setActionLoading(false);
      setConfirm(null);
    }
  };

  const p = profile || user?.profile;
  const name = p?.full_name || user?.full_name || 'Employee';
  const photo = p?.profile_photo_url;
  const hasCheckIn = !!today?.check_in;
  const hasCheckOut = !!today?.check_out;
  const statusColor = today?.status ? statusColors[today.status] || colors.textMuted : colors.textMuted;

  const weekOffBal = balances.find((x) => x.leave_type_code === 'WEEK_OFF' || x.leave_type?.code === 'WEEK_OFF');
  const clBal = balances.find((x) => x.leave_type_code === 'CL' || x.leave_type?.code === 'CL');

  const weekOffRemaining =
    weekOffBal?.balance ?? weekOffBal?.remaining ??
    (weekOffBal ? Number(weekOffBal.allocated) - Number(weekOffBal.consumed) : '—');
  const clRemaining =
    clBal?.balance ?? clBal?.remaining ??
    (clBal ? Number(clBal.allocated) - Number(clBal.consumed) : '—');

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.headerRow}>
          <View style={styles.profileRow}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Text style={styles.avatarLetter}>{name.charAt(0)}</Text>
              </View>
            )}
            <View>
              <Text style={styles.greeting}>Hello,</Text>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.meta}>{now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</Text>
            </View>
          </View>
          <Pressable onPress={logout} hitSlop={12}>
            <Ionicons name="log-out-outline" size={24} color={colors.textMuted} />
          </Pressable>
        </View>

        <View style={styles.clockCard}>
          <Text style={styles.clock}>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
          <View style={[styles.statusPill, { backgroundColor: `${statusColor}22` }]}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel(today?.status)}</Text>
          </View>
          <Text style={styles.durationLabel}>Today's working time</Text>
          <Text style={styles.duration}>{workingDuration(today?.check_in, today?.check_out)}</Text>
          <View style={styles.timesRow}>
            <Text style={styles.timeMeta}>In: {formatTime(today?.check_in)}</Text>
            <Text style={styles.timeMeta}>Out: {formatTime(today?.check_out)}</Text>
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.actions}>
          <Pressable
            style={[styles.actionBtn, styles.checkIn, (hasCheckIn || actionLoading) && styles.disabled]}
            disabled={hasCheckIn || actionLoading}
            onPress={() => setConfirm({ type: 'in' })}
          >
            <Ionicons name="log-in-outline" size={22} color="#fff" />
            <Text style={styles.actionText}>Check in</Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, styles.checkOut, (!hasCheckIn || hasCheckOut || actionLoading) && styles.disabled]}
            disabled={!hasCheckIn || hasCheckOut || actionLoading}
            onPress={() => setConfirm({ type: 'out' })}
          >
            <Ionicons name="log-out-outline" size={22} color="#fff" />
            <Text style={styles.actionText}>Check out</Text>
          </Pressable>
        </View>

        <Text style={styles.section}>This month</Text>
        <View style={styles.statsGrid}>
          <StatCard label="Present" value={summary?.present ?? 0} accent={colors.present} />
          <StatCard label="Half day" value={summary?.half_day ?? 0} accent={colors.halfDay} />
          <StatCard label="Leave" value={summary?.leave ?? 0} accent={colors.leave} />
          <StatCard label="Pending" value={summary?.pending ?? 0} accent={colors.pending} />
          <StatCard label="Week off left" value={weekOffRemaining} accent={colors.weekOff} />
          <StatCard label="CL left" value={clRemaining} accent={colors.primary} />
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={!!confirm}
        title={confirm?.type === 'in' ? 'Confirm check-in' : 'Confirm check-out'}
        message={
          confirm?.type === 'in'
            ? 'Record your check-in with the server time now?'
            : 'Record your check-out and calculate working hours?'
        }
        onCancel={() => setConfirm(null)}
        onConfirm={confirm?.type === 'in' ? runCheckIn : runCheckOut}
        confirmLabel={confirm?.type === 'in' ? 'Check in' : 'Check out'}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  profileRow: { flexDirection: 'row', gap: 12, alignItems: 'center', flex: 1 },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  avatarPlaceholder: { backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { color: colors.primary, fontWeight: '800', fontSize: 20 },
  greeting: { fontSize: 13, color: colors.textMuted },
  name: { fontSize: 20, fontWeight: '800', color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  clockCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
  },
  clock: { fontSize: 40, fontWeight: '800', color: colors.primary },
  statusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 10,
    gap: 6,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontWeight: '700', fontSize: 13 },
  durationLabel: { marginTop: 16, color: colors.textMuted, fontSize: 13 },
  duration: { fontSize: 24, fontWeight: '700', color: colors.text },
  timesRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  timeMeta: { color: colors.textMuted, fontSize: 13 },
  error: {
    backgroundColor: '#FEE2E2',
    color: colors.danger,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  actions: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
  },
  checkIn: { backgroundColor: colors.present },
  checkOut: { backgroundColor: colors.primary },
  disabled: { opacity: 0.45 },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  section: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 10 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});