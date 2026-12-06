import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';

import { C } from '@/ui/theme';

import { CARD_THEMES, MetalCard } from './MetalCard';

/** Room under the cards for their drop shadow, which the scroll view would otherwise cut off. */
const SHADOW_ROOM = 28;

/**
 * The health score card in four colours, swiped sideways one at a time: purple, blue, yellow,
 * green. The dots below show which one is in front and jump to a colour when tapped.
 */
export function MetalCardCarousel(props: { score: number | null; delta: number | null; name: string; onPress: () => void }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width === 0) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index && i >= 0 && i < CARD_THEMES.length) setIndex(i);
  };
  const goTo = (i: number) => {
    setIndex(i);
    scroll.current?.scrollTo({ x: i * width, animated: true });
  };

  return (
    <View style={styles.wrap}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ marginBottom: -SHADOW_ROOM }}>
        {width > 0 ? (
          <ScrollView
            ref={scroll}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
            accessibilityLabel={`Health score card, ${CARD_THEMES[index].label.toLowerCase()}. Swipe for other colours.`}
            contentContainerStyle={{ paddingBottom: SHADOW_ROOM }}>
            {CARD_THEMES.map((t) => (
              <View key={t.id} style={{ width }}>
                <MetalCard {...props} surface={t.surface} />
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={{ paddingBottom: SHADOW_ROOM }}>
            <MetalCard {...props} surface={CARD_THEMES[0].surface} />
          </View>
        )}
      </View>
      <View style={styles.dots}>
        {CARD_THEMES.map((t, i) => (
          <Pressable
            key={t.id}
            onPress={() => goTo(i)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${t.label} card`}
            accessibilityState={{ selected: i === index }}
            style={[styles.dot, { backgroundColor: i === index ? t.surface[4][0] : C.line }, i === index && styles.dotOn]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { width: 18 },
});
