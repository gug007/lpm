import SwiftUI

/// The tinted word and what it's about, the text running on under it as on the
/// desktop: beside it, a narrow row would cut the text to a word or two.
struct AutomationChipLine: View {
    let chip: AutomationRowChip

    /// The word again, unseen, keeps its room at the start of the text.
    private var room: Text {
        Text(verbatim: "\u{2007}\(chip.label.replacingOccurrences(of: " ", with: "\u{00A0}"))\u{2007} ")
            .font(.caption2.weight(.semibold))
            .foregroundStyle(.clear)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            line
            if !chip.deadline(Date()).isEmpty {
                TimelineView(.periodic(from: .now, by: 60)) { context in
                    Text(chip.deadline(context.date))
                        .font(.caption)
                        .foregroundStyle(.orange)
                }
            }
        }
    }

    private var line: some View {
        Text("\(room)\(Text(chip.text))")
            .font(.caption)
            .foregroundStyle(.secondary)
            .lineLimit(2)
            .accessibilityLabel(chip.text)
            .overlay(alignment: .topLeading) {
                Text(chip.label)
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(chip.color)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 1)
                    .background(chip.color.opacity(0.15), in: Capsule())
                    .fixedSize()
            }
    }
}
