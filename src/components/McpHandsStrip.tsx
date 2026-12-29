import { Server, Wrench } from 'lucide-react';
import { type McpServerStatus, getRiskBadgeStyle } from '../lib/jarvisProtocol';

interface McpHandsStripProps {
  servers: McpServerStatus[];
  builtinCount: number;
}

export function McpHandsStrip({ servers, builtinCount }: McpHandsStripProps) {
  return (
    <div
      data-testid="mcp-hands-panel"
      className="space-y-2.5 pt-3 border-t border-[rgba(251,191,36,0.14)] shrink-0"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display font-semibold text-[#FEF7EB] text-[13.5px]">
          Connected MCP Hands
        </h3>
        <span
          data-testid="builtin-tools-count"
          className="inline-flex items-center gap-1 font-mono-hud text-[11px] text-[#FDE68A]"
        >
          <Wrench className="w-3 h-3 text-[#FBBF24]" />
          <span>{builtinCount} built-in</span>
        </span>
      </div>

      {servers.length === 0 ? (
        <div
          data-testid="mcp-empty-state"
          className="rounded-xl border border-[rgba(251,191,36,0.16)] bg-[#0A0602]/80 px-3 py-2.5 text-[12px] text-[#B8A58C] leading-snug"
        >
          Built-in safe tools active — enable servers in{' '}
          <code className="font-mono-hud text-[11px] text-[#FDE68A]">mcp_servers.json</code>.
        </div>
      ) : (
        <ul className="space-y-1.5 max-h-[120px] overflow-y-auto hud-scroll pr-1">
          {servers.map((server) => {
            const style = getRiskBadgeStyle(server.risk);
            return (
              <li
                key={server.name}
                data-testid={`mcp-server-${server.name}`}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[rgba(251,191,36,0.24)] bg-[rgba(245,158,11,0.08)]"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Server className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                  <span className="text-[12.5px] font-medium text-[#FEF7EB] truncate">
                    {server.name}
                  </span>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-hud text-[11px] text-[#D6C3A8]">
                    {server.tools} {server.tools === 1 ? 'tool' : 'tools'}
                  </span>
                  <span
                    className="font-mono-hud text-[10.5px] px-1.5 py-0.5 rounded-full border uppercase"
                    style={{
                      color: style.color,
                      borderColor: style.border,
                      backgroundColor: style.bg,
                    }}
                  >
                    {server.risk}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
