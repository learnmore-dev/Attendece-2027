import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MonthCalendar from '../../components/MonthCalendar';
import { getAttendanceSettings, getMonthlyHistory } from '../../services/attendance';
import { coerceHolidayList, getMyLeaves, loadAdminHolidayList } from '../../services/leaves';
import {
  findHolidayOnDate,
  findLeaveOnDate,
  mergeAttendanceAndLeaves,
} from '../../utils/calendarRecords';
import { colors, statusColors } from '../../constants/theme';
import { formatDecimalHours, formatDurationBetween, formatIstTime } from '../../utils/timeFormat';
import { reasonForRecord } from '../../utils/statusReason';

function formatTime(iso) {
  return formatIstTime(iso);
}

function formatDateLabel(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function attendanceLabel(record) {
  if (!record) return 'No attendance marked';
  return record.status_display || record.status || '—';
}

export default function HistoryScreen() {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { month: d.getMonth() + 1, year: d.getFullYear() };
  });
  const [records, setRecords] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [policy, setPolicy] = useState({ half: 5, full: 9 });

  const load = useCallback(async () => {
    const [data, leaveRows, hPack, rules] = await Promise.all([
      getMonthlyHistory(cursor.month, cursor.year),
      getMyLeaves(),
      loadAdminHolidayList(),
      getAttendanceSettings().catch(() => null),
    ]);
    if (rules) {
      setPolicy({
        half: Number(rules.half_day_min_hours) || 5,
        full: Number(rules.full_day_min_hours) || 9,
      });
    }
    setRecords(data || []);
    setLeaves(Array.isArray(leaveRows) ? leaveRows : []);
    setHolidays(coerceHolidayList(hPack));
  }, [cursor.month, cursor.year]);

  const mergedRecords = useMemo(
    () => mergeAttendanceAndLeaves(records, leaves, holidays),
    [records, leaves, holidays]
  );

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        await load();
      } finally {
        setLoading(false);
      }
    })();
  }, [load]);

  const shiftMonth = (delta) => {
    setCursor((prev) => {
      let m = prev.month + delta;
      let y = prev.year;
      if (m < 1) {
        m = 12;
        y -= 1;
      } else if (m > 12) {
        m = 1;
        y += 1;
      }
      return { month: m, year: y };
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const onSelectDay = (dateKey, record) => {
    const leave = findLeaveOnDate(leaves, dateKey);
    const companyHoliday = findHolidayOnDate(holidays, dateKey);
    setSelected({
      date: dateKey,
      record: record || null,
      leave,
      companyHoliday,
    });
  };

  const monthName = new Date(cursor.year, cursor.month - 1, 1).toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const dotStatus = selected?.record?.status;
  const dotColor = dotStatus ? statusColors[dotStatus] || colors.absent : colors.border;
  const statusReason = selected?.record
    ? reasonForRecord(selected.record, policy)
    : '';

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.monthRow}>
        <Pressable onPress={() => shiftMonth(-1)} style={styles.navBtn}>
          <Text style={styles.navText}>‹</Text>
        </Pressable>
        <Text style={styles.monthTitle}>{monthName}</Text>
        <Pressable onPress={() => shiftMonth(1)} style={styles.navBtn}>
          <Text style={styles.navText}>›</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <MonthCalendar
          month={cursor.month}
          year={cursor.year}
          records={mergedRecords}
          onSelectDay={onSelectDay}
        />
      )}

      <View style={styles.legend}>
        {[
          ['Present', colors.present],
          ['Half day', colors.halfDay],
          ['Casual leave', colors.leave],
          ['Week off', colors.weekOff],
          ['Holiday', colors.holiday],
          ['Pending', colors.pending],
          ['Absent', colors.absent],
        ].map(([label, c]) => (
          <View key={label} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: c }]} />
            <Text style={styles.legendLabel}>{label}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.hint}>Tap any date to see attendance and leave details.</Text>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <Pressable style={styles.modalBg} onPress={() => setSelected(null)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>{formatDateLabel(selected?.date)}</Text>

            <View style={styles.modalSection}>
              <Text style={styles.sectionLabel}>Attendance</Text>
              <View style={styles.statusRow}>
                {selected?.record ? (
                  <View style={[styles.legendDot, { backgroundColor: dotColor }]} />
                ) : null}
                <Text style={styles.modalStatus}>{attendanceLabel(selected?.record)}</Text>
              </View>
              <Text style={styles.modalLine}>Check in: {formatTime(selected?.record?.check_in)}</Text>
              <Text style={styles.modalLine}>Check out: {formatTime(selected?.record?.check_out)}</Text>
              <Text style={styles.modalLine}>
                Working:{' '}
                {selected?.record?.check_in
                  ? formatDurationBetween(selected.record.check_in, selected.record.check_out)
                  : formatDecimalHours(selected?.record?.working_hours)}
              </Text>
              {statusReason ? (
                <View style={styles.reasonBox}>
                  <Text style={styles.reasonTitle}>Why this status?</Text>
                  <Text style={styles.reasonText}>{statusReason}</Text>
                  <Text style={styles.reasonPolicy}>
                    Rule (IST): Present ≥ {policy.full}h · Half day {policy.half}h–{policy.full}h · Leave
                    under {policy.half}h
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.modalSection}>
              <Text style={styles.sectionLabel}>Leave</Text>
              {selected?.leave ? (
                <>
                  <Text style={styles.leaveType}>{selected.leave.leave_type_name}</Text>
                  <Text style={styles.modalLine}>
                    Status: {(selected.leave.status_display || selected.leave.status || '').toString()}
                  </Text>
                  {selected.leave.reason ? (
                    <Text style={styles.modalLine}>Note: {selected.leave.reason}</Text>
                  ) : null}
                </>
              ) : selected?.companyHoliday ? (
                <>
                  <Text style={styles.leaveType}>
                    {(selected.companyHoliday.category || '').toUpperCase() === 'OPTIONAL'
                      ? 'Optional holiday'
                      : 'Mandatory holiday'}
                  </Text>
                  <Text style={styles.modalLine}>{selected.companyHoliday.name}</Text>
                  <Text style={styles.modalLine}>From company calendar (not your off day unless applied).</Text>
                </>
              ) : (
                <Text style={styles.modalLine}>No leave on this date.</Text>
              )}
            </View>

            <Pressable style={styles.closeBtn} onPress={() => setSelected(null)}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 40 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  monthTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: { fontSize: 22, color: colors.primary, fontWeight: '700' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 8 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { fontSize: 11, color: colors.textMuted },
  hint: { marginTop: 12, fontSize: 12, color: colors.textMuted },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 12 },
  modalSection: { marginBottom: 16 },
  sectionLabel: { fontSize: 12, fontWeight: '800', color: colors.textMuted, marginBottom: 6 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  modalStatus: { fontWeight: '600', color: colors.text, flex: 1 },
  leaveType: { fontSize: 16, fontWeight: '800', color: colors.primary, marginBottom: 4 },
  modalLine: { color: colors.textMuted, marginBottom: 4, fontSize: 14 },
  reasonBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
  },
  reasonTitle: { fontSize: 12, fontWeight: '800', color: '#C2410C', marginBottom: 6 },
  reasonText: { fontSize: 14, color: colors.text, lineHeight: 20, marginBottom: 8 },
  reasonPolicy: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  closeBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  closeText: { color: '#fff', fontWeight: '700' },
});