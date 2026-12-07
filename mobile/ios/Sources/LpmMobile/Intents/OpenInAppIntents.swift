import AppIntents

/// "Talk to lpm": the app, with the Talk sheet up once the Mac can make plans.
struct TalkToLpmIntent: AppIntent {
    static let title: LocalizedStringResource = "Talk to lpm"
    static let description = IntentDescription("Say or type what to do, and lpm makes a plan for your computer to run.")
    static let openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AppDelegate.shared?.open(NotificationOpenTarget(serverId: nil, mac: .talk))
        return .result()
    }
}

/// A project on one of the phone's Macs, opened in the app.
struct OpenLpmProjectIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Project"
    static let description = IntentDescription("Open a project in lpm, with its tabs, changes and services.")
    static let openAppWhenRun = true

    @Parameter(title: "Project") var project: LpmProjectEntity

    static var parameterSummary: some ParameterSummary {
        Summary("Open \(\.$project)")
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        AppDelegate.shared?.open(NotificationOpenTarget(serverId: project.serverId, project: project.name,
                                                        terminal: nil))
        return .result()
    }
}

/// Where a Control Center control opens the app.
@MainActor
enum AppIntentPlaces {
    static func target(_ place: AppIntentPlace) -> NotificationOpenTarget? {
        switch place {
        case .talk: return NotificationOpenTarget(serverId: nil, mac: .talk)
        case .keepAwake: return NotificationOpenTarget(serverId: nil, mac: .keepAwake)
        case .agents: return firstWaiting()
        }
    }

    /// The tab of the agent that has waited on you longest; none, and the app just opens.
    private static func firstWaiting() -> NotificationOpenTarget? {
        let items = AgentWidgetStore.items(AgentWidgetStore.load())
        guard let item = items.first(where: { $0.row.state == .needsYou }) else { return nil }
        // A Mac too old to send a server id is known to the widget by its local id.
        let record = MacStore.loadRecords().first { ($0.serverId ?? $0.localId.uuidString) == item.macId }
        return NotificationOpenTarget(serverId: record?.serverId ?? item.macId, project: item.row.project,
                                      terminal: item.row.terminalId)
    }
}
