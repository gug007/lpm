import XCTest
@testable import LpmMobile

final class ConversationLimitTests: XCTestCase {
    private let now = 1_800_000_000_000.0

    private func account(_ id: String, signedIn: Bool = true) -> [String: Any] {
        ["id": id, "label": id.capitalized, "signedIn": signedIn]
    }

    private func accounts(_ list: [[String: Any]]) -> ClaudeAccounts {
        ClaudeAccounts(["accounts": list])
    }

    private func window(_ used: Double, resetsIn: Double = 3600) -> [String: Any] {
        ["usedPercent": used, "resetsAt": Int(now / 1000 + resetsIn)]
    }

    private func snapshot(_ readings: [String: [String: Any]]) -> LimitsSnapshot {
        var limits: [String: Any] = [:]
        for (id, windows) in readings {
            limits["claude:\(id)"] = windows.merging(["provider": "claude", "accountId": id]) { a, _ in a }
        }
        return LimitsSnapshot(["limits": limits, "claudeEnabled": true])
    }

    private func pick(_ list: [[String: Any]], current: String? = "default",
                      _ readings: [String: [String: Any]] = [:]) -> String? {
        ConversationLimit.pick(accounts(list).accounts, current: current, snapshot: snapshot(readings), now: now)?.id
    }

    func testAnErrorReadsAsAUsageLimitByItsWords() {
        XCTAssertTrue(ConversationLimit.reads("You've hit your weekly limit · resets 5am (Asia/Yerevan)"))
        XCTAssertTrue(ConversationLimit.reads("Claude AI usage limit reached|1760000000"))
        XCTAssertTrue(ConversationLimit.reads("5-hour limit reached ∙ resets 3pm"))
        XCTAssertTrue(ConversationLimit.reads("Opus Limit Reached"))
        XCTAssertFalse(ConversationLimit.reads("API Error: 529 Overloaded"))
        XCTAssertFalse(ConversationLimit.reads("You hit your\nrate limit"))
        XCTAssertFalse(ConversationLimit.reads("Rate limit exceeded, retry later"))
    }

    func testTheAccountWithTheMostRoomIsOfferedAndOnesWithoutReadingsFollow() {
        let list = [account("default"), account("work"), account("spare"), account("team")]
        XCTAssertEqual(pick(list, ["work": ["fiveHour": window(30), "weekly": window(80)],
                                   "spare": ["fiveHour": window(60)]]), "spare")
        XCTAssertEqual(pick(list, ["work": ["weekly": window(100)], "spare": ["weekly": window(100)]]), "team")
        XCTAssertEqual(pick(list, ["work": ["weekly": window(40)], "spare": ["weekly": window(40)]]), "work")
    }

    func testTheTabsOwnAccountAndOnesSignedOutAreSkipped() {
        let list = [account("default"), account("work", signedIn: false), account("spare")]
        XCTAssertEqual(pick(list, current: "spare"), "default")
        XCTAssertNil(pick([account("default"), account("work", signedIn: false)]))
    }

    func testAWindowPastItsResetNoLongerCounts() {
        let list = [account("default"), account("work"), account("spare")]
        XCTAssertEqual(pick(list, ["work": ["weekly": window(100, resetsIn: -60)],
                                   "spare": ["weekly": window(10)]]), "spare")
        XCTAssertEqual(pick(list, ["work": ["weekly": window(100, resetsIn: -60), "fiveHour": window(5)],
                                   "spare": ["weekly": window(10)]]), "work")
    }

    func testTheMacsOfferComesFirstAndATabThatCantMoveOffersNothing() {
        let list = accounts([account("default"), account("work"), account("spare")])
        let stop: [String: Any] = ["kind": "limit", "account": "default", "accountLabel": "Main login",
                                   "offer": ["account": "work", "label": "Work"]]
        let term = TerminalInfo(["id": "t", "project": "p", "canSwitchAccount": true, "claudeAccount": "default",
                                 "limitStop": stop])
        let reading = snapshot(["work": ["weekly": window(90)], "spare": ["weekly": window(10)]])
        let move = ConversationLimit.move(term, canSwitch: true, accounts: list, snapshot: reading, now: now)
        XCTAssertEqual(move?.offer, .init(account: "work", label: "Work"))
        let picked = TerminalInfo(["id": "t", "project": "p", "canSwitchAccount": true, "claudeAccount": "default"])
        XCTAssertEqual(ConversationLimit.move(picked, canSwitch: true, accounts: list, snapshot: reading, now: now)?.offer,
                       .init(account: "spare", label: "Spare"))
        XCTAssertNil(ConversationLimit.move(term, canSwitch: false, accounts: list, snapshot: reading, now: now))
        XCTAssertNil(ConversationLimit.move(term, canSwitch: true, accounts: accounts([account("default")]),
                                            snapshot: reading, now: now))
        let fixed = TerminalInfo(["id": "t", "project": "p", "claudeAccount": "default"])
        XCTAssertNil(ConversationLimit.move(fixed, canSwitch: true, accounts: list, snapshot: reading, now: now))
    }

    func testOnlyAConversationEndingOnALimitErrorCounts() {
        let limit = ConversationItem(["id": "e", "kind": "notice", "notice": "error",
                                      "text": "You've hit your weekly limit · resets 5am"])!
        let other = ConversationItem(["id": "o", "kind": "notice", "notice": "error", "text": "API Error: 500"])!
        let reply = ConversationItem(["id": "r", "kind": "text", "text": "Done."])!
        XCTAssertTrue(ConversationLimit.endsOnLimit([reply, limit]))
        XCTAssertFalse(ConversationLimit.endsOnLimit([limit, reply]))
        XCTAssertFalse(ConversationLimit.endsOnLimit([other]))
    }
}
