import ActivityKit
import SwiftUI
import WidgetKit

/// One Mac's agents at work, on the Lock Screen and in the Dynamic Island. The
/// content arrives sealed — from the Mac through the relay, or from the app — and
/// is opened here with the push key the app shares with its extensions.
struct AgentLiveActivity: Widget {
    private static let card = Color(red: 30 / 255, green: 30 / 255, blue: 32 / 255).opacity(0.94)

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: AgentActivityAttributes.self) { context in
            let snapshot = LiveSnapshot.open(blob: context.state.blob)
            AgentLiveLockScreen(macName: context.attributes.shownName, serverId: context.attributes.serverId,
                                snapshot: snapshot, stale: context.isStale)
                .activityBackgroundTint(Self.card)
                .activitySystemActionForegroundColor(.white)
                .widgetURL(link(snapshot?.lead, context.attributes))
        } dynamicIsland: { context in
            let snapshot = LiveSnapshot.open(blob: context.state.blob)
            let lead = snapshot?.lead
            return DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) {
                    AgentLiveLockScreen(macName: context.attributes.shownName, serverId: context.attributes.serverId,
                                        snapshot: snapshot, stale: context.isStale)
                        .padding(.horizontal, -8)
                }
            } compactLeading: {
                if let lead {
                    HStack(spacing: 4) {
                        AgentStateMark(state: lead.agentState, size: 11)
                        Text(lead.tabName)
                            .font(.system(size: 13, weight: .semibold))
                            .lineLimit(1)
                            .agentWidgetTone(lead.agentState)
                    }
                    .frame(maxWidth: 110, alignment: .leading)
                    .outOfDate(context.isStale)
                }
            } compactTrailing: {
                if let lead {
                    AgentLiveElapsed(agent: lead, asOf: context.isStale ? snapshot?.heardAt : nil)
                        .font(.system(size: 13))
                        .foregroundStyle(.secondary)
                        .frame(width: 44, alignment: .trailing)
                        .outOfDate(context.isStale)
                }
            } minimal: {
                Group {
                    if let lead, lead.agentState != .working {
                        AgentStateMark(state: lead.agentState, size: 12)
                    } else {
                        Circle().fill(AgentSweep.still).frame(width: 9, height: 9)
                    }
                }
                .outOfDate(context.isStale)
            }
            .widgetURL(link(lead, context.attributes))
        }
    }

    private func link(_ lead: LiveSnapshot.Agent?, _ attributes: AgentActivityAttributes) -> URL? {
        guard let lead else { return nil }
        return AgentWidgetLink.url(macId: attributes.serverId, project: lead.project,
                                   terminalId: lead.terminalId.isEmpty ? nil : lead.terminalId)
    }
}

private extension AgentActivityAttributes {
    /// Names read once per Mac, since every update redraws both presentations.
    private static var savedNames: [String: String] = [:]

    /// The Mac's name as the phone shows it. One its Mac started carries none, so
    /// nothing about the Mac crosses the relay readable: the name the Agents
    /// widget last saw stands in.
    var shownName: String {
        if !macName.isEmpty { return macName }
        if let name = Self.savedNames[serverId] { return name }
        guard let name = AgentWidgetStore.load().first(where: { $0.id == serverId })?.name else { return "lpm" }
        Self.savedNames[serverId] = name
        return name
    }
}
