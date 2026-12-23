import BackgroundTasks
import SwiftUI

/// Sends the prompts kept for Macs that were away: whenever the app comes back or the
/// link does, and now and then from the background, as often as iOS lets it.
struct KeptPromptsSender: View {
    /// In BGTaskSchedulerPermittedIdentifiers.
    static let refresh = "cx.lpm.mobile.prompts"

    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        Color.clear
            .onChange(of: scenePhase, initial: true) { _, phase in
                switch phase {
                case .active: Task { await model.sendKeptPrompts() }
                case .background: Self.schedule(for: model)
                default: break
                }
            }
            .onChange(of: model.link.isReady) { _, ready in
                if ready { Task { await model.sendKeptPrompts() } }
            }
    }

    /// Ask iOS for a moment in the background, while there's a prompt to send in it.
    static func schedule(for model: AppModel) {
        guard !model.outbox.waiting.isEmpty else {
            BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: refresh)
            return
        }
        let request = BGAppRefreshTaskRequest(identifier: refresh)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 5 * 60)
        try? BGTaskScheduler.shared.submit(request)
    }
}
