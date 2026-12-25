import SwiftUI

/// Typed pairing, in the order lpm on the Mac shows it: the code first, then the
/// address under it. The port almost never changes, so it sits out of the way.
struct EnterCodeView: View {
    @Environment(AppModel.self) private var model
    @State private var typed: ManualPairing
    @State private var showDetails = false
    // Pair was pressed here. Until then the pairing state is whatever came before
    // this screen — a scanned code that failed — which isn't about what's typed.
    @State private var submitted = false
    @FocusState private var focus: Field?

    private enum Field { case code, host, port }

    init(host: String = "", port: Int = Int(MacStore.defaultPort)) {
        _typed = State(initialValue: ManualPairing(host: host, port: String(port)))
    }

    /// What's typed, each detail where it belongs: the whole line lpm shows fits in
    /// either field.
    private var details: ManualPairing { typed.sorted }

    private var canPair: Bool {
        !details.cleanCode.isEmpty && !details.host.isEmpty && details.problem == nil && !pairing
    }

    private var pairing: Bool {
        model.link.pairing && model.connection == .connecting
    }

    private var issue: ConnectionIssue? {
        guard submitted, model.link.pairing, let issue = model.link.issue, !issue.isConnecting else { return nil }
        return issue
    }

    var body: some View {
        Form {
            Section("Pairing code") {
                TextField("AB12-CD34", text: $typed.code)
                    .font(.system(.title2, design: .monospaced).weight(.semibold))
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .focused($focus, equals: .code)
                    .submitLabel(.next)
                    .onSubmit { focus = .host }
            }

            Section {
                TextField("192.168.1.20", text: $typed.host)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .focused($focus, equals: .host)
                    .submitLabel(.go)
                    .onSubmit(pair)
                LabeledContent("Port") {
                    TextField("8765", text: $typed.port)
                        .keyboardType(.numberPad)
                        .multilineTextAlignment(.trailing)
                        .focused($focus, equals: .port)
                }
                .contentShape(Rectangle())
                .onTapGesture { focus = .port }
            } header: {
                Text("Computer address")
            } footer: {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Shown under the code in lpm (+ above your projects → Phone).")
                    if let problem = details.problem {
                        Text(problem).foregroundStyle(.red)
                    } else if let hint = addressHint {
                        Text(hint).foregroundStyle(hintTint)
                    }
                }
            }

            Section {
                Button(action: pair) {
                    HStack(spacing: 8) {
                        if pairing { ProgressView().controlSize(.small) }
                        Text(pairing ? "Pairing…" : "Pair").font(.headline)
                    }
                    .frame(maxWidth: .infinity, minHeight: 32)
                }
                .disabled(!canPair)
            }

            if let issue {
                Section {
                    IssueCard(issue: issue) { action in
                        switch action {
                        case .retry: pair()
                        case .enterNewCode: typed.code = ""; focus = .code
                        case .details: showDetails.toggle()
                        default: model.perform(action, for: issue)
                        }
                    }
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
                    if showDetails {
                        ForEach(Array(model.link.checks.keys.sorted()), id: \.self) { h in
                            LabeledContent(h, value: model.link.checks[h]?.detail ?? "")
                                .font(.footnote.monospaced())
                        }
                    }
                }
            }
        }
        .navigationTitle("Enter a Code")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { if typed.code.isEmpty { focus = .code } }
        .onChange(of: typed.code) { old, new in sortIfPasted(from: old, to: new) }
        .onChange(of: typed.host) { old, new in sortIfPasted(from: old, to: new) }
        .onChange(of: focus) { _, _ in typed = details }
    }

    /// What the typed address is good for, so a home address isn't mistaken for
    /// one that works away from home.
    private var addressHint: String? {
        let h = details.host
        guard !h.isEmpty else { return nil }
        switch AddressKind.of(h) {
        case .tailscale: return "Tailscale address — works from anywhere."
        case .home, .localName: return "Home network address — works on this Wi-Fi only."
        default: return nil
        }
    }

    private var hintTint: Color {
        AddressKind.of(details.host) == .tailscale ? .green : .orange
    }

    private func sortIfPasted(from old: String, to new: String) {
        if pastedText(from: old, to: new) != nil { typed = details }
    }

    private func pair() {
        guard canPair else { return }
        typed = details
        focus = nil
        showDetails = false
        submitted = true
        model.pair(hosts: [details.host], port: details.portNumber, code: details.cleanCode)
    }
}
