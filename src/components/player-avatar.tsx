/** Avatar de jugador: iniciales sobre su color. */
import { cn, initials } from '../lib/utils.ts';

export function PlayerAvatar({
  name,
  color,
  size = 'md',
}: {
  name: string;
  color: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizes = {
    sm: 'size-7 text-[10px]',
    md: 'size-9 text-xs',
    lg: 'size-14 text-lg',
  } as const;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold text-white ring-1 ring-white/25',
        sizes[size],
      )}
      style={{ backgroundColor: color ?? '#64748b' }}
    >
      {initials(name)}
    </span>
  );
}
