import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { resetPassword } from '../../services/auth';
import { colors } from '../../constants/theme';

function suggestPassword() {
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `Learn@${digits}`;
}

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams();
  const [uid, setUid] = useState('');
  const [token, setToken] = useState('');
  const email = useMemo(() => String(params.email || ''), [params.email]);

  useEffect(() => {
    if (params.uid) setUid(String(params.uid));
    if (params.token) setToken(String(params.token));
  }, [params.uid, params.token]);

  const fromLink = !!(uid && token);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const onSuggest = () => {
    const p = suggestPassword();
    setPassword(p);
    setConfirm(p);
  };

  const onSubmit = async () => {
    setError('');
    setOk('');
    if (!uid || !token || password.length < 8) {
      setError('Password kam se kam 8 characters hona chahiye.');
      return;
    }
    if (password !== confirm) {
      setError('Dono password same hone chahiye.');
      return;
    }
    setLoading(true);
    try {
      await resetPassword({ uid, token, new_password: password, confirm_password: confirm });
      setOk('Password update ho gaya. Ab email aur naye password se login karein.');
      setTimeout(() => router.replace('/(auth)/login'), 1800);
    } catch (e) {
      setError(e.message || 'Reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Naya password</Text>
      {email ? <Text style={styles.emailLine}>Account: {email}</Text> : null}
      <Text style={styles.help}>
        {fromLink
          ? 'Strong password choose karein. Neeche suggest button se auto password bhi le sakte ho.'
          : 'Email app se reset link kholo, ya pehle Forgot password step complete karo.'}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {ok ? <Text style={styles.ok}>{ok}</Text> : null}
      {!fromLink ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="UID"
            value={uid}
            onChangeText={setUid}
            autoCapitalize="none"
          />
          <TextInput
            style={styles.input}
            placeholder="Token"
            value={token}
            onChangeText={setToken}
            autoCapitalize="none"
          />
          <Text style={styles.hint}>Pehle Forgot password se email bhejein — app khud yahan le aayegi.</Text>
        </>
      ) : null}
      <TextInput
        style={styles.input}
        placeholder="New password (min 8)"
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
      <Pressable style={styles.suggestBtn} onPress={onSuggest}>
        <Text style={styles.suggestText}>Suggest password</Text>
      </Pressable>
      <Pressable style={styles.button} onPress={onSubmit} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save password</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: colors.background },
  title: { fontSize: 22, fontWeight: '800', marginBottom: 8, color: colors.text },
  emailLine: { fontWeight: '700', color: colors.primary, marginBottom: 8 },
  help: { color: colors.textMuted, marginBottom: 16, lineHeight: 22 },
  hint: { color: colors.textMuted, fontSize: 12, marginBottom: 12 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
  },
  suggestBtn: { alignSelf: 'flex-start', marginBottom: 12 },
  suggestText: { color: colors.primary, fontWeight: '700' },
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