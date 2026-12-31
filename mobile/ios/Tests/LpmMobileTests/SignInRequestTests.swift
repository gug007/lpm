import XCTest
@testable import LpmMobile

final class SignInRequestTests: XCTestCase {
    private let frame = """
    {"t":"signinRequests","requests":[{"id":"s1","agent":"Codex","project":"storefront","site":"console.acme.dev",\
    "url":"https://console.acme.dev","reason":"Publish the 2.4 release notes","browser":"lpm","stage":"asking"},\
    {"id":"","site":"dropped.dev"}]}
    """

    func testReadsTheMacsListAndDropsOneWithoutAnId() {
        guard case .signinRequests(let list) = Wire.Inbound.parse(frame) else { return XCTFail("not a sign-in list") }
        XCTAssertEqual(list.map(\.id), ["s1"])
        XCTAssertEqual(list[0].title, "Codex wants to sign in to console.acme.dev")
        XCTAssertEqual(list[0].place, "the agent browser")
        XCTAssertFalse(list[0].signingIn)
    }

    func testNamesSigningInAndTheUsersOwnChrome() {
        let request = SignInRequest(["id": "s2", "site": "github.com", "browser": "my-chrome", "stage": "signingIn"])!
        XCTAssertEqual(request.title, "Signing in to github.com")
        XCTAssertEqual(request.place, "your Chrome")
        XCTAssertEqual(request.waiter, "The agent")
    }

    func testAnAnswerTheMacRefusedSaysWhy() {
        let refused = #"{"t":"answerSignin","id":"s1","ok":false,"error":"that request is gone"}"#
        guard case .answerSignin(let id, let error) = Wire.Inbound.parse(refused) else { return XCTFail("not an answer") }
        XCTAssertEqual(id, "s1")
        XCTAssertEqual(error, "that request is gone")
    }

    func testSendsTheDecision() throws {
        let sent = try JSONSerialization.jsonObject(with: Data(Wire.answerSignin(id: "s1", decision: "self").utf8)) as? [String: String]
        XCTAssertEqual(sent, ["t": "answerSignin", "id": "s1", "decision": "self"])
    }

    func testReadsTheSavedLoginTheMacWouldTypeIn() {
        let request = SignInRequest([
            "id": "s3", "agent": "Codex", "project": "storefront", "site": "console.acme.dev", "stage": "asking",
            "login": ["username": "dev@acme.dev", "rule": "touchId", "code": "key", "shared": false, "canFill": true, "sensitive": false],
            "note": "",
        ])!
        XCTAssertTrue(request.fillable)
        XCTAssertEqual(request.login?.username, "dev@acme.dev")
        XCTAssertTrue(request.login?.faceID ?? false)
        XCTAssertEqual(request.login?.source(mac: "Studio"), "Saved login · Studio + authenticator code")
    }

    func testTracksTheWayToSignedIn() {
        let saved: [String: Any] = ["username": "dev", "rule": "ask", "code": "ask", "canFill": true]
        let asking = SignInRequest(["id": "t1", "site": "a.dev", "stage": "asking", "login": saved])!
        XCTAssertEqual(asking.track, SignInTrack(labels: ["Asked", "lpm types it in", "Code", "Signed in"], at: 0))
        let approving = SignInRequest(["id": "t2", "site": "a.dev", "stage": "approving", "login": saved])!
        XCTAssertEqual(approving.track, SignInTrack(labels: ["Asked", "lpm types it in", "Approve", "Signed in"], at: 2))
        let filling = SignInRequest(["id": "t3", "site": "a.dev", "stage": "filling"])!
        XCTAssertEqual(filling.track, SignInTrack(labels: ["Asked", "lpm types it in", "Signed in"], at: 1))
        let signingIn = SignInRequest(["id": "t4", "site": "a.dev", "stage": "signingIn"])!
        XCTAssertEqual(signingIn.track, SignInTrack(labels: ["Asked", "You sign in", "Signed in"], at: 1))
        XCTAssertNil(SignInRequest(["id": "t5", "site": "a.dev", "machine": "build-box"])!.track)
        let there = SignInRequest(["id": "t6", "site": "a.dev", "machine": "Studio", "signInThere": true])!
        XCTAssertEqual(there.track?.labels, ["Asked", "You sign in", "Signed in"])
    }

