import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';

import { DayItems } from '@/components/DayItems';
import { n0 } from '@/lib/format';
import { INTENSITIES, workoutLabel } from '@/data/workouts';
import { describeEntry } from '@/services/insights';
import { foodName } from '@/services/portions';
import { cardNotes, needsLook } from '@/services/review';
import { km, paceOf } from '@/services/workouts';
import { Button, Chip, Tag } from '@/ui/components';
import { Glyph } from '@/ui/icons';
import { C, F, RADIUS, typo } from '@/ui/theme';

import type { ConfirmMessage, FollowUpMessage, Message, ToolStep } from './store';

export function UserBubble({ text }: { text: string }) {
  return (
    <View style={[styles.bubble, styles.user]}>
      <Text style={[styles.text, { color: C.white }]}>{text}</Text>
    </View>
  );
}

/** The assistant's bubble; `wide` takes 85% of the width for cards and choices. */
export function BotBubble({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <View style={[styles.bubble, styles.bot, wide && styles.wide]}>{children}</View>;
}

function BotText({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.text, style]}>{children}</Text>;
}

export function TypingBubble() {
  return (
    <View style={[styles.bubble, styles.bot]} accessible accessibilityLabel="Writing a reply" accessibilityLiveRegion="polite">
      <Text style={[styles.text, { color: C.mute }]}>…</Text>
    </View>
  );
}

function ConfirmBubble({ message, onAdd, onFix }: { message: ConfirmMessage; onAdd: () => void; onFix: () => void }) {
  const { meal, state } = message;
  const items = meal?.items ?? [];
  const w = message.workout;
  const pace = w ? paceOf(w) : null;
  const rows: { label: string; value: string; check?: boolean }[] = [
    ...(w && w.minutes
      ? [
          { label: workoutLabel(w.type), value: `${w.minutes} min` },
          ...(w.distanceKm ? [{ label: 'Distance', value: km(w.distanceKm) }] : []),
          ...(pace ? [{ label: 'Pace', value: pace }] : []),
          { label: 'Effort', value: INTENSITIES.find((i) => i.id === w.intensity)?.label ?? 'Moderate' },
        ]
      : []),
    ...describeEntry(message.entry),
    ...items.map((i) => ({ label: foodName(i), value: `${n0(i.kcal)} kcal`, check: needsLook(i) })),
    ...(meal && items.length > 0 ? [{ label: 'Total', value: `${n0(meal.totalKcal)} kcal` }] : []),
  ];
  // What the server's checks want looked at before Add: a question, or why a line is marked.
  const notes = state === 'open' || state === 'adding' ? cardNotes(items, message.checks) : [];
  // After a partial save (the log added, the meal not) only Add is offered again.
  const started = Boolean(message.total || message.mealSaved || message.workoutSaved);
  return (
    <BotBubble wide>
      <BotText>Add these to today?</BotText>
      <View style={styles.card}>
        {rows.map((r, i) => (
          <View key={`${i}-${r.label}`} style={[styles.cardRow, i < rows.length - 1 && styles.cardLine]}>
            <View style={styles.cardLabel}>
              <Text style={[typo.body, { flexShrink: 1 }]} numberOfLines={1}>
                {r.label}
              </Text>
              {r.check ? <Tag label="Check" tone="pale" /> : null}
            </View>
            <Text style={[typo.bodySemibold, styles.num]}>{r.value}</Text>
          </View>
        ))}
      </View>
      {notes.length > 0 ? (
        <View style={{ gap: 4 }} accessibilityLabel="To check before adding">
          {notes.map((note, i) => (
            <Text key={`${i}-${note}`} style={typo.smallMedium}>
              {note}
            </Text>
          ))}
        </View>
      ) : null}
      {meal?.note ? <Text style={typo.small}>{meal.note}</Text> : null}
      {state === 'added' || state === 'dismissed' ? (
        <Text style={typo.smallMedium}>{message.outcome}</Text>
      ) : (
        <View style={styles.actions}>
          <Button label="Add" size="md" onPress={onAdd} loading={state === 'adding'} style={{ flex: 1 }} accessibilityLabel="Add these to today" />
          <Button
            label="Edit"
            size="md"
            variant="outline"
            onPress={onFix}
            disabled={state === 'adding' || started}
            style={{ flex: 1 }}
            accessibilityLabel="Edit the note"
          />
        </View>
      )}
    </BotBubble>
  );
}

/** A survey question in the style of the evening notifications: the question in bold, then the options. */
function FollowUpBubble({ message, onChoose }: { message: FollowUpMessage; onChoose: (option: number) => void }) {
  return (
    <BotBubble wide>
      <View style={{ gap: 2 }}>
        <BotText style={{ fontFamily: F.bold }}>{message.question}</BotText>
        <BotText>One question to make your score more accurate.</BotText>
      </View>
      {message.state === 'answered' ? null : (
        <View style={styles.chips}>
          {message.options.map((option, i) => (
            <Chip key={option} label={option} onPress={() => onChoose(i)} active={message.chosen === i} disabled={message.state === 'busy'} />
          ))}
        </View>
      )}
    </BotBubble>
  );
}

