// "Your words": every word that has had its lesson, searchable, with its full card on tap.
import React, { useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, ViewStyle } from 'react-native';
import { facetsFor, cardId } from '../engine/cards';
import { displayForms, foldGerman } from '../engine/answer';
import { isGraduated } from '../engine/fsrs';
import { sortWords } from '../engine/progress';
import { Progress, Word, headword, wordKey } from '../engine/types';
import { T } from '../ui/kit';
import { WordBody, WordCard } from '../ui/WordDetails';
import { color, font, size, wordColor } from '../ui/theme';

type Props = { words: Map<string, Word>; progress: Progress; now: number; onBack: () => void };
type Kind = 'all' | 'noun' | 'verb';
type Order = 'recent' | 'az';
type Status = 'due' | 'learning' | 'known';

type Row = { word: Word; key: string; status: Status; nextDue: number | null; learnedAt: number };

function whenText(ts: number | null, now: number): string {
  if (ts === null) return '';
  if (ts <= now) return 'Review due now';
  const h = (ts - now) / 3_600_000;
  if (h < 1) return 'Next review in under an hour';
  if (h < 36) return `Next review in ${Math.round(h)} hour${Math.round(h) === 1 ? '' : 's'}`;
  const d = Math.round(h / 24);
  if (d < 60) return `Next review in ${d} days`;
  return `Next review in ${Math.round(d / 30)} months`;
}

const STATUS: Record<Status, { label: string; tint: string; wash: string }> = {
  due: { label: 'Due', tint: color.verb, wash: color.verbWash },
  learning: { label: 'Learning', tint: '#9A6700', wash: '#FFF4D6' },
  known: { label: 'Known', tint: color.right, wash: color.rightWash },
};

