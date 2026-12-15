import SwiftUI

/// At the end of a finished session: Mark as Read while its agent is unread, then that
/// it's read, with Undo in the button's place.
struct ConversationReadMark: View {
    @Environment(AppModel.self) private var model
    let mark: SessionReadMark
    let source: AnswerSource

    var body: some View {
        Group {
            switch mark {
            case .unread:
                Button { model.markSessionRead(terminal: source.terminal, project: source.project) } label: {
                    words("Mark as Read")
                        .foregroundStyle(.white)
                        .padding(.horizontal, 11)
                        .frame(minHeight: 28)
                        .background(Color.accentColor, in: Capsule())
                        .frame(minHeight: 30)
                        .contentShape(Rectangle())
                }
            case .read(let undo):
                HStack(spacing: 2) {
                    words("Read")
                        .foregroundStyle(.secondary)
                    if undo {
                        Button { model.markSessionUnread(terminal: source.terminal, project: source.project) } label: {
                            Text("Undo")
                                .foregroundStyle(Color.accentColor)
                                .padding(.horizontal, 8)
                                .frame(minHeight: 30)
                                .contentShape(Rectangle())
                        }
                        .accessibilityHint("Marks it unread")
                    }
                }
                .frame(minHeight: 30)
            }
        }
        .font(.footnote.weight(.semibold))
        .buttonStyle(.plain)
        .fixedSize()
    }

    private func words(_ text: String) -> some View {
        HStack(spacing: 5) {
            Image(systemName: "checkmark").imageScale(.small)
            Text(text)
        }
        .accessibilityElement(children: .combine)
    }
}
