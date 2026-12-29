import SwiftUI

/// What a run's page offers once the run has ended: another go at one that went
/// wrong, and its conversation in a terminal on the Mac.
struct AutomationRunActions: View {
    @Environment(AppModel.self) private var model
    let job: AutomationJob
    let project: String
    let threads: [AutomationThread]
    let thread: AutomationThread
    let onRunAgain: () -> Void

    /// Continue in terminal was pressed, then its tab opened.
    @State private var continuing = false
    @State private var opened = false

    private var pending: Bool { model.automationPending.contains(model.automationKey(project, job.id)) }

    var body: some View {
        let again = automationOffersRunAgain(threads, thread)
        let goesOn = !thread.tail.terminalIn.isEmpty
        if again || goesOn {
            let blocked = again ? automationRunAgainBlocked(job, project) : nil
            VStack(alignment: .leading, spacing: 6) {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 10) { buttons(again: again, goesOn: goesOn, blocked: blocked) }
                    VStack(alignment: .leading, spacing: 8) { buttons(again: again, goesOn: goesOn, blocked: blocked) }
                }
                if let blocked {
                    Text(blocked).font(.caption).foregroundStyle(.secondary)
                }
                if opened {
                    Text("It goes on in a new tab in \(model.projectLabel(thread.tail.terminalIn)).")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .onChange(of: pending) { _, pending in
                guard continuing, !pending else { return }
                continuing = false
                guard case .ready = model.connection else { return }
                opened = model.automationError == nil
            }
        }
    }

    @ViewBuilder
    private func buttons(again: Bool, goesOn: Bool, blocked: String?) -> some View {
        if again {
            Button {
                Haptics.tap()
                onRunAgain()
            } label: {
                Label("Run again", systemImage: "arrow.clockwise").fixedSize()
            }
            .disabled(pending || blocked != nil)
        }
        if goesOn {
            Button {
                Haptics.tap()
                continuing = true
                model.continueAutomation(job, in: project, at: thread.tail.at)
            } label: {
                Label("Continue in terminal", systemImage: "terminal").fixedSize()
            }
            .disabled(pending)
            .accessibilityHint("Opens this conversation in a terminal on your computer")
        }
    }
}
