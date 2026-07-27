import { cn } from '@/lib/utils';

type ChatBotAvatarProps = {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  interactive?: boolean;
};

const sizeMap = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
  xl: 'h-14 w-14',
};

/** Polished BiteBot mark — headset + friendly face. */
const ChatBotAvatar = ({ size = 'md', className, interactive }: ChatBotAvatarProps) => (
  <div
    className={cn(
      'relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-[#ff7a3d] via-[#f05a28] to-[#d92d3a]',
      'ring-1 ring-white/30 shadow-md shadow-orange-900/25',
      sizeMap[size],
      interactive && 'transition-transform duration-200 hover:scale-110 hover:rotate-2',
      className,
    )}
    aria-hidden
  >
    <svg viewBox="0 0 64 64" className="h-full w-full p-[18%]" fill="none">
      {/* soft glow */}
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
      <rect x="12" y="28" width="9" height="14" rx="4.5" className="fill-white" />
      <rect x="43" y="28" width="9" height="14" rx="4.5" className="fill-white" />
      {/* face */}
      <circle cx="32" cy="36" r="11" className="fill-white" />
      {/* eyes */}
      <circle cx="28" cy="35" r="1.8" className="fill-[#f05a28]">
        {interactive ? (
          <animate
            attributeName="ry"
            values="1.8;1.8;0.3;1.8;1.8"
            keyTimes="0;0.42;0.48;0.54;1"
            dur="3.2s"
            repeatCount="indefinite"
          />
        ) : null}
      </circle>
      <circle cx="36" cy="35" r="1.8" className="fill-[#f05a28]">
        {interactive ? (
          <animate
            attributeName="ry"
            values="1.8;1.8;0.3;1.8;1.8"
            keyTimes="0;0.42;0.48;0.54;1"
            dur="3.2s"
            repeatCount="indefinite"
          />
        ) : null}
      </circle>
      {/* smile */}
      <path
        d="M27.5 39.5c1.4 1.6 3.2 2.2 4.5 2.2s3.1-.6 4.5-2.2"
        stroke="#f05a28"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      {/* mic boom */}
      <path
        d="M16.5 40c2 6 7 9 15.5 9"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.9"
      />
      <circle cx="32" cy="49" r="2.2" className="fill-white" />
    </svg>
  </div>
);

export default ChatBotAvatar;
