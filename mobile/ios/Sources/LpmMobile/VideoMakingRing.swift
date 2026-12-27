import SwiftUI

/// How far the step a video is on is, as a ring around the number. A step with nothing
/// to measure keeps the ring empty.
struct VideoMakingRing: View {
    /// Light in both themes, as it's drawn over a picture.
    static let tint = Color(light: "#A78BFA", dark: "#A78BFA")

    let video: any VideoInProgress

    var body: some View {
        Circle()
            .fill(.black.opacity(0.6))
            .overlay { Circle().inset(by: 1.75).stroke(.white.opacity(0.22), lineWidth: 3.5) }
            .overlay {
                Circle()
                    .inset(by: 1.75)
                    .trim(from: 0, to: video.now?.percent == nil ? 0 : video.stepShare)
                    .stroke(Self.tint, style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .animation(.easeOut(duration: 0.5), value: video.stepShare)
            }
            .overlay {
                if let percent = video.percentLabel {
                    Text(percent).font(.system(size: 13, weight: .semibold).monospacedDigit())
                } else {
                    Image(systemName: "video").font(.system(size: 16)).accessibilityHidden(true)
                }
            }
            .frame(width: 54, height: 54)
    }
}
