import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { resetPassword } from '../../services/auth';
import { colors } from '../../constants/theme';

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams();
  const uid = useMemo(() => String(params.uid || '').trim(), [params.uid]);
  const token = useMemo(() => String(params.token || '').trim(), [params.token]);
  const email = useMemo(() => String(params.email || '').trim(), [params.email]);

  const linkValid = !!(uid && token);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  useEffect(() => {
    if (linkValid) return;
    const t = setTimeout(() => router.replace('/(auth)/forgot-password'), 2500);
    return () => clearTimeout(t);
  }, [linkValid]);

  const onSubmit = async () => {
    setError('');
    setOk('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords must match.');
      return;
    }
    setLoading(true);
    try {
      await resetPassword({
        uid,
        token,
        new_password: password,
        confirm_password: confirm,
      });
      setOk('Password updated. Sign in with your new password.');
      setTimeout(() => router.replace('/(auth)/login'), 1800);
    } catch (e) {
      setError(e.message || 'Reset failed. Request a new link from Forgot password.');
    } finally {
      setLoading(false);
    }
  };

  if (!linkValid) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Reset link required</Text>
        <Text style={styles.help}>
          Open the password reset link from your email on this phone. Requesting a new link…
        </Text>
        <Pressable style={styles.button} onPress={() => router.replace('/(auth)/forgot-password')}>
          <Text style={styles.buttonText}>Forgot password</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Create new password</Text>
      {email ? <Text style={styles.emailLine}>{email}</Text> : null}
      <Text style={styles.help}>Choose a strong password for your SmartAttend account.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {ok ? <Text style={styles.ok}>{ok}</Text> : null}
      <TextInput
        style={styles.input}
        placeholder="New password (min 8 characters)"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      <TextInput
        style={styles.input}
        placeholder="Confirm password"
        secureTextEntry
        value={confirm}
        onChangeText={setConfirm}
      />
      <Pressable style={styles.button} onPress={onSubmit} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Update password</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: colors.background },
  title: { fontSize: 22, fontWeight: '800', marginBottom: 8, color: colors.text },
  emailLine: { fontWeight: '700', color: colors.primary, marginBottom: 8 },
  help: { color: colors.textMuted, marginBottom: 16, lineHeight: 22 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: { color: '#fff', fontWeight: '700' },
  error: { color: colors.danger, marginBottom: 12 },
  ok: { color: colors.present, marginBottom: 12 },
});