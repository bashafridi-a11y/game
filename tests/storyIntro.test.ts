import { describe, expect, it } from 'vitest';
import { CHAPTERS, PROLOGUE } from '../src/entities/campaign';
import { introBeats, readTime } from '../src/ui/storyIntro';

describe('story intro', () => {
  it('opens Chapter I with the campaign title and prologue', () => {
    const beats = introBeats(CHAPTERS[0].id);
    expect(beats[0].card?.title).toBeTruthy();
    const clips = beats.filter((b) => b.clip).map((b) => b.clip);
    expect(clips.slice(0, PROLOGUE.length)).toEqual(PROLOGUE.map((_, i) => `prologue-${i}`));
  });

  it('gives every chapter a card, narrated lines and a caption', () => {
    for (const ch of CHAPTERS) {
      const beats = introBeats(ch.id);
      const lines = beats.filter((b) => b.line);
      expect(beats.some((b) => b.card?.title === ch.title)).toBe(true);
      expect(lines.length).toBeGreaterThanOrEqual(ch.intro.length);
      expect(ch.intro.length).toBeGreaterThan(0);
      expect(ch.intro[0].caption).toBeTruthy();
      for (const b of lines) {
        if (ch.unvoiced) expect(b.clip).toBeUndefined();
        else expect(b.clip).toMatch(/^[a-z]+-\d$/);
      }
      if (ch !== CHAPTERS[0]) expect(beats.some((b) => b.clip?.startsWith('prologue'))).toBe(false);
    }
  });

  it('keeps short lines up long enough to read', () => {
    expect(readTime('Hi')).toBe(3.2);
    expect(readTime('x'.repeat(100))).toBeCloseTo(7.7);
  });

  it('returns nothing for an unknown chapter', () => {
    expect(introBeats('nope')).toEqual([]);
  });
});
