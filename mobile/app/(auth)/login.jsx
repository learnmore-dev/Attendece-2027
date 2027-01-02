import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../store/AuthContext';
import { hasStoredSession } from '../../services/storage';
import { ensureLocationPermission, getRequiredLocation } from '../../services/location';
import {
  enableBiometricUnlock,
  disableBiometricUnlock,
  getBiometricCapability,
  getRememberedEmail,
  isBiometricUnlockEnabled,
  isRememberDeviceEnabled,
  setRememberDevice,
} from '../../services/biometric';

const HERO_BG = require('../../assets/login-hero-bg.jpg');

const RED = '#C90000';
const RED_DARK = '#B80000';
const NAVY = '#1E3A5F';
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

/** Fixed aspect — avoid Image.resolveAssetSource (breaks Expo web/SSR route scan). */
const HERO_IMG_H = SCREEN_W * 1.55;
const HERO_VISIBLE = Math.round(SCREEN_H * 0.23);
const HERO_IMG_OFFSET = HERO_IMG_H * 0.14;

const POLICY_ROWS = [
  {
    icon: 'shield-checkmark-outline',
    title: 'Secure Employee Access',
    body: 'Your workplace. Your secure attendance.',
  },
  {
    icon: 'location-outline',
    title: null,
    body: 'Attendance login and logout are allowed only within your assigned office branch.',
  },
  {
    icon: 'home-outline',
    title: null,
    body: 'Work From Home access is available only with admin approval.',
  },
];

