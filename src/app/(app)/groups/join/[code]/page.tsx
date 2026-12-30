import type { Metadata } from 'next';
import Link from 'next/link';
import { Users } from 'lucide-react';

import { JoinByCodePanel } from '@/components/groups/JoinByCodePanel.tsx';
import { EmptyState } from '@/components/ui.tsx';
import { requireAuthorizedPlayer } from '@/lib/auth.ts';
import { countActiveMembers, getActiveGroupsForPlayer, getGroupByInviteCode } from '@/lib/data.ts';
import { normalizeInviteCode } from '@/lib/groups.ts';

export const metadata: Metadata = { title: 'Unirme a un grupo' };
export const dynamic = 'force-dynamic';

export default async function JoinGroupPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const session = await requireAuthorizedPlayer();
  const normalized = normalizeInviteCode(decodeURIComponent(code));
  const group = await getGroupByInviteCode(normalized);

  if (!group) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={Users}
          title="Ese código no coincide con ningún grupo"
          description="Pedile a quien te invitó que lo revise (los códigos tienen 8 letras y números, sin ceros ni oes)."
          action={
            <Link href="/groups" className="btn btn-ghost btn-sm">
              Ver mis grupos
            </Link>
          }
        />
      </div>
    );
  }

  const [myGroups, memberCounts] = await Promise.all([
    getActiveGroupsForPlayer(session.player.id),
    countActiveMembers([group.id]),
  ]);
  const alreadyMember = myGroups.some((g) => g.groupId === group.id);

  return (
    <div className="mx-auto max-w-md space-y-4">
      <p className="text-sm text-muted-foreground">
        Te invitaron a unirte a un grupo de juego:
      </p>
      <JoinByCodePanel
        code={normalized}
        preview={{
          slug: group.slug,
          name: group.name,
          icon: group.icon ?? null,
          accentColor: group.accent_color ?? null,
          description: group.description ?? null,
          memberCount: memberCounts[group.id] ?? 0,
        }}
        alreadyMember={alreadyMember}
        groupSlug={group.slug}
      />
      <p className="text-center text-xs text-muted-foreground">
        <Link href="/groups" className="underline underline-offset-2">
          Ver mis grupos
        </Link>
      </p>
    </div>
  );
}
