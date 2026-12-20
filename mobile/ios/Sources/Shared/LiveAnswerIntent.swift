import AppIntents

/// Allow, Deny or "Don't ask again" on the Live Activity, for the permission
/// prompt its first agent waits on. The system runs it in the app, which sends it
/// the way a notification's buttons go; like those, it needs the phone unlocked.
struct LiveAnswerIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Answer the Agent"
    static let isDiscoverable = false
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @Parameter(title: "Mac") var serverId: String
    @Parameter(title: "Project") var project: String
    @Parameter(title: "Project Name") var projectLabel: String
    @Parameter(title: "Tab") var terminal: String
    @Parameter(title: "Terminal") var terminalId: String
    @Parameter(title: "Report") var key: String
    @Parameter(title: "Reported At") var ts: Int
    /// Buttons drawn before "Don't ask again" carry only this.
    @Parameter(title: "Allow") var allow: Bool
    /// The `AgentAnswerAction` the button sends.
    @Parameter(title: "Answer", default: "") var action: String
    @Parameter(title: "Dialog") var dialog: String
    @Parameter(title: "Choice") var option: String

    init() {}

    init(serverId: String, agent: LiveSnapshot.Agent, ask: AgentAlertDialog, action: AgentAnswerAction) {
        self.serverId = serverId
        project = agent.project
        projectLabel = agent.projectLabel
        terminal = agent.terminal
        terminalId = agent.terminalId
        key = agent.key
        ts = agent.since
        allow = action != .deny
        self.action = action.rawValue
        dialog = ask.id
        option = action == .always ? ask.always?.key ?? "" : ask.allowKey
    }

    /// Set by the app as it launches, since the intent runs in its process.
    @MainActor static var handler: (@MainActor (LiveAnswerIntent) async -> Void)?

    func perform() async throws -> some IntentResult {
        if let handler = await Self.handler { await handler(self) }
        return .result()
    }
}