/**
 * The tools behind a reply, above it: "Used 3 tools" folded, each tool and what it found when opened.
 */
export function ToolSteps({ steps }: { steps: ToolStep[] }) {
  const [open, setOpen] = useState(false);
  const summary = steps.length === 1 ? `Used ${steps[0].name}` : `Used ${steps.length} tools`;
  return (
    <View style={styles.tools}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${summary}. ${open ? 'Hide' : 'Show'} the steps`}
        hitSlop={6}
        style={({ pressed }) => [styles.toolsHead, pressed && { opacity: 0.6 }]}>
        <Glyph name="sparkle" size={14} color={C.mute} />
        <Text style={[typo.small, { color: C.mute }]}>{summary}</Text>
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Glyph name="chevronRight" size={14} color={C.mute} />
        </View>
      </Pressable>
      {open ? (
        <View style={styles.toolList}>
          {steps.map((step, i) => (
            <View key={`${i}-${step.name}`} style={styles.toolRow}>
              <View style={styles.toolDot}>
                <Glyph name="check" size={10} strokeWidth={3} color={C.mute} />
              </View>
              <Text style={[typo.small, { flex: 1 }]}>
                <Text style={styles.toolName}>{step.name}</Text>
                {step.detail ? <Text style={{ color: C.mute }}>{`  ${step.detail}`}</Text> : null}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** One message of the conversation, with the tools behind it when it is a reply. */
export function MessageBubble(props: Parameters<typeof Bubble>[0]) {
  const tools = props.message.kind === 'user' ? undefined : props.message.tools;
  if (!tools?.length) return <Bubble {...props} />;
  return (
    <View style={{ gap: 6 }}>
      <ToolSteps steps={tools} />
      <Bubble {...props} />
    </View>
  );
}

function Bubble({
  message,
  onAdd,
  onFix,
  onChoose,
  onStart,
  onOpen,
}: {
  message: Message;
  onAdd: (id: string) => void;
  onFix: (id: string) => void;
  onChoose: (id: string, option: number) => void;
  onStart: () => void;
  /** Opens the daily log or the workout form. */
  onOpen: (target: 'log' | 'workout') => void;
}) {
  switch (message.kind) {
    case 'user':
      return <UserBubble text={message.text} />;
    case 'text':
      return (
        <BotBubble>
          <BotText>{message.text}</BotText>
        </BotBubble>
      );
    case 'setup':
      return (
        <BotBubble>
          <BotText>{message.text}</BotText>
          <Button label="Go to the starting questions" size="md" onPress={onStart} />
        </BotBubble>
      );
    case 'manual':
      return (
        <BotBubble>
          <BotText>{message.text}</BotText>
          <Button
            label={message.target === 'log' ? 'Open daily log' : 'Add workout'}
            size="md"
            variant="outline"
            onPress={() => onOpen(message.target)}
          />
        </BotBubble>
      );
    case 'closed':
      return (
        <BotBubble wide>
          <BotText>{message.text}</BotText>
          <View style={[styles.card, styles.cardPad]}>
            <DayItems items={message.items} />
          </View>
        </BotBubble>
      );
    case 'confirm':
      return <ConfirmBubble message={message} onAdd={() => onAdd(message.id)} onFix={() => onFix(message.id)} />;
    case 'followup':
      return <FollowUpBubble message={message} onChoose={(option) => onChoose(message.id, option)} />;
  }
}

const styles = StyleSheet.create({
  tools: { alignSelf: 'flex-start', maxWidth: '85%', gap: 6 },
  toolsHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2 },
  toolList: { gap: 6, paddingLeft: 7, marginLeft: 6, borderLeftWidth: 1, borderLeftColor: C.line },
  toolRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  toolDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', marginTop: 1, backgroundColor: C.card },
  toolName: { fontFamily: F.semibold, color: C.ink },
  bubble: { maxWidth: '85%', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, gap: 12 },
  user: { alignSelf: 'flex-end', backgroundColor: C.ink, borderBottomRightRadius: 4 },
  bot: { alignSelf: 'flex-start', backgroundColor: C.track, borderBottomLeftRadius: 4 },
  wide: { width: '85%' },
  text: { ...typo.body, fontSize: 16, lineHeight: 24 },
  card: { paddingHorizontal: 12, borderWidth: 1, borderColor: C.line, borderRadius: RADIUS.card, backgroundColor: C.card },
  cardPad: { paddingVertical: 12 },
  cardRow: { height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cardLine: { borderBottomWidth: 1, borderBottomColor: C.line },
  cardLabel: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  num: { fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
