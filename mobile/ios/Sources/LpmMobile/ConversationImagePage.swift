import SwiftUI

/// One image as large as the screen, to pinch or double-tap closer.
struct ConversationImagePage: View {
    let image: UIImage
    @State private var zoom: CGFloat = 1
    @GestureState private var pinch: CGFloat = 1

    var body: some View {
        ScrollView([.horizontal, .vertical]) {
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
                .containerRelativeFrame([.horizontal, .vertical]) { length, _ in length * zoom * pinch }
        }
        // Not zoomed, a swipe sideways goes to the next image.
        .scrollBounceBehavior(.basedOnSize, axes: [.horizontal, .vertical])
        .gesture(MagnifyGesture()
            .updating($pinch) { value, state, _ in state = value.magnification }
            .onEnded { zoom = min(max(zoom * $0.magnification, 1), 5) })
        .onTapGesture(count: 2) { withAnimation { zoom = zoom > 1 ? 1 : 2.5 } }
    }
}
