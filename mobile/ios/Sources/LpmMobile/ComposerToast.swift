import SwiftUI
import UIKit

/// A passing message from a composer: what just happened, or why it couldn't,
/// without stopping you to tap OK.
struct ComposerToast: Equatable, Identifiable {
    let id = UUID()
    let text: String
    /// A line under `text` that says more.
    var detail: String? = nil
    /// The button's title.
    var action: String? = nil
    /// What the button does; nil where the host always does the same.
    var tap: Tap? = nil

    enum Tap: Equatable {
        case drafts, todos
        case restore(ComposerRestore)
        /// Puts back the prompt closed a moment ago.
        case reopen(UUID)
    }

    /// The closed prompt the button puts back.
    var reopens: UUID? {
        if case .reopen(let id) = tap { id } else { nil }
    }
}

/// A prompt's text before a change a toast offers to undo.
struct ComposerRestore: Equatable {
    let tab: UUID
    let text: String
}

/// Shows a composer's toast floating just above it, over whatever is behind, so
/// the composer never moves. It leaves by itself, or when tapped.
private struct ComposerToastHost: ViewModifier {
    private static let visibleFor: Duration = .seconds(6)
    private static let corner: CGFloat = 18

    @Binding var toast: ComposerToast?
    let onAction: (ComposerToast) -> Void

    func body(content: Content) -> some View {
        content
            .overlay(alignment: .top) {
                // A line along the composer's top edge, which the toast rises from.
                SwiftUI.Color.clear
                    .frame(height: 0)
                    .overlay(alignment: .bottom) {
                        if let toast {
                            capsule(toast)
                                .padding(.bottom, 8)
                                .id(toast.id)
                                .transition(.opacity.combined(with: .offset(y: 8)))
                                .task(id: toast.id) {
                                    UIAccessibility.post(notification: .announcement,
                                                        argument: [toast.text, toast.detail].compactMap { $0 }
                                                            .joined(separator: ". "))
                                    try? await Task.sleep(for: Self.visibleFor)
                                    if !Task.isCancelled, self.toast?.id == toast.id { self.toast = nil }
                                }
                        }
                    }
            }
            .animation(.easeOut(duration: 0.2), value: toast)
    }

    private func capsule(_ toast: ComposerToast) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text(toast.text)
                    .font(toast.detail == nil ? .footnote : .footnote.weight(.semibold))
                    .foregroundStyle(.white)
                    .lineLimit(3)
                    .fixedSize(horizontal: false, vertical: true)
                if let detail = toast.detail {
                    Text(detail)
                        .font(.caption)
                        .foregroundStyle(.white.opacity(0.75))
                        .lineLimit(4)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            if let action = toast.action {
                Button {
                    self.toast = nil
                    onAction(toast)
                } label: {
                    Text(action)
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(.black)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 4)
                        .background(.white, in: Capsule())
                        .fixedSize()
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.leading, 14)
        .padding(.trailing, toast.action == nil ? 14 : 6)
        .padding(.vertical, toast.action == nil ? 9 : 6)
        .background(.black.opacity(0.85), in: RoundedRectangle(cornerRadius: Self.corner, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Self.corner, style: .continuous).strokeBorder(.white.opacity(0.15)))
        .contentShape(RoundedRectangle(cornerRadius: Self.corner, style: .continuous))
        .onTapGesture { self.toast = nil }
        .environment(\.colorScheme, .dark)
        .padding(.horizontal, 16)
    }
}

extension View {
    func composerToast(_ toast: Binding<ComposerToast?>, onAction: @escaping (ComposerToast) -> Void = { _ in }) -> some View {
        modifier(ComposerToastHost(toast: toast, onAction: onAction))
    }
}
