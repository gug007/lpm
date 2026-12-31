import { useEffect, useState } from "react";
import { DAILY_LIMITS, limitLabel, type GenerateOptions } from "../../generate";
import { useSpeechKeys } from "../../hooks/useSpeechKeys";
import { rowProps } from "../../settings-registry";
import { SettingsRow } from "../SettingsRow";
import { SettingsSection } from "../SettingsSection";
import { SettingsSelect } from "../SettingsSelect";
import { Toggle } from "../ui/Toggle";
import { GenerateApprovalRow } from "./GenerateApprovalRow";
import { GenerateKeyRow } from "./GenerateKeyRow";
import { GenerateSpeechRows } from "./GenerateSpeechRows";
import { GenerateUsageRow } from "./GenerateUsageRow";
import { useRowReach, useSettingsTarget } from "./settingsTarget";
import { VideoAnswersRow } from "./VideoAnswersRow";
import { useMachineWords } from "./useMachineWords";

// Settings › Images & speech: the keys `lpm generate` uses, when it asks first,
// and what it makes by default.
export function GeneratePane() {
  const { settings, update, commands } = useSettingsTarget();
  const has = useRowReach();
  const { thisComputer } = useMachineWords();
  const { keys, reload: loadKeys } = useSpeechKeys(commands.generate);
  const [options, setOptions] = useState<GenerateOptions | null>(null);

  useEffect(() => {
    commands.generate
      .options()
      .then(setOptions)
      .catch(() => setOptions(null));
  }, [commands]);

  const limit = settings.generateDailyLimit ?? options?.defaultLimit ?? 2;
  const limits = DAILY_LIMITS.includes(limit) ? DAILY_LIMITS : [...DAILY_LIMITS, limit];
  const imageModel = settings.generateImageModel ?? options?.defaultImageModel ?? "nano-banana";

  return (
    <>
      <SettingsSection
        title="Keys"
        description={`Each key stays on ${thisComputer}. Agents ask lpm for the file and never see the key.`}
      >
        <GenerateKeyRow
          id="generate.geminiKey"
          provider="gemini"
          placeholder="Paste key"
          saved={keys ? keys.gemini : null}
          onChange={loadKeys}
        />
        <GenerateKeyRow
          id="generate.openaiKey"
          provider="openai"
          placeholder="sk-…"
          saved={keys ? keys.openai : null}
          onChange={loadKeys}
        />
        <GenerateKeyRow
          id="generate.googleCloudKey"
          provider="google-cloud"
          placeholder="Paste key"
          saved={keys ? keys["google-cloud"] : null}
          onChange={loadKeys}
        />
      </SettingsSection>

      <SettingsSection title="When an agent asks">
        <GenerateApprovalRow />
        <SettingsRow {...rowProps("generate.dailyLimit")}>
          <SettingsSelect
            value={String(limit)}
            onChange={(e) => void update({ generateDailyLimit: Number(e.target.value) })}
            aria-label="Daily limit"
          >
            {limits.map((dollars) => (
              <option key={dollars} value={String(dollars)}>
                {limitLabel(dollars)}
              </option>
            ))}
          </SettingsSelect>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Defaults">
        <SettingsRow {...rowProps("generate.imageModel")}>
          <SettingsSelect
            value={imageModel}
            onChange={(e) => void update({ generateImageModel: e.target.value })}
            aria-label="Image model"
          >
            {(options?.imageModels ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {`${m.label} · ${m.provider}`}
              </option>
            ))}
          </SettingsSelect>
        </SettingsRow>
        <GenerateSpeechRows keys={keys} />
        <SettingsRow {...rowProps("generate.keepOutOfGit")}>
          <Toggle
            enabled={settings.generateKeepOutOfGit !== false}
            onChange={(on) => void update({ generateKeepOutOfGit: on })}
            aria-label="Keep generated/ out of Git"
          />
        </SettingsRow>
      </SettingsSection>

      {has("generate.videoAnswers") && (
        <SettingsSection title="Videos">
          <VideoAnswersRow />
        </SettingsSection>
      )}

      <SettingsSection title="Usage">
        <GenerateUsageRow />
      </SettingsSection>
    </>
  );
}
