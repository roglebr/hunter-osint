import { DiscoveredEntity } from '../types';
import { fetchWithTimeout } from './utils';

export async function investigateUsername(rawInput: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const username = rawInput.trim().replace(/^@/, '');
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    username,
  };

  if (!username) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails,
      warnings: ['Informe um username válido.'],
    };
  }

  // 1. GitHub Public API
  try {
    const ghRes = await fetchWithTimeout(`https://api.github.com/users/${encodeURIComponent(username)}`, {}, 4500);
    if (ghRes.ok) {
      const gh = (await ghRes.json()) as {
        name?: string;
        html_url: string;
        avatar_url?: string;
        bio?: string;
        blog?: string;
        company?: string;
        location?: string;
        public_repos?: number;
        followers?: number;
      };
      sourceSummary.push('GitHub API');
      discoveries.push({
        type: 'social',
        label: `GitHub: @${username}`,
        value: gh.html_url,
        relation: 'Perfil GitHub',
        subtitle: `${gh.public_repos ?? 0} repos • ${gh.followers ?? 0} seguidores`,
        avatarUrl: gh.avatar_url,
        source: 'GitHub API',
        details: {
          bio: gh.bio ?? null,
          localizacao: gh.location ?? null,
          empresa: gh.company ?? null,
        },
      });
      if (gh.name?.trim()) {
        discoveries.push({
          type: 'name',
          label: gh.name.trim(),
          value: gh.name.trim(),
          relation: 'Nome no GitHub',
          avatarUrl: gh.avatar_url,
          source: 'GitHub API',
        });
      }
      if (gh.blog?.trim() && gh.blog.includes('.')) {
        discoveries.push({
          type: 'domain',
          label: gh.blog.replace(/^https?:\/\//, '').split('/')[0],
          value: gh.blog,
          relation: 'Site no perfil GitHub',
          source: 'GitHub API',
        });
      }
    }
  } catch {
    warnings.push('GitHub API indisponível.');
  }

  // 2. Reddit Public JSON
  try {
    const rdRes = await fetchWithTimeout(
      `https://www.reddit.com/user/${encodeURIComponent(username)}/about.json`,
      {},
      4000
    );
    if (rdRes.ok) {
      const rd = (await rdRes.json()) as { data?: { name?: string; total_karma?: number; icon_img?: string } };
      if (rd.data?.name) {
        sourceSummary.push('Reddit');
        discoveries.push({
          type: 'social',
          label: `Reddit: u/${rd.data.name}`,
          value: `https://www.reddit.com/user/${rd.data.name}`,
          relation: 'Perfil Reddit',
          subtitle: `Karma: ${rd.data.total_karma ?? 0}`,
          source: 'Reddit JSON',
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 3. Lightweight Sherlock-style existence probes
  const platforms = [
    { name: 'Dev.to', url: `https://dev.to/${encodeURIComponent(username)}` },
    { name: 'GitLab', url: `https://gitlab.com/${encodeURIComponent(username)}` },
    { name: 'Linktree', url: `https://linktr.ee/${encodeURIComponent(username)}` },
  ];

  await Promise.all(
    platforms.map(async (p) => {
      try {
        const res = await fetchWithTimeout(p.url, { method: 'HEAD' }, 3200);
        if (res.ok) {
          sourceSummary.push(p.name);
          discoveries.push({
            type: 'social',
            label: `${p.name}: @${username}`,
            value: p.url,
            relation: `Conta encontrada (${p.name})`,
            source: 'Username Probe',
          });
        }
      } catch {
        // Ignore timeouts
      }
    })
  );

  return {
    discoveries,
    sourceSummary: Array.from(new Set(sourceSummary)),
    updatedDetails,
    warnings,
  };
}
