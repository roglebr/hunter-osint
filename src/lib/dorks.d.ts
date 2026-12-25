export interface DorkFields {
  nome?: string;
  empresa?: string;
  dominio?: string;
  cidade?: string;
  termos?: string;
  excluir?: string;
}
export interface DorkOptions {
  exact?: boolean;
  filetype?: string;
}
export interface Dork {
  id: string;
  title: string;
  query: string;
  explanation: string;
  operators: string[];
}
export interface DorkObjective {
  id: string;
  label: string;
  hint: string;
}
export interface DorkPreset {
  id: string;
  label: string;
  objective: string;
  fields: DorkFields;
  options: DorkOptions;
  hint: string;
}
export const OBJECTIVES: DorkObjective[];
export const FILETYPES: string[];
export const PRESETS: DorkPreset[];
export const OPERATOR_GUIDE: { op: string; plain: string }[];
export function clean(value: unknown, max?: number): string;
export function cleanDomain(value: unknown): string;
export function blockedReason(fields: DorkFields): string | null;
export function buildDorks(objective: string, fields?: DorkFields, options?: DorkOptions): Dork[];
export function googleUrl(query: string): string;
