import SwiftUI

/// The runs going now, on the automation's page: the one here with what it has said
/// lately and how to open it or step in, and where else it runs.
struct AutomationLiveSection: View {
    @Environment(AppModel.self) private var model
    let job: AutomationJob
    let project: String
    let onOpen: () -> Void

    var body: some View {
        let key = model.automationKey(project, job.id)
        let here = job.runHere(project)
        let several = (job.liveRuns?.count ?? 0) > 1
        let takesOver = here.running && !here.stopping && !here.takeOverIn.isEmpty
        Section {
            if let runs = job.liveRuns, several || !here.running || here.stopping {
                TimelineView(.periodic(from: .now, by: 60)) { context in
                    Text(automationRunsTitle(project, runs, now: context.date, label: model.projectLabel))
                        .font(.subheadline.weight(.medium))
                }
            }
            if here.running {
                if let note = here.stopping ? automationStoppingNote(here, runKind: job.runKind)
                    : automationRunPlaceText(here) {
                    Text(note)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .lineLimit(here.stopping ? nil : 2)
                }
                // Above the output, which grows while the run streams, so it stays put.
                Button(action: onOpen) {
                    HStack {
                        Text("Open the run").foregroundStyle(.primary)
                        Spacer()
                        Image(systemName: "chevron.right")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(.tertiary)
                    }
                }
                let live = model.automationLiveOutput[key]?.text ?? ""
                if !here.stopping || !live.isEmpty {
                    AutomationLiveTail(text: live, command: job.runKind == "cmd")
                }
                ForEach(job.runningRunAsks(in: project)) { ask in
                    AutomationAskCard(ask: ask, project: ask.project, jobId: job.id, framed: false)
                        .id(ask.id)
                }
                if takesOver {
                    Button("Take over in terminal") { model.takeOverAutomation(job, in: here.takeOverIn) }
                        .disabled(model.automationPending.contains(key))
                }
                if several {
                    Button("Stop in \(model.projectLabel(project))", role: .destructive) {
                        Haptics.tap()
                        model.stopAutomation(job, in: project)
                    }
                    .disabled(here.stopping || model.automationPending.contains(key))
                }
            }
        } header: {
            Text("Live output")
        } footer: {
            if takesOver {
                Text("Taking over stops this run and carries it on in a terminal.")
            }
        }
    }
}
