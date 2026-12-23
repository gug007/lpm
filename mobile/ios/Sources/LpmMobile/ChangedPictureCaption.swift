import SwiftUI

/// "After" over "512 × 512 · 24 KB".
struct ChangedPictureCaption: View {
    let label: String
    let tone: Color
    let shown: ChangedPictureLoader.Shown?

    var body: some View {
        VStack(spacing: 2) {
            Text(label)
                .font(.caption.weight(.semibold))
                .foregroundStyle(tone)
            Text(shown.map { Self.about($0.pixels, bytes: $0.bytes) } ?? " ")
                .font(.caption)
                .foregroundStyle(.secondary)
                .monospacedDigit()
        }
        .multilineTextAlignment(.center)
        .accessibilityElement(children: .combine)
    }

    static func about(_ pixels: CGSize, bytes: Int64) -> String {
        "\(Int(pixels.width)) × \(Int(pixels.height)) · "
            + ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file)
    }
}
