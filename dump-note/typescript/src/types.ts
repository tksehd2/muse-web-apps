export interface NoteEntry {
  id: number;
  text: string;
  forDate: string;
  createdAt: string;
}

export interface NewNoteEntry {
  text: string;
  forDate: string;
  createdAt: string;
}

export interface MonthRef {
  year: number;
  month: number;
}

export interface BackupPayload {
  format: 'yeobaek-v1';
  entries: NoteEntry[];
}
