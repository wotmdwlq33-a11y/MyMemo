import { describe, expect, it } from 'vitest';
import {
  BACKUP_KEY,
  STORAGE_KEY,
  countTags,
  filterNotes,
  loadNotes,
  nextNoteId,
  parseNotes,
  parseTags,
  resolveSelectedTag,
  saveNotes,
  type Note,
} from './notes';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const note = (over: Partial<Note> = {}): Note => ({
  id: 1,
  title: '제목',
  body: '본문',
  tags: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

describe('parseTags', () => {
  it('공백·빈 값·중복을 제거한다', () => {
    expect(parseTags(' a, b ,,a, ,c ')).toEqual(['a', 'b', 'c']);
  });
  it('빈 입력은 빈 배열', () => {
    expect(parseTags('')).toEqual([]);
  });
});

describe('loadNotes', () => {
  it('저장값이 없으면 null', () => {
    expect(loadNotes(memoryStorage())).toBeNull();
  });

  it('정상 데이터를 읽는다', () => {
    const notes = [note()];
    expect(loadNotes(memoryStorage({ [STORAGE_KEY]: JSON.stringify(notes) }))).toEqual(notes);
  });

  it('손상된 JSON은 백업 후 빈 배열', () => {
    const s = memoryStorage({ [STORAGE_KEY]: '{not json' });
    expect(loadNotes(s)).toEqual([]);
    expect(s.data.get(BACKUP_KEY)).toBe('{not json');
  });

  it('배열이 아닌 값도 백업 후 빈 배열', () => {
    const s = memoryStorage({ [STORAGE_KEY]: '{"a":1}' });
    expect(loadNotes(s)).toEqual([]);
    expect(s.data.get(BACKUP_KEY)).toBe('{"a":1}');
  });

  it('형식이 잘못된 항목은 건너뛰고 태그 중복을 제거한다', () => {
    const raw = JSON.stringify([note({ tags: ['x', 'x'] }), { id: 'bad' }, null, note({ id: 2, tags: [1] as unknown as string[] })]);
    expect(loadNotes(memoryStorage({ [STORAGE_KEY]: raw }))).toEqual([note({ tags: ['x'] })]);
  });

  it('저장소 접근이 예외를 던지면 null', () => {
    const s = { getItem: () => { throw new Error('denied'); }, setItem: () => {} };
    expect(loadNotes(s)).toBeNull();
  });
});

describe('saveNotes', () => {
  it('저장 후 다시 읽을 수 있다 (빈 목록 포함)', () => {
    const s = memoryStorage();
    expect(saveNotes(s, [])).toBe(true);
    expect(loadNotes(s)).toEqual([]);
  });
  it('setItem 예외 시 false', () => {
    const s = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    expect(saveNotes(s, [note()])).toBe(false);
  });
});

describe('countTags', () => {
  it('많은 순으로 집계하고 한 메모 안의 중복은 한 번만 센다', () => {
    const notes = [note({ tags: ['a', 'b'] }), note({ id: 2, tags: ['b', 'b'] })];
    expect(countTags(notes)).toEqual([['b', 2], ['a', 1]]);
  });
});

describe('filterNotes', () => {
  const notes = [
    note({ id: 1, title: 'Alpha', tags: ['work'], updatedAt: '2026-01-01T00:00:00.000Z' }),
    note({ id: 2, title: '베타', body: 'hello WORLD', tags: ['home'], updatedAt: '2026-03-01T00:00:00.000Z' }),
    note({ id: 3, title: 'gamma', tags: ['work'], updatedAt: 'invalid' }),
  ];

  it('검색어가 없으면 전체를 최근 수정순으로 (잘못된 날짜는 맨 뒤)', () => {
    expect(filterNotes(notes, '  ', null).map((n) => n.id)).toEqual([2, 1, 3]);
  });
  it('제목·본문·태그를 대소문자 무시로 검색한다', () => {
    expect(filterNotes(notes, 'alpha', null).map((n) => n.id)).toEqual([1]);
    expect(filterNotes(notes, 'world', null).map((n) => n.id)).toEqual([2]);
    expect(filterNotes(notes, 'WORK', null).map((n) => n.id)).toEqual([1, 3]);
  });
  it('선택한 태그로 거른다', () => {
    expect(filterNotes(notes, '', 'work').map((n) => n.id)).toEqual([1, 3]);
  });
  it('원본 배열을 바꾸지 않는다', () => {
    const copy = [...notes];
    filterNotes(notes, '', null);
    expect(notes).toEqual(copy);
  });
});

describe('resolveSelectedTag', () => {
  it('선택한 태그가 남아 있으면 그대로 둔다', () => {
    expect(resolveSelectedTag('a', [['a', 1]])).toBe('a');
  });
  it('선택한 태그를 가진 메모가 모두 사라지면 null', () => {
    const tags = countTags([note({ tags: ['b'] })]);
    expect(resolveSelectedTag('a', tags)).toBeNull();
    expect(resolveSelectedTag('a', [])).toBeNull();
  });
  it('선택이 없으면 null', () => {
    expect(resolveSelectedTag(null, [['a', 1]])).toBeNull();
  });
});

describe('중복 id 처리', () => {
  it('loadNotes 는 같은 id 중 처음 것만 남긴다', () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify([note({ id: 1, title: 'a' }), note({ id: 2 }), note({ id: 1, title: 'b' })]),
    });
    const loaded = loadNotes(storage)!;
    expect(loaded.map((n) => n.id)).toEqual([1, 2]);
    expect(loaded[0].title).toBe('a');
  });
  it('nextNoteId 는 겹치지 않으면 현재 시각을 쓴다', () => {
    expect(nextNoteId([note({ id: 1 })], 500)).toBe(500);
  });
  it('nextNoteId 는 겹치면 가장 큰 id + 1', () => {
    expect(nextNoteId([note({ id: 500 }), note({ id: 900 })], 500)).toBe(901);
  });
});

describe('parseNotes', () => {
  it('손상된 JSON 이나 배열이 아닌 값은 null', () => {
    expect(parseNotes('{oops')).toBeNull();
    expect(parseNotes('{"a":1}')).toBeNull();
  });
  it('올바른 값은 정리된 메모 배열', () => {
    const raw = JSON.stringify([note({ id: 1, tags: ['a', 'a'] }), { id: 'x' }]);
    expect(parseNotes(raw)).toEqual([note({ id: 1, tags: ['a'] })]);
  });
});
