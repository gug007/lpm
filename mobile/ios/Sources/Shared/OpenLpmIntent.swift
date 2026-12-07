import AppIntents

/// Where a Control Center control opens the app.
enum AppIntentPlace: String, AppEnum {
    case talk, keepAwake, agents

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Place"
    static let caseDisplayRepresentations: [AppIntentPlace: DisplayRepresentation] = [
        .talk: "Talk",
        .keepAwake: "Keep awake",
        .agents: "Agents",
    ]
}

/// Opens the app at one of its places. A control's action: the system runs it in
/// the app, which it brings to the front, so it lives in both the app and the
/// widget extension.
struct OpenLpmIntent: AppIntent {
    static let title: LocalizedStringResource = "Open lpm"
    static let isDiscoverable = false
    static let openAppWhenRun = true

    @Parameter(title: "Place") var place: AppIntentPlace

    init() {}

    init(_ place: AppIntentPlace) {
        self.place = place
    }

    /// Set by the app as it launches, since the intent runs in its process.
    @MainActor static var handler: (@MainActor (AppIntentPlace) -> Void)?

    @MainActor
    func perform() async throws -> some IntentResult {
        Self.handler?(place)
        return .result()
    }
}
