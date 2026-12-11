import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/theme';

export default function DashboardMiniStat({ icon, label, value, tint, bg, hideIcon }) {
  return (
    <View style={[styles.card, { backgroundColor: bg }]}>
      {hideIcon ? null : (
        <View style={[styles.iconWrap, { backgroundColor: `${tint}22` }]}>
          <Ionicons name={icon} size={20} color={tint} />
        </View>
      )}
      <Text style={[styles.value, { color: tint }]}>{value}</Text>
      <Text style={styles.label} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 16,
    padding: 14,
    minHeight: 108,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  value: { fontSize: 22, fontWeight: '800' },
  label: { marginTop: 4, fontSize: 11, color: colors.textMuted, fontWeight: '600', lineHeight: 14 },
});