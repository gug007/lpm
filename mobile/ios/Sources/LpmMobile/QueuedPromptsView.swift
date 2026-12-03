import SwiftUI

/// The prompts waiting for the tab's agent to finish, above the composer, as the
/// desktop shows them: each can go back into the field, come off, or go into
/// the turn now.
struct QueuedPromptsView: View {
    @Environment(AppModel.self) private var model
    let prompts: [QueuedPrompt]
    let label: String
    let onEdit: (QueuedPrompt) -> Void

    var body: some View {
        if !prompts.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                Text("\(prompts.count) queued for when \(label) is done")
                    .font(.caption)
                    .foregroundStyle(.secondary)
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
            Text(prompt.text)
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
