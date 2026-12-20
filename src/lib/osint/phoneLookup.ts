import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { DiscoveredEntity } from '../types';
import { onlyDigits } from './utils';

const DDD_TO_STATE: Record<string, string> = {
  '11': 'São Paulo (Capital/RM) - SP',
  '12': 'Vale do Paraíba - SP',
  '13': 'Baixada Santista - SP',
  '14': 'Bauru/Marília - SP',
  '15': 'Sorocaba - SP',
  '16': 'Ribeirão Preto - SP',
  '17': 'São José do Rio Preto - SP',
  '18': 'Presidente Prudente - SP',
  '19': 'Campinas - SP',
  '21': 'Rio de Janeiro - RJ',
  '22': 'Campos dos Goytacazes - RJ',
  '24': 'Volta Redonda/Petrópolis - RJ',
  '27': 'Vitória - ES',
  '28': 'Cachoeiro de Itapemirim - ES',
  '31': 'Belo Horizonte - MG',
  '32': 'Juiz de Fora - MG',
  '33': 'Governador Valadares - MG',
  '34': 'Uberlândia - MG',
  '35': 'Poços de Caldas - MG',
  '37': 'Divinópolis - MG',
  '38': 'Montes Claros - MG',
  '41': 'Curitiba - PR',
  '42': 'Ponta Grossa - PR',
  '43': 'Londrina - PR',
  '44': 'Maringá - PR',
  '45': 'Foz do Iguaçu - PR',
  '46': 'Francisco Beltrão - PR',
  '47': 'Joinville/Blumenau - SC',
  '48': 'Florianópolis - SC',
  '49': 'Chapecó - SC',
  '51': 'Porto Alegre - RS',
  '53': 'Pelotas - RS',
  '54': 'Caxias do Sul - RS',
  '55': 'Santa Maria - RS',
  '61': 'Brasília - DF',
  '62': 'Goiânia - GO',
  '63': 'Palmas - TO',
  '64': 'Rio Verde - GO',
  '65': 'Cuiabá - MT',
  '66': 'Rondonópolis - MT',
  '67': 'Campo Grande - MS',
  '68': 'Rio Branco - AC',
  '69': 'Porto Velho - RO',
  '71': 'Salvador - BA',
  '73': 'Ilhéus/Itabuna - BA',
  '74': 'Juazeiro - BA',
  '75': 'Feira de Santana - BA',
  '77': 'Vitória da Conquista - BA',
  '79': 'Aracaju - SE',
  '81': 'Recife - PE',
  '82': 'Maceió - AL',
  '83': 'João Pessoa - PB',
  '84': 'Natal - RN',
  '85': 'Fortaleza - CE',
  '86': 'Teresina - PI',
  '87': 'Petrolina - PE',
  '88': 'Juazeiro do Norte - CE',
  '89': 'Picos - PI',
  '91': 'Belém - PA',
  '92': 'Manaus - AM',
  '93': 'Santarém - PA',
  '94': 'Marabá - PA',
  '95': 'Boa Vista - RR',
  '96': 'Macapá - AP',
  '97': 'Interior - AM',
  '98': 'São Luís - MA',
  '99': 'Imperatriz - MA',
};

export async function investigatePhone(
  rawInput: string,
  includeMockFallback = false
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const parsed = parsePhoneNumberFromString(rawInput, 'BR');
  const digits = onlyDigits(rawInput);
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = ['libphonenumber-js'];
  const warnings: string[] = [];

  const e164 = parsed?.number ?? (digits.startsWith('55') ? `+${digits}` : `+55${digits}`);
  const national = parsed?.nationalNumber ?? digits;
  const ddd = national.length >= 10 ? national.slice(0, 2) : '';
  const region = DDD_TO_STATE[ddd] || parsed?.country || 'Desconhecido';
  const isMobile = parsed?.country === 'BR' ? national.length === 11 && national[2] === '9' : true;

  const updatedDetails: Record<string, string | number | boolean | null> = {
    e164,
    valido: parsed?.isValid() ?? false,
    pais: parsed?.country ?? 'BR',
    ddd: ddd || null,
    regiao: region,
    tipo: isMobile ? 'Celular' : 'Fixo',
  };

  discoveries.push({
    type: 'metadata',
    label: `Região: ${region}`,
    value: `${e164} • ${isMobile ? 'Celular' : 'Fixo'}`,
    relation: 'Localização por DDD',
    subtitle: `DDD ${ddd || '--'} • ${parsed?.isValid() ? 'Válido' : 'Formato irregular'}`,
    source: 'libphonenumber + Tabela ANATEL',
  });

  const waDigits = e164.replace(/\D/g, '');
  discoveries.push({
    type: 'social',
    label: `WhatsApp: ${parsed?.formatNational() || e164}`,
    value: `https://wa.me/${waDigits}`,
    relation: 'Link direto WhatsApp',
    subtitle: 'Abrir conversa / checar foto pública',
    source: 'OSINT Pivot',
  });

  if (includeMockFallback) {
    discoveries.push({
      type: 'name',
      label: 'Titular Simulado (Demo)',
      value: 'Carlos Eduardo Ferreira (Demo)',
      relation: 'Possível titular (Demo)',
      subtitle: 'Ative API comercial (Infosimples/Assertiva) para dados reais',
      source: 'Mock Demo',
      isMock: true,
    });
  } else {
    warnings.push(
      'Identificação de titular por telefone requer API comercial (LGPD). Dados locais de DDD/WhatsApp gerados.'
    );
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
