import SwiftUI

/// Pairing a Mac: the first Mac, another one from "Add a machine", or a saved Mac
/// again. Tailscale comes first so the pairing works from anywhere; then the Macs
/// found on this Wi-Fi (tap, then approve on the Mac), then the QR code and the
/// typed code. The demo stays one tap away for people without a Mac.
struct PairingView: View {
    // Non-nil when shown as a sheet over the projects list: adds a Cancel button
    // that returns to it (reconnecting the previously active Mac).
    var onCancel: (() -> Void)? = nil
    @Environment(AppModel.self) private var model
    @State private var scanning = false
    @State private var discovery = MacDiscovery()
    @State private var resolvingNearbyId: String?
    // A nearby Mac whose address didn't answer, held for the alert that says so.
    @State private var unreachableMac: MacDiscovery.DiscoveredMac?
    // The Mac being paired via approve-on-Mac, kept so the waiting sheet can retry
    // and "Enter code instead" can prefill the address.
    @State private var approvalMacName = ""
    @State private var approvalHost = ""
    @State private var approvalPort = Int(MacStore.defaultPort)
    @State private var codeTarget: CodeTarget?
    @State private var lastScan: PairPayload?
    // A scanned code whose Mac has no away-from-home address, held until the user
    // says pairing for this Wi-Fi only is fine.
    @State private var heldScan: PairPayload?
    // A code the Camera opened lpm Link with, held until the user says to pair.
    @State private var linkToConfirm: PairPayload?
    @State private var showDetails = false
    // Without Tailscale a pairing works only on the Mac's Wi-Fi, so the ways to
    // pair stay hidden until Tailscale is set up or the user accepts that.
    @State private var localOnly = false
    @State private var tailscale = BuiltInTailscale.shared
    @AppStorage(LinkStore.usesTailscaleAppKey) private var usesApp = false

    private struct CodeTarget: Identifiable, Hashable {
        let id = UUID()
        var host = ""
        var port = Int(MacStore.defaultPort)
    }

    private var repairTarget: MacRecord? {
        model.link.repairMacId.flatMap { id in model.macs.first { $0.localId == id } }
    }

    private var pairedServerIds: Set<String> {
        var ids = Set(model.macs.compactMap(\.serverId))
        if let sid = repairTarget?.serverId { ids.remove(sid) }
        return ids
    }

    private var showsWaysToPair: Bool {
        repairTarget != nil || localOnly || AwayFromHomeCard.worksAnywhere(tailscale, usesApp: usesApp)
    }

    private static let issueAnchor = "pairing-issue"

