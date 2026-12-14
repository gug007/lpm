import SwiftUI

/// A plan of several: each part's rows in the order they run, under a line that
/// says what the part is, and any part can be dropped before it runs.
struct TalkPartRows: View {
    @Environment(AppModel.self) private var model
    let plan: TalkPlan

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            ForEach(Array(plan.parts.enumerated()), id: \.offset) { index, part in
                VStack(alignment: .leading, spacing: 10) {
                    divider(index, part)
                    TalkPlanRows(plan: part, part: index, candidates: part.candidates)
                }
            }
        }
    }

    private func divider(_ index: Int, _ part: TalkPlan) -> some View {
        HStack(spacing: 8) {
            Text(index == 0 ? part.kind.partTitle : "Then · \(part.kind.partTitle)")
                .font(.footnote.weight(.medium))
                .foregroundStyle(.secondary)
                .fixedSize()
            Rectangle()
                .fill(Color(.separator).opacity(0.6))
                .frame(height: 1)
                .accessibilityHidden(true)
            Button {
                Haptics.tap()
                model.talk.removePart(index)
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(.secondary)
                    .frame(width: 32, height: 32)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Drop part \(index + 1)")
        }
    }
}
