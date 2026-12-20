import { DiscoveredEntity } from '../types';
import { fetchWithRetry } from './utils';

export async function investigateCrypto(rawInput: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const addr = rawInput.trim();
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    endereco: addr,
  };

  const isEth = /^0x[a-fA-F0-9]{40}$/.test(addr);
  const isBtc = /^(1|3|bc1)[a-zA-HJ-NP-Z0-9]{25,62}$/.test(addr);

  if (!isEth && !isBtc) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails,
      warnings: ['Endereço cripto inválido. Informe uma carteira Bitcoin (1.../3.../bc1...) ou Ethereum (0x...).'],
    };
  }

  if (isBtc) {
    updatedDetails.rede = 'Bitcoin (BTC)';
    try {
      const res = await fetchWithRetry(
        `https://blockstream.info/api/address/${encodeURIComponent(addr)}`,
        {},
        { timeoutMs: 4500, retries: 1 }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          chain_stats?: {
            funded_txo_sum?: number;
            spent_txo_sum?: number;
            tx_count?: number;
          };
        };
        const stats = data.chain_stats;
        if (stats) {
          sourceSummary.push('Blockstream BTC');
          const receivedSats = stats.funded_txo_sum ?? 0;
          const spentSats = stats.spent_txo_sum ?? 0;
          const balanceBtc = ((receivedSats - spentSats) / 1e8).toFixed(8);
          const receivedBtc = (receivedSats / 1e8).toFixed(8);

          updatedDetails.saldoBTC = balanceBtc;
          updatedDetails.totalRecebidoBTC = receivedBtc;
          updatedDetails.transacoes = stats.tx_count ?? 0;

          discoveries.push({
            type: 'metadata',
            label: `BTC: ${balanceBtc} BTC (${stats.tx_count ?? 0} txs)`,
            value: `Saldo: ${balanceBtc} BTC | Recebido: ${receivedBtc} BTC`,
            relation: 'Resumo Blockchain (BTC)',
            subtitle: `${stats.tx_count ?? 0} transações confirmadas`,
            source: 'Blockstream.info',
            sourceUrl: `https://blockstream.info/address/${addr}`,
            confidence: 'confirmado',
            details: updatedDetails,
          });
        }
      }
    } catch {
      warnings.push('Blockstream.info indisponível.');
    }

    discoveries.push({
      type: 'social',
      label: 'Explorador Blockstream (BTC)',
      value: `https://blockstream.info/address/${addr}`,
      relation: 'Histórico Público BTC',
      source: 'OSINT Pivot',
      confidence: 'confirmado',
    });
  }

  if (isEth) {
    updatedDetails.rede = 'Ethereum (ETH)';
    try {
      const res = await fetchWithRetry(
        `https://eth.blockscout.com/api/v2/addresses/${encodeURIComponent(addr)}`,
        {},
        { timeoutMs: 4500, retries: 1 }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          coin_balance?: string;
          is_contract?: boolean;
          name?: string | null;
        };
        sourceSummary.push('Blockscout ETH');
        const wei = Number(data.coin_balance ?? '0');
        const ethBalance = Number.isFinite(wei) ? (wei / 1e18).toFixed(6) : '0';
        updatedDetails.saldoETH = ethBalance;
        updatedDetails.contrato = Boolean(data.is_contract);
        if (data.name) updatedDetails.rotuloContrato = data.name;

        discoveries.push({
          type: 'metadata',
          label: `ETH: ${ethBalance} ETH${data.is_contract ? ' (Contrato)' : ''}`,
          value: `Saldo: ${ethBalance} ETH${data.name ? ` • ${data.name}` : ''}`,
          relation: 'Resumo Blockchain (ETH)',
          source: 'Blockscout ETH',
          sourceUrl: `https://eth.blockscout.com/address/${addr}`,
          confidence: 'confirmado',
          details: updatedDetails,
        });
      }
    } catch {
      warnings.push('Blockscout ETH indisponível.');
    }

    discoveries.push({
      type: 'social',
      label: 'Explorador Blockscout (ETH)',
      value: `https://eth.blockscout.com/address/${addr}`,
      relation: 'Histórico Público ETH',
      source: 'OSINT Pivot',
      confidence: 'confirmado',
    });
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
