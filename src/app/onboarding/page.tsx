import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { linkPlayerAction } from '@/actions/auth.ts';
import { OnboardingFlow } from '@/components/auth/OnboardingFlow.tsx';
import { requireAuthenticatedUser } from '@/lib/auth.ts';
import { getServerEnv } from '@/lib/env.ts';
import { canClaimPlayer } from '@/lib/security.ts';
import { getSupabaseAdmin } from '@/lib/supabase.ts';
import type { ClaimablePlayer } from '@/types/auth.ts';

export const metadata: Metadata = { title: 'Sumarte al grupo' };
export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const session = await requireAuthenticatedUser();
  if (session.player) redirect('/');

  // Beta cerrada: mientras BETA_INVITE_REQUIRED !== 'false' se sigue pidiendo
  // el código global del grupo (salvo ADMIN_EMAIL, que entra directo).
  const betaInviteRequired = getServerEnv().betaInviteRequired;
  const needsInviteCode = betaInviteRequired && !session.isAdmin;

  // Jugadores locales sin cuenta que se pueden reclamar (heredan historial).
  let claimable: ClaimablePlayer[] = [];
  try {
    const db = getSupabaseAdmin();
    const { data } = await db
      .from('players')
      .select('id, name, nickname, avatar_color, role, is_active, auth_user_id')
      .eq('is_active', true)
      .is('auth_user_id', null)
      .order('name', { ascending: true });
    claimable = (data ?? [])
      .filter((p) =>
        canClaimPlayer(
          { authUserId: p.auth_user_id ?? null, isActive: p.is_active, role: p.role ?? 'member' },
          session.isAdmin,
        ),
      )
      .map((p) => ({
        id: p.id,
        name: p.name,
        nickname: p.nickname ?? null,
        avatar_color: p.avatar_color ?? null,
      }));
  } catch {
    claimable = [];
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <OnboardingFlow
          claimable={claimable}
          needsInviteCode={needsInviteCode}
          defaultName={session.user.name}
          defaultEmail={session.user.email}
          defaultAvatarUrl={session.user.avatarUrl}
          onSubmit={linkPlayerAction}
        />
      </div>
    </main>
  );
}
