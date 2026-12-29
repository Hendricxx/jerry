import { useEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import {
  type TranscriptItem,
  formatClockTime,
  shouldAutoScroll,
} from '../lib/jarvisProtocol';

interface TranscriptFeedProps {
  items: TranscriptItem[];
  compact?: boolean;
}

export function TranscriptFeed({ items, compact = false }: TranscriptFeedProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const [showJumpButton, setShowJumpButton] = useState(false);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = shouldAutoScroll(el.scrollTop, el.scrollHeight, el.clientHeight);
    stickToBottomRef.current = atBottom;
    setShowJumpButton(!atBottom && items.length > 0);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [items]);

  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = true;
    setShowJumpButton(false);
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  if (items.length === 0) {
    if (compact) return null;
    return (
      <div
        data-testid="transcript-empty"
        className="rounded-2xl border border-[rgba(251,191,36,0.14)] bg-[#0A0602]/80 px-4 py-8 text-center"
      >
        <p className="text-[#FEF7EB] hud-text-sm font-medium mb-1">No conversation yet</p>
        <p className="text-[#B8A58C] hud-text-xs">
          User and JARVIS messages will stream here in chronological order.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full min-h-0 flex flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        role="log"
        aria-live="polite"
        aria-label="Live conversation transcript"
        data-testid={compact ? 'transcript-feed-compact' : 'transcript-feed'}
        className={`w-full overflow-y-auto hud-scroll space-y-2 pr-1 ${
          compact ? 'max-h-[126px]' : 'flex-1 min-h-[160px]'
        }`}
      >
        {items.map((item, idx) => {
          const isUser = item.role === 'user';
          const clock = formatClockTime(item.ts);
          return (
            <div
              key={`${item.ts}-${idx}`}
              data-role={item.role}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl border px-3 py-1.5 text-[12.5px] leading-snug ${
                  isUser
                    ? 'border-[rgba(251,191,36,0.34)] bg-[rgba(245,158,11,0.14)] text-[#FEF3C7]'
                    : 'border-[rgba(251,191,36,0.16)] bg-[#100904]/90 text-[#F3E8D8]'
                }`}
              >
                <div className="flex items-center gap-2 mb-0.5">
                  <span
                    className={`font-mono-hud text-[10.5px] font-semibold uppercase tracking-[0.06em] ${
                      isUser ? 'text-[#FBBF24]' : 'text-[#D6C3A8]'
                    }`}
                  >
                    {isUser ? 'You' : 'JARVIS'}
                  </span>
                  {clock && (
                    <span className="font-mono-hud text-[10px] text-[#8F7A60]">{clock}</span>
                  )}
                </div>
                <p className="whitespace-pre-wrap break-words">{item.text}</p>
              </div>
            </div>
          );
        })}
      </div>

      {showJumpButton && (
        <button
          type="button"
          onClick={jumpToLatest}
          data-testid="jump-latest-button"
          className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 h-7 rounded-full border border-[rgba(251,191,36,0.45)] bg-[#120A03]/95 text-[#FEF3C7] text-[11px] font-medium shadow-lg hover:bg-[rgba(245,158,11,0.22)] transition-colors cursor-pointer"
        >
          <ArrowDown className="w-3 h-3" />
          <span>Latest</span>
        </button>
      )}
    </div>
  );
}
