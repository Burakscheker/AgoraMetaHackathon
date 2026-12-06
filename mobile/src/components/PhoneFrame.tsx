import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaFrameContext, SafeAreaInsetsContext } from 'react-native-safe-area-context';

/** iPhone 15 / 16 screen in points, and the safe-area insets iOS reports for it in portrait. */
const SCREEN = { width: 393, height: 852 };
const INSETS = { top: 59, bottom: 34, left: 0, right: 0 };
const BEZEL = 12;
const MARGIN = 24;

/** Below this window width the page is already on a phone: render the app full-screen. */
const DESKTOP_MIN_WIDTH = 600;

/**
 * On a desktop browser, shows the web build inside an iPhone-sized frame with a status bar,
 * Dynamic Island and home indicator, so the layout matches the phone. Native builds and
 * narrow browser windows get the app unchanged.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const window = useWindowDimensions();
  if (Platform.OS !== 'web' || window.width < DESKTOP_MIN_WIDTH) return <>{children}</>;

  const outerW = SCREEN.width + BEZEL * 2;
  const outerH = SCREEN.height + BEZEL * 2;
  const scale = Math.min(1, (window.height - MARGIN * 2) / outerH, (window.width - MARGIN * 2) / outerW);

  return (
    <View style={styles.desk}>
      <View style={[styles.device, { width: outerW, height: outerH, transform: [{ scale }] }]}>
        {/* translateZ makes this the containing block for position: fixed, so web modals stay inside the screen. */}
        <View style={[styles.screen, { transform: 'translateZ(0)' }]}>
          <SafeAreaFrameContext.Provider value={{ x: 0, y: 0, ...SCREEN }}>
            <SafeAreaInsetsContext.Provider value={INSETS}>{children}</SafeAreaInsetsContext.Provider>
          </SafeAreaFrameContext.Provider>
          <StatusBarMock />
          <View pointerEvents="none" style={styles.homeIndicator} />
        </View>
      </View>
    </View>
  );
}

function StatusBarMock() {
  return (
    <View pointerEvents="none" style={styles.statusBar}>
      <Text style={styles.time}>9:41</Text>
      <View style={styles.island} />
      <View style={styles.right}>
        <View style={styles.signal}>
          {[4, 6, 8, 10].map((h) => (
            <View key={h} style={[styles.bar, { height: h }]} />
          ))}
        </View>
        <View style={styles.battery}>
          <View style={styles.batteryLevel} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  desk: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E4E4E0', overflow: 'hidden' },
  device: {
    padding: BEZEL,
    borderRadius: 66,
    backgroundColor: '#111',
    boxShadow: '0 30px 80px rgba(0,0,0,0.25)',
  },
  screen: { flex: 1, borderRadius: 54, overflow: 'hidden', backgroundColor: '#fff' },
  statusBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 54,
    paddingHorizontal: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  time: { width: 54, fontSize: 17, fontWeight: '600', color: '#000', textAlign: 'center' },
  island: { position: 'absolute', top: 11, left: '50%', marginLeft: -62, width: 124, height: 36, borderRadius: 18, backgroundColor: '#000' },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  signal: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  bar: { width: 3, borderRadius: 1, backgroundColor: '#000' },
  battery: { width: 25, height: 12, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(0,0,0,0.4)', padding: 1.5 },
  batteryLevel: { flex: 1, borderRadius: 2, backgroundColor: '#000' },
  homeIndicator: { position: 'absolute', bottom: 8, left: '50%', marginLeft: -67, width: 134, height: 5, borderRadius: 3, backgroundColor: '#000' },
});
