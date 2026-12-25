import Foundation

/// An agent's `lpm signin` waiting on the person (signin/approval.rs): a site the
/// project's agent browser is signed out of, the agent's reason, and the saved
/// login the Mac would type in. Only from a Mac whose `features` has
/// "signinApproval".
struct SignInRequest: Identifiable, Equatable {
    let id: String
    let agent: String
    let project: String
    let site: String
    let url: String
    /// The page it asks to open, for the card: no scheme, and "…" for a value that
    /// looks like a secret. Empty from an older Mac.
    let address: String
    let reason: String
    /// "lpm" for the agent browser, "my-chrome" for the person's own Chrome.
    let browser: String
    /// "asking"; "filling" while the Mac types the login in, "code" while the
    /// site asks for a code, "approving" while it waits for the person to
    /// approve the sign-in; "signingIn" once the person signs in themselves.
    let stage: String
    let login: SignInLogin?
    /// Why the Mac couldn't sign in by itself, when it tried, or that the site
    /// refused the last code.
    let note: String
    /// How many codes the site has refused.
    let refusedCodes: Int
    /// While the Mac types the login in: Cancel still stops it.
    let canCancel: Bool
    /// The paired computer whose agent asks: a server the Mac signs in from afar
    /// with a login it keeps, or another Mac it drives. Empty for the Mac's own
    /// agents.
    let machine: String
    /// The person can sign in themselves on `machine` (a Mac), though not from
    /// here. Never on a server, which has no screen.
    let signInThere: Bool

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        agent = o["agent"] as? String ?? ""
        project = o["project"] as? String ?? ""
        site = o["site"] as? String ?? ""
        url = o["url"] as? String ?? ""
        address = o["address"] as? String ?? ""
        reason = o["reason"] as? String ?? ""
        browser = o["browser"] as? String ?? "lpm"
        stage = o["stage"] as? String ?? "asking"
        login = (o["login"] as? [String: Any]).flatMap(SignInLogin.init)
        note = o["note"] as? String ?? ""
        refusedCodes = o["refusedCodes"] as? Int ?? 0
        canCancel = o["canCancel"] as? Bool ?? false
        machine = o["machine"] as? String ?? ""
        signInThere = o["signInThere"] as? Bool ?? false
    }

    var who: String { agent.isEmpty ? "An agent" : agent }
    var waiter: String { agent.isEmpty ? "The agent" : agent }
    var asking: Bool { stage == "asking" }
    var signingIn: Bool { stage == "signingIn" }
    var approving: Bool { stage == "approving" }
    var filling: Bool { stage == "filling" }
    /// The page it asks to open, when that says more than the site.
    var page: String { address == site ? "" : address }
    /// The site asks the person for something only they can give.
    var needsThem: Bool { stage == "code" || approving }
    var inMyChrome: Bool { browser == "my-chrome" }
    /// Another computer's agent: the site opens there, not on this Mac.
    var elsewhere: Bool { !machine.isEmpty }
    /// The Mac can type a saved login in when the person approves.
    var fillable: Bool { asking && (login?.canFill ?? false) && login?.rule != "self" }
    /// The way from the agent's ask to signed in, as the Mac's card draws it (desktop
    /// `signInSteps`): the Mac typing a saved login in, or the person signing in
    /// themselves, with the code or approval the site asks for on the way. Nil when
    /// nobody can sign the agent in from here.
    var track: SignInTrack? {
        let fills = filling || needsThem || fillable
        if asking && !fills && elsewhere && !signInThere { return nil }
        let extra: String? = stage == "code" ? "Code" : approving ? "Approve" : fills && login?.code == "ask" ? "Code" : nil
        let labels = ["Asked", fills ? "lpm types it in" : "You sign in"] + (extra.map { [$0] } ?? []) + ["Signed in"]
        return SignInTrack(labels: labels, at: asking ? 0 : needsThem ? 2 : 1)
    }
    var title: String {
        switch stage {
        case "signingIn": "Signing in to \(site)"
        case "filling": "Signing \(agent.isEmpty ? "the agent" : agent) in to \(site)"
        case "code": "Enter the sign-in code"
        case "approving": "Approve the sign-in"
        default: "\(who) wants to sign in to \(site)"
        }
    }
    /// Where the site opens on the Mac.
    var place: String { inMyChrome ? "your Chrome" : "the agent browser" }
}

/// The steps of a sign-in and the one it's on.
struct SignInTrack: Equatable {
    let labels: [String]
    let at: Int
}

/// The saved login the Mac would sign the agent in with. Its password stays on
/// the Mac.
struct SignInLogin: Equatable {
    let username: String
    /// "ask", "touchId" (Face ID here), "always" or "self".
    let rule: String
    /// "none", "key" (an authenticator key the Mac keeps) or "ask".
    let code: String
    let shared: Bool
    let canFill: Bool
    /// Email, banking and the like: Always warns first.
    let sensitive: Bool
    /// The paired Mac that keeps it, when not the Mac this phone talks to.
    let keptOn: String
    /// The site it signs in through when that isn't the one asked for: the
    /// Google or GitHub sign-in behind an app's "Continue with …".
    let via: String

    init?(_ o: [String: Any]) {
        guard let username = o["username"] as? String else { return nil }
        self.username = username
        rule = o["rule"] as? String ?? "ask"
        code = o["code"] as? String ?? "none"
        shared = o["shared"] as? Bool ?? false
        canFill = o["canFill"] as? Bool ?? false
        sensitive = o["sensitive"] as? Bool ?? false
        keptOn = o["keptOn"] as? String ?? ""
        via = o["via"] as? String ?? ""
    }

    var faceID: Bool { rule == "touchId" }
    /// "Saved login · Studio Mac · via accounts.google.com + authenticator code".
    func source(mac: String) -> String {
        let kept = "\(shared ? "Shared" : "Saved") login · \(keptOn.isEmpty ? mac : keptOn)"
        let line = via.isEmpty ? kept : "\(kept) · via \(via)"
        return code == "key" ? "\(line) + authenticator code" : line
    }
}
