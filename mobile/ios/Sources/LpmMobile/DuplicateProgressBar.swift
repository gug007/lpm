import SwiftUI

/// A bottom HUD shown while a duplicate batch runs, streaming per-copy progress.
private struct DuplicateProgressBar: View {
    let progress: DuplicateProgress

    var body: some View {
        HStack(spacing: 12) {
            ProgressView().controlSize(.small)
            VStack(alignment: .leading, spacing: 2) {
                Text("Duplicating \(progress.source)")
                    .font(.subheadline.weight(.medium))
                    .lineLimit(1)
                Text(progress.total > 0 ? "\(progress.done) of \(progress.total)" : "Working…")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .monospacedDigit()
            }
            Spacer()
            if progress.total > 1 {
                ProgressView(value: Double(progress.done), total: Double(progress.total))
                    .frame(width: 64)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14))
        .padding(.horizontal)
        .padding(.bottom, 6)
    }
}

private struct DuplicateProgressInset: ViewModifier {
    @Environment(AppModel.self) private var model

    func body(content: Content) -> some View {
        content
            .safeAreaInset(edge: .bottom) {
                if let progress = model.duplicateProgress {
                    DuplicateProgressBar(progress: progress)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .animation(.default, value: model.duplicateProgress == nil)
    }
}

extension View {
    /// How far the copies being made are, over the bottom of the screen.
    func showsDuplicateProgress() -> some View { modifier(DuplicateProgressInset()) }
}