function Seg<V extends string>({ value, options, onChange, label }: {
  value: V; options: { v: V; t: string }[]; onChange: (v: V) => void; label: string;
}) {
  return (
    <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.v === value;
        return (
          <Pressable key={o.v} accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on }}
            onPress={() => onChange(o.v)}
            style={(s) => [styles.segItem, on && styles.segOn, !on && (s as { hovered?: boolean }).hovered && { backgroundColor: color.line }]}>
            <T style={[styles.segText, on && { color: '#fff' }]}>{o.t}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Words({ words, progress, now, onBack }: Props) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [order, setOrder] = useState<Order>('recent');
  const [open, setOpen] = useState<Word | null>(null);

  const all: Row[] = useMemo(() => {
    const learned = sortWords(progress.learned.map((k) => words.get(k)).filter((w): w is Word => !!w));
    return learned.map((w, i) => {
      const cards = facetsFor(w).map((f) => progress.cards[cardId(w, f)]).filter(Boolean);
      const nextDue = cards.length ? Math.min(...cards.map((c) => c.due)) : null;
      const status: Status = nextDue !== null && nextDue <= now ? 'due'
        : cards.length && cards.every((c) => isGraduated(c)) ? 'known' : 'learning';
      // Words learned before dates were kept: order them by teaching order, before everything dated.
      return { word: w, key: wordKey(w), status, nextDue, learnedAt: progress.learnedAt?.[wordKey(w)] ?? i };
    });
  }, [words, progress, now]);

  const rows = useMemo(() => {
    const q = foldGerman(query.trim());
    const out = all.filter((r) => (kind === 'all' || r.word.type === kind) && (!q
      || foldGerman(headword(r.word)).includes(q)
      || r.word.english.some((e) => foldGerman(e).includes(q))));
    return order === 'az'
      ? [...out].sort((a, b) => headword(a.word).localeCompare(headword(b.word), 'de'))
      : [...out].sort((a, b) => b.learnedAt - a.learnedAt);
  }, [all, query, kind, order]);

  const counts = useMemo(() => ({
    known: all.filter((r) => r.status === 'known').length,
    due: all.filter((r) => r.status === 'due').length,
  }), [all]);

  if (open) {
    const row = all.find((r) => r.key === wordKey(open));
    return (
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={styles.wrap}>
          <Pressable accessibilityRole="button" onPress={() => setOpen(null)} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
            <T style={styles.back}>← All words</T>
          </Pressable>
          <WordCard word={open} showMeaning />
          {row ? (
            <View style={styles.statusLine}>
              <View style={[styles.pill, { backgroundColor: STATUS[row.status].wash }]}>
                <T style={[styles.pillText, { color: STATUS[row.status].tint }]}>{STATUS[row.status].label}</T>
              </View>
              <T style={styles.sub}>{whenText(row.nextDue, now)}</T>
            </View>
          ) : null}
          <WordBody word={open} />
        </View>
      </ScrollView>
    );
  }

  const header = (
    <View style={{ gap: 14, paddingBottom: 8 }}>
      <Pressable accessibilityRole="button" onPress={onBack} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
        <T style={styles.back}>← Back</T>
      </Pressable>
      <View>
        <T style={styles.title}>Your words</T>
        <T style={styles.sub}>
          {all.length} learned · {counts.known} known well{counts.due ? ` · ${counts.due} due for review` : ''}
        </T>
      </View>
      {all.length ? (
        <>
          <TextInput value={query} onChangeText={setQuery} placeholder="Search in German or English"
            placeholderTextColor={color.muted} accessibilityLabel="Search your words"
            autoCapitalize="none" autoCorrect={false} spellCheck={false}
            style={[styles.search, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
          <View style={styles.filters}>
            <Seg label="Word type" value={kind} onChange={setKind}
              options={[{ v: 'all', t: 'All' }, { v: 'noun', t: 'Nouns' }, { v: 'verb', t: 'Verbs' }]} />
            <Seg label="Order" value={order} onChange={setOrder}
              options={[{ v: 'recent', t: 'Newest' }, { v: 'az', t: 'A–Z' }]} />
          </View>
        </>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => r.key}
      contentContainerStyle={styles.listWrap}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={30}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <T style={[styles.sub, { textAlign: 'center', marginTop: 24 }]}>
          {all.length ? 'No word matches that.' : 'No words yet. Words show up here after their first lesson.'}
        </T>
      }
      renderItem={({ item: r }) => {
        const w = r.word;
        const tint = wordColor(w);
        const text = w.type === 'verb' && w.separable_prefix
          ? `${w.separable_prefix}|${w.infinitive.slice(w.separable_prefix.length)}` : headword(w);
        return (
          <Pressable accessibilityRole="button" accessibilityLabel={`${w.type === 'noun' && w.article ? `${w.article} ` : ''}${headword(w)}`}
            onPress={() => setOpen(w)}
            style={(s) => {
              const st = s as { hovered?: boolean; pressed?: boolean; focused?: boolean };
              return [styles.row, w.type === 'verb' && { backgroundColor: color.verbWash },
                (st.hovered || st.pressed) && { borderColor: color.muted },
                st.focused && ({ outlineColor: color.ink, outlineWidth: 2, outlineStyle: 'solid' } as ViewStyle)];
            }}>
            <View style={[styles.band, { backgroundColor: tint }]} />
            <View style={{ flex: 1, gap: 2 }}>
              <T style={styles.word} numberOfLines={1}>
                {w.type === 'noun' && w.article ? <T style={[styles.article, { color: tint }]}>{w.article} </T> : null}
                <T style={[styles.word, { color: tint }]}>{text}</T>
                {w.type === 'noun' && w.plural && !w.singular_only ? <T style={styles.plural}>  · die {displayForms(w.plural)}</T> : null}
              </T>
              <T style={styles.meaning} numberOfLines={1}>{w.english.slice(0, 3).join(', ')}</T>
            </View>
            <View style={[styles.pill, { backgroundColor: STATUS[r.status].wash }]}>
              <T style={[styles.pillText, { color: STATUS[r.status].tint }]}>{STATUS[r.status].label}</T>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 20, gap: 14 },
  listWrap: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 20, gap: 8 },
  back: { fontSize: size.sm, color: color.muted, fontWeight: '600' },
  title: { fontSize: size.xl, fontWeight: '800', letterSpacing: -0.5 },
  sub: { fontSize: size.sm, color: color.muted, lineHeight: 21 },
  search: {
    fontFamily: font, fontSize: size.md, color: color.ink, backgroundColor: color.surface,
    borderWidth: 1, borderColor: color.line, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 14,
  },
  filters: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  seg: { flexDirection: 'row', borderWidth: 1, borderColor: color.line, borderRadius: 8, overflow: 'hidden', backgroundColor: color.surface },
  segItem: { paddingVertical: 6, paddingHorizontal: 12 },
  segOn: { backgroundColor: color.ink },
  segText: { fontSize: size.sm, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: color.surface,
    borderWidth: 1, borderColor: color.line, borderRadius: 12, paddingVertical: 10, paddingRight: 12, overflow: 'hidden',
  },
  band: { width: 5, alignSelf: 'stretch', marginVertical: -10 },
  article: { fontSize: size.md, fontWeight: '600' },
  word: { fontSize: size.md, fontWeight: '800' },
  plural: { fontSize: size.sm, color: color.muted, fontWeight: '400' },
  meaning: { fontSize: size.sm, color: color.muted },
  pill: { borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10 },
  pillText: { fontSize: size.xs, fontWeight: '600' },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
});
