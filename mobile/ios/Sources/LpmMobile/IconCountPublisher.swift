import SwiftUI

/// Keeps the app icon's number in step with the live Mac, once a burst of status
/// changes has settled and again on leaving the app, the last it hears of the Mac.
struct IconCountPublisher: View {
    let mac: AgentWidgetMac?
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        let count = model.iconCount(mac)
        Color.clear
            .task(id: count) {
                guard let count else { return }
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                guard !Task.isCancelled else { return }
                await publish(count)
            }
            .onChange(of: model.countsOnIcon, initial: true) { _, on in AgentIconCount.turn(on: on) }
            .onChange(of: scenePhase) { _, phase in
                guard phase == .inactive, let count else { return }
                // iOS kills an app it suspends with the file locked.
                let hold = BackgroundHold("lpm.icon-count")
                hold.on = true
                Task {
                    await publish(count)
                    hold.on = false
                }
            }
    }

    private func publish(_ count: AppModel.IconCount) async {
        await Task.detached(priority: .utility) {
            AgentIconCount.publish(count.waiting, on: count.macId)
        }.value
    }
}
