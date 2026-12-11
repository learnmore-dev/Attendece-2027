import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';

export default function AttendanceRing({ percent = 0, size = 96, caption = 'Attendance' }) {
  const p = Math.min(100, Math.max(0, percent));
  const ring = size;
  const inner = size - 16;
  return (
    <View style={[styles.wrap, { width: ring, height: ring, borderRadius: ring / 2 }]}>
      <View
        style={[
          styles.ring,
          {
            width: ring,
            height: ring,
            borderRadius: ring / 2,
            borderColor: colors.border,
            borderTopColor: colors.primary,
            borderRightColor: p > 25 ? colors.primary : colors.border,
            borderBottomColor: p > 50 ? colors.primary : colors.border,
            borderLeftColor: p > 75 ? colors.primary : colors.border,
          },
        ]}
      />
      <View
        style={[
          styles.inner,
          {
            width: inner,
            height: inner,
            borderRadius: inner / 2,
          },
        ]}
      >
        <Text style={styles.pct}>{p}%</Text>
        <Text style={styles.caption}>{caption}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    borderWidth: 8,
  },
  inner: {
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pct: { fontSize: 20, fontWeight: '800', color: colors.primary },
  caption: { fontSize: 9, color: colors.textMuted, fontWeight: '600', marginTop: 2 },
});