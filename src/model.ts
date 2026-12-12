export type Row = Record<string, string>;
export type Flag = { code: string; reason: string; action: string };
export type Input = { order: Row; lines: Row[]; delivery: Row | undefined };
