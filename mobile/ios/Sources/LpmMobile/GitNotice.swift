import SwiftUI

/// A finished Git op's short confirmation — the desktop's "Pulled", "Pushed",
/// "Fetched" and "Committed successfully" toasts. Every notice is distinct, so
/// the same op finishing twice in a row shows again. A discard's notice carries
/// the copy the Mac kept, and offers Undo while it's up; a push's, what usually
/// comes next. A `busy` one says what is going on, and stays until that is over.
struct GitNotice: Equatable {
    let id = UUID()
    let text: String
    /// What to know about it, on lines of its own.
    var detail: String? = nil
    var discardedCopy: String? = nil
    var next: GitNextStep? = nil
    var busy = false

    var hasButton: Bool { discardedCopy != nil || next != nil }

    /// Long enough to read it, or to reach its button.
    var seconds: Double {
        if hasButton { return 10 }
        if detail != nil { return 6 }
        return text.count > 32 ? 4 : 2
    }
}

/// The project's current Git notice, at the top of the screen like the terminal
/// banners. `isActive` is gated like the op-error alert, so of the screens stacked
/// for one project only the visible one shows it.
private struct GitNoticeBanner: ViewModifier {
    @Environment(AppModel.self) private var model
    let project: String
    let isActive: Bool
    let onNext: (GitNextStep) -> Void

    /// A capsule around one line, and still round corners around more.
    private static let shape = RoundedRectangle(cornerRadius: 18)

    private var notice: GitNotice? { isActive ? model.git.notice[project] : nil }

    func body(content: Content) -> some View {
        content
            .overlay(alignment: .top) {
                if let notice {
                    HStack(spacing: 8) {
                        if notice.busy {
                            ProgressView().controlSize(.mini).tint(.white)
                        } else {
                            Image(systemName: "checkmark.circle.fill")
                        }
                        VStack(alignment: .leading, spacing: 2) {
                            Text(notice.text).lineLimit(notice.hasButton ? 1 : 2)
                            if let detail = notice.detail {
                                Text(detail).font(.caption).foregroundStyle(.white.opacity(0.8))
                            }
                        }
                        if let copy = notice.discardedCopy {
                            button("Undo") { model.git.restoreDiscarded(project, id: copy) }
                        } else if let next = notice.next {
                            button(next.label) {
                                model.git.dismissNotice(project)
                                onNext(next)
                            }
                        }
                    }
                    .font(.footnote)
                    .foregroundStyle(.white)
                    .padding(.leading, 14)
                    .padding(.trailing, notice.hasButton ? 5 : 14)
                    .padding(.vertical, notice.hasButton ? 5 : 8)
                    // More to read needs more than the glass over what's under it.
                    .background(.black.opacity(notice.detail == nil ? 0.6 : 0.85), in: Self.shape)
                    .overlay(Self.shape.strokeBorder(.white.opacity(0.15)))
                    .environment(\.colorScheme, .dark)
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .id(notice.id)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .allowsHitTesting(notice.hasButton)
                }
            }
            .animation(.easeOut(duration: 0.2), value: notice)
    }

    private func button(_ title: String, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            Text(title)
                .lineLimit(1)
                .fixedSize()
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.black)
                .padding(.horizontal, 12)
                .padding(.vertical, 4)
                .background(.white, in: Capsule())
        }
        .buttonStyle(.plain)
    }
}

extension View {
    func gitNotice(project: String, isActive: Bool, onNext: @escaping (GitNextStep) -> Void = { _ in }) -> some View {
        modifier(GitNoticeBanner(project: project, isActive: isActive, onNext: onNext))
    }
}
