import SwiftUI

/// One video's quality, saying it's the picture alone that changes: the three levels, each
/// over what it's best at, then whether the text on screen gets checked.
struct VideoQualityPicker: View {
    @Binding var quality: VideoQuality

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline) {
                    title
                    Spacer(minLength: 12)
                    same
                }
                VStack(alignment: .leading, spacing: 2) {
                    title
                    same
                }
            }
            HStack(spacing: 4) {
                ForEach(VideoQuality.allCases) { level($0) }
            }
            .padding(4)
            .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Image(systemName: quality == .low ? "exclamationmark.circle" : "checkmark.circle")
                    .foregroundStyle(quality == .low ? Color.orange : Color.green)
                    .accessibilityHidden(true)
                Text(quality.check).foregroundStyle(.secondary)
            }
            .font(.footnote)
        }
    }

    private var title: some View {
        Text("Picture quality")
            .font(.subheadline.weight(.medium))
            .foregroundStyle(.secondary)
            .lineLimit(1)
    }

    private var same: some View {
        Text("Same explanation at every level")
            .font(.footnote)
            .foregroundStyle(.secondary)
            .lineLimit(1)
    }

    private func level(_ option: VideoQuality) -> some View {
        let picked = option == quality
        let shape = RoundedRectangle(cornerRadius: 10, style: .continuous)
        return Button {
            Haptics.tap()
            quality = option
        } label: {
            VStack(spacing: 1) {
                Text(option.name).font(.subheadline.weight(.semibold))
                Text(option.tag).font(.caption).foregroundStyle(.secondary)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .padding(.horizontal, 4)
            .padding(.vertical, 7)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(AgentPause.tint.opacity(picked ? 0.18 : 0), in: shape)
            .overlay(shape.strokeBorder(AgentPause.tint, lineWidth: 1).opacity(picked ? 1 : 0))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(option.name), \(option.tag)")
        .accessibilityAddTraits(picked ? [.isButton, .isSelected] : .isButton)
    }
}
