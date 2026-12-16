import SwiftUI

/// The thin line where a diff leaves unchanged lines out: how many, the code they're in,
/// and an optional "⇥ N" hint when common indentation was trimmed from what follows.
/// With `onOpen` a tap shows them.
struct HunkSeparator: View {
    /// A list's rows can be this low, well under the 44 points they are otherwise.
    static let height: CGFloat = 28

    let gap: DiffGap?
    var context = ""
    var indent = 0
    var step: DiffGapsStore.Step?
    var onOpen: (() -> Void)?

    var body: some View {
        if let onOpen, let gap {
            Button(action: onOpen) { line(gap.title(opens: true), icon: icon(gap.place)) }
                .buttonStyle(.plain)
                .disabled(loading)
                .accessibilityLabel([failure ?? gap.title(opens: true), context]
                    .filter { !$0.isEmpty }.joined(separator: ", "))
        } else {
            line(gap?.title(opens: false) ?? "⋯", icon: nil)
        }
    }

    private var loading: Bool { step.map { if case .loading = $0 { true } else { false } } ?? false }

    private var failure: String? {
        step.flatMap { if case .failed = $0 { "Couldn't get these lines. Tap to try again." } else { nil } }
    }

    private func line(_ title: String, icon: String?) -> some View {
        HStack(spacing: 6) {
            if loading {
                ProgressView().controlSize(.mini).frame(width: 12)
            } else if let icon {
                Image(systemName: icon)
                    .font(.system(size: 9, weight: .semibold))
                    .foregroundStyle(.tint)
                    .frame(width: 12)
            }
            if let failure {
                Text(failure)
                    .foregroundStyle(.orange)
            } else {
                Text(title)
                    .foregroundStyle(icon == nil ? AnyShapeStyle(.secondary) : AnyShapeStyle(.tint))
            }
            Spacer(minLength: 8)
            if !context.isEmpty {
                Text(context)
                    .font(.system(size: 11, design: .monospaced))
                    .foregroundStyle(.tertiary)
                    .truncationMode(.tail)
                    .layoutPriority(-1)
            }
            if indent > 0 {
                Text("⇥ \(indent)")
                    .font(.system(size: 10, weight: .medium, design: .monospaced))
                    .foregroundStyle(.tertiary)
            }
        }
        .font(.caption.weight(.medium))
        .lineLimit(1)
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .frame(maxWidth: .infinity, minHeight: Self.height, alignment: .leading)
        .contentShape(Rectangle())
    }

    private func icon(_ place: DiffGap.Place) -> String {
        switch place {
        case .above: "chevron.up"
        case .between: "chevron.up.chevron.down"
        case .below: "chevron.down"
        }
    }
}
