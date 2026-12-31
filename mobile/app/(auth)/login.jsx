import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../store/AuthContext';
import { hasStoredSession } from '../../services/storage';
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
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

const heroAsset = Image.resolveAssetSource(HERO_BG);
const HERO_IMG_H = heroAsset?.width ? (SCREEN_W * heroAsset.height) / heroAsset.width : SCREEN_W * 1.6;
/** Crop top of reference — building + sky (shift image up, no logo image) */
const HERO_VISIBLE = Math.min(SCREEN_H * 0.38, 300);
const HERO_IMG_OFFSET = HERO_IMG_H * 0.2;

export default function LoginScreen() {
  const { login, biometricLogin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [error, setError] = useState('');
  const [bioLabel, setBioLabel] = useState('Biometric');
  const [bioReady, setBioReady] = useState(false);
  const [bioHint, setBioHint] = useState('');

  useEffect(() => {
    (async () => {
      const remembered = await isRememberDeviceEnabled();
      const savedEmail = await getRememberedEmail();
      if (savedEmail) {
        setEmail(savedEmail);
      }
      setRemember(remembered);
      setPrefsLoaded(true);

      const cap = await getBiometricCapability();
      setBioLabel(cap.label);
      const enabled = await isBiometricUnlockEnabled();
      const session = await hasStoredSession();
      setBioReady(cap.supported && enabled && session);
      if (savedEmail) setBioHint(savedEmail);
    })();
  }, []);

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
    try {
      const loginId = email.trim();
      const u = await login(loginId, password);
      setPassword('');
      if (remember) {
        await setRememberDevice(loginId, true);
        await enableBiometricUnlock(loginId);
        const cap = await getBiometricCapability();
        setBioReady(cap.supported);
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
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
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
              <Link href="/(auth)/reset-password" asChild>
                <Pressable style={styles.resetCodeRow}>
                  <Text style={styles.resetCodeText}>Set password from email</Text>
                </Pressable>
              </Link>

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

              <View style={styles.dividerContainer}>
                <View style={styles.divider} />
                <Text style={styles.orText}>or</Text>
                <View style={styles.divider} />
              </View>

              <Pressable
                style={[styles.biometricButton, (!bioReady || bioLoading) && styles.loginButtonDisabled]}
                onPress={handleBiometricLogin}
                disabled={!bioReady || bioLoading}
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
              <Text style={styles.biometricHelp}>
                {bioReady
                  ? `Quick sign-in enabled${bioHint ? ` for ${bioHint}` : ''}. First time: password + Remember Me required.`
                  : `Sign in with password first (Remember Me on). ${bioLabel} must be set on this device.`}
              </Text>

              <Text style={styles.poweredText}>
                Powered by <Text style={styles.companyName}>Learnmore Technologies</Text>
              </Text>
            </View>
          </View>

          {/* ── Footer pillars ── */}
          <LinearGradient colors={[RED, '#E31818', '#F4F6FA']} style={styles.footerGrad}>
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
          </LinearGradient>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: RED },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, backgroundColor: RED },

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
    justifyContent: 'flex-end',
    paddingBottom: 52,
    paddingHorizontal: 16,
  },
  heroCompany: {
    fontSize: 26,
    fontWeight: '700',
    fontStyle: 'italic',
    color: RED,
    textAlign: 'center',
    textShadowColor: 'rgba(255,255,255,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  tagline: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2937',
    textAlign: 'center',
  },
  heroWave: {
    position: 'absolute',
    bottom: -2,
    left: -40,
    width: SCREEN_W + 80,
    height: 42,
    backgroundColor: RED,
    borderTopLeftRadius: 80,
    borderTopRightRadius: 80,
  },

  cardSection: {
    backgroundColor: RED,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 8,
    position: 'relative',
  },
  redCurveLeft: {
    position: 'absolute',
    left: 0,
    top: 40,
    width: 28,
    height: 120,
    backgroundColor: RED,
    borderTopRightRadius: 40,
    borderBottomRightRadius: 40,
  },
  redCurveRight: {
    position: 'absolute',
    right: 0,
    top: 40,
    width: 28,
    height: 120,
    backgroundColor: RED,
    borderTopLeftRadius: 40,
    borderBottomLeftRadius: 40,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
    marginHorizontal: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
    elevation: 12,
  },
  welcomeTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#1E3A5F',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 6,
    marginBottom: 18,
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
  inputContainer: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: '#FAFBFC',
    marginBottom: 12,
  },
  input: {
    flex: 1,
    marginLeft: 10,
    fontSize: 15,
    color: '#111827',
    paddingVertical: 0,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 18,
  },
  rememberRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rememberText: { fontSize: 13, color: '#4B5563', fontWeight: '600' },
  forgotText: { fontSize: 13, color: RED, fontWeight: '700' },
  resetCodeRow: { alignItems: 'center', marginTop: 10, marginBottom: 4 },
  resetCodeText: { fontSize: 13, color: '#555', fontWeight: '600', textDecorationLine: 'underline' },
  loginButton: {
    height: 56,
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
  loginButtonText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
    gap: 12,
  },
  divider: { flex: 1, height: 1, backgroundColor: '#E5E7EB' },
  orText: { color: '#9CA3AF', fontSize: 13, fontWeight: '600' },
  biometricButton: {
    height: 54,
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
    marginTop: 10,
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 8,
  },
  poweredText: {
    textAlign: 'center',
    marginTop: 18,
    fontSize: 13,
    color: '#6B7280',
  },
  companyName: { color: RED, fontWeight: '800' },

  footerGrad: {
    paddingTop: 20,
    paddingBottom: 28,
    minHeight: 118,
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
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 16,
  },
  footerDivider: {
    width: 1,
    height: 44,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
});