import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors } from '../../constants/theme';
import { applyLeave, getHolidays, getLeaveTypes, getMyLeaves, selectOptionalHoliday } from '../../services/leaves';

export default function LeavesScreen() {
  const [types, setTypes] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [typeId, setTypeId] = useState(null);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const year = new Date().getFullYear();
    const [t, l, h] = await Promise.all([
      getLeaveTypes(),
      getMyLeaves(),
      getHolidays(year),
    ]);
    setTypes(t);
    setTypeId(t[0]?.id ?? null);
    setLeaves(l);
    setHolidays(h);
  };

  useEffect(() => {
    (async () => {
      try {
        await load();
      } catch (e) {
        setErr(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const submit = async () => {
    setErr('');
    setMsg('');
    if (!typeId || !date || reason.length < 5) {
      setErr('Pick type, date (YYYY-MM-DD), and reason (min 5 chars).');
      return;
    }
    try {
      await applyLeave({
        leave_type_id: typeId,
        start_date: date,
        end_date: date,
        reason,
      });
      setMsg('Leave submitted.');
      setReason('');
      await load();
    } catch (e) {
      setErr(e.message);
    }
  };

  const pickHoliday = async (id) => {
    try {
      await selectOptionalHoliday(id);
      setMsg('Optional holiday selected.');
      await load();
    } catch (e) {
      setErr(e.message);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Apply leave</Text>
      {err ? <Text style={styles.err}>{err}</Text> : null}
      {msg ? <Text style={styles.ok}>{msg}</Text> : null}

      <Text style={styles.label}>Type</Text>
      <View style={styles.chips}>
        {types.map((t) => (
          <Pressable
            key={t.id}
            style={[styles.chip, typeId === t.id && styles.chipOn]}
            onPress={() => setTypeId(t.id)}
          >
            <Text style={[styles.chipText, typeId === t.id && styles.chipTextOn]}>{t.name}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
      <TextInput style={styles.input} value={date} onChangeText={setDate} placeholder="2026-12-05" />

      <Text style={styles.label}>Reason</Text>
      <TextInput style={[styles.input, { minHeight: 80 }]} multiline value={reason} onChangeText={setReason} />

      <Pressable style={styles.btn} onPress={submit}>
        <Text style={styles.btnText}>Submit</Text>
      </Pressable>

      <Text style={styles.section}>My requests</Text>
      {leaves.map((l) => (
        <View key={l.id} style={styles.row}>
          <Text style={styles.rowTitle}>{l.leave_type_name} — {l.status_display}</Text>
          <Text style={styles.rowMeta}>{l.start_date} · {l.reason.slice(0, 40)}</Text>
        </View>
      ))}

      <Text style={styles.section}>Holidays</Text>
      {holidays.map((h) => (
        <View key={h.id} style={styles.row}>
          <Text style={styles.rowTitle}>{h.date} · {h.name}</Text>
          <Text style={styles.rowMeta}>{h.category}</Text>
          {h.category === 'OPTIONAL' && !h.is_selected && (
            <Pressable onPress={() => pickHoliday(h.id)}>
              <Text style={styles.link}>Select</Text>
            </Pressable>
          )}
          {h.is_selected ? <Text style={styles.ok}>Selected</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 40 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: 12 },
  label: { fontWeight: '600', marginBottom: 6, color: colors.text },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  btn: { backgroundColor: colors.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginBottom: 20 },
  btnText: { color: '#fff', fontWeight: '700' },
  section: { fontSize: 18, fontWeight: '700', marginVertical: 10, color: colors.text },
  row: { backgroundColor: colors.card, borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  rowTitle: { fontWeight: '700', color: colors.text },
  rowMeta: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  link: { color: colors.primary, fontWeight: '700', marginTop: 6 },
  err: { color: colors.danger, marginBottom: 8 },
  ok: { color: colors.present, marginBottom: 8 },
});