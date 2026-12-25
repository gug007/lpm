import SwiftUI

/// A title in the bar, read alike on a project's screen and its terminals': `top`
/// above the name, and the project's uncommitted changes below. A line with nothing
/// to say keeps its room, so the name stays in the middle of the bar.
struct BarTitle<Top: View>: View {
    let name: String
    let project: String
    /// The Mac is away, so the changes shown may have moved on since.
    let stale: Bool
    /// The bar's middle, in global coordinates.
    let axis: CGFloat?
    /// What a tap on the title lists, which a chevron after the name says.
    var menu: BarTitleMenu?
    /// The server of an SSH project, said beside its name.
    var sshHost: String?
    @ViewBuilder let top: Top

    var body: some View {
        titled.centeredOnBar(axis)
    }

    @ViewBuilder private var titled: some View {
        if let menu {
            Menu { menu.items } label: { BarTitleLabel { lines } }
                .simultaneousGesture(DragGesture(minimumDistance: 24).onEnded { drag in
                    let width = drag.translation.width
                    guard abs(width) > 44, abs(width) > abs(drag.translation.height) * 2 else { return }
                    menu.step(width < 0 ? 1 : -1)
                })
                .accessibilityHint(menu.hint)
                .accessibilityAdjustableAction { direction in
                    switch direction {
                    case .increment: menu.step(1)
                    case .decrement: menu.step(-1)
                    @unknown default: break
                    }
                }
        } else {
            lines
        }
    }

    private var lines: some View {
        VStack(spacing: 0) {
            ZStack { top }
                .frame(height: BarTitleLine.height)
            HStack(spacing: 3) {
                if let sshHost {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 5) { nameText; SshBadge(host: sshHost) }
                        HStack(spacing: 5) { nameText; SshBadge(host: sshHost, showsHost: false).fixedSize() }
                    }
                } else {
                    nameText
                }
                if menu != nil {
                    Image(systemName: "chevron.down")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(.secondary)
                        .accessibilityHidden(true)
                }
            }
            .frame(height: 20)
            ChangesLine(project: project, stale: stale)
                .frame(height: BarTitleLine.height)
        }
        .accessibilityElement(children: .combine)
    }

    private var nameText: some View {
        Text(name)
            .font(.system(size: 15, weight: .semibold))
            .lineLimit(1)
    }
}

/// A menu draws its label as wide as it asks to be, so a long name would run under
/// the bar's buttons: this one keeps to the title's room.
private struct BarTitleLabel<Lines: View>: View {
    @Environment(\.barTitleWidth) private var width
    @ViewBuilder let lines: Lines

    var body: some View {
        lines.frame(width: width)
    }
}

/// A bar title's menu, and what a swipe across the title does: the next item for
/// 1, the one before for -1.
struct BarTitleMenu {
    let items: AnyView
    let hint: String
    let step: (Int) -> Void
}

enum BarTitleLine {
    static let height: CGFloat = 12
    static let font = Font.system(size: 10, weight: .semibold)
}

/// Why the Mac isn't connected, on a bar title's top line.
struct BarConnectionLine: View {
    @Environment(\.lowPowerMode) private var lowPowerMode
    let line: LinkStatusLine

    private var symbol: String {
        if line.pulse { return "arrow.triangle.2.circlepath" }
        return line.tone == .problem ? "exclamationmark.circle" : "moon"
    }

    var body: some View {
        HStack(spacing: 3) {
            Image(systemName: symbol)
                .symbolEffect(.pulse, isActive: line.pulse && !lowPowerMode)
                .accessibilityHidden(true)
            Text(line.text)
        }
        .font(BarTitleLine.font)
        .foregroundStyle(line.tone == .problem ? Color.red : Color.orange)
        .lineLimit(1)
    }
}
