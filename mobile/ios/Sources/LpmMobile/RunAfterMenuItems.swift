import SwiftUI

/// The top of an action's menu: Run After…, or while the action waits, what it
/// waits for with Run Now, Wait for Something Else… and Don't Run.
struct RunAfterMenuItems: View {
    let action: Action
    let wait: RunAfterWait?
    let onPick: () -> Void
    let onRunNow: (RunAfterWait) -> Void
    let onDontRun: () -> Void

    var body: some View {
        Section {
            if let wait {
                let detail = detail(wait)
                if detail.isEmpty {
                    Button {} label: {
                        Label("Runs after \(wait.label)", systemImage: "clock")
                    }
                    .disabled(true)
                } else {
                    Button {} label: {
                        Label("Runs after \(wait.label)", systemImage: "clock")
                        Text(detail)
                    }
                    .disabled(true)
                }
                Button { onRunNow(wait) } label: {
                    Label("Run Now", systemImage: "play.fill")
                }
                Button(action: onPick) {
                    Label("Wait for Something Else…", systemImage: "clock")
                }
                Button(action: onDontRun) {
                    Label("Don't Run", systemImage: "xmark")
                }
            } else {
                Button(action: onPick) {
                    Label("Run After…", systemImage: "clock")
                }
            }
        }
    }

    private func detail(_ wait: RunAfterWait) -> String {
        [wait.now, action.choicesText(wait.inputValues)].filter { !$0.isEmpty }.joined(separator: " · ")
    }
}
