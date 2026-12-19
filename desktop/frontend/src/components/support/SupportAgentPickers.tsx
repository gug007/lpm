import type { SupportAgent } from "../../support/useSupportAgent";
import { AI_CLI_OPTIONS, type AICLI } from "../../types";
import { isAgentSessionProvider } from "../../agentSession";
import { agentLabel } from "../../aiLimit";
import { switchableCLI } from "../../agentModelSwitch";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { SupportModelButton } from "./SupportModelButton";
import { SupportPicker, type SupportPickerItem } from "./SupportPicker";

export function SupportAgentPickers({ agent, locked }: { agent: SupportAgent; locked?: boolean }) {
  const { cli, installed, saved } = agent;
  const switchable = switchableCLI(cli);
  const agents: SupportPickerItem[] = AI_CLI_OPTIONS.map((o) => {
    const here = !installed || !!installed[o.value];
    return {
      value: o.value,
      label: o.label,
      leading: <AgentGlyph agent={o.value} size={15} />,
      badge: o.value === saved.cli ? "Your default" : undefined,
      note: !here ? "Not installed" : isAgentSessionProvider(o.value) ? undefined : "Terminal only",
      disabled: !here,
    };
  });

  return (
    <>
      <SupportPicker
        label="Agent"
        heading="AGENT"
        items={agents}
        selected={cli}
        onSelect={(value) => agent.pick({ cli: value as AICLI })}
        footnote="Starts with your default from Settings › Agents. Runs on your own sign-in and plan."
        disabled={locked}
        trigger={
          <>
            <AgentGlyph agent={cli} size={14} />
            <span className="text-[var(--text-primary)]">{agentLabel(cli)}</span>
          </>
        }
      />
      {switchable && <SupportModelButton key={switchable} cli={switchable} agent={agent} disabled={locked} />}
    </>
  );
}
