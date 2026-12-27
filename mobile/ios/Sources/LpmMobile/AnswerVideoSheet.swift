import SwiftUI

/// How far a video of an answer goes, the last one picked checked, and how good it looks,
/// for this one alone, then the button that starts it.
struct AnswerVideoSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var depth: AnswerVideoDepth
    /// Nil where the Mac can't be asked for one.
    @State private var quality: VideoQuality?
    let onStart: (AnswerVideoDepth, VideoQuality?) -> Void
    @State private var height: CGFloat = 480

    /// The desktop's `videoLesson.ts`.
    private static let lesson = URL(string: "https://www.youtube.com/watch?v=cMpDHIUvYr0")!
    private static let lessonLength = "2:06"

    init(depth: AnswerVideoDepth, quality: VideoQuality?, onStart: @escaping (AnswerVideoDepth, VideoQuality?) -> Void) {
        _depth = State(initialValue: depth)
        _quality = State(initialValue: quality)
        self.onStart = onStart
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                ViewThatFits(in: .horizontal) {
                    HStack(alignment: .firstTextBaseline) {
                        title.lineLimit(1)
                        Spacer(minLength: 8)
                        lesson
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        title
                        lesson
                    }
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text("Explanation")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.secondary)
                    VStack(spacing: 0) {
                        ForEach(AnswerVideoDepth.allCases) { option in
                            if option != AnswerVideoDepth.allCases.first { Divider().padding(.leading, 44) }
                            row(option)
                        }
                    }
                    .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                if let quality {
                    VideoQualityPicker(quality: Binding(get: { quality }, set: { self.quality = $0 }))
                }
                VStack(spacing: 10) {
                    Button {
                        Haptics.tap()
                        onStart(depth, quality)
                        dismiss()
                    } label: {
                        Text("Make a \(depth.length) video")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.borderedProminent)
                    .buttonBorderShape(.roundedRectangle(radius: 12))
                    Text("You’ll get a notification when it’s ready.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
            }
            .padding(.horizontal, 20)
            .padding(.top, 28)
            .padding(.bottom, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .presentationDetents([.height(height)])
        .presentationDragIndicator(.visible)
    }

    private var title: some View {
        Text("Explain this answer in a video")
            .font(.headline)
            .accessibilityAddTraits(.isHeader)
    }

    private var lesson: some View {
        Link(destination: Self.lesson) {
            HStack(spacing: 3) {
                Text("Lesson · \(Self.lessonLength)")
                Image(systemName: "arrow.up.right").imageScale(.small)
            }
            .font(.footnote.weight(.medium))
            .foregroundStyle(AgentPause.tint)
            .lineLimit(1)
            .padding(.vertical, 8)
            .contentShape(Rectangle())
        }
        .padding(.vertical, -8)
        .accessibilityLabel("Watch the lesson, \(Self.lessonLength)")
    }

    private func row(_ option: AnswerVideoDepth) -> some View {
        let picked = option == depth
        return Button {
            Haptics.tap()
            depth = option
        } label: {
            HStack(spacing: 10) {
                Circle()
                    .strokeBorder(picked ? AgentPause.tint : Color.secondary, lineWidth: picked ? 6 : 1.5)
                    .frame(width: 18, height: 18)
                    .frame(width: 20)
                Text(option.name).fontWeight(picked ? .semibold : .regular)
                Spacer(minLength: 12)
                Text(option.length).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 50)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(option.name), \(option.length)")
        .accessibilityAddTraits(picked ? [.isButton, .isSelected] : .isButton)
    }
}
