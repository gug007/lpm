import SwiftUI

/// The last answer of a to-do's agent, its start until "Show more" opens the rest.
struct TodoAnswer: View {
    let text: String
    @State private var whole = false
    @ScaledMetric(relativeTo: .subheadline) private var foldedHeight: CGFloat = 160

    var body: some View {
        let long = TodoResult.isLong(text)
        VStack(alignment: .leading, spacing: 4) {
            if long && !whole {
                words
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(height: foldedHeight, alignment: .top)
                    .clipped()
                    .mask {
                        LinearGradient(stops: [.init(color: .black, location: 0.7), .init(color: .clear, location: 1)],
                                       startPoint: .top, endPoint: .bottom)
                    }
            } else {
                words
            }
            if long {
                Button(whole ? "Show less" : "Show more") {
                    withAnimation(.easeOut(duration: 0.2)) { whole.toggle() }
                }
                .font(.footnote.weight(.medium))
                .buttonStyle(.borderless)
            }
        }
    }

    private var words: some View {
        MarkdownText(text, labels: true)
            .font(.subheadline)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}
