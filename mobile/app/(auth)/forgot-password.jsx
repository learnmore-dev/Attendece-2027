import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { requestForgotPassword } from '../../services/auth';
import { colors } from '../../constants/theme';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const onSubmit = async () => {
    setError('');
    setMessage('');
    if (!email.trim()) {
      setError('Apna registered email likho (yahi login username hai).');
      return;
    }
    setLoading(true);
    try {
      const res = await requestForgotPassword(email.trim().toLowerCase());
      setMessage(
        res?.message || 'Agar account hai to reset steps bhej diye gaye. Purana data safe rehta hai.'
      );
      if (res?.reset?.uid && res?.reset?.token) {
        router.push({
          pathname: '/(auth)/reset-password',
          params: {
            uid: res.reset.uid,
            token: res.reset.token,
            email: email.trim().toLowerCase(),
          },
        });
      }
    } catch (e) {
      setError(e.message || 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Forgot password</Text>
      <Text style={styles.help}>
        Email daalo jo admin ne diya hai. Usi se login hota hai. Naya password set karoge to purani attendance aur leave data delete nahi hoti.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.ok}>{message}</Text> : null}
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        placeholder="Work email"
        placeholderTextColor={colors.textMuted}
      />
      <Pressable style={styles.button} onPress={onSubmit} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Reset password</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: colors.background },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: 8 },
  help: { color: colors.textMuted, marginBottom: 16, lineHeight: 22 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    fontSize: 16,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '700' },
  error: { color: colors.danger, marginBottom: 12 },
  ok: { color: colors.present, marginBottom: 12 },
});