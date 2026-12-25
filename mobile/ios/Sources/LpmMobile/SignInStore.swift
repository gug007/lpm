import Foundation

/// The `lpm signin` requests waiting on the live Mac. The Mac owns the list and
/// pushes it whenever it changes; this mirrors it and sends the answer back.
@Observable @MainActor
final class SignInStore {
    @ObservationIgnored weak var model: AppModel?

    private(set) var requests: [SignInRequest] = []
    /// The request whose answer is on its way.
    private(set) var answering: String?
    var error: String?
    /// Requests swiped away here; they stay open on the Mac.
    private var setAside: Set<String> = []
    /// The Mac can stop every agent sign-in at once.
    private(set) var canStop = false
    private(set) var stopping = false

    /// The request the sheet shows: the oldest one not set aside.
    var shown: SignInRequest? { requests.first { !setAside.contains($0.id) } }
    var waiting: Int { max(0, requests.count - 1) }

    // MARK: from the Mac

    func noteReady(features: Set<String>) {
        canStop = features.contains(LpmClient.signinStopFeature)
        guard features.contains(LpmClient.signinApprovalFeature) else {
            requests = []
            return
        }
        model?.client?.requestSignInRequests()
    }

    func apply(_ list: [SignInRequest]) {
        let before = Dictionary(requests.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        requests = list
        let open = Set(list.map(\.id))
        setAside.formIntersection(open)
        for request in list where request.needsThem {
            let was = before[request.id]
            if was?.stage != request.stage || was?.refusedCodes != request.refusedCodes {
                setAside.remove(request.id)
            }
        }
        if let answering, !open.contains(answering) { self.answering = nil }
    }

    func answered(id: String, error: String?) {
        if answering == id { answering = nil }
        self.error = error
    }

    func handleConnectionReset() {
        answering = nil
        error = nil
        stopping = false
    }

    func stopped(changed: Int, error: String?) {
        stopping = false
        if let error {
            model?.actionError = error
            return
        }
        Haptics.success()
        let mac = model?.activeRecord?.displayName ?? "the \(model?.link.noun ?? "Mac")"
        var notice = "Every agent browser on \(mac) is closed and signed out of every site."
        if changed > 0 {
            notice += " \(changed) “Always” login\(changed == 1 ? "" : "s") went back to “Ask me each time”."
        }
        model?.notice = notice
    }

    // MARK: to the Mac

    /// "deny", "self" or "allow" while it asks ("always" sets the login to
    /// Always), "code" with the code the site asks for, "cancel" while the Mac types the
    /// login in, "done" or "cancel" while signing in. Approving a Face ID login asks for Face ID first.
    func answer(_ request: SignInRequest, decision: String, always: Bool = false, code: String? = nil) {
        error = nil
        guard decision == "allow", request.login?.faceID == true else {
            return send(request, decision: decision, always: always, code: code)
        }
        answering = request.id
        Task {
            if await AppLock.ownerConfirms("Sign \(request.who) in to \(request.site)") {
                send(request, decision: decision, always: always, code: code)
            } else {
                answering = nil
                error = "Face ID didn't confirm it."
            }
        }
    }

    private func send(_ request: SignInRequest, decision: String, always: Bool, code: String?) {
        answering = request.id
        model?.client?.answerSignIn(id: request.id, decision: decision, always: always, code: code)
    }

    /// Stop everything on the live Mac, after the person said yes.
    func stopEverything() {
        stopping = true
        model?.client?.stopSignins()
    }

    func setAside(_ request: SignInRequest) {
        setAside.insert(request.id)
    }
}
