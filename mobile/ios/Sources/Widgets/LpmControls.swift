import AppIntents
import SwiftUI
import WidgetKit

/// Control Center, the Lock Screen and the Action button: Talk.
@available(iOS 18.0, *)
struct TalkControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "cx.lpm.mobile.control.talk") {
            ControlWidgetButton(action: OpenLpmIntent(.talk)) {
                Label("Talk", systemImage: "waveform")
            }
        }
        .displayName("Talk")
        .description("Say or type what to do, and lpm makes a plan for your Mac to run.")
    }
}

/// Opens Keep awake on the Mac lpm last had open.
@available(iOS 18.0, *)
struct KeepAwakeControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "cx.lpm.mobile.control.keepAwake") {
            ControlWidgetButton(action: OpenLpmIntent(.keepAwake)) {
                Label("Keep awake", systemImage: "cup.and.saucer.fill")
            }
        }
        .displayName("Keep awake")
        .description("Keep your Mac from sleeping, or let it sleep again.")
    }
}

/// How many agents need you, opening the one that has waited longest.
@available(iOS 18.0, *)
struct AgentsControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: AgentWidgetStore.controlKind, provider: AgentsControlProvider()) { counts in
            ControlWidgetButton(action: OpenLpmIntent(.agents)) {
                Label {
                    Text("Agents")
                    Text(counts.line)
                } icon: {
                    Image(systemName: counts.needsYou > 0 ? "bell.fill" : "bell")
                }
            }
        }
        .displayName("Agents")
        .description("How many agents need you. Opens the one that has waited longest.")
    }
}

@available(iOS 18.0, *)
struct AgentsControlProvider: ControlValueProvider {
    var previewValue: AgentCounts { AgentCounts(needsYou: 1, working: 2) }

    func currentValue() async throws -> AgentCounts {
        AgentCounts(AgentWidgetStore.load())
    }
}
