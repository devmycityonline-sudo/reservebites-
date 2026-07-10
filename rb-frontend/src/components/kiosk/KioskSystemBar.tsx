import { LogOut, Wifi } from 'lucide-react';

type KioskSystemBarProps = {
  kioskName: string;
  deviceOnline: boolean;
  lastHeartbeat: Date | null;
  onExit: () => void;
  dark?: boolean;
};

export function KioskSystemBar({
  kioskName,
  deviceOnline,
  lastHeartbeat,
  onExit,
  dark = false,
}: KioskSystemBarProps) {
  return (
    <div
      className={`flex h-10 shrink-0 items-center justify-between px-3 sm:px-5 text-[11px] font-semibold z-50 ${
        dark ? 'bg-black/40 text-white backdrop-blur-md' : 'bg-[#1A1A1A] text-white'
      }`}
    >
      <button
        type="button"
        onClick={onExit}
        className="flex items-center gap-1.5 rounded-full px-2.5 py-1 transition hover:bg-white/10"
      >
        <LogOut className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Exit kiosk</span>
      </button>

      <span className="truncate text-white/70 max-w-[40%] text-center">{kioskName}</span>

      <div className="flex items-center gap-1.5 shrink-0">
        <Wifi className={`h-3.5 w-3.5 ${deviceOnline ? 'text-green-400' : 'text-red-400'}`} />
        <span className={deviceOnline ? 'text-green-400' : 'text-red-400'}>
          {deviceOnline ? 'Online' : 'Offline'}
        </span>
        {lastHeartbeat ? (
          <span className="hidden sm:inline text-white/40">
            · {lastHeartbeat.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        ) : null}
      </div>
    </div>
  );
}
