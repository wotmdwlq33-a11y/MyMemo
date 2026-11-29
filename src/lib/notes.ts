export type Note = {
  id: number;
  title: string;
  body: string;
  tags: string[];
  updatedAt: string;
};

export const STORAGE_KEY = 'mymemo.notes';
/** 손상된 저장값을 덮어쓰기 전에 보관하는 키 */
export const BACKUP_KEY = 'mymemo.notes.corrupt-backup';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** 쉼표로 구분된 태그 입력을 공백 제거·빈 값 제거·중복 제거한 배열로 바꾼다. */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  for (const raw of input.split(',')) {
    const tag = raw.trim();
    if (tag) seen.add(tag);
  }
  return [...seen];
}

function isNote(value: unknown): value is Note {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'number' &&
    Number.isFinite(v.id) &&
    typeof v.title === 'string' &&
    typeof v.body === 'string' &&
    Array.isArray(v.tags) &&
    v.tags.every((t) => typeof t === 'string') &&
    typeof v.updatedAt === 'string'
  );
}

/**
 * 저장소에서 메모를 읽는다. 예외를 던지지 않는다.
 * - 저장된 값이 없으면 `null` (호출 측에서 초기 데이터를 쓸지 결정)
 * - JSON이 손상됐거나 배열이 아니면 원본을 `BACKUP_KEY`에 보관하고 빈 배열
 * - 형식이 잘못된 항목은 건너뛰고, 태그는 중복을 제거한다
 * - 같은 id 가 여러 번 나오면 처음 것만 남긴다 (React key 충돌·함께 삭제되는 문제 방지)
 */
export function loadNotes(storage: StorageLike): Note[] | null {
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  const notes = parseNotes(raw);
  if (notes === null) {
    try {
      storage.setItem(BACKUP_KEY, raw);
    } catch {
      // 백업 실패는 무시하고 빈 목록으로 시작한다
    }
    return [];
  }
  return notes;
}

/**
 * 저장된 문자열을 메모 배열로 바꾼다. JSON 이 손상됐거나 배열이 아니면 `null`.
 * 형식이 잘못된 항목은 건너뛰고, 태그 중복과 같은 id 의 뒤쪽 항목은 버린다.
 */
export function parseNotes(raw: string): Note[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;

  const seenIds = new Set<number>();
  const notes: Note[] = [];
  for (const n of parsed) {
    if (!isNote(n) || seenIds.has(n.id)) continue;
    seenIds.add(n.id);
    notes.push({ ...n, tags: [...new Set(n.tags)] });
  }
  return notes;
}

/** 새 메모 id. 기본은 현재 시각이고, 이미 쓰는 id 와 겹치면 가장 큰 id + 1 을 쓴다. */
export function nextNoteId(notes: Note[], now: number = Date.now()): number {
  if (!notes.some((n) => n.id === now)) return now;
  return Math.max(...notes.map((n) => n.id)) + 1;
}

/** 메모를 저장한다. 저장소를 쓸 수 없으면(용량 초과, 비공개 모드 등) false를 반환한다. */
export function saveNotes(storage: StorageLike, notes: Note[]): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(notes));
    return true;
  } catch {
    return false;
  }
}

/** 태그별 메모 수를 많은 순으로 반환한다. */
export function countTags(notes: Note[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const note of notes) {
    for (const tag of new Set(note.tags)) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * 선택한 태그가 더 이상 어떤 메모에도 없으면(마지막 메모 삭제 등) `null`을 반환해
 * 보이지 않는 필터가 남아 목록이 비는 일을 막는다.
 */
export function resolveSelectedTag(selectedTag: string | null, tagCounts: [string, number][]): string | null {
  if (selectedTag === null) return null;
  return tagCounts.some(([tag]) => tag === selectedTag) ? selectedTag : null;
}

function timeOf(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** 검색어(제목·본문·태그, 대소문자 무시)와 선택한 태그로 거른 뒤 최근 수정순으로 정렬한다. */
export function filterNotes(notes: Note[], searchTerm: string, selectedTag: string | null): Note[] {
  const q = searchTerm.trim().toLowerCase();
  return notes
    .filter((note) => {
      const matchesSearch =
        !q ||
        note.title.toLowerCase().includes(q) ||
        note.body.toLowerCase().includes(q) ||
        note.tags.some((t) => t.toLowerCase().includes(q));
      const matchesTag = selectedTag ? note.tags.includes(selectedTag) : true;
      return matchesSearch && matchesTag;
    })
    .sort((a, b) => timeOf(b.updatedAt) - timeOf(a.updatedAt));
}

/**
 * `window.localStorage` 접근 자체가 예외를 던질 수 있으므로(쿠키 차단 등) 매번 지연 접근하는 래퍼.
 * 접근할 수 없으면 getItem은 예외를 던지고, load/save가 이를 처리한다.
 */
export const browserStorage: StorageLike = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
};
