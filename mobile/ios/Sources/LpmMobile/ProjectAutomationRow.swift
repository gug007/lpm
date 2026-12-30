import SwiftUI

/// An automation at work in a project, on a line like an agent's: its name, a clock
/// and how long it has been going, or a bell while it waits on you.
struct ProjectAutomationRow: View {
    @Environment(AppModel.self) private var model
    let line: AutomationAtWork
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            HStack(spacing: 6) {
                Text(line.name).lineLimit(1).foregroundStyle(tint)
                Spacer(minLength: 4)
                HStack(spacing: 4) {
                    Image(systemName: line.needsYou ? "bell.fill" : "clock")
                        .fontWeight(.semibold)
                        .frame(width: 18)
                        .foregroundStyle(tint)
                    if let since = line.since {
                        ElapsedText(since: since * 1000, until: nil).foregroundStyle(.secondary)
                    }
                }
                .font(.footnote)
                Image(systemName: "chevron.right")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .font(.subheadline)
            .padding(.horizontal, 10)
            .padding(.vertical, 8)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
            .accessibilityElement(children: .combine)
            .accessibilityLabel("\(line.name), automation, \(line.stateLabel)")
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button(action: open) { Label("Open", systemImage: "clock.arrow.circlepath") }
            if line.running, let job {
                Button { model.stopAutomation(job, in: line.project) } label: { Label("Stop", systemImage: "stop.fill") }
                    .disabled(line.stopping)
            }
        }
    }

    private static let working = ActionTint("cyan")?.text ?? .cyan

    private var job: AutomationJob? { automationMatching(model.automations, line.project, line.jobId) }

    private var tint: Color {
        line.needsYou ? AgentState.needsYou.tint : line.stopping ? .secondary : Self.working
    }
}
