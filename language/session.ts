type Entry<T> = { data: T; focus: string; revision: number };

// A saved revision can be reached again by undo or redo. A new branch never
// takes over the revision number of a discarded redo entry.
export class Session<T> {
  private past: Entry<T>[] = [];
  private future: Entry<T>[] = [];
  private current = 0;
  private saved = 0;
  private serial = 0;
  readonly sketch: boolean;
  constructor(sketch: boolean) {
    this.sketch = sketch;
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  get dirty() {
    return this.current !== this.saved;
  }
  markSaved() {
    this.saved = this.current;
  }
  record(data: T, focus: string, continuing = false) {
    if (!continuing || !this.canUndo || this.canRedo || !this.dirty) {
      this.past.push({ data, focus, revision: this.current });
      if (this.past.length > 120) this.past.shift();
    }
    this.future.length = 0;
    this.current = ++this.serial;
  }
  travel(data: T, focus: string, redo = false) {
    const [from, to] = redo ? [this.future, this.past] : [this.past, this.future];
    const entry = from.pop();
    if (!entry) return;
    to.push({ data, focus, revision: this.current });
    this.current = entry.revision;
    return entry;
  }
}
