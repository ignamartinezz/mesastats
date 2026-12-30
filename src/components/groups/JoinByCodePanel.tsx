'use client';

/** Cablea JoinGroupCard con la action de unión (landing /groups/join/[code]). */
import { useRouter } from 'next/navigation';

import { joinGroupByCodeAction } from '../../actions/groups.ts';
import { JoinGroupCard } from './JoinGroupCard.tsx';
import { useToast } from '../toast.tsx';
import type { GroupBadgeInfo } from '../../types/groups.ts';

export function JoinByCodePanel({
  code,
  preview,
  alreadyMember,
  groupSlug,
}: {
  code: string;
  preview: (GroupBadgeInfo & { slug: string; description: string | null; memberCount: number }) | null;
  alreadyMember: boolean;
  groupSlug: string | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const handleJoin = async (submitted: string) => {
    const result = await joinGroupByCodeAction(submitted);
    if (result.ok) {
      showToast({ title: '¡Bienvenido al grupo!', variant: 'success' });
      router.push(`/groups/${result.data.slug}`);
      return { ok: true as const };
    }
    showToast({ title: 'No pudimos unirte', description: result.error, variant: 'error' });
    return { ok: false as const, error: result.error };
  };

  return (
    <JoinGroupCard
      preview={
        preview
          ? {
              name: preview.name,
              icon: preview.icon,
              accentColor: preview.accentColor,
              memberCount: preview.memberCount,
            }
          : null
      }
      code={code}
      onJoin={handleJoin}
      alreadyMember={alreadyMember}
      groupHref={groupSlug ? `/groups/${groupSlug}` : undefined}
    />
  );
}
