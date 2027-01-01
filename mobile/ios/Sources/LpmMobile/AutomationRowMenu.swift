import SwiftUI

/// What a row's long press offers, in the desktop menu's order.
struct AutomationRowMenu: View {
    @Environment(AppModel.self) private var model
    let job: AutomationJob
    var project: String?
    let onEdit: () -> Void
    let onDuplicate: () -> Void
    let onRemove: () -> Void

    var body: some View {
        if job.running {
            Button { model.stopAutomation(job) } label: { Label("Stop", systemImage: "stop.fill") }
                .disabled(job.isStopping)
        } else {
            Button { model.runAutomation(job) } label: { Label("Run now", systemImage: "play.fill") }
                .disabled(!job.valid || !job.enabled || !job.canRunNow)
        }
        Button(action: onEdit) { Label("Edit", systemImage: "pencil") }
        if job.valid {
            Button(action: onDuplicate) { Label("Duplicate", systemImage: "plus.square.on.square") }
        }
        Divider()
        if job.unread > 0 {
            Button { model.markAutomationSeen(job) } label: { Label("Mark read", systemImage: "envelope.open") }
        }
        if let next = model.automationSkip(job, project: project) {
            let skipped = next.skips != nil
            Button { model.skipAutomationRun(job, skip: !skipped) } label: {
                Text(skipped ? "Don't skip" : "Skip next run")
                Text(next.skipTime())
                Image(systemName: skipped ? "arrow.uturn.backward" : "forward.end")
            }
        }
        if job.valid, job.hasOnOffSwitch {
            Button {
                model.setAutomationEnabled(job, enabled: !job.enabled)
            } label: {
                Label(job.enabled ? "Turn off" : "Turn on", systemImage: "power")
            }
        }
        if job.source != "repo" {
            Divider()
            Button(role: .destructive, action: onRemove) { Label("Remove…", systemImage: "trash") }
        }
    }
}
