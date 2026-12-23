import SwiftUI

/// The old picture and the new in one place, with a slider: it moves the line
/// between them, or fades from one to the other.
struct ChangedPictureLayers: View {
    let before: ChangedPictureLoader.Shown
    let after: ChangedPictureLoader.Shown
    let way: PictureCompare

    @State private var at = 0.5

    var body: some View {
        VStack(spacing: 8) {
            GeometryReader { geo in
                let sizes = ChangedPicture.layers(before.pixels, after.pixels, in: geo.size)
                stage(sizes)
                    .frame(width: sizes.stage.width, height: sizes.stage.height)
                    .clipShape(RoundedRectangle(cornerRadius: 6))
                    .position(x: geo.size.width / 2, y: geo.size.height / 2)
            }
            .frame(height: ChangedPictureView.height)
            Slider(value: $at) {
                Text(way == .swipe ? "Where the old picture ends and the new begins" : "From the old picture to the new")
            }
            HStack(alignment: .top) {
                ChangedPictureCaption(label: "Before", tone: .red, shown: before)
                Spacer()
                ChangedPictureCaption(label: "After", tone: .green, shown: after)
            }
        }
    }

    @ViewBuilder
    private func stage(_ sizes: (stage: CGSize, before: CGSize, after: CGSize)) -> some View {
        if way == .swipe {
            ZStack {
                layer(before, sizes.before, in: sizes.stage)
                    .mask(alignment: .leading) { Rectangle().frame(width: sizes.stage.width * at) }
                layer(after, sizes.after, in: sizes.stage)
                    .mask(alignment: .trailing) { Rectangle().frame(width: sizes.stage.width * (1 - at)) }
                Rectangle()
                    .fill(Color.accentColor)
                    .frame(width: 2)
                    .offset(x: sizes.stage.width * (at - 0.5))
                    .accessibilityHidden(true)
            }
        } else {
            // Added up, two half-faded layers are as solid as one whole, as long as each
            // is flattened over its ground first.
            ZStack {
                layer(before, sizes.before, in: sizes.stage).compositingGroup().opacity(1 - at)
                layer(after, sizes.after, in: sizes.stage).compositingGroup().opacity(at)
                    .blendMode(.plusLighter)
            }
            .compositingGroup()
        }
    }

    private func layer(_ shown: ChangedPictureLoader.Shown, _ size: CGSize, in stage: CGSize) -> some View {
        Image(uiImage: shown.image)
            .resizable()
            .frame(width: size.width, height: size.height)
            .background { PictureGround() }
            .frame(width: stage.width, height: stage.height)
            .accessibilityLabel(shown == before ? "Before" : "After")
    }
}
