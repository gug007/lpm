import SwiftUI

/// What the terminal's keys do to a question, as buttons: a form's previous and
/// next question, the preview of the answer above or below, the note, and
/// cancel — the desktop's ConversationAskKeys, for a phone without them.
struct ConversationAskControls: View {
    let dialog: AgentDialog
    let onAct: (AgentDialogFormAction) -> Void
    let onNote: () -> Void

    var body: some View {
        FlowLayout(spacing: 14, centered: true) {
            if dialog.tabs != nil {
                group("question") {
                    cap("chevron.left", "Previous question") { onAct(.step(-1)) }
                    cap("chevron.right", "Next question") { onAct(.step(1)) }
                }
            }
            if dialog.preview != nil {
                group("preview") {
                    cap("chevron.up", "Preview the answer above") { onAct(.move(-1)) }
                    cap("chevron.down", "Preview the answer below") { onAct(.move(1)) }
                }
            }
            if dialog.note != nil {
                labeled("square.and.pencil", "Note", hint: "Write a note", action: onNote)
            }
            labeled("xmark", "Cancel", hint: dialog.tabs == nil ? "Cancel the question" : "Cancel the questions") {
                onAct(.cancel)
            }
        }
        .font(.caption)
        .foregroundStyle(.secondary)
    }

    private func group<Caps: View>(_ does: String, @ViewBuilder caps: () -> Caps) -> some View {
        HStack(spacing: 4) {
            caps()
            Text(does).padding(.leading, 2)
        }
    }

    private func cap(_ symbol: String, _ title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.caption.weight(.semibold))
                .padding(4)
                .frame(minWidth: 32, minHeight: 28)
                .background(Color.primary.opacity(0.09), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
    }

    private func labeled(_ symbol: String, _ label: String, hint: String,
                         action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(label, systemImage: symbol)
                .labelStyle(.titleAndIcon)
                .font(.caption.weight(.medium))
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .frame(minHeight: 28)
                .background(Color.primary.opacity(0.09), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint(hint)
    }
}
