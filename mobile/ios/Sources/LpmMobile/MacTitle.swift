import SwiftUI

/// The projects list's title: the active Mac's name (the Mac picker) with a line
/// under it saying how the phone is connected. Tapping the line opens the
/// connection details. Demo Mode has no line: its banner says where the list is from.
struct MacTitle: View {
    @Environment(AppModel.self) private var model
    var screenWidth: CGFloat = 0

    /// Room kept free on each side for the bar's buttons. A title wider
    /// than the space left between them is slid off-center by the bar, leaving the
    /// status line out of line with the name.
    private static let barItemInset: CGFloat = 72

    var body: some View {
        VStack(spacing: 1) {
            MacSwitcherMenu(maxWidth: titleWidth)
            if !model.demoMode {
                Button {
                    model.link.sheetOpen = true
                } label: {
                    LinkStatusLabel(line: model.link.statusLine, detail: detail)
                }
                .buttonStyle(.plain)
                .accessibilityHint("Shows how this \(ThisDevice.noun) reaches the \(model.link.noun)")
            }
        }
    }

    private var titleWidth: CGFloat? {
        screenWidth > 0 ? max(0, screenWidth - 2 * Self.barItemInset) : nil
    }

    private var detail: String? {
        let link = model.link
        if link.waitingCount > 0 && !link.isReady { return "\(link.waitingCount) waiting" }
        let dragging = link.slowConnect && link.issue?.isConnecting == true
        return link.statusLine.tone == .problem || dragging ? "Details" : nil
    }
}

/// Offers its content no more than `max` points of width, even when asked for its
/// ideal size, as a toolbar menu sizes its label.
struct WidthCap: Layout {
    let max: CGFloat?

    private func proposal(_ proposal: ProposedViewSize) -> ProposedViewSize {
        guard let max else { return proposal }
        return ProposedViewSize(width: min(proposal.width ?? max, max), height: proposal.height)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        subviews.first?.sizeThatFits(self.proposal(proposal)) ?? .zero
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
    }
}

/// A status dot and the status words, pulsing while connecting, except in Low Power Mode.
struct LinkStatusLabel: View {
    @Environment(\.lowPowerMode) private var lowPowerMode
    let line: LinkStatusLine
    var detail: String? = nil

    private var tint: Color {
        switch line.tone {
        case .live: return .green
        case .waiting: return .orange
        case .problem: return .red
        }
    }

    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: "circle.fill")
                .font(.system(size: 6))
                .foregroundStyle(tint)
                .symbolEffect(.pulse, isActive: line.pulse && !lowPowerMode)
            Text(detail.map { "\(line.text) · \($0)" } ?? line.text)
                .font(.caption2.weight(.medium))
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
    }
}

private struct ConnectionSubtitle: ViewModifier {
    @Environment(AppModel.self) private var model
    let title: String

    private var subtitle: String? {
        if model.demoMode || model.link.isReady { return nil }
        return model.link.statusLine.text
    }

    func body(content: Content) -> some View {
        if #available(iOS 26.0, *), let subtitle {
            content
                .navigationTitle(title)
                .navigationSubtitle(subtitle)
        } else if #available(iOS 26.0, *) {
            content.navigationTitle(title)
        } else if model.demoMode || model.link.isReady {
            content.navigationTitle(title)
        } else {
            content
                .navigationTitle(title)
                .toolbar {
                    ToolbarItem(placement: .principal) {
                        VStack(spacing: 1) {
                            Text(title).font(.headline).lineLimit(1)
                            LinkStatusLabel(line: model.link.statusLine)
                        }
                    }
                }
        }
    }
}

extension View {
    /// A pushed screen's title, with the connection's status under it whenever
    /// the Mac isn't connected.
    func connectionTitle(_ title: String) -> some View {
        modifier(ConnectionSubtitle(title: title))
    }
}