    private var issue: ConnectionIssue? {
        guard model.link.pairing, codeTarget == nil, let issue = model.link.issue, !issue.isConnecting else { return nil }
        return issue
    }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    header
                    if repairTarget == nil { AwayFromHomeCard(localOnly: $localOnly) }
                    if showsWaysToPair {
                        NearbyMacsView(discovery: discovery, pairedServerIds: pairedServerIds,
                                       preferredServerId: repairTarget?.serverId,
                                       resolvingId: resolvingNearbyId, onPick: selectNearby)
                        otherWays
                        if let issue { issueCard(issue).id(Self.issueAnchor) }
                    }
                    if onCancel == nil { withoutAComputer }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
            }
            // The card sits under every way to pair, below the fold whenever a few
            // machines are nearby: a scanned or opened code that failed would
            // otherwise look like nothing happened.
            .onChange(of: issue, initial: true) { _, issue in
                guard issue != nil else { return }
                withAnimation { proxy.scrollTo(Self.issueAnchor, anchor: .bottom) }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .onAppear { discovery.start() }
        .onDisappear { discovery.stop() }
        .onChange(of: model.pairLink, initial: true) { _, link in
            if link != nil { receivePairLink() }
        }
        .onChange(of: model.scannerReturn, initial: true) { _, kept in
            if kept != nil { reopenScanner() }
        }
        .background(Color(uiColor: .systemGroupedBackground).ignoresSafeArea())
        .toolbar {
            if let onCancel {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Cancel") { onCancel() }
                }
            }
        }
        .navigationDestination(item: $codeTarget) { target in
            EnterCodeView(host: target.host, port: target.port)
        }
        .sheet(isPresented: $scanning) {
            QRScannerView(onScan: scanned, onEnterCode: { codeTarget = CodeTarget() }, onOpenSettings: keepScanner)
        }
        .sheet(isPresented: Binding(
            get: { model.approvalPairing != nil },
            set: { if !$0 { model.cancelApprovalPairing() } }
        )) {
            ApprovalPairingSheet(
                macName: approvalMacName,
                onCancel: { model.cancelApprovalPairing() },
                onRetry: retryApproval,
                onEnterCode: enterCodeInstead
            )
        }
        .alert("This code works on this Wi-Fi only",
               isPresented: Binding(get: { heldScan != nil }, set: { if !$0 { heldScan = nil } })) {
            Button("Pair for this Wi-Fi") {
                if let scan = heldScan { pair(scan) }
                heldScan = nil
            }
            Button("Not now", role: .cancel) { heldScan = nil }
        } message: {
            Text("Tailscale isn't set up on this computer yet, so lpm Link can reach it only on its Wi-Fi. To use it from anywhere, set up Tailscale in lpm (+ above your projects → Phone) and scan a new code — or add it later.")
        }
        .alert("Pair with this computer?",
               isPresented: Binding(get: { linkToConfirm != nil }, set: { if !$0 { linkToConfirm = nil } }),
               presenting: linkToConfirm) { link in
            Button(wifiOnly(link) ? "Pair for this Wi-Fi" : "Pair") { pairFromLink(link) }
            Button("Cancel", role: .cancel) {}
        } message: { link in
            Text(linkMessage(link))
        }
        .alert("Couldn't reach \(unreachableMac?.displayName ?? "this computer")",
               isPresented: Binding(get: { unreachableMac != nil }, set: { if !$0 { unreachableMac = nil } }),
               presenting: unreachableMac) { mac in
            Button("Try Again") { selectNearby(mac) }
            Button("Enter Code") { codeTarget = CodeTarget() }
            Button("Cancel", role: .cancel) {}
        } message: { _ in
            Text("It's listed on this Wi-Fi, but its address didn't answer. Make sure lpm is open on it, or pair with the code from lpm (+ above your projects → Phone).")
        }
    }

    // MARK: sections

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.largeTitle.weight(.bold))
                .fixedSize(horizontal: false, vertical: true)
            Text(subtitle)
                .font(.callout)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
            if repairTarget == nil { setupVideoLink }
        }
        .padding(.top, onCancel == nil ? 28 : 8)
    }

    private static let setupVideoURL = URL(string: "https://www.youtube.com/watch?v=6tiTDB6XynM")!

    private var setupVideoLink: some View {
        Link(destination: Self.setupVideoURL) {
            Label {
                HStack(spacing: 6) {
                    Text("Watch how to connect").fontWeight(.semibold)
                    Text("3:41").foregroundStyle(Color.secondary).monospacedDigit()
                }
            } icon: {
                Image(systemName: "play.rectangle.fill")
            }
            .font(.callout)
        }
        .padding(.top, 4)
    }

    private var title: String {
        if let repairTarget { return "Pair “\(repairTarget.displayName)” again" }
        return onCancel == nil ? "Connect to your computer" : "Add a machine"
    }

    private var subtitle: String {
        let noun = repairTarget?.noun ?? MachineNoun.unknown
        switch model.link.repairReason {
        case .notRecognized?:
            return "It no longer recognizes this \(ThisDevice.noun). Approve it on the \(noun) — its name and addresses stay as they are."
        case .removed?:
            return "This \(ThisDevice.noun) was removed on it. Pair on that \(noun) itself: approve it there, or use its QR code or pairing code."
        case .identity?:
            return "Pairing again confirms it's your \(noun). Approve it on the \(noun) — its name and addresses stay as they are."
        case .chosen?:
            return "Approve this \(ThisDevice.noun) on the \(noun) again. Its name and addresses stay as they are."
        case nil:
            return showsWaysToPair
                ? "Open lpm on your computer. Pick it below, then approve it there."
                : "lpm reaches your computer from anywhere over Tailscale. Set it up first, or pair for this Wi-Fi only."
        }
    }

    /// For a phone with no computer to pair: the sample one, and the link to put lpm
    /// on a computer.
    private var withoutAComputer: some View {
        VStack(spacing: 19) {
            Button {
                model.enterDemo()
            } label: {
                Label("No computer nearby? Try the demo", systemImage: "play.circle")
            }
            ShareLink(item: HelpSection.tellFriendLink) {
                Label("Need lpm on your computer? Send the link", systemImage: "square.and.arrow.up")
            }
        }
        .font(.subheadline)
        .frame(maxWidth: .infinity)
    }

    private var otherWays: some View {
        HStack(spacing: 10) {
            wayTile(icon: "qrcode.viewfinder", title: repairTarget == nil ? "Scan QR code" : "Scan QR code instead") {
                scanning = true
            }
            wayTile(icon: "keyboard", title: "Enter a code") {
                codeTarget = CodeTarget()
            }
        }
    }

    private func wayTile(icon: String, title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 6) {
                Image(systemName: icon).font(.system(size: 20, weight: .medium))
                Text(title).font(.subheadline.weight(.medium)).multilineTextAlignment(.center)
            }
            .foregroundStyle(Color.accentColor)
            .frame(maxWidth: .infinity, minHeight: 64)
            .padding(.vertical, 6)
            .background(Color(uiColor: .secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    private func issueCard(_ issue: ConnectionIssue) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            IssueCard(issue: issue) { action in
                switch action {
                case .retry: if let lastScan { pair(lastScan) } else { scanning = true }
                case .enterNewCode: scanning = true
                case .details: showDetails.toggle()
                default: model.perform(action, for: issue)
                }
            }
            if showDetails {
                ForEach(Array(model.link.checks.keys.sorted()), id: \.self) { host in
                    Text("\(host): \(model.link.checks[host]?.detail ?? "")")
                        .font(.footnote.monospaced())
                        .foregroundStyle(.secondary)
                }
            }
        }
    }

    // MARK: flows

    private func keepScanner() {
        ScannerReturn(adding: onCancel != nil, repairMacId: model.link.repairMacId, localOnly: localOnly).keep()
    }

    /// Back from allowing the camera in Settings, which restarted the app.
    private func reopenScanner() {
        guard let kept = model.scannerReturn, kept.adding == (onCancel != nil) else { return }
        model.scannerReturn = nil
        localOnly = kept.localOnly
        scanning = true
    }

    private func scanned(_ payload: PairPayload) {
        if wifiOnly(payload) { heldScan = payload } else { pair(payload) }
    }

    /// A code whose Mac has no away-from-home address, before the user has said
    /// pairing for this Wi-Fi only is fine.
    private func wifiOnly(_ payload: PairPayload) -> Bool {
        repairTarget == nil && !localOnly && !payload.hosts.contains { AddressKind.of($0).worksAway }
    }

    /// Takes the Camera's code once this is the pairing screen on show, clearing
    /// what covers it first so the question isn't asked behind a sheet.
    private func receivePairLink() {
        guard onCancel != nil || model.macs.isEmpty, let link = model.takePairLink() else { return }
        let covered = scanning || codeTarget != nil || model.approvalPairing != nil
        scanning = false
        codeTarget = nil
        heldScan = nil
        unreachableMac = nil
        if model.approvalPairing != nil { model.cancelApprovalPairing() }
        guard covered else { linkToConfirm = link; return }
        Task {
            try? await Task.sleep(for: .milliseconds(600))
            linkToConfirm = link
        }
    }

    private func linkMessage(_ payload: PairPayload) -> String {
        let ask = "lpm Link will pair with the computer at \(payload.host). Pair only with a code from your own computer."
        return wifiOnly(payload)
            ? ask + " Tailscale isn't set up on it yet, so it works on this Wi-Fi only."
            : ask
    }

    /// Pairs the code the user said yes to. Without Tailscale on this phone that's
    /// over the Wi-Fi, which the screen then says, with the ways to pair showing.
    private func pairFromLink(_ payload: PairPayload) {
        if !showsWaysToPair { localOnly = true }
        pair(payload)
    }

    private func pair(_ payload: PairPayload) {
        lastScan = payload
        showDetails = false
        model.pair(hosts: payload.hosts, port: payload.port, code: payload.code,
                   fingerprint: payload.fingerprint)
    }

    /// Tap a nearby Mac: resolve its address and start approve-on-Mac pairing. A
    /// machine that can't show the approval dialog (a headless host) goes straight
    /// to the typed code with its address filled in.
    private func selectNearby(_ mac: MacDiscovery.DiscoveredMac) {
        resolvingNearbyId = mac.id
        Task {
            let resolved = await discovery.resolve(mac)
            resolvingNearbyId = nil
            guard let resolved else {
                unreachableMac = mac
                return
            }
            approvalMacName = mac.displayName
            approvalHost = resolved.host
            approvalPort = Int(resolved.port)
            if mac.requestPair {
                model.pairViaApproval(host: resolved.host, port: Int(resolved.port))
            } else {
                codeTarget = CodeTarget(host: resolved.host, port: Int(resolved.port))
            }
        }
    }

    private func retryApproval() {
        guard !approvalHost.isEmpty else { return }
        model.pairViaApproval(host: approvalHost, port: approvalPort)
    }

    private func enterCodeInstead() {
        model.cancelApprovalPairing()
        codeTarget = CodeTarget(host: approvalHost, port: approvalPort)
    }
}
