import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';

export default function StatCard({ label, value, accent = colors.primary }) {
  return (
    <View style={styles.card}>
      <Text style={[styles.value, { color: accent }]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: '46%',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  value: { fontSize: 22, fontWeight: '700' },
  label: { marginTop: 4, fontSize: 12, color: colors.textMuted },
});