import SwiftUI

/// Under the projects list: a newer lpm for the live Mac and whether now is a
/// good time for it, the install of it once one runs or waits there, whoever
/// started it, what that did once it landed — or the answer to a check asked for
/// from the menu.
struct MacUpdateBar: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL

    private var store: MacUpdateStore { model.macUpdate }

    /// Off while the Mac is away, except for the restart that takes it away.
    private var visible: Bool {
        guard store.showsBar else { return false }
        switch store.state {
        case .restarting?, .updated?: return true
        default: return model.link.isReady
        }
    }

    var body: some View {
        if visible {
            HStack(spacing: 12) {
                icon
                    .frame(width: 22)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title)
                        .font(.subheadline.weight(.medium))
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                    detail
                }
                .layoutPriority(1)
                Spacer(minLength: 4)
                trailing
                    .fixedSize()
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14))
            .padding(.horizontal)
            .padding(.bottom, 6)
            .transition(.move(edge: .bottom).combined(with: .opacity))
        }
    }

    private var target: String { store.newer.map { "lpm \($0)" } ?? "lpm" }

    private var title: String {
        switch store.lookup {
        case .checking?: return "Checking for updates…"
        case .upToDate?: return "lpm is up to date"
        case .failed?: return "Couldn't check for updates"
        case nil: break
        }
        if let release = store.updatedTo { return "Updated to lpm \(release)" }
        if store.error != nil && store.state == nil { return "Couldn't update lpm" }
        switch store.state {
        case .checking?, .downloading?: return "Updating to \(target)"
        case .installing?: return "Installing \(target)…"
        case .restarting?: return "Restarting lpm…"
        case .updated?, nil:
            if let scheduled = store.scheduled { return "lpm \(scheduled.version) installs when done" }
            return "\(target) is available"
        }
    }

    /// Whether now is a good time to update, under the offer; nil when nothing
    /// is running there, or the Mac doesn't say.
    private var verdict: (kind: UpdateVerdict, line: String)? {
        guard store.lookup == nil, store.updatedTo == nil, store.state == nil, store.scheduled == nil,
              let impact = store.verdictImpact else { return nil }
        let line = impact.line
        return line.isEmpty ? nil : (impact.verdict, line)
    }

    @ViewBuilder
    private var detail: some View {
        if case .failed(let error)? = store.lookup {
            Text(error)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(2)
        } else if let error = store.error, store.state == nil {
            Text(error)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(2)
        } else if let verdict {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                if let symbol = verdict.kind.symbol {
                    Image(systemName: symbol)
                        .imageScale(.small)
                }
                Text(verdict.line)
                    .lineLimit(2)
            }
            .font(.caption)
            .foregroundStyle(verdict.kind.tint)
        } else {
            switch store.state {
            case .downloading(let percent)? where percent >= 0:
                ProgressView(value: Double(percent), total: 100)
                    .frame(maxWidth: 160)
            default:
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(store.updatedTo == nil ? 2 : 4)
                    .monospacedDigit()
            }
        }
    }

    private var subtitle: String {
        if store.lookup != nil { return store.version.map { "This Mac runs \($0)" } ?? "" }
        if let release = store.updatedTo {
            let summary = store.restartSummary(for: release)
            return summary.isEmpty ? "Restarted and reconnected" : summary
        }
        if store.cancelling { return "Cancelling…" }
        switch store.state {
        case .checking?: return "Checking…"
        case .downloading?: return "Downloading…"
        case .installing?: return "lpm restarts when it's done"
        case .restarting?: return "lpm Link reconnects when it's back"
        case .updated?, nil:
            if let scheduled = store.scheduled { return scheduled.waitingLine }
            return store.version.map { "This Mac runs \($0)" } ?? ""
        }
    }

    @ViewBuilder
    private var icon: some View {
        if let lookup = store.lookup {
            switch lookup {
            case .checking: ProgressView().controlSize(.small)
            case .upToDate: Image(systemName: "checkmark.circle.fill").foregroundStyle(.green)
            case .failed: Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.orange)
            }
        } else if store.updatedTo != nil {
            Image(systemName: "checkmark.circle.fill").foregroundStyle(.green)
        } else if store.error != nil && store.state == nil {
            Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.orange)
        } else {
            switch store.state {
            case .updated?, nil:
                Image(systemName: store.scheduled == nil ? "arrow.down.circle.fill" : "clock.fill")
                    .foregroundStyle(Color.accentColor)
            default:
                ProgressView().controlSize(.small)
            }
        }
    }

    @ViewBuilder
    private var trailing: some View {
        if store.updatedTo != nil {
            HStack(spacing: 4) {
                Button("What's New") { openWhatsNew() }
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                close
            }
        } else if let lookup = store.lookup {
            if lookup != .checking { close }
        } else {
            installButtons
        }
    }

    @ViewBuilder
    private var installButtons: some View {
        switch store.state {
        case nil where store.scheduled != nil && store.error == nil:
            Button("Cancel") { store.unschedule() }
                .buttonStyle(.bordered)
                .controlSize(.small)
        case nil:
            HStack(spacing: 4) {
                if store.canInstall {
                    offerButton
                        .buttonStyle(.borderedProminent)
                        .controlSize(.small)
                }
                close
            }
        case let state? where state.cancellable:
            Button("Cancel") { store.cancel() }
                .buttonStyle(.bordered)
                .controlSize(.small)
                .disabled(store.cancelling)
        default:
            EmptyView()
        }
    }

    private func openWhatsNew() {
        guard let page = store.updatedTo.flatMap(LandedUpdate.releasePage) else { return }
        store.dismiss()
        openURL(page)
    }

    /// Update After waits for the actions running there without asking; the
    /// rest go through the button that reviews what would stop.
    @ViewBuilder
    private var offerButton: some View {
        if store.error == nil, store.impact?.verdict == .waits {
            Button(UpdateVerdict.waits.action) { store.schedule() }
                .disabled(!model.link.isReady || store.scheduling)
        } else {
            MacUpdateButton {
                Text(store.error == nil ? store.impact?.verdict.action ?? "Update" : "Try Again")
            }
        }
    }

    private var close: some View {
        Button {
            store.dismiss()
        } label: {
            Image(systemName: "xmark")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(.secondary)
                .frame(width: 28, height: 28)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Close")
    }
}
