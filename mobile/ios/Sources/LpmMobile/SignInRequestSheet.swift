import SwiftUI

/// An agent's `lpm signin`, as the Mac's card shows it: which site, for which
/// agent and why. With a saved login the person approves and the Mac types it
/// in; otherwise they sign in themselves on the Mac, where the project's agents
/// browse, then say Done here or there. The agent only hears the outcome.
struct SignInRequestSheet: View {
    @Environment(AppModel.self) private var model
    let first: SignInRequest
    @State private var always = false
    @State private var picked: String?
    @State private var password = ""

    private var store: SignInStore { model.signin }
    /// The request as the Mac last listed it, on the account picked here: it moves
    /// on in place.
    private var request: SignInRequest {
        (store.requests.first { $0.id == first.id } ?? first).with(account: picked)
    }
    private var busy: Bool { store.answering == request.id }
    private var macName: String { model.link.macLabel }

    /// Where the agent asking works.
    private var host: String { request.elsewhere ? request.machine : macName }
    /// Its project as the projects list names it; another computer's keeps its id.
    private var project: String { request.elsewhere ? request.project : model.projectLabel(request.project) }

    private var subtitle: String {
        let place = request.project.isEmpty ? host : "\(project) on \(host)"
        let line = "\(place) · \(request.inMyChrome ? "your Chrome" : "agent browser")"
        return store.waiting > 0 ? "\(line) · \(store.waiting) more waiting" : line
    }

    private var line: String {
        if request.signingIn {
            return "Sign in to \(request.site) in \(request.place) on \(host), then press Done. \(request.waiter) waits until then."
        }
        if request.types && request.signInThere {
            return "lpm on \(request.machine) types the password itself. \(request.waiter) only hears “signed in” or “denied”."
        }
        if request.types && request.elsewhere {
            return "lpm sends \(request.machine) the password to type in, and nothing else. \(request.waiter) only hears “signed in” or “denied”."
        }
        if request.types {
            return "lpm types the password itself. \(request.waiter) only hears “signed in” or “denied”."
        }
        if request.signInThere {
            return "To sign in yourself, answer it on \(request.machine). \(request.waiter) only hears the outcome."
        }
        if request.elsewhere {
            return "\(request.waiter) hears “denied” until there’s a login to fill."
        }
        return "The site opens in \(request.place) on \(macName), and you sign in there yourself. \(request.waiter) only hears whether you did."
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let track = request.track { SignInStageTrack(track: track) }
                RequestSheetHeader(icon: "person.badge.key", title: request.title, subtitle: subtitle)
                if request.asking { SignInReasonBox(request: request) }
                if request.asking && !request.note.isEmpty {
                    Label(request.note, systemImage: "exclamationmark.triangle")
                        .font(.footnote)
                        .foregroundStyle(.orange)
                }
                if let login = request.login, request.types || (request.asking && request.accounts.count > 1) {
                    SignInLoginBox(
                        login: login,
                        accounts: request.accounts,
                        project: project,
                        macName: macName,
                        busy: busy,
                        picked: $picked,
                        always: $always,
                        password: $password,
                        onSubmit: savePassword
                    )
                }
                switch request.stage {
                case "filling":
                    HStack(spacing: 8) {
                        ProgressView()
                        Text("lpm is typing the saved login in. \(request.waiter) only hears whether it worked.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                case "code":
                    SignInCodeEntry(
                        request: request,
                        macName: macName,
                        busy: busy,
                        send: { code in store.answer(request, decision: "code", code: code) },
                        signInOnMac: request.elsewhere ? nil : { store.answer(request, decision: "self") }
                    )
                    .id(request.refusedCodes)
                case "approving":
                    HStack(alignment: .top, spacing: 8) {
                        ProgressView()
                        Text("\(request.site) waits for you to approve the sign-in: the prompt it sent your phone, or your security key. \(request.waiter) waits until then.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                default:
                    Text(line)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                if let error = store.error {
                    Text(error).font(.footnote).foregroundStyle(.red)
                }
                if request.asking || request.signingIn || request.approving || request.canCancel { buttons }
            }
            .padding(20)
        }
    }

    private func savePassword() {
        guard !password.isEmpty, !busy else { return }
        store.answer(request, decision: "password", login: picked, password: password)
        password = ""
    }

    private var buttons: some View {
        VStack(spacing: 8) {
            if request.needsPassword {
                Button(action: savePassword) {
                    Text("Save and try again").frame(maxWidth: .infinity, minHeight: 34)
                }
                .buttonStyle(.borderedProminent)
                .disabled(busy || password.isEmpty)
            }
            if request.fillable {
                Button {
                    store.answer(request, decision: "allow", always: always, login: picked)
                } label: {
                    Label(
                        request.login?.faceID == true ? "Approve with Face ID" : "Approve",
                        systemImage: request.login?.faceID == true ? "faceid" : "checkmark"
                    )
                    .frame(maxWidth: .infinity, minHeight: 34)
                }
                .buttonStyle(.borderedProminent)
                .disabled(busy)
            }
            if request.signingIn || (!request.elsewhere && !request.filling) {
                Button {
                    store.answer(request, decision: request.signingIn ? "done" : "self")
                } label: {
                    Text(request.signingIn ? "Done" : "Sign in on \(macName)").frame(maxWidth: .infinity, minHeight: 34)
                }
                .modifier(Prominent(on: !request.types && !request.approving))
                .disabled(busy)
            }
            let cancels = !request.asking
            HStack(spacing: 8) {
                Button(role: .destructive) {
                    store.answer(request, decision: cancels ? "cancel" : "deny")
                } label: {
                    Text(cancels ? "Cancel" : "Deny").frame(maxWidth: .infinity, minHeight: 34)
                }
                if !cancels && request.canNever { denyMenu }
            }
            .disabled(busy)
        }
    }

    /// Never for this site: agents of the project are then turned down without asking.
    private var denyMenu: some View {
        Menu {
            Button("Deny this time") { store.answer(request, decision: "deny") }
            Button(role: .destructive) {
                store.answer(request, decision: "never")
            } label: {
                Text("Never for \(request.site)")
                Text("Lift it any time in Browser & sign-ins")
            }
        } label: {
            Image(systemName: "chevron.down")
                .font(.footnote.weight(.semibold))
                .frame(width: 44, height: 34)
                .contentShape(Rectangle())
        }
        .accessibilityLabel("More ways to deny")
    }
}

/// The filled style for the one main button, the plain one otherwise.
private struct Prominent: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        if on { content.buttonStyle(.borderedProminent) } else { content.buttonStyle(.bordered) }
    }
}

/// Shows the live Mac's oldest waiting `lpm signin` request over whatever is
/// open, another sheet included. Swiping it away leaves it waiting on the Mac.
struct SignInSheets: ViewModifier {
    @Environment(AppModel.self) private var model
    @State private var presenter = TopSheetPresenter()

    func body(content: Content) -> some View {
        content
            .onChange(of: model.signin.shown?.id, initial: true) { _, _ in show() }
            .onDisappear { presenter.dismiss() }
    }

    private func show() {
        guard let request = model.signin.shown else { return presenter.dismiss() }
        presenter.present(SignInRequestSheet(first: request).environment(model)) { [model] in
            model.signin.setAside(request)
        }
    }
}
