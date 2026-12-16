import SwiftUI

/// The desktop's Share tab… popover as a sheet. Opening it shares the tab and
/// puts the link on the clipboard, so sending it is the next step; people ask to
/// join through it and are let in here, on the desktop or on another phone.
struct ShareTabSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let term: TerminalInfo
    @State private var qrOpen = false
    /// The share as it last was, still shown while the sheet goes away.
    @State private var last: TabShare?

    private var store: TabShareStore { model.tabShares }
    private var live: TabShare? { store.share(for: term.id) }
    private var share: TabShare? { live ?? last }
    private var project: String { model.projectLabel(term.project) }
    private var mac: String { model.link.macLabel }

    var body: some View {
        NavigationStack {
            Form {
                if let share {
                    linkSection(share)
                    accessSection(share)
                    SharePeopleSection(share: share)
                    stopSection(share)
                } else {
                    Section {
                        if store.error == nil {
                            HStack(spacing: 10) {
                                ProgressView()
                                Text("Making the link…").foregroundStyle(.secondary)
                            }
                        }
                    } footer: {
                        if let error = store.error {
                            Text(error).foregroundStyle(.red)
                        }
                    }
                }
            }
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 1) {
                        Text("Share \(term.label)").font(.headline).lineLimit(1)
                        Text(project.isEmpty ? "From \(mac)" : "\(project) · from \(mac)")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        // Ended, here or on the Mac. Until then the sheet stays, as the tab is
        // still shared.
        .onChange(of: live, initial: true) { _, now in
            if let now { last = now } else if last != nil { dismiss() }
        }
        .onAppear {
            store.openTerminal = term.id
            store.start(term, project: project)
        }
        .onDisappear {
            if store.openTerminal == term.id { store.openTerminal = nil }
        }
    }

    private func linkSection(_ share: TabShare) -> some View {
        Section {
            HStack(spacing: 10) {
                Text(share.shortLink)
                    .font(.callout.monospaced())
                    .lineLimit(1)
                    .truncationMode(.middle)
                Spacer(minLength: 8)
                Button(store.copied == share.terminalId ? "Copied" : "Copy Link") {
                    Haptics.tap()
                    store.copy(share)
                }
                .buttonStyle(.borderless)
            }
            if let url = URL(string: share.link) {
                ShareLink(item: url) {
                    Label("Share Link…", systemImage: "square.and.arrow.up")
                }
            }
            if let qr = share.qrLink {
                Button {
                    withAnimation { qrOpen.toggle() }
                } label: {
                    Label(qrOpen ? "Hide QR Code" : "Show QR Code", systemImage: "qrcode")
                }
                if qrOpen {
                    QRCodeImage(text: qr)
                        .frame(width: 180, height: 180)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                        .accessibilityLabel("QR code for the link")
                }
            }
        } header: {
            Text("Link")
        } footer: {
            VStack(alignment: .leading, spacing: 6) {
                Text(share.hint(copied: store.copied == share.terminalId))
                if let error = store.error {
                    Text(error).foregroundStyle(.red)
                }
            }
        }
    }

    private func stopSection(_ share: TabShare) -> some View {
        let stopping = store.stopping?.id == share.id
        return Section {
            Button(stopping ? "Stopping…" : "Stop Sharing", role: .destructive) {
                Haptics.warning()
                store.stop(share)
            }
            .disabled(stopping)
        } footer: {
            if stopping, !model.link.isReady {
                Text("Not connected to \(mac), so the tab is still shared. Keep lpm Link open and sharing stops once it's connected again.")
                    .foregroundStyle(.orange)
            }
        }
    }

    private func accessSection(_ share: TabShare) -> some View {
        Section {
            Picker("People you let in can", selection: Binding(
                get: { share.canType },
                set: { store.setCanType(share, $0) }
            )) {
                Text("Watch").tag(false)
                Text("Watch and Type").tag(true)
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            .disabled(store.busy)
        } header: {
            Text("People you let in can")
        } footer: {
            if share.canType {
                Label("They can run commands on \(mac) from this tab. You can take it back any time.",
                      systemImage: "exclamationmark.triangle")
                    .foregroundStyle(.orange)
            }
        }
    }
}

extension View {
    /// The Share sheet of the tab `sharing` names, while it does.
    func shareTabSheet(_ sharing: Binding<TerminalInfo?>) -> some View {
        sheet(item: sharing) { term in ShareTabSheet(term: term) }
    }
}
