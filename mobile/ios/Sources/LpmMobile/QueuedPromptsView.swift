import SwiftUI

/// Why a tab's queued prompts aren't going out, when it isn't the turn they wait
/// for: the Mac holds them once the agent was stopped (`stopped`), until Resume,
/// while it asks, after a turn that failed, and once it has quit (`gone`), until it
/// is started again.
func queueHold(_ agent: AgentState?, stopped: Bool = false, gone: Bool = false, label: String) -> String? {
    if stopped { return "Paused · You stopped \(label)" }
    if gone { return "Waiting for \(label) to start" }
    switch agent {
    case .error: return "Paused · \(label) hit a problem · Send now sends it anyway"
    case .needsYou: return "Waiting for your answer in \(label)"
    default: return nil
    }
}

/// The prompts waiting for the tab's agent to finish, above the composer, as the
/// desktop shows them: each can go back into the field, come off, or go into
/// the turn now.
struct QueuedPromptsView: View {
    @Environment(AppModel.self) private var model
    let prompts: [QueuedPrompt]
    let label: String
    let terminal: String
    let project: String
    let onEdit: (QueuedPrompt) -> Void

    private var agentGone: Bool {
        prompts.first?.agent.isEmpty == false
            && model.terminals[project]?.first { $0.id == terminal }?.agentRunning == false
    }

    var body: some View {
        if !prompts.isEmpty {
            let stopped = prompts.contains(where: \.paused)
            let hold = queueHold(model.agentRow(terminal: terminal, project: project)?.state,
                                 stopped: stopped, gone: agentGone, label: label)
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 10) {
                    Text(hold.map { "\(prompts.count) queued · \($0)" } ?? "\(prompts.count) queued for when \(label) is done")
                        .font(.caption)
                        .foregroundStyle(hold == nil ? AnyShapeStyle(.secondary) : AnyShapeStyle(.orange))
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if stopped, let tabKey = prompts.first?.tabKey {
                        Button { model.queued.resume(tabKey: tabKey) } label: {
                            Label("Resume", systemImage: "play.fill")
                                .labelStyle(.titleAndIcon)
                                .font(.subheadline.weight(.semibold))
                        }
                        .buttonStyle(.borderless)
                        .tint(.accentColor)
                    }
                }
                .padding(.horizontal, 4)
                ForEach(prompts) { prompt in
                    QueuedPromptRow(prompt: prompt,
                                    onEdit: { onEdit(prompt) },
                                    onRemove: { model.queued.remove(prompt) },
                                    onSendNow: { model.queued.sendNow(prompt) })
                }
            }
            .padding(.horizontal, 12)
            .padding(.top, 8)
            .transition(.opacity)
        }
    }
}

private struct QueuedPromptRow: View {
    let prompt: QueuedPrompt
    let onEdit: () -> Void
    let onRemove: () -> Void
    let onSendNow: () -> Void

    var body: some View {
        HStack(spacing: 10) {
            Text(ConversationAgentsTray.typed(prompt.text))
                .font(.subheadline)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: onEdit) { Image(systemName: "pencil") }
                .accessibilityLabel("Edit")
                .foregroundStyle(.secondary)
            Button(action: onRemove) { Image(systemName: "xmark") }
                .accessibilityLabel("Remove")
                .foregroundStyle(.secondary)
            Button(action: onSendNow) {
                Label("Send now", systemImage: "arrow.up")
                    .labelStyle(.titleAndIcon)
                    .fontWeight(.semibold)
            }
            .tint(.accentColor)
        }
        .font(.subheadline)
        .buttonStyle(.borderless)
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
