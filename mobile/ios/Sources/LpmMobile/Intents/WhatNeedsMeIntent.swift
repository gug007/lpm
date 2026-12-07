import AppIntents
import UIKit

/// "What needs me in lpm": the agents waiting on you, then the rest counted, read
/// from what the phone last heard of each Mac. No connection is made.
struct WhatNeedsMeIntent: AppIntent {
    static let title: LocalizedStringResource = "What Needs Me"
    static let description = IntentDescription("Hear which agents need you, and how many are working or finished.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        // With the app lock on, a locked phone says no more than its notifications would.
        if UserDefaults.standard.bool(forKey: AppLock.enabledKey), !UIApplication.shared.isProtectedDataAvailable {
            let text = "Unlock your \(ThisDevice.noun) to hear your agents."
            return .result(value: text, dialog: IntentDialog(stringLiteral: text))
        }
        let labels = FocusProjects.all()
        let text = AgentsSpoken.summary(macs: AgentWidgetStore.load(),
                                        label: { labels[$0].flatMap { $0.isEmpty ? nil : $0 } ?? $0 },
                                        now: Int(Date().timeIntervalSince1970 * 1000))
        return .result(value: text, dialog: IntentDialog(stringLiteral: text))
    }
}
