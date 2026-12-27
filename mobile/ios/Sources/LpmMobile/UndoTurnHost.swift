import SwiftUI
import UIKit

/// Undoing a turn over a tab: the question first, the toast after with its Undo and
/// "Tell the agent", and the list of turns to pick from where the tab shows no chat.
struct UndoTurnHost: ViewModifier {
    @Environment(AppModel.self) private var model
    let term: TerminalInfo
    @Binding var picking: Bool
    @State private var picked: TurnCheckpoint?

    func body(content: Content) -> some View {
        let ask = model.undoTurns.ask.flatMap { $0.target.terminal == term.id ? $0 : nil }
        let toast = model.undoTurns.toast.flatMap { $0.terminal == term.id ? $0 : nil }
        content
            .overlay(alignment: .bottom) {
                if let toast {
                    capsule(toast)
                        .padding(.horizontal, 16)
                        .padding(.bottom, 12)
                        .id(toast.id)
                        .transition(.opacity.combined(with: .offset(y: 8)))
                        .task(id: toast.id) {
                            UIAccessibility.post(notification: .announcement, argument: toast.spoken)
                            guard !toast.busy else { return }
                            try? await Task.sleep(for: toast.visibleFor)
                            if !Task.isCancelled { model.undoTurns.dismiss(toast.id) }
                        }
                }
            }
            .animation(.easeOut(duration: 0.2), value: toast)
            // Swiped away, it's a no.
            .sheet(item: Binding(
                get: { ask },
                set: { if $0 == nil, let ask { model.answerUndoTurn(ask, go: false) } }
            )) { ask in
                UndoTurnQuestion(ask: ask) { model.answerUndoTurn(ask, go: $0) }
            }
            // The question waits for the list to be gone: a sheet can't show over one on
            // its way out.
            .sheet(isPresented: $picking, onDismiss: {
                guard let turn = picked else { return }
                picked = nil
                model.startUndoTurn(UndoTarget(project: term.project, terminal: term.id, checkpoint: turn.id))
            }) {
                UndoTurnPicker(terminal: term.id) { turn in
                    picked = turn
                    picking = false
                }
                .environment(model)
            }
    }

    private func capsule(_ toast: TurnToast) -> some View {
        HStack(spacing: 10) {
            if toast.busy {
                ProgressView().tint(.white).controlSize(.small)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(toast.text)
                    .foregroundStyle(.white)
                    .lineLimit(3)
                if let detail = toast.detail {
                    Text(detail)
                        .foregroundStyle(.white.opacity(0.7))
                        .lineLimit(5)
                }
            }
            .font(.footnote)
            .fixedSize(horizontal: false, vertical: true)
            if let undo = toast.undo {
                button("Undo") { model.bringBackFiles(terminal: toast.terminal, undo: undo) }
            }
            if let line = toast.tell {
                button("Tell the agent") {
                    model.undoTurns.dismiss(toast.id)
                    model.composerStore(for: term.id, project: term.project, label: term.label)
                        .appendParagraph(line)
                }
            }
        }
        .padding(.leading, 14)
        .padding(.trailing, toast.undo == nil && toast.tell == nil ? 14 : 6)
        .padding(.vertical, 8)
        .background(.black.opacity(0.82), in: shape(toast))
        .overlay(shape(toast).stroke(.white.opacity(0.15)))
        .environment(\.colorScheme, .dark)
    }

    private func shape(_ toast: TurnToast) -> AnyShape {
        toast.detail == nil ? AnyShape(Capsule()) : AnyShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private func button(_ title: String, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            Text(title)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.black)
                .lineLimit(1)
                .fixedSize()
                .padding(.horizontal, 12)
                .padding(.vertical, 5)
                .background(.white, in: Capsule())
        }
        .buttonStyle(.plain)
    }
}

extension View {
    /// The undo of a turn in `term`, asked, done and offered back over it.
    func undoTurnHost(term: TerminalInfo, picking: Binding<Bool>) -> some View {
        modifier(UndoTurnHost(term: term, picking: picking))
    }
}
