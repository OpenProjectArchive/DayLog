import { useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { motion, useTheme, withAlpha } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const LENGTH = 20;

/**
 * The box fills from its centre, the tick draws itself, and a thin ring leaves outward. Only a
 * change made while visible animates, so lists never flash when they load.
 *
 * `quiet` lets the box cool down to a pale tint once the moment has passed, so a list of finished
 * work recedes and what is left stands out.
 */
export function Check({ done, color, size = 22, quiet }: { done: boolean; color: string; size?: number; quiet?: boolean }) {
  const { c, scheme } = useTheme();
  const still = useReducedMotion();
  const fill = useSharedValue(done ? 1 : 0);
  const tick = useSharedValue(done ? 1 : 0);
  const ring = useSharedValue(1);
  const rest = useSharedValue(done && quiet ? 1 : 0);
  const press = useSharedValue(1);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (still) {
      fill.set(done ? 1 : 0);
      tick.set(done ? 1 : 0);
      rest.set(done && quiet ? 1 : 0);
      return;
    }
    if (done) {
      if (quiet) rest.set(withDelay(620, withTiming(1, { duration: 420 })));
      fill.set(withSpring(1, motion.snappy));
      tick.set(withDelay(70, withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) })));
      ring.set(0);
      ring.set(withTiming(1, { duration: 460, easing: Easing.out(Easing.quad) }));
      press.set(withSequence(withTiming(0.86, { duration: 70 }), withSpring(1, motion.snappy)));
    } else {
      rest.set(0);
      tick.set(withTiming(0, { duration: 100 }));
      fill.set(withTiming(0, { duration: motion.fast }));
    }
  }, [done, quiet, still, fill, tick, ring, rest, press]);

  const boxStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.get() }] }));
  const fillStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, fill.get() * 2) * (1 - rest.get()),
    transform: [{ scale: 0.4 + fill.get() * 0.6 }],
  }));
  const tintStyle = useAnimatedStyle(() => ({ opacity: rest.get() }));
  const borderStyle = useAnimatedStyle(() => ({ opacity: 1 - rest.get() }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: (1 - ring.get()) * 0.55,
    transform: [{ scale: 1 + ring.get() * 0.75 }],
  }));
  const tickProps = useAnimatedProps(() => ({
    strokeDashoffset: LENGTH * (1 - tick.get()),
    strokeOpacity: 1 - rest.get(),
  }));
  const restTickProps = useAnimatedProps(() => ({ strokeOpacity: rest.get() }));

  const corner = size * 0.32;
  return (
    <Animated.View style={[{ width: size, height: size }, boxStyle]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: corner, borderWidth: 1.6, borderColor: done ? color : c.lineStrong },
          borderStyle,
        ]}
      />
      {quiet && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: corner, backgroundColor: withAlpha(color, scheme === 'dark' ? 0.22 : 0.14) },
            tintStyle,
          ]}
        />
      )}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { pointerEvents: 'none', borderRadius: corner, borderWidth: 1.5, borderColor: color },
          ringStyle,
        ]}
      />
      <Animated.View
        style={[StyleSheet.absoluteFill, { borderRadius: corner, backgroundColor: color }, fillStyle]}
      />
      <Svg width={size} height={size} viewBox="0 0 24 24" style={StyleSheet.absoluteFill}>
        <AnimatedPath
          animatedProps={tickProps}
          d="M6.5 12.6l3.8 3.8 7.3-8.2"
          stroke={scheme === 'dark' ? '#11131B' : '#FFFFFF'}
          strokeWidth={2.3}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={LENGTH}
          fill="none"
        />
        {quiet && (
          <AnimatedPath
            animatedProps={restTickProps}
            d="M6.5 12.6l3.8 3.8 7.3-8.2"
            stroke={color}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}
      </Svg>
    </Animated.View>
  );
}
