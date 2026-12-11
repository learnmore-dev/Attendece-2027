import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';

export function toYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromYmd(ymd) {
  if (!ymd) return new Date();
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 12, 0, 0);
}

function formatDisplay(ymd) {
  if (!ymd) return 'Tap to choose date';
  return fromYmd(ymd).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function DatePickerField({ label, value, onChange, minimumDate, maximumDate }) {
  const [open, setOpen] = useState(false);
  const raw = value ? fromYmd(value) : new Date();
  const pickerDate = Number.isNaN(raw.getTime()) ? new Date() : raw;

  const commit = (d) => {
    if (d) onChange(toYmd(d));
  };

  const onPickerValueChange = (_event, selected) => {
    if (selected) commit(selected);
  };

  const closePicker = () => setOpen(false);

  const pickerProps = {
    value: pickerDate,
    mode: 'date',
    minimumDate,
    maximumDate,
    onValueChange: (event, selected) => {
      if (Platform.OS === 'android') {
        closePicker();
        if (selected) commit(selected);
      } else if (selected) {
        onPickerValueChange(event, selected);
      }
    },
    onDismiss: closePicker,
  };

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <Pressable style={styles.field} onPress={() => setOpen(true)}>
        <Ionicons name="calendar-outline" size={22} color={colors.primary} />
        <Text style={[styles.value, !value && styles.placeholder]}>{formatDisplay(value)}</Text>
        <Ionicons name="chevron-down" size={20} color={colors.textMuted} />
      </Pressable>

      {Platform.OS === 'ios' && open ? (
        <Modal transparent animationType="slide" visible={open} onRequestClose={closePicker}>
          <Pressable style={styles.backdrop} onPress={closePicker} />
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{label || 'Select date'}</Text>
              <Pressable onPress={closePicker}>
                <Text style={styles.done}>Done</Text>
              </Pressable>
            </View>
            <DateTimePicker {...pickerProps} display="inline" themeVariant="light" />
          </View>
        </Modal>
      ) : null}

      {Platform.OS === 'android' && open ? (
        <DateTimePicker {...pickerProps} display="calendar" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  label: { fontWeight: '600', marginBottom: 6, color: colors.text },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
  },
  value: { flex: 1, fontSize: 16, color: colors.text, fontWeight: '600' },
  placeholder: { color: colors.textMuted, fontWeight: '500' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 24,
  },
  sheetHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  done: { color: colors.primary, fontWeight: '700', fontSize: 16 },
});