import SwiftUI

/// The page's one action, pinned under the list so it stays in reach however far
/// the history scrolls: stop what runs, start it, or turn it back on.
struct AutomationRunBar: View {
    @Environment(AppModel.self) private var model
    let job: AutomationJob
    let project: String

    private var pending: Bool { model.automationPending.contains(model.automationKey(project, job.id)) }

    var body: some View {
        let stop = automationStopChoice(job, project: project, label: model.projectLabel)
        Button {
            Haptics.tap()
            if job.running {
                model.stopAutomation(job, in: stop?.project)
            } else if job.enabled {
                model.runAutomation(job)
            } else {
                model.setAutomationEnabled(job, enabled: true)
            }
        } label: {
            HStack(spacing: 8) {
                if pending {
                    ProgressView().controlSize(.small).tint(.white)
                } else {
                    Image(systemName: job.running ? "stop.fill" : job.enabled ? "play.fill" : "power")
                }
                Text(stop?.label ?? automationRunBarTitle(job, label: model.projectLabel)).fontWeight(.semibold)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.borderedProminent)
        .controlSize(.large)
        .tint(job.running ? .red : .accentColor)
        .disabled(pending || stop?.disabled == true || (job.enabled && !job.valid)
            || (!job.running && job.enabled && !job.canRunNow))
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 6)
        .background(.bar)
    }
}

extension AutomationJob {
    /// A question waiting for its answer holds the next run back, and so does the
    /// copy the last one left.
    var canRunNow: Bool { !held && !openTargets.isEmpty }
}

/// What the bar does. An older Mac doesn't say which projects a run is in.
func automationRunBarTitle(_ job: AutomationJob, label: (String) -> String) -> String {
    if job.running { return job.runningCount > 1 ? "Stop \(job.runningCount) runs" : "Stop run" }
    if !job.enabled { return "Turn on" }
    guard job.runsIn.count > 1 else { return "Run now" }
    let open = job.openTargets
    if open.count == 1 { return "Run in \(label(open[0]))" }
    return "Run in \(open.isEmpty ? job.runsIn.count : open.count) projects"
}
