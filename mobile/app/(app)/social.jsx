import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LEARNMORE_SOCIAL_LINKS } from '../../constants/socialLinks';
import { colors } from '../../constants/theme';
import { getApiErrorMessage } from '../../services/api';
import { getSocialTodayStatus, markSocialLiked } from '../../services/social';

async function openLink(url) {
  try {
    const supported = await Linking.canOpenURL(url);
    if (supported) await Linking.openURL(url);
  } catch {
    /* ignore */
  }
}

export default function SocialScreen() {
  const insets = useSafeAreaInsets();
  const [likedSet, setLikedSet] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingId, setMarkingId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await getSocialTodayStatus();
      setLikedSet(new Set(data?.liked_platform_ids ?? []));
    } catch (e) {
      setError(getApiErrorMessage(e));
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const progress = useMemo(() => {
    const total = LEARNMORE_SOCIAL_LINKS.length;
    const done = LEARNMORE_SOCIAL_LINKS.filter((l) => likedSet.has(l.id)).length;
    const ratio = total ? done / total : 0;
    return { done, total, ratio };
  }, [likedSet]);

  const onMarkDone = async (platformId) => {
    if (likedSet.has(platformId) || markingId) return;
    setMarkingId(platformId);
    setError('');
    try {
      await markSocialLiked(platformId);
      setLikedSet((prev) => new Set(prev).add(platformId));
    } catch (e) {
      setError(getApiErrorMessage(e));
    } finally {
      setMarkingId('');
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <View style={styles.topRow}>
        <Text style={styles.screenTitle}>Social</Text>
        <Text style={styles.todayBadge}>
          Today {progress.done}/{progress.total}
        </Text>
      </View>

      <Text style={styles.hint}>Open the link, like or follow, then tap Mark done.</Text>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.round(progress.ratio * 100)}%` }]} />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.listCard}>
        {LEARNMORE_SOCIAL_LINKS.map((item, index) => {
          const done = likedSet.has(item.id);
          const busy = markingId === item.id;
          const isLast = index === LEARNMORE_SOCIAL_LINKS.length - 1;
          return (
            <View key={item.id} style={[styles.row, !isLast && styles.rowBorder]}>
              <Pressable style={styles.rowMain} onPress={() => openLink(item.url)}>
                <View style={[styles.iconWrap, { backgroundColor: `${item.color}18` }]}>
                  {item.initials ? (
                    <Text style={[styles.initials, { color: item.color }]}>{item.initials}</Text>
                  ) : (
                    <Ionicons name={item.icon} size={22} color={item.color} />
                  )}
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.rowTitle}>{item.title}</Text>
                  <Text style={styles.rowSub}>{item.subtitle}</Text>
                </View>
              </Pressable>
              <Pressable
                style={[styles.statusBtn, done ? styles.statusDone : styles.statusPending, busy && styles.statusBusy]}
                disabled={done || busy}
                onPress={() => onMarkDone(item.id)}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={done ? colors.present : colors.primary} />
                ) : (
                  <Text style={[styles.statusText, done ? styles.statusTextDone : styles.statusTextPending]}>
                    {done ? 'Done' : 'Mark done'}
                  </Text>
                )}
              </Pressable>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 18, paddingBottom: 32 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  screenTitle: { fontSize: 26, fontWeight: '800', color: colors.text },
  todayBadge: { fontSize: 14, fontWeight: '700', color: colors.primary },
  hint: { fontSize: 14, color: colors.textMuted, lineHeight: 20, marginBottom: 12 },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
    marginBottom: 18,
  },
  progressFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 3 },
  error: {
    backgroundColor: '#FEE2E2',
    color: colors.danger,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
    fontSize: 13,
  },
  listCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontSize: 13, fontWeight: '800' },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  statusBtn: {
    minWidth: 92,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusDone: { backgroundColor: '#DCFCE7' },
  statusPending: {
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  statusBusy: { opacity: 0.7 },
  statusText: { fontSize: 13, fontWeight: '800' },
  statusTextDone: { color: '#15803D' },
  statusTextPending: { color: colors.primary },
});