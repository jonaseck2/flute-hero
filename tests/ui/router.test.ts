import { describe, it, expect } from 'vitest';
import { parseRoute, playHref, loopHref, entryHref, phrasesHref, concertHref, earHref, placementHref, exploreHref, stationHref, airHref } from '../../src/ui/router';

describe('play route', () => {
  it('keeps the v1 shape', () => {
    expect(parseRoute('#/play/abc?mode=playalong')).toEqual({ name: 'play', id: 'abc', mode: 'playalong' });
    expect(parseRoute(playHref('a b'))).toEqual({ name: 'play', id: 'a b', mode: 'practice' });
  });
  it('reads a bar range and forces Practice', () => {
    expect(parseRoute('#/play/abc?mode=playalong&bars=4-12')).toEqual({
      name: 'play', id: 'abc', mode: 'practice', bars: { fromBeat: 4, toBeat: 12 },
    });
    expect(parseRoute(loopHref('abc', 1.5, 9.5))).toMatchObject({ bars: { fromBeat: 1.5, toBeat: 9.5 } });
  });
  it('ignores a bad bar range', () => {
    expect(parseRoute('#/play/abc?bars=9-4')).not.toHaveProperty('bars');
    expect(parseRoute('#/play/abc?bars=x')).not.toHaveProperty('bars');
  });
});

describe('entry route', () => {
  it('parses a new song and an edit of a private song', () => {
    expect(parseRoute('#/entry')).toEqual({ name: 'entry' });
    expect(parseRoute('#/entry/x')).toEqual({ name: 'entry', id: 'x' });
    expect(parseRoute('#/scan')).toEqual({ name: 'entry', scan: true });
    expect(parseRoute(entryHref('a b'))).toEqual({ name: 'entry', id: 'a b' });
    expect(entryHref()).toBe('#/entry');
  });
});

describe('phrases route', () => {
  it('reads #/phrases/<id>', () => {
    expect(parseRoute('#/phrases/abc')).toEqual({ name: 'phrases', id: 'abc' });
    expect(parseRoute(phrasesHref('a b'))).toEqual({ name: 'phrases', id: 'a b' });
  });
});

describe('concert route', () => {
  it('reads #/concert/<id> and an optional play id', () => {
    expect(parseRoute('#/concert/x')).toEqual({ name: 'concert', id: 'x' });
    expect(parseRoute('#/concert/x?play=p1')).toEqual({ name: 'concert', id: 'x', play: 'p1' });
    expect(parseRoute(concertHref('a b', 'p 1'))).toEqual({ name: 'concert', id: 'a b', play: 'p 1' });
  });
});

describe('ear route', () => {
  it('reads #/ear', () => {
    expect(parseRoute('#/ear')).toEqual({ name: 'ear' });
    expect(parseRoute(earHref())).toEqual({ name: 'ear' });
    expect(parseRoute('#/ear/x')).toEqual({ name: 'list' });
  });
});

describe('explorer routes', () => {
  it('reads #/placement and #/explore', () => {
    expect(parseRoute('#/placement')).toEqual({ name: 'placement' });
    expect(parseRoute(placementHref())).toEqual({ name: 'placement' });
    expect(parseRoute('#/explore')).toEqual({ name: 'explore' });
    expect(parseRoute(exploreHref())).toEqual({ name: 'explore' });
    expect(parseRoute('#/explore/x')).toEqual({ name: 'list' });
  });
});

describe('path routes', () => {
  it('parses welcome, the path list and a station', () => {
    expect(parseRoute('#/welcome')).toEqual({ name: 'welcome' });
    expect(parseRoute('#/path')).toEqual({ name: 'path' });
    expect(parseRoute('#/path/7')).toEqual({ name: 'station', n: 7 });
    expect(parseRoute(stationHref(13))).toEqual({ name: 'station', n: 13 });
  });
  it('a station outside 1..13 falls back to the list of stations', () => {
    expect(parseRoute('#/path/0')).toEqual({ name: 'path' });
    expect(parseRoute('#/path/14')).toEqual({ name: 'path' });
  });
  it('parses the air drill', () => expect(parseRoute(airHref(74))).toEqual({ name: 'air', midi: 74 }));
});
