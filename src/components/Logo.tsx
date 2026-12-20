import { cn } from '@/lib/utils'

/** Logo Asaka: huruf A di dalam kotak bersudut, garis gradasi aksen. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 64 64' className={cn('h-7 w-7', className)} aria-hidden>
      <defs>
        <linearGradient id='asaka-logo' x1='0' y1='0' x2='1' y2='1'>
          <stop offset='0' stopColor='hsl(var(--primary))' />
          <stop offset='1' stopColor='hsl(var(--primary) / 0.65)' />
        </linearGradient>
      </defs>
      <rect width='64' height='64' rx='14' className='fill-background' />
      <rect x='4' y='4' width='56' height='56' rx='11' fill='none' stroke='url(#asaka-logo)' strokeWidth='2' />
      <path d='M20 46L32 18l12 28' fill='none' stroke='url(#asaka-logo)' strokeWidth='5' strokeLinecap='round' strokeLinejoin='round' />
      <path d='M25 37h14' stroke='url(#asaka-logo)' strokeWidth='5' strokeLinecap='round' />
    </svg>
  )
}
