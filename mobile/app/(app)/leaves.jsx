import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DatePickerField, { fromYmd, toYmd } from '../../components/DatePickerField';
import SelectField from '../../components/SelectField';
import { colors } from '../../constants/theme';
import { getApiErrorMessage } from '../../services/api';
import {
  applyLeave,
  coerceHolidayList,
  loadAdminHolidayList,
  getLeaveSummary,
  getLeaveTypes,
  getMyLeaves,
} from '../../services/leaves';

const LT_LOGO = require('../../assets/lt-logo.png');
const RED = '#C90000';
const NAVY = '#1E3A5F';

function formatListDate(ymd) {
  if (!ymd) return '';
  return fromYmd(ymd).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function holCat(h) {
  return String(h?.category || '').toUpperCase();
}

/** All balances for the same calendar year (date on form, else today). */
function resolveSummaryYearMonth(leaveDateStr) {
  const now = new Date();
  if (leaveDateStr) {
    const d = fromYmd(leaveDateStr);
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  }
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

const REQUEST_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
];

function statusStyle(status, statusDisplay) {
  const s = (status || '').toUpperCase();
  if (s === 'APPROVED') {
    return {
      bg: '#ECFDF5',
      fg: '#047857',
      border: '#A7F3D0',
      accent: '#10B981',
      label: statusDisplay || 'Approved',
    };
  }
  if (s === 'REJECTED') {
    return {
      bg: '#FEF2F2',
      fg: '#B91C1C',
      border: '#FECACA',
      accent: '#EF4444',
      label: statusDisplay || 'Rejected',
    };
  }
  if (s === 'CANCELLED') {
    return {
      bg: '#F3F4F6',
      fg: '#4B5563',
      border: '#E5E7EB',
      accent: '#9CA3AF',
      label: statusDisplay || 'Cancelled',
    };
  }
  return {
    bg: '#FFF7ED',
    fg: '#C2410C',
    border: '#FED7AA',
    accent: '#F97316',
    label: statusDisplay || 'Pending',
  };
}

export default function LeavesScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('apply');
  const [types, setTypes] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!msg) return undefined;
    const id = setTimeout(() => setMsg(''), 4500);
    return () => clearTimeout(id);
  }, [msg]);

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [mandatoryHolidayId, setMandatoryHolidayId] = useState('');
  const [optionalHolidayId, setOptionalHolidayId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [requestFilter, setRequestFilter] = useState('ALL');
  const [holidayYears, setHolidayYears] = useState([]);

  const selectedType = useMemo(
    () => types.find((t) => String(t.id) === String(leaveTypeId)),
    [types, leaveTypeId]
  );
  const code = selectedType?.code || '';

  const holidayList = useMemo(() => coerceHolidayList(holidays), [holidays]);

  const blockedHolidayIds = useMemo(() => {
    const ids = new Set();
    leaves.forEach((l) => {
      if (!l.holiday) return;
      const st = (l.status || '').toUpperCase();
      if (st === 'PENDING' || st === 'APPROVED') ids.add(l.holiday);
    });
    holidayList.forEach((h) => {
      if (h.is_selected) ids.add(h.id);
    });
    return ids;
  }, [leaves, holidayList]);

  const mandatoryOptions = useMemo(() => {
    const rows = holidayList
      .filter((h) => holCat(h) === 'MANDATORY' && !blockedHolidayIds.has(h.id))
      .map((h) => ({ value: h.id, label: `${h.name} (${h.date})` }));
    return [{ value: '', label: '-- Choose Mandatory Holiday --' }, ...rows];
  }, [holidayList, blockedHolidayIds]);

  const optionalOptions = useMemo(() => {
    const rows = holidayList
      .filter((h) => holCat(h) === 'OPTIONAL')
      .map((h) => {
        const taken = blockedHolidayIds.has(h.id);
        return {
          value: h.id,
          label: `${h.name} — ${h.date}${taken ? ' (taken)' : ''}`,
          disabled: taken,
        };
      });
    const yLabel = holidayYears.length
      ? holidayYears.join(' / ')
      : String(new Date().getFullYear());
    return [
      { value: '', label: `Optional holidays ${yLabel} — pick any 5/year` },
      ...rows,
    ];
  }, [holidayList, blockedHolidayIds, holidayYears]);

  const typeOptions = useMemo(
    () => types.map((t) => ({ value: t.id, label: t.name })),
    [types]
  );

  const applyHolidayListDate = useCallback((holidayId) => {
    const h = holidayList.find((x) => String(x.id) === String(holidayId));
    if (h?.date) setLeaveDate(h.date);
  }, [holidayList]);

  const optionalHintForPicker = useMemo(() => {
    const by = summary?.optional_holiday?.by_year;
    const picked = holidayList.find((h) => String(h.id) === String(optionalHolidayId));
    const yr = picked?.date?.slice(0, 4);
    if (by && yr && by[yr]) return by[yr].display;
    return (
      summary?.optional_holiday?.display
      ?? `${summary?.optional_holiday?.available ?? 0}/${summary?.optional_holiday?.entitlement ?? 5}`
    );
  }, [summary, optionalHolidayId, holidayList]);

  const weekOffMonthBlocked = useMemo(() => {
    if (code !== 'WEEK_OFF' || !leaveDate) return false;
    const d = fromYmd(leaveDate);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const cap = summary?.week_off?.monthly_cap ?? 4;
    const used = leaves
      .filter((l) => {
        const st = (l.status || '').toUpperCase();
        if (st !== 'PENDING' && st !== 'APPROVED') return false;
        const lt = (l.leave_type_code || l.leave_type_name || '').toUpperCase();
        if (!lt.includes('WEEK')) return false;
        const sd = fromYmd(l.start_date);
        return sd.getFullYear() === y && sd.getMonth() + 1 === m;
      })
      .reduce((s, l) => s + Number(l.days || 1), 0);
    return used >= cap;
  }, [code, leaveDate, leaves, summary]);

  const balanceCards = useMemo(() => {
    if (!summary) return [];
    const yr = summary.year ?? new Date().getFullYear();
    const lopBlock = summary.loss_of_pay;

    const cardForType = (t) => {
      let value = '0';
      let subtitle = 'Left to use';
      if (t.code === 'OPTIONAL_HOLIDAY') {
        value =
          summary.optional_holiday?.display
          ?? `${summary.optional_holiday?.available ?? 0}/${summary.optional_holiday?.entitlement ?? 5}`;
        subtitle = `Pick from list · year ${yr}`;
      } else if (t.code === 'WEEK_OFF') {
        value = summary.week_off?.display ?? '52/52';
        subtitle = summary.week_off?.subtitle ?? `Year ${yr}`;
      } else if (t.code === 'MANDATORY_HOLIDAY') {
        value = summary.mandatory_holiday?.display ?? '0/0';
        subtitle = summary.mandatory_holiday?.subtitle ?? `Company list · ${yr}`;
      } else if (t.code === 'CL') {
        value = summary.casual_leave?.display ?? '12/12';
        subtitle = summary.casual_leave?.subtitle ?? `Year ${yr}`;
      } else if (t.code === 'LOP' && lopBlock) {
        value = lopBlock.display ?? String(lopBlock.consumed ?? 0);
        subtitle = lopBlock.subtitle ?? 'Days taken (unpaid)';
      }
      return { key: t.code, title: t.name, value, subtitle };
    };

    const cards = types.length ? types.map(cardForType) : [];
    const hasLopCard = cards.some((c) => c.key === 'LOP');
    const taken = Number(lopBlock?.consumed ?? 0);
    const pending = Number(lopBlock?.pending ?? 0);
    if (lopBlock && !hasLopCard && (taken > 0 || pending > 0)) {
      cards.push({
        key: 'LOP',
        title: 'Loss of Pay',
        value: lopBlock.display ?? String(taken),
        subtitle: lopBlock.subtitle ?? 'Days taken (unpaid)',
      });
    }
    return cards;
  }, [types, summary]);

  const load = useCallback(async () => {
    const [t, l, hPack] = await Promise.all([
      getLeaveTypes(),
      getMyLeaves(),
      loadAdminHolidayList(),
    ]);
    const list = Array.isArray(l) ? l : [];
    const ctx = resolveSummaryYearMonth('');
    const s = await getLeaveSummary(ctx.year, ctx.month);
    setTypes(Array.isArray(t) ? t : []);
    setLeaves(list);
    setSummary(s);
    setHolidays(hPack.holidays ?? []);
    setHolidayYears(hPack.years ?? []);
    setLeaveTypeId((prev) => {
      if (prev && t.some((x) => String(x.id) === String(prev))) return prev;
      return t[0]?.id ?? '';
    });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await load();
      } catch (e) {
        setErr(getApiErrorMessage(e) || e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [load]);

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    (async () => {
      const ctx = resolveSummaryYearMonth(leaveDate);
      try {
        const s = await getLeaveSummary(ctx.year, ctx.month);
        if (!cancelled) setSummary(s);
      } catch {
        /* keep previous summary */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [leaveDate, loading]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } catch (e) {
      setErr(getApiErrorMessage(e) || e.message);
    } finally {
      setRefreshing(false);
    }
  };

  const filteredRequests = useMemo(() => {
    if (requestFilter === 'ALL') return leaves;
    return leaves.filter((l) => (l.status || '').toUpperCase() === requestFilter);
  }, [leaves, requestFilter]);

  const requestCounts = useMemo(() => {
    const counts = { ALL: leaves.length, PENDING: 0, APPROVED: 0, REJECTED: 0 };
    leaves.forEach((l) => {
      const s = (l.status || '').toUpperCase();
      if (s in counts) counts[s] += 1;
    });
    return counts;
  }, [leaves]);

  const onSubmit = async () => {
    setErr('');
    setMsg('');
    if (!selectedType) {
      setErr('Please select a leave type.');
      return;
    }
    setSubmitting(true);
    try {
      let payload;
      if (code === 'MANDATORY_HOLIDAY') {
        if (!mandatoryHolidayId) throw new Error('Please select a mandatory holiday from the list.');
        if (!leaveDate) throw new Error('Please choose the date you want off.');
        payload = {
          leave_type_id: selectedType.id,
          holiday_id: Number(mandatoryHolidayId),
          start_date: leaveDate,
          end_date: leaveDate,
          reason: reason.trim() || selectedType.name,
        };
      } else if (code === 'OPTIONAL_HOLIDAY') {
        if (!optionalHolidayId) throw new Error('Please select an optional holiday from the list.');
        if (!leaveDate) throw new Error('Please choose the date you want off.');
        payload = {
          leave_type_id: selectedType.id,
          holiday_id: Number(optionalHolidayId),
          start_date: leaveDate,
          end_date: leaveDate,
          reason: reason.trim() || selectedType.name,
        };
      } else if (code === 'LOP') {
        if (!leaveDate) throw new Error('Please choose a start date.');
        const end = leaveEndDate || leaveDate;
        if (fromYmd(end) < fromYmd(leaveDate)) {
          throw new Error('End date cannot be before start date.');
        }
        if (!reason.trim() || reason.trim().length < 5) {
          throw new Error('Reason must be at least 5 characters.');
        }
        payload = {
          leave_type_id: selectedType.id,
          start_date: leaveDate,
          end_date: end,
          reason: reason.trim(),
        };
      } else {
        if (!leaveDate) throw new Error('Please choose a date.');
        if (!reason.trim() || reason.trim().length < 5) {
          throw new Error('Reason must be at least 5 characters.');
        }
        payload = {
          leave_type_id: selectedType.id,
          start_date: leaveDate,
          end_date: leaveDate,
          reason: reason.trim(),
        };
      }
      await applyLeave(payload);
      setMsg('Application submitted. It will appear under Pending until approved.');
      setReason('');
      setLeaveDate('');
      setLeaveEndDate('');
      setMandatoryHolidayId('');
      setOptionalHolidayId('');
      await load();
    } catch (e) {
      setErr(e.message || 'Submit fail');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={RED} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Image source={LT_LOGO} style={styles.logo} resizeMode="contain" />
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Leave Management</Text>
          <Text style={styles.headerSub}>Learnmore Technologies</Text>
        </View>
      </View>

      <View style={styles.balanceBlock}>
        <Text style={styles.balanceHeading}>
          Leave balance{summary?.year ? ` (${summary.year})` : ''}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {balanceCards.map((c) => (
            <View key={c.key} style={styles.balanceCard}>
              <Text style={styles.balanceName}>{c.title}</Text>
              <Text style={styles.balanceNum}>{c.value}</Text>
              <Text style={styles.balanceLbl}>{c.subtitle || 'Available'}</Text>
            </View>
          ))}
        </ScrollView>
      </View>

      <View style={styles.tabs}>
        <Pressable
          style={[styles.tabBtn, tab === 'apply' && styles.tabBtnOn]}
          onPress={() => {
            setTab('apply');
            setMsg('');
          }}
        >
          <Text style={[styles.tabLabel, tab === 'apply' && styles.tabLabelOn]}>Apply Leave</Text>
        </Pressable>
        <Pressable
          style={[styles.tabBtn, tab === 'requests' && styles.tabBtnOn]}
          onPress={() => {
            setTab('requests');
            setMsg('');
            setErr('');
          }}
        >
          <Text style={[styles.tabLabel, tab === 'requests' && styles.tabLabelOn]}>My Requests</Text>
        </Pressable>
      </View>

      {err ? (
        <Pressable onPress={() => setErr('')}>
          <Text style={styles.bannerErr}>{err}</Text>
        </Pressable>
      ) : null}
      {msg ? (
        <Pressable onPress={() => setMsg('')}>
          <Text style={styles.bannerOk}>{msg}</Text>
        </Pressable>
      ) : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={RED} />}
        keyboardShouldPersistTaps="handled"
      >
        {tab === 'apply' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Submit Leave Application</Text>

            <SelectField
              label="Leave Type"
              value={leaveTypeId}
              options={[{ value: '', label: '— Select —' }, ...typeOptions]}
              onChange={(v) => {
                setLeaveTypeId(v);
                setMandatoryHolidayId('');
                setOptionalHolidayId('');
                setLeaveDate('');
                setLeaveEndDate('');
                setReason('');
                setErr('');
                setMsg('');
              }}
            />

            {code === 'WEEK_OFF' || code === 'CL' ? (
              <>
                {code === 'WEEK_OFF' && weekOffMonthBlocked ? (
                  <Text style={styles.bannerWarn}>
                    Monthly week off limit reached (4/4 this month). Choose a date in another month or
                    wait for next month.
                  </Text>
                ) : null}
                <DatePickerField
                  label="Date"
                  value={leaveDate}
                  onChange={setLeaveDate}
                  minimumDate={new Date()}
                />
                <Text style={styles.label}>Reason for Leave</Text>
                <TextInput
                  style={styles.textArea}
                  multiline
                  placeholder="Min 5 characters"
                  value={reason}
                  onChangeText={setReason}
                />
              </>
            ) : null}

            {code === 'MANDATORY_HOLIDAY' ? (
              <>
                <SelectField
                  key="mandatory-holiday-list"
                  label="Mandatory holiday (admin list)"
                  value={mandatoryHolidayId}
                  options={mandatoryOptions}
                  onChange={(v) => {
                    setMandatoryHolidayId(v);
                    applyHolidayListDate(v);
                  }}
                />
                <DatePickerField
                  label="Holiday date (from list)"
                  value={leaveDate}
                  onChange={setLeaveDate}
                  minimumDate={new Date(2000, 0, 1)}
                />
                <Text style={styles.mutedHint}>
                  Pick the holiday above — date auto-fills from admin calendar.
                </Text>
              </>
            ) : null}

            {code === 'OPTIONAL_HOLIDAY' ? (
              <>
                <SelectField
                  key="optional-holiday-list"
                  label="Optional holiday (company list)"
                  hintRight={optionalHintForPicker}
                  value={optionalHolidayId}
                  options={optionalOptions}
                  onChange={(v) => {
                    setOptionalHolidayId(v);
                    applyHolidayListDate(v);
                  }}
                />
                <DatePickerField
                  label="Holiday date (from list)"
                  value={leaveDate}
                  onChange={setLeaveDate}
                  minimumDate={new Date(2000, 0, 1)}
                />
              </>
            ) : null}

            {code === 'LOP' ? (
              <>
                <Text style={styles.mutedHint}>
                  Loss of Pay has no balance limit. Apply for one day or a date range.
                </Text>
                <DatePickerField
                  label="From"
                  value={leaveDate}
                  onChange={(d) => {
                    setLeaveDate(d);
                    if (leaveEndDate && fromYmd(leaveEndDate) < fromYmd(d)) setLeaveEndDate('');
                  }}
                  minimumDate={new Date()}
                />
                <DatePickerField
                  label="To (same day if single day)"
                  value={leaveEndDate}
                  onChange={setLeaveEndDate}
                  minimumDate={leaveDate ? fromYmd(leaveDate) : new Date()}
                />
                <Text style={styles.label}>Reason for Leave</Text>
                <TextInput
                  style={styles.textArea}
                  multiline
                  placeholder="Min 5 characters"
                  value={reason}
                  onChangeText={setReason}
                />
              </>
            ) : null}

            {selectedType ? (
              <Pressable
                style={[styles.btnPrimary, (submitting || weekOffMonthBlocked) && styles.btnDisabled]}
                onPress={onSubmit}
                disabled={submitting || weekOffMonthBlocked}
              >
                <Text style={styles.btnPrimaryText}>
                  {submitting ? 'Submitting…' : 'Submit Application'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <>
            <View style={styles.filterSegment}>
              {REQUEST_FILTERS.map((f) => {
                const on = requestFilter === f.id;
                const count = requestCounts[f.id] ?? 0;
                return (
                  <Pressable
                    key={f.id}
                    style={[styles.filterChip, on && styles.filterChipOn]}
                    onPress={() => setRequestFilter(f.id)}
                  >
                    <Text style={[styles.filterText, on && styles.filterTextOn]}>{f.label}</Text>
                    <View style={[styles.filterCountPill, on && styles.filterCountPillOn]}>
                      <Text style={[styles.filterCountText, on && styles.filterCountTextOn]}>{count}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {filteredRequests.length === 0 ? (
              <View style={styles.emptyRequests}>
                <Text style={styles.emptyTitle}>No requests here</Text>
                <Text style={styles.emptySub}>
                  {requestFilter === 'ALL'
                    ? 'Apply for leave from the Apply tab.'
                    : `No ${requestFilter.toLowerCase()} applications in this list.`}
                </Text>
              </View>
            ) : (
              filteredRequests.map((l) => {
                const st = statusStyle(l.status, l.status_display);
                return (
                  <View
                    key={l.id}
                    style={[styles.requestCard, { borderLeftColor: st.accent }]}
                  >
                    <View style={styles.requestTop}>
                      <Text style={styles.requestType}>{l.leave_type_name}</Text>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: st.bg, borderColor: st.border },
                        ]}
                      >
                        <View style={[styles.statusDot, { backgroundColor: st.accent }]} />
                        <Text style={[styles.statusBadgeText, { color: st.fg }]}>{st.label}</Text>
                      </View>
                    </View>
                    <Text style={styles.requestDates}>
                      {formatListDate(l.start_date)}
                      {l.end_date && l.end_date !== l.start_date ? ` → ${formatListDate(l.end_date)}` : ''}
                      {l.days ? ` · ${l.days} day${Number(l.days) === 1 ? '' : 's'}` : ''}
                    </Text>
                    <Text style={styles.requestReason} numberOfLines={4}>
                      {l.reason}
                    </Text>
                    {l.admin_comment ? (
                      <View style={styles.adminNote}>
                        <Text style={styles.adminNoteLabel}>Admin note</Text>
                        <Text style={styles.adminNoteText}>{l.admin_comment}</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 12,
  },
  logo: { width: 44, height: 44 },
  headerText: { flex: 1 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: NAVY },
  headerSub: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  balanceBlock: {
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingLeft: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  balanceHeading: { fontSize: 14, fontWeight: '800', color: NAVY, marginBottom: 10 },
  balanceCard: {
    width: 168,
    backgroundColor: colors.background,
    borderRadius: 14,
    padding: 12,
    marginRight: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: RED,
  },
  balanceName: { fontWeight: '800', color: NAVY, fontSize: 12, marginBottom: 6 },
  balanceNum: { fontSize: 26, fontWeight: '800', color: colors.text },
  balanceLbl: { fontSize: 10, color: colors.textMuted, marginTop: 2 },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: '#E5E7EB',
    borderRadius: 12,
    padding: 4,
  },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  tabBtnOn: { backgroundColor: '#fff', elevation: 2 },
  tabLabel: { fontWeight: '700', color: colors.textMuted, fontSize: 14 },
  tabLabelOn: { color: RED },
  bannerErr: {
    marginHorizontal: 16,
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    color: colors.danger,
    fontSize: 13,
  },
  bannerWarn: {
    marginBottom: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFEDD5',
    color: '#9A3412',
    fontSize: 13,
    lineHeight: 18,
  },
  btnDisabled: { opacity: 0.55 },
  bannerOk: {
    marginHorizontal: 16,
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#DCFCE7',
    color: '#166534',
    fontSize: 13,
  },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { fontSize: 18, fontWeight: '800', color: NAVY, marginBottom: 12 },
  label: { fontWeight: '600', marginBottom: 6, color: colors.text, fontSize: 13 },
  textArea: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 72,
    marginBottom: 12,
    backgroundColor: '#FAFBFC',
    textAlignVertical: 'top',
  },
  btnPrimary: {
    backgroundColor: RED,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  btnPrimaryText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  muted: { color: colors.textMuted, fontSize: 13, marginBottom: 8 },
  mutedHint: { color: colors.textMuted, fontSize: 12, marginTop: -4, marginBottom: 10 },
  filterSegment: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
    padding: 4,
    backgroundColor: '#F3F4F6',
    borderRadius: 14,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  filterChipOn: { backgroundColor: '#fff', elevation: 1, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  filterText: { fontWeight: '600', color: '#6B7280', fontSize: 12, letterSpacing: 0.2 },
  filterTextOn: { color: NAVY, fontWeight: '700' },
  filterCountPill: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
  },
  filterCountPillOn: { backgroundColor: '#E0E7FF' },
  filterCountText: { fontSize: 11, fontWeight: '700', color: '#6B7280' },
  filterCountTextOn: { color: NAVY },
  emptyRequests: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: NAVY, marginBottom: 6 },
  emptySub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 20 },
  requestCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
  },
  requestTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  requestType: { fontWeight: '700', color: NAVY, flex: 1, fontSize: 16, letterSpacing: 0.15 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusBadgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.35, textTransform: 'uppercase' },
  requestDates: { marginTop: 10, color: '#6B7280', fontSize: 13, fontWeight: '500' },
  requestReason: { marginTop: 8, color: '#374151', fontSize: 14, lineHeight: 21 },
  adminNote: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  adminNoteLabel: { fontSize: 11, fontWeight: '700', color: '#9CA3AF', letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 4 },
  adminNoteText: { fontSize: 13, color: '#4B5563', lineHeight: 19 },
});