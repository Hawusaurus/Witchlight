/** Remembers what has to wait a little until it is shown again, by its ID. */
export interface Pauses {
  has(id: number): boolean;
  start(id: number, seconds: number): void;
  update(seconds: number): void;
  clear(): void;
}

export function createPauses(): Pauses {
  const pauses = new Map<number, number>();
  return {
    has: (id) => pauses.has(id),
    start: (id, seconds) => void pauses.set(id, seconds),
    update(seconds) {
      for (const [id, left] of pauses) {
        if (left > seconds) pauses.set(id, left - seconds);
        else pauses.delete(id);
      }
    },
    clear: () => pauses.clear(),
  };
}