export default function LoginScreen() {
  const { login, biometricLogin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingHint, setLoadingHint] = useState('');
  const [bioLoading, setBioLoading] = useState(false);
  const [error, setError] = useState('');
  const [bioLabel, setBioLabel] = useState('Biometric');
  const [bioReady, setBioReady] = useState(false);
  const [bioSupported, setBioSupported] = useState(false);
  const [bioHint, setBioHint] = useState('');

  const refreshLoginPrefs = useCallback(async () => {
    const remembered = await isRememberDeviceEnabled();
    const savedEmail = await getRememberedEmail();
    if (savedEmail) {
      setEmail(savedEmail);
    }
    setRemember(remembered);
    setPrefsLoaded(true);

    const cap = await getBiometricCapability();
    setBioLabel(cap.label);
    setBioSupported(cap.supported);
    const enabled = await isBiometricUnlockEnabled();
    const session = await hasStoredSession();
    setBioReady(cap.supported && enabled && session);
    setBioHint(savedEmail || '');
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshLoginPrefs();
    }, [refreshLoginPrefs])
  );

  const goHome = useCallback((u) => {
    router.replace(u?.is_staff ? '/(app)/admin' : '/(app)');
  }, []);

  const handleLogin = async () => {
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    setLoadingHint('');
    try {
      const loginId = email.trim();
      let location = null;
      try {
        setLoadingHint('Tap Allow if your phone asks for location…');
        await ensureLocationPermission();
        setLoadingHint('Getting your location…');
        location = await getRequiredLocation(25000);
      } catch (locErr) {
        if (
          locErr.code === 'LOCATION_SERVICES_OFF' ||
          locErr.code === 'LOCATION_PERMISSION_DENIED'
        ) {
          throw locErr;
        }
        /* No GPS fix yet — login still tried (WFH employees). */
      }
      setLoadingHint('Signing in…');
      const u = await login(loginId, password, location);
      setPassword('');
      if (remember) {
        await setRememberDevice(loginId, true);
        await enableBiometricUnlock(loginId);
        const cap = await getBiometricCapability();
        setBioSupported(cap.supported);
        setBioReady(cap.supported && (await hasStoredSession()));
        setBioHint(loginId.toLowerCase());
      } else {
        await setRememberDevice('', false);
        await disableBiometricUnlock();
        setBioReady(false);
        setBioHint('');
      }
      goHome(u);
    } catch (e) {
      setError(e.message || 'Login failed');
    } finally {
      setLoading(false);
      setLoadingHint('');
    }
  };

  const handleBiometricLogin = async () => {
    setError('');
    setBioLoading(true);
    try {
      const u = await biometricLogin();
      goHome(u);
    } catch (e) {
      setError(e.message || 'Biometric login failed');
    } finally {
      setBioLoading(false);
    }
  };

  if (!prefsLoaded) {
    return (
      <SafeAreaView style={[styles.safe, styles.flex]}>
        <View style={[styles.flex, { justifyContent: 'center', alignItems: 'center' }]}>
          <ActivityIndicator color={RED} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.screen}>
          {/* ── Hero: building + logo (like reference mock) ── */}
          <View style={[styles.hero, { height: HERO_VISIBLE }]}>
            <Image
              source={HERO_BG}
              style={[
                styles.heroImage,
                { height: HERO_IMG_H, top: -HERO_IMG_OFFSET },
              ]}
              resizeMode="cover"
            />
            <LinearGradient
              colors={['rgba(135,190,235,0.15)', 'rgba(255,255,255,0.55)']}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.heroBrand} pointerEvents="none">
              <Text style={styles.heroCompany}>Learnmore Technologies</Text>
              <Text style={styles.tagline}>Innovate • Grow • Together</Text>
            </View>
            <View style={styles.heroWave} />
          </View>

          <View style={styles.policySection}>
            {POLICY_ROWS.map((row) => (
              <View key={row.body.slice(0, 24)} style={styles.policyRow}>
                <View style={styles.policyIconWrap}>
                  <Ionicons name={row.icon} size={18} color={RED} />
                </View>
                <View style={styles.policyTextWrap}>
                  {row.title ? (
                    <Text style={styles.policyTitle}>{row.title}</Text>
                  ) : null}
                  <Text
                    style={[styles.policyBody, row.title && styles.policyBodyTight]}
                    numberOfLines={row.title ? 1 : 2}
                  >
                    {row.body}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          <View style={styles.cardSection}>
            <View style={styles.redCurveLeft} />
            <View style={styles.redCurveRight} />
            <View style={styles.card}>
              <Text style={styles.welcomeTitle}>Welcome Back!</Text>
              <Text style={styles.subtitle}>Sign in to your account to continue</Text>

              {error ? <Text style={styles.error}>{error}</Text> : null}

              <View style={styles.inputContainer}>
                <Ionicons name="person-outline" size={22} color={RED} />
                <TextInput
                  style={styles.input}
                  placeholder="Employee ID or Email"
                  placeholderTextColor="#9CA3AF"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View style={styles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={22} color={RED} />
                <TextInput
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor="#9CA3AF"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                />
                <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={10}>
                  <Ionicons
                    name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                    size={22}
                    color="#6B7280"
                  />
                </Pressable>
              </View>

              <View style={styles.optionsRow}>
                <Pressable
                  style={styles.rememberRow}
                  onPress={() => {
                    const next = !remember;
                    setRemember(next);
                    if (!next) {
                      setBioReady(false);
                    }
                  }}
                >
                  <Ionicons name={remember ? 'checkbox' : 'square-outline'} size={22} color={RED} />
                  <Text style={styles.rememberText}>Remember Me</Text>
                </Pressable>
                <Link href="/(auth)/forgot-password" asChild>
                  <Pressable>
                    <Text style={styles.forgotText}>Forgot Password?</Text>
                  </Pressable>
                </Link>
              </View>

              <Pressable
                style={[styles.loginButton, loading && styles.loginButtonDisabled]}
                onPress={handleLogin}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Text style={styles.loginButtonText}>Login</Text>
                    <Ionicons name="arrow-forward" size={22} color="#fff" />
                  </>
                )}
              </Pressable>
              {loading && loadingHint ? (
                <Text style={styles.loadingHint}>{loadingHint}</Text>
              ) : null}

              <View style={styles.dividerContainer}>
                <View style={styles.divider} />
                <Text style={styles.orText}>or</Text>
                <View style={styles.divider} />
              </View>

              <Pressable
                style={[
                  styles.biometricButton,
                  (!bioSupported || bioLoading) && styles.loginButtonDisabled,
                ]}
                onPress={handleBiometricLogin}
                disabled={!bioSupported || bioLoading}
              >
                {bioLoading ? (
                  <ActivityIndicator color={RED} />
                ) : (
                  <>
                    <Ionicons name="finger-print-outline" size={26} color={RED} />
                    <Text style={styles.biometricText}>Login with {bioLabel}</Text>
                  </>
                )}
              </Pressable>
              <Text style={styles.biometricHelp} numberOfLines={2}>
                {bioReady
                  ? `Quick sign-in enabled${bioHint ? ` for ${bioHint}` : ''}. First time: password + Remember Me required.`
                  : `Sign in with password first (Remember Me on). ${bioLabel} must be set on this device.`}
              </Text>

              <Text style={styles.poweredText}>
                Powered by <Text style={styles.companyName}>Learnmore Technologies</Text>
              </Text>
            </View>
          </View>

          <View style={styles.footerBar}>
            <View style={styles.footer}>
              <View style={styles.footerItem}>
                <Ionicons name="people-outline" size={26} color="#fff" />
                <Text style={styles.footerText}>People{'\n'}First</Text>
              </View>
              <View style={styles.footerDivider} />
              <View style={styles.footerItem}>
                <Ionicons name="bulb-outline" size={26} color="#fff" />
                <Text style={styles.footerText}>Drive{'\n'}Innovation</Text>
              </View>
              <View style={styles.footerDivider} />
              <View style={styles.footerItem}>
                <Ionicons name="hand-right-outline" size={26} color="#fff" />
                <Text style={styles.footerText}>Build{'\n'}Together</Text>
              </View>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: RED },
  flex: { flex: 1 },
  screen: {
    flex: 1,
    backgroundColor: RED,
    overflow: 'hidden',
  },

  hero: {
    backgroundColor: '#8BB8E8',
    overflow: 'hidden',
  },
  heroImage: {
    position: 'absolute',
    left: 0,
    width: SCREEN_W,
  },
  heroBrand: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 28,
  },
  heroCompany: {
    fontSize: 24,
    fontWeight: '700',
    fontStyle: 'italic',
    color: RED,
    textAlign: 'center',
    textShadowColor: 'rgba(255,255,255,0.95)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  tagline: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    textAlign: 'center',
  },
  heroWave: {
    position: 'absolute',
    bottom: -1,
    left: -48,
    width: SCREEN_W + 96,
    height: 36,
    backgroundColor: RED,
    borderTopLeftRadius: 72,
    borderTopRightRadius: 72,
  },

  policySection: {
    backgroundColor: RED,
    paddingHorizontal: 14,
    paddingTop: 2,
    paddingBottom: 2,
    gap: 5,
  },
  policyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  policyIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FFF5F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  policyTextWrap: { flex: 1 },
  policyTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: NAVY,
    marginBottom: 1,
  },
  policyBody: {
    fontSize: 10,
    lineHeight: 14,
    color: '#4B5563',
    fontWeight: '600',
  },
  policyBodyTight: {
    fontWeight: '500',
    color: '#6B7280',
  },

  cardSection: {
    flex: 1,
    backgroundColor: RED,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 2,
    position: 'relative',
    justifyContent: 'flex-start',
  },
  redCurveLeft: {
    position: 'absolute',
    left: 0,
    top: 48,
    width: 22,
    height: 140,
    backgroundColor: RED_DARK,
    borderTopRightRadius: 36,
    borderBottomRightRadius: 36,
  },
  redCurveRight: {
    position: 'absolute',
    right: 0,
    top: 48,
    width: 22,
    height: 140,
    backgroundColor: RED_DARK,
    borderTopLeftRadius: 36,
    borderBottomLeftRadius: 36,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    marginHorizontal: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
    elevation: 12,
  },
  welcomeTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: NAVY,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    marginBottom: 10,
    textAlign: 'center',
  },
  error: {
    backgroundColor: '#FEE2E2',
    color: '#DC2626',
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
    textAlign: 'center',
    fontSize: 13,
  },
  loadingHint: {
    marginTop: 10,
    textAlign: 'center',
    fontSize: 13,
    color: '#6B7280',
  },
  inputContainer: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: '#fff',
    marginBottom: 8,
  },
  input: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: '#111827',
    paddingVertical: 0,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  rememberRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rememberText: { fontSize: 13, color: '#4B5563', fontWeight: '600' },
  forgotText: { fontSize: 13, color: RED, fontWeight: '700' },
  loginButton: {
    height: 50,
    backgroundColor: RED,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: RED,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  loginButtonDisabled: { opacity: 0.75 },
  loginButtonText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 10,
    gap: 12,
  },
  divider: { flex: 1, height: 1, backgroundColor: '#E5E7EB' },
  orText: { color: '#9CA3AF', fontSize: 13, fontWeight: '600' },
  biometricButton: {
    height: 46,
    borderRadius: 28,
    backgroundColor: '#FFF0F0',
    borderWidth: 1,
    borderColor: '#F5D0D0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  biometricText: { color: RED, fontSize: 15, fontWeight: '700' },
  biometricHelp: {
    marginTop: 6,
    fontSize: 10,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 14,
    paddingHorizontal: 4,
  },
  poweredText: {
    textAlign: 'center',
    marginTop: 8,
    fontSize: 11,
    color: '#6B7280',
  },
  companyName: { color: RED, fontWeight: '800' },

  footerBar: {
    backgroundColor: RED,
    paddingTop: 8,
    paddingBottom: 4,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 8,
  },
  footerItem: { flex: 1, alignItems: 'center', gap: 6 },
  footerText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 14,
  },
  footerDivider: {
    width: 1,
    height: 38,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
});