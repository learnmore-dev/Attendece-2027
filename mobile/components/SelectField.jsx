import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';

export default function SelectField({ label, hintRight, value, options, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => String(o.value) === String(value));
  const display = selected?.label ?? placeholder ?? 'Choose…';

  return (
    <View style={styles.wrap}>
      {label ? (
        <View style={styles.labelRow}>
          <Text style={styles.label}>{label}</Text>
          {hintRight ? <Text style={styles.hintRight}>{hintRight}</Text> : null}
        </View>
      ) : null}
      <Pressable style={styles.field} onPress={() => setOpen(true)}>
        <Text style={[styles.value, !selected && styles.placeholder]} numberOfLines={2}>
          {display}
        </Text>
        <Ionicons name="chevron-down" size={20} color={colors.textMuted} />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{label || 'Select'}</Text>
            <Pressable onPress={() => setOpen(false)}>
              <Text style={styles.done}>Done</Text>
            </Pressable>
          </View>
          <FlatList
            data={options}
            keyExtractor={(item) => String(item.value)}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const on = String(item.value) === String(value);
              const disabled = !!item.disabled;
              return (
                <Pressable
                  style={[styles.row, on && styles.rowOn, disabled && styles.rowDisabled]}
                  onPress={() => {
                    if (disabled) return;
                    onChange(item.value);
                    setOpen(false);
                  }}
                >
                  <Text style={[styles.rowText, on && styles.rowTextOn, disabled && styles.rowTextDisabled]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 14 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    gap: 8,
  },
  label: { fontWeight: '700', color: colors.text, fontSize: 14, flex: 1 },
  hintRight: { fontWeight: '800', color: '#B45309', fontSize: 13 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  value: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  placeholder: { color: colors.textMuted, fontWeight: '500' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    maxHeight: '70%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  sheetHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  done: { color: colors.primary, fontWeight: '700', fontSize: 16 },
  row: { paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  rowOn: { backgroundColor: '#EFF6FF' },
  rowDisabled: { opacity: 0.55 },
  rowText: { fontSize: 15, color: colors.text },
  rowTextOn: { fontWeight: '800', color: colors.primary },
  rowTextDisabled: { color: colors.textMuted },
});