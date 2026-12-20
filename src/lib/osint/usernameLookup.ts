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

  // 2b. Keybase Public Lookup (verified proofs)
  try {
    const kbRes = await fetchWithTimeout(
      `https://keybase.io/_/api/1.0/user/lookup.json?usernames=${encodeURIComponent(username)}`,
      {},
      4000
    );
    if (kbRes.ok) {
      const kb = (await kbRes.json()) as {
        them?: Array<{
          basics?: { username?: string };
          profile?: { full_name?: string; location?: string };
          proofs_summary?: { all?: Array<{ proof_type?: string; service_url?: string }> };
        }>;
      };
      const person = kb.them?.[0];
      if (person?.basics?.username) {
        sourceSummary.push('Keybase');
        discoveries.push({
          type: 'social',
          label: `Keybase: ${person.basics.username}`,
          value: `https://keybase.io/${person.basics.username}`,
          relation: 'Perfil Keybase',
          subtitle: person.profile?.full_name || person.profile?.location || undefined,
          source: 'Keybase API',
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 2c. HackerNews Firebase API
  try {
    const hnRes = await fetchWithTimeout(
      `https://hacker-news.firebaseio.com/v0/user/${encodeURIComponent(username)}.json`,
      {},
      3500
    );
    if (hnRes.ok) {
      const hn = (await hnRes.json()) as { id?: string; karma?: number } | null;
      if (hn?.id) {
        sourceSummary.push('HackerNews');
        discoveries.push({
          type: 'social',
          label: `HackerNews: ${hn.id}`,
          value: `https://news.ycombinator.com/user?id=${hn.id}`,
          relation: 'Perfil HackerNews',
          subtitle: `Karma: ${hn.karma ?? 0}`,
          source: 'HN API',
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 2d. Bluesky Public AppView API
  try {
    const bskyRes = await fetchWithTimeout(
      `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(username)}.bsky.social`,
      {},
      3000
    );
    if (bskyRes.ok) {
      const bsky = (await bskyRes.json()) as {
        handle?: string;
        displayName?: string;
        avatar?: string;
        followersCount?: number;
      };
      if (bsky.handle) {
        sourceSummary.push('Bluesky API');
        discoveries.push({
          type: 'social',
          label: `Bluesky: @${bsky.handle}`,
          value: `https://bsky.app/profile/${bsky.handle}`,
          relation: 'Perfil Bluesky',
          subtitle: `${bsky.displayName || ''} • ${bsky.followersCount ?? 0} seguidores`,
          avatarUrl: bsky.avatar,
          source: 'Bluesky API',
          confidence: 'alta',
        });
      }
    }
  } catch {
    // Non-fatal
  }

  // 3. WhatsMyName-style expanded existence probes (30+ public platforms)
  const platforms = [
    { name: 'Dev.to', url: `https://dev.to/${encodeURIComponent(username)}` },
    { name: 'GitLab', url: `https://gitlab.com/${encodeURIComponent(username)}` },
    { name: 'Linktree', url: `https://linktr.ee/${encodeURIComponent(username)}` },
    { name: 'Telegram', url: `https://t.me/${encodeURIComponent(username)}` },
    { name: 'PyPI', url: `https://pypi.org/user/${encodeURIComponent(username)}/` },
    { name: 'npm', url: `https://www.npmjs.com/~${encodeURIComponent(username)}` },
    { name: 'Medium', url: `https://medium.com/@${encodeURIComponent(username)}` },
    { name: 'Behance', url: `https://www.behance.net/${encodeURIComponent(username)}` },
    { name: 'Dribbble', url: `https://dribbble.com/${encodeURIComponent(username)}` },
    { name: 'Vimeo', url: `https://vimeo.com/${encodeURIComponent(username)}` },
    { name: 'SoundCloud', url: `https://soundcloud.com/${encodeURIComponent(username)}` },
    { name: 'Twitch', url: `https://www.twitch.tv/${encodeURIComponent(username)}` },
    { name: 'Steam', url: `https://steamcommunity.com/id/${encodeURIComponent(username)}` },
    { name: 'Chess.com', url: `https://www.chess.com/member/${encodeURIComponent(username)}` },
    { name: 'Lichess', url: `https://lichess.org/@/${encodeURIComponent(username)}` },
    { name: 'CodePen', url: `https://codepen.io/${encodeURIComponent(username)}` },
    { name: 'Replit', url: `https://replit.com/@${encodeURIComponent(username)}` },
    { name: 'HuggingFace', url: `https://huggingface.co/${encodeURIComponent(username)}` },
    { name: 'DockerHub', url: `https://hub.docker.com/u/${encodeURIComponent(username)}` },
    { name: 'Kaggle', url: `https://www.kaggle.com/${encodeURIComponent(username)}` },
    { name: 'Mastodon.social', url: `https://mastodon.social/@${encodeURIComponent(username)}` },
    { name: 'WordPress', url: `https://${encodeURIComponent(username)}.wordpress.com` },
    { name: 'Pastebin', url: `https://pastebin.com/u/${encodeURIComponent(username)}` },
    { name: 'Bitbucket', url: `https://bitbucket.org/${encodeURIComponent(username)}/` },
    { name: 'SourceForge', url: `https://sourceforge.net/u/${encodeURIComponent(username)}/profile/` },
    { name: 'Flickr', url: `https://www.flickr.com/people/${encodeURIComponent(username)}/` },
    { name: 'About.me', url: `https://about.me/${encodeURIComponent(username)}` },
    { name: 'BuyMeACoffee', url: `https://www.buymeacoffee.com/${encodeURIComponent(username)}` },
    { name: 'Ko-fi', url: `https://ko-fi.com/${encodeURIComponent(username)}` },
    { name: 'Roblox', url: `https://www.roblox.com/user.aspx?username=${encodeURIComponent(username)}` },
    { name: 'Spotify', url: `https://open.spotify.com/user/${encodeURIComponent(username)}` },
  ];

  const foundPlatforms: Array<{ name: string; url: string }> = [];
  await Promise.allSettled(
    platforms.map(async (p) => {
      try {
        const res = await fetchWithTimeout(p.url, { method: 'HEAD' }, 2500);
        if (res.ok) {
          foundPlatforms.push(p);
        }
      } catch {
        // Ignore timeouts
      }
    })
  );

  if (foundPlatforms.length > 0) {
    sourceSummary.push(`WhatsMyName (${foundPlatforms.length}/${platforms.length} plataformas)`);
    updatedDetails.plataformasEncontradas = foundPlatforms.map((p) => p.name).join(', ');
    for (const p of foundPlatforms.slice(0, 8)) {
      discoveries.push({
        type: 'social',
        label: `${p.name}: @${username}`,
        value: p.url,
        relation: `Conta encontrada (${p.name})`,
        source: 'WhatsMyName Probe',
        confidence: 'media',
      });
    }
  }

  return {
    discoveries,
    sourceSummary: Array.from(new Set(sourceSummary)),
    updatedDetails,
    warnings,
  };
}
