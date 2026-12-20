import SwiftUI

/// An agent's `lpm signin`, as the Mac's card shows it: which site, for which
/// agent and why. With a saved login the person approves and the Mac types it
/// in; otherwise they sign in themselves on the Mac, where the project's agents
/// browse, then say Done here or there. The agent only hears the outcome.
struct SignInRequestSheet: View {
    @Environment(AppModel.self) private var model
    let first: SignInRequest
    @State private var always = false

    private var store: SignInStore { model.signin }
    /// The request as the Mac last listed it: it moves on in place.
    private var request: SignInRequest { store.requests.first { $0.id == first.id } ?? first }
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
        if request.fillable && request.signInThere {
            return "lpm on \(request.machine) types the password itself. \(request.waiter) only hears “signed in” or “denied”."
        }
        if request.fillable && request.elsewhere {
            return "lpm sends \(request.machine) the password to type in, and nothing else. \(request.waiter) only hears “signed in” or “denied”."
        }
        if request.fillable {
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
                header
                if request.asking && !request.reason.isEmpty { reasonBox }
                if request.asking && !request.note.isEmpty {
                    Label(request.note, systemImage: "exclamationmark.triangle")
                        .font(.footnote)
                        .foregroundStyle(.orange)
                }
                if request.fillable, let login = request.login { loginBox(login) }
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
                if request.asking || request.signingIn || request.approving { buttons }
            }
            .padding(20)
        }
    }

    private var header: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "person.badge.key")
                .font(.title3)
                .frame(width: 40, height: 40)
                .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 10))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(request.title).font(.headline)
                Text(subtitle).font(.subheadline).foregroundStyle(.secondary)
            }
        }
    }

    private var reasonBox: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("“\(request.reason)”").frame(maxWidth: .infinity, alignment: .leading)
            Text("— \(request.who)")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
        .padding(14)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
    }

    private func loginBox(_ login: SignInLogin) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: "key").foregroundStyle(.secondary).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(login.username).lineLimit(1)
                    Text(login.source(mac: macName)).font(.footnote).foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
                if login.sensitive {
                    Text("Email or money")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(.orange)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 2)
                        .background(Color.orange.opacity(0.14), in: Capsule())
                }
            }
            if !login.faceID && !login.shared {
                Toggle("Always allow for \(project)", isOn: $always)
                    .font(.subheadline)
                    .disabled(busy)
                if always && login.sensitive {
                    Label(
                        "This account can reach your email, money or other accounts. Any agent in \(project) could then sign in to it with no one watching.",
                        systemImage: "exclamationmark.triangle"
                    )
                    .font(.footnote)
                    .foregroundStyle(.orange)
                }
            }
        }
        .padding(14)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
    }

    private var buttons: some View {
        VStack(spacing: 8) {
            if request.fillable {
                Button {
                    store.answer(request, decision: "allow", always: always)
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
            if request.signingIn || !request.elsewhere {
                Button {
                    store.answer(request, decision: request.signingIn ? "done" : "self")
                } label: {
                    Text(request.signingIn ? "Done" : "Sign in on \(macName)").frame(maxWidth: .infinity, minHeight: 34)
                }
                .modifier(Prominent(on: !request.fillable && !request.approving))
                .disabled(busy)
            }
            let cancels = request.signingIn || request.approving
            Button(role: .destructive) {
                store.answer(request, decision: cancels ? "cancel" : "deny")
            } label: {
                Text(cancels ? "Cancel" : "Deny").frame(maxWidth: .infinity, minHeight: 34)
            }
            .disabled(busy)
        }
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
