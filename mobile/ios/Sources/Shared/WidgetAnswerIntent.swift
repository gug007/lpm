import AppIntents
import Foundation

/// An option pressed on the Agents widget. The system runs it in the app, behind the
/// Home Screen, which sends it the way a notification's button does; like those, it
/// needs the phone unlocked.
struct WidgetAnswerIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Answer the Agent"
    static let isDiscoverable = false
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @Parameter(title: "Answer") var answer: String

    init() {}

    init(_ answer: AgentWidgetAnswer) {
        self.answer = answer.encoded
    }

    /// Set by the app as it launches, since the intent runs in its process.
    @MainActor static var handler: (@MainActor (AgentWidgetAnswer) async -> Void)?

    func perform() async throws -> some IntentResult {
        if let answer = AgentWidgetAnswer(encoded: answer), let handler = await Self.handler { await handler(answer) }
        return .result()
    }
}

/// The same press while lpm Link locks itself: it opens the app, which sends the answer
/// once its owner has unlocked it.
struct WidgetAnswerUnlockIntent: AppIntent {
    static let title: LocalizedStringResource = "Unlock and Answer the Agent"
    static let isDiscoverable = false
    static let openAppWhenRun = true

    @Parameter(title: "Answer") var answer: String

    init() {}

    init(_ answer: AgentWidgetAnswer) {
        self.answer = answer.encoded
    }

    @MainActor static var handler: (@MainActor (AgentWidgetAnswer) -> Void)?

    @MainActor
    func perform() async throws -> some IntentResult {
        if let answer = AgentWidgetAnswer(encoded: answer) { Self.handler?(answer) }
        return .result()
    }
}

extension AgentWidgetAnswer {
    var encoded: String {
        (try? JSONEncoder().encode(self)).flatMap { String(data: $0, encoding: .utf8) } ?? ""
    }

    init?(encoded: String) {
        guard let answer = try? JSONDecoder().decode(Self.self, from: Data(encoded.utf8)) else { return nil }
        self = answer
    }
}
