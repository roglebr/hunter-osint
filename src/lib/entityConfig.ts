import { EntityType } from './types';

export interface EntityMeta {
  type: EntityType;
  label: string;
  labelEn: string;
  color: string;
  borderClass: string;
  bgClass: string;
  textClass: string;
  badgeClass: string;
  placeholder: string;
}

export const ENTITY_CONFIG: Record<EntityType, EntityMeta> = {
  email: {
    type: 'email',
    label: 'E-mail',
    labelEn: 'Email',
    color: '#3b82f6',
    borderClass: 'border-blue-500/50',
    bgClass: 'bg-blue-500/10',
    textClass: 'text-blue-400',
    badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    placeholder: 'ex: contato@empresa.com.br',
  },
  cpf: {
    type: 'cpf',
    label: 'CPF',
    labelEn: 'CPF / Tax ID',
    color: '#a855f7',
    borderClass: 'border-purple-500/50',
    bgClass: 'bg-purple-500/10',
    textClass: 'text-purple-400',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    placeholder: 'ex: 123.456.789-00',
  },
  cnpj: {
    type: 'cnpj',
    label: 'CNPJ',
    labelEn: 'CNPJ / Corp ID',
    color: '#6366f1',
    borderClass: 'border-indigo-500/50',
    bgClass: 'bg-indigo-500/10',
    textClass: 'text-indigo-400',
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    placeholder: 'ex: 00.000.000/0001-91',
  },
  name: {
    type: 'name',
    label: 'Nome',
    labelEn: 'Name',
    color: '#f97316',
    borderClass: 'border-orange-500/50',
    bgClass: 'bg-orange-500/10',
    textClass: 'text-orange-400',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
    placeholder: 'ex: Maria da Silva',
  },
  domain: {
    type: 'domain',
    label: 'Site / Domínio',
    labelEn: 'Website / Domain',
    color: '#22c55e',
    borderClass: 'border-emerald-500/50',
    bgClass: 'bg-emerald-500/10',
    textClass: 'text-emerald-400',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    placeholder: 'ex: registro.br',
  },
  phone: {
    type: 'phone',
    label: 'Telefone',
    labelEn: 'Phone',
    color: '#14b8a6',
    borderClass: 'border-teal-500/50',
    bgClass: 'bg-teal-500/10',
    textClass: 'text-teal-400',
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/30',
    placeholder: 'ex: +55 11 99999-9999',
  },
  username: {
    type: 'username',
    label: 'Username',
    labelEn: 'Username',
    color: '#ec4899',
    borderClass: 'border-pink-500/50',
    bgClass: 'bg-pink-500/10',
    textClass: 'text-pink-400',
    badgeClass: 'bg-pink-500/20 text-pink-300 border-pink-500/30',
    placeholder: 'ex: torvalds',
  },
  company: {
    type: 'company',
    label: 'Empresa',
    labelEn: 'Company',
    color: '#eab308',
    borderClass: 'border-amber-500/50',
    bgClass: 'bg-amber-500/10',
    textClass: 'text-amber-400',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    placeholder: 'ex: Acme Tecnologia Ltda',
  },
  ip: {
    type: 'ip',
    label: 'Endereço IP',
    labelEn: 'IP Address',
    color: '#06b6d4',
    borderClass: 'border-cyan-500/50',
    bgClass: 'bg-cyan-500/10',
    textClass: 'text-cyan-400',
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    placeholder: 'ex: 8.8.8.8',
  },
  social: {
    type: 'social',
    label: 'Perfil Social',
    labelEn: 'Social Profile',
    color: '#f43f5e',
    borderClass: 'border-rose-500/50',
    bgClass: 'bg-rose-500/10',
    textClass: 'text-rose-400',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
    placeholder: 'ex: github.com/usuario',
  },
  metadata: {
    type: 'metadata',
    label: 'Metadados / Info',
    labelEn: 'Metadata / Info',
    color: '#94a3b8',
    borderClass: 'border-zinc-500/50',
    bgClass: 'bg-zinc-500/10',
    textClass: 'text-zinc-300',
    badgeClass: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/30',
    placeholder: 'Arquivo ou registro',
  },
  breach: {
    type: 'breach',
    label: 'Vazamento',
    labelEn: 'Data Breach',
    color: '#ef4444',
    borderClass: 'border-red-500/50',
    bgClass: 'bg-red-500/10',
    textClass: 'text-red-400',
    badgeClass: 'bg-red-500/20 text-red-300 border-red-500/30',
    placeholder: 'Exposição pública',
  },
};

export const STARTER_TYPES: EntityType[] = [
  'email',
  'cpf',
  'cnpj',
  'name',
  'domain',
  'phone',
  'username',
];
