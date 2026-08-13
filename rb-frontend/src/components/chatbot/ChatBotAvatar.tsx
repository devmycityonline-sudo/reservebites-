import { cn } from '@/lib/utils';

type ChatBotAvatarProps = {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  /** Enables floating, blink, smile, and glow motion. */
  interactive?: boolean;
};

const sizeMap = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
  xl: 'h-14 w-14',
};

/** Polished BiteBot mark — headset + friendly face with idle animation. */
const ChatBotAvatar = ({ size = 'md', className, interactive }: ChatBotAvatarProps) => (
  <div
    className={cn(
      'bitebot-avatar relative shrink-0 overflow-visible rounded-2xl',
      sizeMap[size],
      interactive && 'bitebot-avatar--live',
      className,
    )}
    aria-hidden
  >
    {/* Soft outer glow */}
    {interactive ? (
      <span className="bitebot-avatar__glow pointer-events-none absolute -inset-1 rounded-[1.15rem] bg-[#f05a28]/35 blur-md" />
    ) : null}

    <div
      className={cn(
        'relative h-full w-full overflow-hidden rounded-2xl bg-gradient-to-br from-[#ff7a3d] via-[#f05a28] to-[#d92d3a]',
        'ring-1 ring-white/30 shadow-md shadow-orange-900/25',
        interactive && 'transition-transform duration-200 hover:scale-110 hover:rotate-2',
      )}
    >
      {/* Shimmer sweep */}
      {interactive ? <span className="bitebot-avatar__shine pointer-events-none absolute inset-0" /> : null}

      <svg viewBox="0 0 64 64" className="relative h-full w-full p-[18%]" fill="none">
        <circle cx="32" cy="34" r="22" className="fill-white/10" />

        {/* headset band */}
        <path
          d="M18 30c0-10 6.5-16 14-16s14 6 14 16"
          stroke="white"
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
          opacity="0.95"
        />

        {/* ear cups */}
        <g className={interactive ? 'bitebot-avatar__ears' : undefined}>
          <rect x="12" y="28" width="9" height="14" rx="4.5" className="fill-white" />
          <rect x="43" y="28" width="9" height="14" rx="4.5" className="fill-white" />
        </g>

        {/* face */}
        <g className={interactive ? 'bitebot-avatar__face' : undefined}>
          <circle cx="32" cy="36" r="11" className="fill-white" />

          {/* eyes */}
          <ellipse cx="28" cy="35" rx="1.8" ry="1.8" className="fill-[#f05a28] bitebot-avatar__eye" />
          <ellipse cx="36" cy="35" rx="1.8" ry="1.8" className="fill-[#f05a28] bitebot-avatar__eye" />

          {/* cheek blush */}
          {interactive ? (
            <>
              <circle cx="24.5" cy="39" r="1.6" className="fill-[#f05a28]/25 bitebot-avatar__blush" />
              <circle cx="39.5" cy="39" r="1.6" className="fill-[#f05a28]/25 bitebot-avatar__blush" />
            </>
          ) : null}

          {/* smile */}
          <path
            className={interactive ? 'bitebot-avatar__smile' : undefined}
            d="M27.5 39.5c1.4 1.6 3.2 2.2 4.5 2.2s3.1-.6 4.5-2.2"
            stroke="#f05a28"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
        </g>

        {/* mic boom */}
        <g className={interactive ? 'bitebot-avatar__mic' : undefined}>
          <path
            d="M16.5 40c2 6 7 9 15.5 9"
            stroke="white"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.9"
          />
          <circle cx="32" cy="49" r="2.2" className="fill-white" />
          {interactive ? (
            <circle
              cx="32"
              cy="49"
              r="3.4"
              className="stroke-white/70 bitebot-avatar__mic-ping"
              fill="none"
              strokeWidth="1"
            />
          ) : null}
        </g>
      </svg>
    </div>
  </div>
);

export default ChatBotAvatar;
