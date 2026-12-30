import type { Metadata } from 'next';
import { Users } from 'lucide-react';

import { GroupCard } from '@/components/groups/GroupCard.tsx';
import { GroupsClient } from '@/components/groups/GroupsClient.tsx';
import { EmptyState, PageHeader } from '@/components/ui.tsx';
import { requireAuthorizedPlayer } from '@/lib/auth.ts';
import { countActiveMembers, getActiveGroupsForPlayer, getMatches } from '@/lib/data.ts';
import type { GroupSummary } from '@/types/groups.ts';

export const metadata: Metadata = { title: 'Grupos' };
export const dynamic = 'force-dynamic';

export default async function GroupsPage() {
  const session = await requireAuthorizedPlayer();
  const [groups, matches] = await Promise.all([
    getActiveGroupsForPlayer(session.player.id),
    getMatches(),
  ]);
  const memberCounts = await countActiveMembers(groups.map((g) => g.groupId));

  const summaries: GroupSummary[] = groups.map((g) => ({
    id: g.groupId,
    slug: g.slug,
    name: g.name,
    icon: g.icon,
    accentColor: g.accentColor,
    description: g.description,
    memberCount: memberCounts[g.groupId] ?? 1,
    matchCount: matches.filter((m) => m.groupId === g.groupId).length,
    myRole: g.myRole,
  }));

  return (
    <div className="space-y-4">
      <PageHeader title="Grupos" subtitle="Un grupo por mesa de amigos: historial y stats propias sin perder las globales." />
      <GroupsClient />

      {summaries.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Todavía no estás en ningún grupo"
          description="Creá uno para tu mesa habitual o pegá el código de invitación que te pasó un amigo."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {summaries.map((g) => (
            <GroupCard key={g.id} group={g} href={`/groups/${g.slug}`} />
          ))}
        </div>
      )}
    </div>
  );
}
