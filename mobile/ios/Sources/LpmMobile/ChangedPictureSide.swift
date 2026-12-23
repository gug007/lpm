import SwiftUI

/// One version of a changed picture over what it is and how big.
struct ChangedPictureSide: View {
    let version: ChangedPictureLoader.Version
    let label: String
    let tone: Color

    var body: some View {
        VStack(spacing: 8) {
            content
                .frame(maxWidth: .infinity)
                .frame(height: ChangedPictureView.height)
            ChangedPictureCaption(label: label, tone: tone, shown: version.shown)
        }
    }

    @ViewBuilder
    private var content: some View {
        switch version {
        case .loading:
            ProgressView().controlSize(.small)
        case .shown(let shown):
            Image(uiImage: shown.image)
                .resizable()
                .scaledToFit()
                .background { PictureGround() }
                .clipShape(RoundedRectangle(cornerRadius: 6))
                .frame(maxWidth: shown.pixels.width, maxHeight: shown.pixels.height)
                .accessibilityLabel(label)
        case .absent:
            note("No picture")
        case .failed(let message):
            note(message)
        }
    }

    private func note(_ text: String) -> some View {
        Text(text)
            .font(.footnote)
            .foregroundStyle(.secondary)
            .multilineTextAlignment(.center)
    }
}
