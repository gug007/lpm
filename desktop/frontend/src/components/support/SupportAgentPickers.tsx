import type { SupportAgent } from "../../support/useSupportAgent";
import { AI_CLI_OPTIONS, aiModelLabel, aiModels, type AICLI } from "../../types";
import { isAgentSessionProvider } from "../../agentSession";
import { agentLabel } from "../../aiLimit";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { SupportPicker, type SupportPickerItem } from "./SupportPicker";

const YOUR_DEFAULT = "Your default";

export function SupportAgentPickers({ agent, locked }: { agent: SupportAgent; locked?: boolean }) {
  const { cli, model, installed, saved } = agent;
  const agents: SupportPickerItem[] = AI_CLI_OPTIONS.map((o) => {
    const here = !installed || !!installed[o.value];
    return {
      value: o.value,
      label: o.label,
      leading: <AgentGlyph agent={o.value} size={15} />,
      badge: o.value === saved.cli ? YOUR_DEFAULT : undefined,
      note: !here ? "Not installed" : isAgentSessionProvider(o.value) ? undefined : "Terminal only",
      disabled: !here,
    };
  });
  const models: SupportPickerItem[] = aiModels(cli).map((m) => ({
    value: m.value,
    label: m.label,
    badge: cli === saved.cli && m.value === saved.model ? YOUR_DEFAULT : undefined,
  }));
  const name = agentLabel(cli);

  return (
    <>
      <SupportPicker
        label="Agent"
        heading="AGENT"
        items={agents}
        selected={cli}
        onSelect={(value) => agent.pick(value as AICLI)}
        footnote="Starts with your default from Settings › Agents. Runs on your own sign-in and plan."
        disabled={locked}
        trigger={
          <>
            <AgentGlyph agent={cli} size={14} />
            <span className="text-[var(--text-primary)]">{name}</span>
          </>
        }
      />
      {models.length > 1 && (
        <SupportPicker
          label="Model"
          heading={
            <>
              MODEL <span className="font-normal tracking-normal">· {name}</span>
            </>
          }
          items={models}
          selected={model}
          onSelect={(value) => agent.pick(cli, value)}
          align="right"
          width={232}
          disabled={locked}
          trigger={<span className="text-[var(--text-muted)]">{model ? aiModelLabel(cli, model) : "Default"}</span>}
        />
      )}
    </>
  );
}
