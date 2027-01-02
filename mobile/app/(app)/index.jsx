import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AttendanceRing from '../../components/AttendanceRing';
import ConfirmDialog from '../../components/ConfirmDialog';
import {
  checkIn,
  checkOut,
  getMonthlyHistory,
  getAttendanceSettings,
  getMonthlySummary,
  getTodayAttendance,
} from '../../services/attendance';
import {
  formatDecimalHours,
  formatDurationBetween,
  formatIstDateLong,
  formatIstTime,
} from '../../utils/timeFormat';
import { getApiErrorMessage } from '../../services/api';
import {
  getAttendanceLocation,
  formatCoords,
  openMaps,
} from '../../services/location';
import { useAuth } from '../../store/AuthContext';
import { colors } from '../../constants/theme';

const LT_LOGO = require('../../assets/lt-logo.jpg');

function shortPlace(text) {
  if (!text) return '';
  const parts = text.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]}, ${parts[1]}`;
  return text.length > 42 ? `${text.slice(0, 41)}…` : text;
}

function expectedCheckOutIso(checkInIso, fullHours) {
  if (!checkInIso) return null;
  const ms = new Date(checkInIso).getTime() + Number(fullHours || 9) * 3600 * 1000;
  return new Date(ms).toISOString();
}

function StatPill({ label, value, dotColor }) {
  return (
    <View style={styles.statPill}>
      <Text style={styles.statPillValue}>{value}</Text>
      <View style={styles.statPillLabelRow}>
        <View style={[styles.statDot, { backgroundColor: dotColor }]} />
        <Text style={styles.statPillLabel}>{label}</Text>
      </View>
    </View>
  );
}

function isOnTime(checkInIso) {
  if (!checkInIso) return false;
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(new Date(checkInIso));
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return hour < 10 || (hour === 10 && minute <= 15);
}

function todayWorkedLabel(record) {
  if (!record?.check_in) return '00h:00min';
  if (record.check_out) {
    return formatDurationBetween(record.check_in, record.check_out);
  }
  return formatDurationBetween(record.check_in, null, true);
}

function statusTag(record) {
  const st = (record.status || '').toUpperCase();
  const map = {
    PRESENT: { label: 'Present', color: colors.present },
    HALF_DAY: { label: 'Half day', color: colors.halfDay },
    LEAVE: { label: 'Leave', color: colors.leave },
    PENDING: { label: 'Pending', color: colors.pending },
    ABSENT: { label: 'Absent', color: colors.absent },
  };
  return map[st] || { label: record.status_display || st, color: colors.textMuted };
}

function activityLabel(record) {
  const day = new Date(record.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  if (record.check_in && record.check_out) {
    const hrs = formatDurationBetween(record.check_in, record.check_out);
    const tag = statusTag(record);
    return {
      title: `${record.status_display || tag.label} · ${formatIstTime(record.check_out)}`,
      sub: `${day} · ${hrs} worked`,
      tag: tag.label,
      tagColor: tag.color,
    };
  }
  if (record.check_in) {
    return {
      title: `Checked In · ${formatIstTime(record.check_in)}`,
      sub: day,
      tag: isOnTime(record.check_in) ? 'On Time' : 'Late',
      tagColor: colors.present,
    };
  }
  return { title: record.status_display || record.status, sub: day, tag: '—', tagColor: colors.textMuted };
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { user, profile } = useAuth();
  const [now, setNow] = useState(new Date());
  const [today, setToday] = useState(null);
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [locationHint, setLocationHint] = useState('');
  const [error, setError] = useState('');
  const [policy, setPolicy] = useState({ half: 5, full: 9 });

  const load = useCallback(async () => {
    setError('');
    const d = new Date();
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    try {
      const [t, s, h, rules] = await Promise.all([
        getTodayAttendance(),
        getMonthlySummary(month, year),
        getMonthlyHistory(month, year),
        getAttendanceSettings().catch(() => null),
      ]);
      setToday(t);
      setSummary(s);
      setHistory(h || []);
      if (rules) {
        setPolicy({
          half: Number(rules.half_day_min_hours) || 5,
          full: Number(rules.full_day_min_hours) || 9,
        });
      }
    } catch (e) {
      setError(getApiErrorMessage(e));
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
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const workFromHome = !!(profile?.work_from_home ?? user?.profile?.work_from_home);

  const applyLocationHint = (location, prefix = '📍') => {
    if (!location) {
      setLocationHint('Checked in without GPS fix — allow Expo Go location and try again later.');
      return;
    }
    setLocationHint(
      location.address
        ? `${prefix} ${location.address}${location.accuracy_m != null ? ` · ±${Math.round(location.accuracy_m)}m` : ''}`
        : `${prefix} GPS ${formatCoords(location.latitude, location.longitude)}`
    );
  };

  const runCheckIn = async () => {
    setActionLoading(true);
    setLocationHint('Getting GPS (may take 10–20 sec)…');
    setError('');
    try {
      const location = await getAttendanceLocation({ workFromHome });
      applyLocationHint(location);
      const record = await checkIn({ location: location || null });
      setToday(record);
      await load();
    } catch (e) {
      setError(e.message || getApiErrorMessage(e) || 'Check-in failed');
      setLocationHint('');
    } finally {
      setActionLoading(false);
      setConfirm(null);
      setTimeout(() => setLocationHint(''), 8000);
    }
  };

  const runCheckOut = async () => {
    setActionLoading(true);
    setLocationHint('Getting checkout GPS…');
    setError('');
    try {
      const location = await getAttendanceLocation({ workFromHome });
      applyLocationHint(location, '📍 Checkout:');
      const record = await checkOut({ location: location || null });
      setToday(record);
      await load();
    } catch (e) {
      setError(e.message || getApiErrorMessage(e) || 'Check-out failed');
    } finally {
      setActionLoading(false);
      setConfirm(null);
      setTimeout(() => setLocationHint(''), 8000);
    }
  };

  const p = profile || user?.profile;
  const name = p?.full_name || user?.full_name || 'Employee';
  const hasCheckIn = !!today?.check_in;
  const hasCheckOut = !!today?.check_out;
  const checkInCoords = formatCoords(today?.check_in_latitude, today?.check_in_longitude);
  const checkInLocationText =
    today?.check_in_address?.trim() ||
    (checkInCoords ? `${checkInCoords}${today?.check_in_accuracy_m != null ? ` · ±${Math.round(today.check_in_accuracy_m)}m` : ''}` : null);
  const workingDays = useMemo(() => {
    if (!summary) return 0;
    return (
      (summary.present ?? 0) +
      (summary.half_day ?? 0) +
      (summary.leave ?? 0) +
      (summary.absent ?? 0) +
      (summary.pending ?? 0)
    );
  }, [summary]);

  const attendancePct = useMemo(() => {
    if (!summary || workingDays === 0) return 0;
    const score = (summary.present ?? 0) + (summary.half_day ?? 0) * 0.5;
    return Math.round((score / workingDays) * 100);
  }, [summary, workingDays]);

  const recent = useMemo(() => {
    return [...history]
      .filter((r) => r.check_in || r.check_out)
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 4);
  }, [history]);

  const locationShort = shortPlace(checkInLocationText || '');
  const expectedOut =
    hasCheckIn && !hasCheckOut
      ? formatIstTime(expectedCheckOutIso(today.check_in, policy.full))
      : hasCheckOut
        ? formatIstTime(today.check_out)
        : null;

  const activityItems = useMemo(() => {
    const items = [];
    if (today?.check_in) {
      const when = formatIstTime(today.check_in);
      items.push({
        key: 'today-in',
        icon: 'checkmark-circle',
        iconColor: colors.present,
        iconBg: '#DCFCE7',
        title: 'Checked in',
        sub: `Today, ${when}${locationShort ? ` · ${locationShort}` : ''}`,
      });
    }
    if ((summary?.leave ?? 0) > 0) {
      items.push({
        key: 'leave-month',
        icon: 'calendar',
        iconColor: colors.leave,
        iconBg: '#FFEDD5',
        title: 'Leave auto-marked',
        sub: `${summary.leave} day${summary.leave === 1 ? '' : 's'} this month`,
      });
    }
    recent.forEach((rec) => {
      if (today?.date === rec.date) return;
      const a = activityLabel(rec);
      items.push({
        key: rec.id || rec.date,
        icon: rec.check_out ? 'log-out-outline' : 'log-in-outline',
        iconColor: colors.brandBlue,
        iconBg: '#E8F1FC',
        title: a.title,
        sub: a.sub,
      });
    });
    return items.slice(0, 4);
  }, [today, summary, recent, locationShort]);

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
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <Image source={LT_LOGO} style={styles.logoMark} resizeMode="contain" />
            <Text style={styles.brandName}>Learnmore Technologies</Text>
          </View>
          <Pressable onPress={() => router.push('/(app)/profile')} style={styles.gearBtn} hitSlop={8}>
            <Ionicons name="person-circle-outline" size={28} color={colors.primary} />
          </Pressable>
        </View>

        <Text style={styles.hello}>Hello, {name}</Text>
        <Text style={styles.dateLine}>{formatIstDateLong(now)}</Text>

        <View style={styles.attendanceCard}>
          {hasCheckIn && isOnTime(today.check_in) ? (
            <View style={styles.onTimeBadge}>
              <Text style={styles.onTimeBadgeText}>On time</Text>
            </View>
          ) : null}

          {!hasCheckIn ? (
            <View style={styles.notInBlock}>
              <Text style={styles.heroMuted}>Not checked in yet</Text>
              <Text style={styles.heroSub}>Mark attendance for today</Text>
            </View>
          ) : (
            <>
              <Text style={styles.heroTime}>{formatIstTime(today.check_in)}</Text>
              <Text style={styles.heroDuration}>
                {todayWorkedLabel(today).replace('h:', 'h ').replace('min', 'm')}
              </Text>
            </>
          )}

          {locationShort ? (
            <Pressable
              style={styles.metaRow}
              onPress={() => openMaps(today?.check_in_latitude, today?.check_in_longitude)}
            >
              <Ionicons name="location-outline" size={16} color={colors.textMuted} />
              <Text style={styles.metaText}>{locationShort}</Text>
            </Pressable>
          ) : null}
          {expectedOut ? (
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={16} color={colors.textMuted} />
              <Text style={styles.metaText}>
                {hasCheckOut ? `Checked out ${expectedOut}` : `Expected check-out ${expectedOut}`}
              </Text>
            </View>
          ) : null}

          {locationHint ? <Text style={styles.locationHint}>{locationHint}</Text> : null}

          {!hasCheckIn ? (
            <Pressable
              style={[styles.primaryBtn, actionLoading && styles.btnDisabled]}
              disabled={actionLoading}
              onPress={() => setConfirm({ type: 'in' })}
            >
              {actionLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>Check in</Text>
              )}
            </Pressable>
          ) : !hasCheckOut ? (
            <Pressable
              style={[styles.primaryBtn, styles.checkOutBtn, actionLoading && styles.btnDisabled]}
              disabled={actionLoading}
              onPress={() => setConfirm({ type: 'out' })}
            >
              {actionLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>Check out</Text>
              )}
            </Pressable>
          ) : (
            <View style={styles.doneBanner}>
              <Text style={styles.doneText}>
                {today.status_display || 'Done'} · {todayWorkedLabel(today)} · Out {formatIstTime(today.check_out)}
              </Text>
            </View>
          )}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.statRow}>
          <StatPill label="Present" value={summary?.present ?? 0} dotColor={colors.present} />
          <StatPill label="Absent" value={summary?.absent ?? 0} dotColor="#E11D48" />
          <StatPill label="Leave" value={summary?.leave ?? 0} dotColor={colors.leave} />
        </View>

        <View style={styles.monthBar}>
          <View style={styles.monthCol}>
            <Text style={styles.monthVal}>{workingDays}</Text>
            <Text style={styles.monthLbl}>Working days</Text>
          </View>
          <View style={styles.monthDivider} />
          <View style={styles.monthCol}>
            <Text style={styles.monthVal}>{summary?.half_day ?? 0}</Text>
            <Text style={styles.monthLbl}>Half days</Text>
          </View>
          <View style={styles.monthDivider} />
          <View style={styles.monthCol}>
            <Text style={styles.monthVal}>
              {formatDecimalHours(summary?.total_working_hours).replace('h:', 'h ').replace('min', 'm')}
            </Text>
            <Text style={styles.monthLbl}>This month</Text>
          </View>
        </View>

        <View style={styles.overviewCard}>
          <Text style={styles.sectionTitle}>Attendance Overview</Text>
          <View style={styles.overviewRow}>
            <AttendanceRing percent={attendancePct} caption="This month" />
            <View style={styles.bars}>
              <View style={styles.barRow}>
                <Text style={styles.barLabel}>Present</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${workingDays ? ((summary?.present ?? 0) / workingDays) * 100 : 0}%`,
                        backgroundColor: colors.present,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.barValue}>{summary?.present ?? 0}</Text>
              </View>
              <View style={styles.barRow}>
                <Text style={styles.barLabel}>Half day</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${workingDays ? ((summary?.half_day ?? 0) / workingDays) * 100 : 0}%`,
                        backgroundColor: colors.halfDay,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.barValue}>{summary?.half_day ?? 0}</Text>
              </View>
              <View style={styles.barRow}>
                <Text style={styles.barLabel}>Leave</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${workingDays ? ((summary?.leave ?? 0) / workingDays) * 100 : 0}%`,
                        backgroundColor: colors.leave,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.barValue}>{summary?.leave ?? 0}</Text>
              </View>
              <View style={styles.barRow}>
                <Text style={styles.barLabel}>Absent</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${workingDays ? ((summary?.absent ?? 0) / workingDays) * 100 : 0}%`,
                        backgroundColor: '#E11D48',
                      },
                    ]}
                  />
                </View>
                <Text style={styles.barValue}>{summary?.absent ?? 0}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.activityCard}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          {activityItems.length === 0 ? (
            <Text style={styles.emptyActivity}>No check-ins this month yet.</Text>
          ) : (
            activityItems.map((item) => (
              <View key={item.key} style={styles.activityItem}>
                <View style={[styles.activityIcon, { backgroundColor: item.iconBg }]}>
                  <Ionicons name={item.icon} size={20} color={item.iconColor} />
                </View>
                <View style={styles.activityBody}>
                  <Text style={styles.activityTitle}>{item.title}</Text>
                  <Text style={styles.activitySub}>{item.sub}</Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={!!confirm}
        title={confirm?.type === 'in' ? "Confirm check-in" : "Confirm check-out"}
        message={
          confirm?.type === 'in'
            ? 'Records server time and GPS address. Allow location — your area appears on the map.'
            : `Saves checkout time and location. Hours determine Present/Half/Leave (${policy.full}h / ${policy.half}h). Allow GPS.`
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
  content: { paddingHorizontal: 18, paddingBottom: 28 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  brandRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 8 },
  logoMark: { width: 38, height: 38, borderRadius: 10 },
  brandName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: colors.primary,
    fontStyle: 'italic',
  },
  gearBtn: { padding: 4 },
  hello: { fontSize: 26, fontWeight: '800', color: colors.text, marginBottom: 4 },
  dateLine: { fontSize: 14, color: colors.textMuted, marginBottom: 18, fontWeight: '500' },
  attendanceCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    position: 'relative',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  onTimeBadge: {
    position: 'absolute',
    top: 16,
    right: 16,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
  },
  onTimeBadgeText: { color: '#15803D', fontWeight: '700', fontSize: 12 },
  heroTime: { fontSize: 38, fontWeight: '800', color: colors.text, marginBottom: 4 },
  heroDuration: { fontSize: 15, color: colors.textMuted, fontWeight: '600', marginBottom: 14 },
  heroMuted: { fontSize: 20, fontWeight: '800', color: colors.text },
  heroSub: { fontSize: 14, color: colors.textMuted, marginTop: 6, marginBottom: 14 },
  notInBlock: { marginBottom: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  metaText: { fontSize: 13, color: colors.textMuted, flex: 1, fontWeight: '500' },
  locationHint: { fontSize: 11, color: colors.primary, marginBottom: 8, fontWeight: '600' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingVertical: 15,
    borderRadius: 14,
    marginTop: 8,
  },
  checkOutBtn: { backgroundColor: colors.primary },
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  doneBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
  },
  doneText: { color: colors.present, fontWeight: '700', textAlign: 'center' },
  error: {
    backgroundColor: '#FEE2E2',
    color: colors.danger,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  statRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statPill: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  statPillValue: { fontSize: 22, fontWeight: '800', color: colors.text },
  statPillLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  statDot: { width: 8, height: 8, borderRadius: 4 },
  statPillLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 16,
    paddingVertical: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  monthCol: { flex: 1, alignItems: 'center' },
  monthVal: { fontSize: 18, fontWeight: '800', color: colors.text },
  monthLbl: { fontSize: 11, color: colors.textMuted, marginTop: 4, fontWeight: '600', textAlign: 'center' },
  monthDivider: { width: 1, height: 36, backgroundColor: colors.border },
  overviewCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: 14 },
  overviewRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  bars: { flex: 1, gap: 12 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { width: 72, fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  barTrack: { flex: 1, height: 8, backgroundColor: '#EEF2F7', borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  barValue: { width: 20, textAlign: 'right', fontWeight: '700', fontSize: 12 },
  activityCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyActivity: { color: colors.textMuted, fontSize: 13 },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },
  activityIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#E8F1FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityBody: { flex: 1 },
  activityTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  activitySub: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
});