    func testCantApproveALoginTheMacCouldntType() {
        let failed = SignInRequest([
            "id": "s4", "site": "github.com", "stage": "asking",
            "login": ["username": "dev", "rule": "ask", "code": "none", "shared": true, "canFill": false],
            "note": "lpm couldn't sign in by itself: the site didn't take the password; it may have changed.",
        ])!
        XCTAssertFalse(failed.fillable)
        XCTAssertEqual(failed.login?.source(mac: "Studio"), "Shared login · Studio")
        let through = SignInRequest([
            "id": "s4", "site": "notes.acme.dev",
            "login": ["username": "dev@gmail.com", "rule": "ask", "code": "key", "canFill": true, "via": "accounts.google.com"],
        ])!
        XCTAssertEqual(through.login?.source(mac: "Studio"), "Saved login · Studio · via accounts.google.com + authenticator code")
        let never = SignInRequest(["id": "s5", "site": "github.com", "login": ["username": "dev", "rule": "self", "canFill": true]])!
        XCTAssertFalse(never.fillable)
        XCTAssertFalse(SignInRequest(["id": "s6", "site": "github.com"])!.fillable)
    }

    func testAServersRequestNamesTheServer() {
        let request = SignInRequest(["id": "s9", "project": "api", "site": "github.com", "machine": "build-box"])!
        XCTAssertTrue(request.elsewhere)
        XCTAssertFalse(request.signInThere)
        XCTAssertEqual(request.machine, "build-box")
        XCTAssertFalse(SignInRequest(["id": "s10", "site": "github.com"])!.elsewhere)
    }

    func testAPairedMacsRequestKeepsItsLoginThere() {
        let request = SignInRequest([
            "id": "s11", "project": "web", "site": "github.com", "machine": "Studio", "signInThere": true,
            "login": ["username": "dev", "rule": "ask", "code": "key", "canFill": true, "keptOn": "Studio"],
        ])!
        XCTAssertTrue(request.elsewhere)
        XCTAssertTrue(request.signInThere)
        XCTAssertEqual(request.login?.source(mac: "Laptop"), "Saved login · Studio + authenticator code")
    }

    func testReadsThePageTheRefusedCodesAndWhetherItCanStillBeCancelled() {
        let request = SignInRequest([
            "id": "s12", "site": "github.com", "address": "github.com/acme/app/settings", "stage": "filling",
            "canCancel": true, "refusedCodes": 1,
        ])!
        XCTAssertEqual(request.page, "github.com/acme/app/settings")
        XCTAssertTrue(request.canCancel)
        XCTAssertEqual(request.refusedCodes, 1)
        XCTAssertEqual(SignInRequest(["id": "s13", "site": "github.com", "address": "github.com"])!.page, "")
        let older = SignInRequest(["id": "s14", "site": "github.com", "stage": "filling"])!
        XCTAssertEqual(older.page, "")
        XCTAssertFalse(older.canCancel)
    }

    @MainActor
    func testShowsASetAsideRequestAgainWhenTheSiteRefusesACode() {
        let store = SignInStore()
        let code: [String: Any] = ["id": "s15", "site": "github.com", "stage": "code"]
        store.apply([SignInRequest(code)!])
        store.setAside(store.requests[0])
        store.apply([SignInRequest(code)!])
        XCTAssertNil(store.shown)
        store.apply([SignInRequest(code.merging(["refusedCodes": 1]) { $1 })!])
        XCTAssertEqual(store.shown?.id, "s15")
    }

    func testNamesFillingAndTheCodeStep() {
        XCTAssertEqual(SignInRequest(["id": "s7", "agent": "Codex", "site": "github.com", "stage": "filling"])!.title, "Signing Codex in to github.com")
        XCTAssertEqual(SignInRequest(["id": "s8", "site": "github.com", "stage": "code"])!.title, "Enter the sign-in code")
        XCTAssertEqual(SignInRequest(["id": "s8", "site": "github.com", "stage": "approving"])!.title, "Approve the sign-in")
    }

