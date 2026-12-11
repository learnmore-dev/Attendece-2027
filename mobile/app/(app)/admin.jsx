import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { getAdminWebUrl } from '../../services/adminWeb';
import { getAccessToken, getRefreshToken, getStoredUser } from '../../services/storage';
import { useAuth } from '../../store/AuthContext';
import { colors } from '../../constants/theme';

export default function AdminPanelScreen() {
  const insets = useSafeAreaInsets();
  const { logout } = useAuth();
  const webRef = useRef(null);
  const [uri, setUri] = useState(null);
  const [loadError, setLoadError] = useState('');
  const adminBase = getAdminWebUrl();

  const buildUri = useCallback(async () => {
    const access = await getAccessToken();
    const refresh = await getRefreshToken();
    const user = await getStoredUser();
    if (!access) {
      router.replace('/(auth)/login');
      return null;
    }
    const q = new URLSearchParams({ access });
    if (refresh) q.set('refresh', refresh);
    if (user) q.set('user', encodeURIComponent(JSON.stringify(user)));
    return `${adminBase}/auth/mobile?${q.toString()}`;
  }, [adminBase]);

  const loadPanel = useCallback(async () => {
    setLoadError('');
    try {
      const next = await buildUri();
      if (next) setUri(next);
    } catch (e) {
      setLoadError(e.message || 'Dashboard start nahi ho paya');
    }
  }, [buildUri]);

  useEffect(() => {
    loadPanel();
  }, [loadPanel]);

  const signOut = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  const stayInApp = (request) => {
    const url = request.url || '';
    if (url.startsWith(adminBase) || url.includes('/auth/mobile')) return true;
  if (url.startsWith('http://') || url.startsWith('https://')) return false;
    return true;
  };

  if (loadError) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.appBar}>
          <Text style={styles.appBarTitle}>Admin Dashboard</Text>
          <Pressable onPress={signOut}>
            <Text style={styles.appBarAction}>Logout</Text>
          </Pressable>
        </View>
        <View style={styles.center}>
          <Text style={styles.err}>{loadError}</Text>
          <Text style={styles.hint}>Same WiFi par PC par admin-web (port 5173) aur Django (8000) chal rahe hon.</Text>
          <Pressable style={styles.retryBtn} onPress={loadPanel}>
            <Text style={styles.retryText}>Dobara try karein</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!uri) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.appBar}>
          <Text style={styles.appBarTitle}>Admin Dashboard</Text>
        </View>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loading}>Dashboard khul raha hai…</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.appBar}>
        <Text style={styles.appBarTitle}>Admin Dashboard</Text>
        <Pressable onPress={signOut} hitSlop={8}>
          <Text style={styles.appBarAction}>Logout</Text>
        </Pressable>
      </View>
      <WebView
        ref={webRef}
        source={{ uri }}
        style={styles.web}
        startInLoadingState
        setSupportMultipleWindows={false}
        allowsBackForwardNavigationGestures
        mixedContentMode="always"
        originWhitelist={['http://*', 'https://*']}
        onShouldStartLoadWithRequest={stayInApp}
        onError={() => setLoadError('Dashboard load nahi ho paya. Dobara try karein.')}
        onHttpError={() => setLoadError('Server respond nahi kar raha. PC par npm run dev check karein.')}
        renderLoading={() => (
          <View style={styles.webLoading}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.card,
  },
  appBarTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  appBarAction: { color: colors.primary, fontWeight: '700' },
  web: { flex: 1 },
  webLoading: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loading: { marginTop: 12, color: colors.textMuted },
  err: { color: '#dc2626', textAlign: 'center', fontWeight: '700', marginBottom: 10 },
  hint: { color: colors.textMuted, textAlign: 'center', fontSize: 13, marginBottom: 20, lineHeight: 20 },
  retryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryText: { color: '#fff', fontWeight: '700' },
});