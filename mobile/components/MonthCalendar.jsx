import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, statusColors } from '../constants/theme';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatDateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function MonthCalendar({ month, year, records = [], onSelectDay }) {
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const startPad = first.getDay();

  const byDate = {};
  records.forEach((r) => {
    byDate[r.date] = r;
  });

  const cells = [];
  for (let i = 0; i < startPad; i += 1) cells.push({ key: `pad-${i}`, empty: true });
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = new Date(year, month - 1, d);
    const key = formatDateKey(dt);
    cells.push({ key, day: d, record: byDate[key] });
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.weekRow}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((cell) => {
          if (cell.empty) {
            return <View key={cell.key} style={styles.cell} />;
          }
          const status = cell.record?.status;
          const dotColor = status ? statusColors[status] || colors.absent : colors.border;
          return (
            <Pressable
              key={cell.key}
              style={[styles.cell, cell.record && styles.cellActive]}
              onPress={() => onSelectDay?.(cell.key, cell.record || null)}
            >
              <Text style={styles.dayNum}>{cell.day}</Text>
              {status ? (
                <View style={[styles.dot, { backgroundColor: dotColor }]} />
              ) : (
                <View style={styles.dotPlaceholder} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  weekRow: { flexDirection: 'row', marginBottom: 8 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  cellActive: { backgroundColor: '#F8FAFC', borderRadius: 8 },
  dayNum: { fontSize: 13, color: colors.text, fontWeight: '500' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 3 },
  dotPlaceholder: { width: 6, height: 6, marginTop: 3 },
});