    func testSendsAlwaysAndTheCodeOnlyWhenGiven() throws {
        func sent(_ frame: String) throws -> NSDictionary? {
            try JSONSerialization.jsonObject(with: Data(frame.utf8)) as? NSDictionary
        }
        XCTAssertEqual(try sent(Wire.answerSignin(id: "s1", decision: "allow", always: true)),
                       ["t": "answerSignin", "id": "s1", "decision": "allow", "always": true])
        XCTAssertEqual(try sent(Wire.answerSignin(id: "s1", decision: "code", code: "482913")),
                       ["t": "answerSignin", "id": "s1", "decision": "code", "code": "482913"])
    }

    @MainActor
    func testShowsASetAsideRequestAgainWhenTheSiteAsksForACode() {
        let store = SignInStore()
        let asking = SignInRequest(["id": "s9", "site": "github.com", "stage": "asking"])!
        store.apply([asking])
        store.setAside(asking)
        XCTAssertNil(store.shown)
        store.apply([SignInRequest(["id": "s9", "site": "github.com", "stage": "filling"])!])
        XCTAssertNil(store.shown)
        store.apply([SignInRequest(["id": "s9", "site": "github.com", "stage": "code"])!])
        XCTAssertEqual(store.shown?.id, "s9")
    }

    @MainActor
    func testShowsASetAsideRequestAgainWhenTheSiteWaitsForApproval() {
        let store = SignInStore()
        let code = SignInRequest(["id": "s10", "site": "github.com", "stage": "code"])!
        store.apply([code])
        store.setAside(code)
        XCTAssertNil(store.shown)
        store.apply([SignInRequest(["id": "s10", "site": "github.com", "stage": "approving"])!])
        XCTAssertEqual(store.shown?.id, "s10")
    }

    private let accounts: [[String: Any]] = [
        ["id": "dev", "username": "dev@acme.dev", "rule": "ask", "code": "none", "canFill": false, "wrongPassword": true, "lastUsed": 1_000],
        ["id": "qa", "username": "qa@acme.dev", "rule": "touchId", "code": "key", "canFill": true],
        ["id": "ops", "username": "ops@acme.dev", "rule": "ask", "code": "none", "canFill": true, "shared": true, "owner": "docs"],
    ]

    func testPicksAnotherAccountTheProjectMayUse() {
        let request = SignInRequest([
            "id": "s16", "site": "linear.app", "login": accounts[0], "accounts": accounts, "canNever": true,
            "note": "linear.app didn’t take the saved password. It may have changed.",
        ])!
        XCTAssertTrue(request.canNever)
        XCTAssertTrue(request.needsPassword)
        XCTAssertFalse(request.fillable)
        XCTAssertEqual(request.track?.labels, ["Asked", "lpm types it in", "Signed in"])
        XCTAssertEqual(request.with(account: nil), request)
        XCTAssertEqual(request.with(account: "dev"), request)
        XCTAssertEqual(request.with(account: "gone"), request)
        let qa = request.with(account: "qa")
        XCTAssertEqual(qa.login?.username, "qa@acme.dev")
        XCTAssertEqual(qa.note, "")
        XCTAssertTrue(qa.fillable)
        XCTAssertFalse(qa.needsPassword)
        XCTAssertTrue(qa.login?.faceID ?? false)
    }

    func testSaysWhoseEachAccountIsAndWhenItWasUsed() {
        let logins = accounts.compactMap(SignInLogin.init)
        let now = Date(timeIntervalSince1970: 1_000 + 86_400)
        XCTAssertEqual(logins.map { $0.about(project: "saas-app", now: now) },
                       ["saas-app’s login · used 1d ago", "saas-app’s login", "Shared by docs"])
    }

    func testAnOlderMacOffersNoAccountsAndNoNever() {
        let request = SignInRequest(["id": "s17", "site": "linear.app", "login": ["username": "dev", "canFill": true]])!
        XCTAssertTrue(request.accounts.isEmpty)
        XCTAssertFalse(request.canNever)
        XCTAssertFalse(request.needsPassword)
    }

    func testSendsTheAccountPickedAndANewPassword() throws {
        let sent = try JSONSerialization.jsonObject(
            with: Data(Wire.answerSignin(id: "s1", decision: "password", login: "qa", password: "n3w").utf8)) as? NSDictionary
        XCTAssertEqual(sent, ["t": "answerSignin", "id": "s1", "decision": "password", "login": "qa", "password": "n3w"])
    }
}
