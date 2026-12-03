import SwiftUI
import UIKit

/// Skeleton placeholders shown while real content loads — native-feeling grey
/// shapes matching the real rows, with a subtle shimmer sweep.
extension View {
    func shimmer() -> some View { modifier(Shimmer()) }

    /// Fades in what's waiting on a read only once the read takes a moment, so a
    /// fast one never flashes it. It holds its place meanwhile.
    func waitIn() -> some View { modifier(WaitIn()) }
}

private struct WaitIn: ViewModifier {
    @State private var shown = false

    func body(content: Content) -> some View {
        content
            .opacity(shown ? 1 : 0)
            .task {
                try? await Task.sleep(for: .milliseconds(200))
                guard !Task.isCancelled else { return }
                withAnimation(.easeOut(duration: 0.16)) { shown = true }
            }
    }
}

/// Still under Reduce Motion.
private struct Shimmer: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var phase: CGFloat = -0.6

    @ViewBuilder
    func body(content: Content) -> some View {
        if reduceMotion {
            content
        } else {
            content
                .modifier(ShimmerMask(phase: phase))
                .onAppear {
                    withAnimation(.linear(duration: 1.2).repeatForever(autoreverses: false)) {
                        phase = 1.6
                    }
                }
        }
    }
}

/// Animatable opacity-gradient mask whose bright band sweeps left → right.
private struct ShimmerMask: ViewModifier, Animatable {
    var phase: CGFloat
    var animatableData: CGFloat {
        get { phase }
        set { phase = newValue }
    }

    func body(content: Content) -> some View {
        content.mask(
            LinearGradient(
                stops: [
                    .init(color: .black.opacity(0.45), location: phase - 0.3),
                    .init(color: .black, location: phase),
                    .init(color: .black.opacity(0.45), location: phase + 0.3),
                ],
                startPoint: .leading,
                endPoint: .trailing
            )
        )
    }
}

struct SkeletonBar: View {
    var width: CGFloat?
    var height: CGFloat = 14
    /// Round at the ends when left out.
    var radius: CGFloat?

    var body: some View {
        RoundedRectangle(cornerRadius: radius ?? height / 2, style: .continuous)
            .fill(Color(.tertiarySystemFill))
            .frame(width: width, height: height)
    }
}

/// Ghost of the projects list, shown until the first projects push arrives.
struct ProjectListSkeleton: View {
    private static let rowWidths: [CGFloat] = [150, 104, 168, 120, 88, 136]

    var body: some View {
        List {
            ForEach(Self.rowWidths.indices, id: \.self) { i in
                HStack {
                    Circle()
                        .fill(Color(.tertiarySystemFill))
                        .frame(width: 8, height: 8)
                    SkeletonBar(width: Self.rowWidths[i])
                    Spacer()
                    if i.isMultiple(of: 3) {
                        SkeletonBar(width: 44, height: 18)
                    }
                }
                .shimmer()
            }
        }
        .scrollDisabled(true)
        .allowsHitTesting(false)
        .transition(.opacity)
    }
}

/// Ghost of a terminal row, shown while the tab list loads or a new terminal
/// is being created on the Mac.
struct TerminalRowSkeleton: View {
    var body: some View {
        HStack {
            SkeletonBar(width: 132)
            Spacer()
        }
        .frame(minHeight: 44)
        .shimmer()
        .transition(.opacity)
    }
}

/// Ghost of a two-line row (a title over its details), shown while a list
/// such as Resume Session loads.
struct TwoLineRowSkeleton: View {
    var titleWidth: CGFloat = 180
    var detailWidth: CGFloat = 240

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            SkeletonBar(width: titleWidth)
            SkeletonBar(width: detailWidth, height: 10)
        }
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .shimmer()
        .transition(.opacity)
    }
}

/// Ghost of a file or folder row, shown while a Files folder loads.
struct FileRowSkeleton: View {
    var width: CGFloat = 140

    var body: some View {
        HStack(spacing: 12) {
            RoundedRectangle(cornerRadius: 4, style: .continuous)
                .fill(Color(.tertiarySystemFill))
                .frame(width: 22, height: 18)
            SkeletonBar(width: width)
            Spacer()
        }
        .frame(minHeight: 44)
        .shimmer()
        .transition(.opacity)
    }
}

/// Themed-ground spinner shown over a just-opened terminal until its first
/// screen snapshot renders.
struct TerminalLoadingView: View {
    var background: Color = .black

    var body: some View {
        ZStack {
            background
            VStack(spacing: 12) {
                ProgressView()
                    .tint(.white)
                Text("Loading terminal…")
                    .font(.footnote)
                    .foregroundStyle(.white.opacity(0.5))
            }
        }
        .allowsHitTesting(false)
        .transition(.opacity)
    }
}
