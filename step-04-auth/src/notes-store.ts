// Everything that touches Workers KV lives here. The tools never use KV directly.
//
// Why not keep notes in a variable? Cloudflare may run many copies of this Worker and
// can restart any of them at any time. A note saved in one copy's memory would be
// invisible to the other copies and lost on restart. KV is shared by every copy.

export const NOTE_KINDS = ["call", "meeting", "email", "other"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export interface NoteSummary {
  id: string;
  customer: string;
  title: string;
  kind: NoteKind;
  createdAt: string;
}

export interface Note extends NoteSummary {
  body: string;
}

export type NewNote = Pick<Note, "customer" | "title" | "kind" | "body">;

// An ID is "<countdown>-<random>", for example "8215...-1a2b3c4d".
export const NOTE_ID_PATTERN = /^\d{13}-[0-9a-f]{8}$/;

// Whose notes these are. Every key starts with the company and the user, taken from the
// verified sign-in, so one person can never name or list another person's notes.
export interface NotesStore {
  kv: KVNamespace;
  prefix: string;
}

export function notesStore(kv: KVNamespace, orgId: string, userId: string): NotesStore {
  if (!orgId || !userId || orgId.includes(":") || userId.includes(":")) {
    throw new Error("A company and a user are needed to reach notes");
  }
  return { kv, prefix: `org:${orgId}:user:${userId}:note:` };
}

// KV lists keys in alphabetical order. Counting DOWN from a big number as time passes
// makes newer notes sort first, so list_notes can show the latest notes without
// reading them all.
const COUNTDOWN_START = 9_999_999_999_999;

function newNoteId(now: number): string {
  const countdown = String(COUNTDOWN_START - now).padStart(13, "0");
  return `${countdown}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function createNote({ kv, prefix }: NotesStore, input: NewNote): Promise<Note> {
  const now = Date.now();
  const summary: NoteSummary = {
    id: newNoteId(now),
    customer: input.customer,
    title: input.title,
    kind: input.kind,
    createdAt: new Date(now).toISOString(),
  };
  const note: Note = { ...summary, body: input.body };

  // The summary is also saved as KV "metadata" (limit 1024 bytes). A list call returns
  // metadata with each key, so listing needs one request instead of one per note.
  await kv.put(prefix + note.id, JSON.stringify(note), { metadata: summary });
  return note;
}

export async function getNote({ kv, prefix }: NotesStore, id: string): Promise<Note | null> {
  return kv.get<Note>(prefix + id, "json");
}

export async function listNotes(
  { kv, prefix }: NotesStore,
  limit: number,
  cursor?: string,
): Promise<{ notes: NoteSummary[]; nextCursor?: string }> {
  const page = await kv.list<NoteSummary>({
    prefix,
    limit,
    // An empty cursor means "start from the beginning".
    cursor: cursor || null,
  });
  const notes = page.keys.flatMap((key) => (key.metadata ? [key.metadata] : []));
  return page.list_complete ? { notes } : { notes, nextCursor: page.cursor };
}

// Returns the deleted note, or null if there was nothing to delete.
export async function deleteNote(store: NotesStore, id: string): Promise<Note | null> {
  const note = await getNote(store, id);
  if (note) {
    await store.kv.delete(store.prefix + id);
  }
  return note;
}
