// ── A copy of the database, every day ──
// The user, 24 Dec 2026: "I am thinking to stop using the BGStats app and just
// use my app". From then on the plays live in one place (Firebase, whose free
// plan keeps no backups), so every morning the service puts a copy of what
// people have made in its own private store (the PUSH KV): backup:2026-12-24,
// kept 60 days, and the 1st of each month 400. Only this Cloudflare account
// can read them.
//   the list:  npx wrangler@4 kv key list --binding PUSH --prefix backup: --remote
//   one back:  npx wrangler@4 kv key get --binding PUSH --remote backup:2026-12-24 > backup.json
// { at, data: { plays: …, ratings: … }, missing: [nodes that couldn't be read] }
export const NODES = ['plays', 'importedPlays', 'importedGames', 'ratings', 'users', 'playerClaims', 'libraries', 'backing', 'profiles',
  'crCampaigns', 'roveCampaigns', 'clankCampaigns', 'mrCampaigns', 'oathCampaigns', 'oathswornRanks', 'mcGauntlet', 'dorfCampaigns', 'bbCampaigns', 'dcc', 'dtm',
  'gameImages', 'gameNotes', 'boardSouthVotes', 'boardSouthVotesGiannis', 'boardSouthVotesLGeorge', 'favorites', 'importMaps', 'rateSkips', 'newsSkips'];

export async function backup(env, now = new Date()) {
  const day = now.toISOString().slice(0, 10), key = `backup:${day}`;
  if (await env.PUSH.get(key)) return { key, already: true };
  const data = {}, missing = [];
  for (const node of NODES) {
    try {
      const res = await fetch(`${env.FIREBASE_DB}/${node}.json`);
      if (!res.ok) { missing.push(node); continue; }
      const v = await res.json();
      if (v != null) data[node] = v;
    } catch (_) { missing.push(node); }
  }
  // no plays: something's wrong with the read, not a day to keep over a good one
  if (!data.plays) return { key, skipped: true, missing };
  await env.PUSH.put(key, JSON.stringify({ at: now.toISOString(), data, missing }), { expirationTtl: (day.endsWith('-01') ? 400 : 60) * 86400 });
  return { key, nodes: Object.keys(data).length, missing };
}
