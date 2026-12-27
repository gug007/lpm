import XCTest
@testable import LpmMobile

/// Undo of a deleted message, drafts that stay one message, and what a search shows
/// (PROTOCOL.md, "historyRestore"). Android's HistoryUndoTest and ComposerDraftTieTest.
@MainActor
final class HistoryUndoTests: XCTestCase {
    private func waitUntil(_ condition: @MainActor () -> Bool, seconds: Double = 5) async {
        let end = Date().addingTimeInterval(seconds)
        while !condition(), Date() < end { try? await Task.sleep(nanoseconds: 50_000_000) }
    }

    private func demo(_ query: HistoryQuery) async -> AppModel {
        let model = AppModel()
        model.enterDemo()
        await waitUntil { model.connection == .ready }
        model.loadHistoryFirst(query)
        await waitUntil { !model.historyLoading }
        return model
    }

    private func composer(_ model: AppModel? = nil, project: String = "shop") -> ComposerStore {
        ComposerStore(termId: "t", project: project, label: "Claude", model: model ?? AppModel())
    }

    private func frame(_ text: String) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
    }

    // MARK: Undo of a delete

    func testAnUndoneDeletePutsTheMessageBackInItsPlace() async throws {
        let model = await demo(HistoryQuery(project: "storefront"))
        let before = model.historyItems
        let item = before[2]
        XCTAssertTrue(item.favorite)
        model.historyDelete(item.id)
        XCTAssertFalse(model.historyItems.contains { $0.id == item.id })
        await waitUntil { model.historyDeletes.toast != nil }
        XCTAssertEqual(model.historyDeletes.toast?.text, "Message deleted")
        XCTAssertEqual(model.historyDeletes.toast?.detail, "“\(item.text)”")
        XCTAssertEqual(model.historyDeletes.toast?.action, "Undo")

        model.historyDeletes.undo()
        XCTAssertNil(model.historyDeletes.toast)
        XCTAssertEqual(model.historyItems.map(\.id), before.map(\.id))
        model.reloadHistory()
        await waitUntil { !model.historyLoading }
        XCTAssertEqual(model.historyItems.map(\.id), before.map(\.id), "the Mac has it again")
        XCTAssertEqual(model.historyItems[2].favorite, true)
        XCTAssertEqual(model.historyItems[2].folder, item.folder)
    }

    func testDeletesInARowShareOneUndo() async {
        let model = await demo(HistoryQuery(project: "storefront"))
        let before = model.historyItems.map(\.id)
        model.historyDelete(before[0])
        await waitUntil { model.historyDeletes.toast != nil }
        model.historyDelete(before[3])
        await waitUntil { model.historyDeletes.toast?.text == "2 messages deleted" }
        model.historyDeletes.undo()
        XCTAssertEqual(model.historyItems.map(\.id), before)
    }

    func testAMessageBackAfterTheListMovedOnIsAskedForAgain() async {
        let model = await demo(HistoryQuery(project: "storefront"))
        let item = model.historyItems[0]
        model.historyDelete(item.id)
        await waitUntil { model.historyDeletes.toast != nil }
        model.loadHistoryFirst(HistoryQuery())
        await waitUntil { !model.historyLoading }
        XCTAssertNotEqual(model.historyItems.first?.id, item.id)
        model.historyDeletes.undo()
        await waitUntil { model.historyItems.first?.id == item.id }
        XCTAssertEqual(model.historyItems.first?.id, item.id)
    }

    func testNoUndoWhereThereIsNothingToPutBack() {
        guard case let .historyDeleted(message, error) = Wire.Inbound.parse(#"{"t":"historyDelete","ok":true,"deleted":null}"#),
              case let .historyDeleted(older, _) = Wire.Inbound.parse(#"{"t":"historyDelete","ok":true}"#),
              case let .historyDeleted(_, failed) = Wire.Inbound.parse(#"{"t":"historyDelete","ok":false,"error":"The disk is full"}"#)
        else { return XCTFail("not read as a delete's answer") }
        XCTAssertNil(message)
        XCTAssertNil(error)
        XCTAssertNil(older)
        XCTAssertEqual(failed, "The disk is full")

        let model = AppModel()
        model.loadHistoryFirst(HistoryQuery())
        model.historyDeletes.answered(nil, error: nil)
        XCTAssertNil(model.historyDeletes.toast)
        model.historyDeletes.answered(nil, error: failed)
        XCTAssertEqual(model.historyDeletes.toast?.text, "Couldn't delete the message: The disk is full")
        XCTAssertNil(model.historyDeletes.toast?.action)
    }

    func testUndoHandsTheMessageBackAsTheMacGaveIt() throws {
        let given = #"{"t":"historyDelete","ok":true,"deleted":{"id":"m1","text":"Fix it","seq":4,"folder":null,"originalProject":"shop","images":{"1":"/a.png"}}}"#
        guard case let .historyDeleted(message, _) = Wire.Inbound.parse(given), let message else {
            return XCTFail("not read as a delete's answer")
        }
        let sent = try frame(Wire.historyRestore(message))
        XCTAssertEqual(sent["t"] as? String, "historyRestore")
        let deleted = try XCTUnwrap(try frame(given)["deleted"] as? NSDictionary)
        XCTAssertEqual(sent["message"] as? NSDictionary, deleted)
    }

    func testAClosedScreenOffersNothing() async {
        let model = await demo(HistoryQuery())
        model.historyDelete(model.historyItems[0].id)
        model.historyScreenDidClose()
        try? await Task.sleep(nanoseconds: 300_000_000)
        XCTAssertNil(model.historyDeletes.toast)
    }

    // MARK: search

    func testASearchWithNothingHereCountsTheOtherProjects() async {
        let model = await demo(HistoryQuery(project: "blog", search: "checkout"))
        await waitUntil { model.historyElsewhere != nil }
        XCTAssertTrue(model.historyItems.isEmpty)
        XCTAssertEqual(model.historyElsewhere?.count, 4)
        XCTAssertEqual(model.historyElsewhere?.label, "Show 4 matches in other projects")

        model.loadHistoryFirst(HistoryQuery(project: "blog", search: "checkout", draftsOnly: true))
        XCTAssertNil(model.historyElsewhere)
        await waitUntil { model.historyElsewhere != nil }
        XCTAssertEqual(model.historyElsewhere?.label, "Show 1 match in another project")

        model.loadHistoryFirst(HistoryQuery(project: "blog", search: "no such words"))
        await waitUntil { model.historyElsewhere != nil }
        XCTAssertEqual(model.historyElsewhere?.count, 0)
        XCTAssertEqual(HistoryElsewhere(search: "a", count: 60, more: true).label, "Show 60+ matches in other projects")
        XCTAssertEqual(HistoryElsewhere(search: "a", count: 1, more: true).label, "Show 1+ matches in other projects")
    }

    func testDeletingTheLastMatchCountsTheOthers() async throws {
        let model = await demo(HistoryQuery(project: "storefront", search: "after"))
        XCTAssertEqual(model.historyItems.count, 1)
        XCTAssertNil(model.historyElsewhere)
        model.historyDelete(try XCTUnwrap(model.historyItems.first).id)
        await waitUntil { model.historyElsewhere != nil }
        XCTAssertEqual(model.historyElsewhere?.count, 1, "without the deleted one")
        XCTAssertNotNil(model.historyDeletes.toast)
    }

    func testMatchesAreMarked() {
        let row = HistoryExcerpt("Fix the Cart, then the cart badge", search: " \"the cart\" ")
        XCTAssertEqual(row.pieces.map(\.text), ["Fix ", "the Cart", ", then ", "the cart", " badge"])
        XCTAssertEqual(row.pieces.map(\.match), [false, true, false, true, false])
        XCTAssertEqual(HistoryExcerpt("École", search: "éc").pieces.map(\.match), [false], "as the Mac's search finds it")
    }

    func testEveryWordIsMarkedInAnyOrder() {
        let row = HistoryExcerpt("Verify the signature before a retry", search: "retry signature")
        XCTAssertEqual(row.pieces.filter(\.match).map(\.text), ["signature", "retry"])
        XCTAssertEqual(HistoryExcerpt("checkouts", search: "check ecko").pieces.map(\.text), ["checko", "uts"],
                       "those that overlap are one")
    }

    func testWordsFarApartAreEachShownWithWhatIsAroundThem() {
        let long = "Retry every delivery. " + String(repeating: "Go through the queue. ", count: 20)
            + "Then check the signature header"
        let shown = HistoryExcerpt(long, search: "signature retry").pieces
        XCTAssertEqual(shown.filter(\.match).map(\.text), ["Retry", "signature"])
        XCTAssertEqual(shown.first?.text, "Retry")
        XCTAssertTrue(shown.contains { $0.text == " … " })
        XCTAssertLessThan(shown.prefix { $0.text != "signature" }.map(\.text).joined().count, 108)
    }

    func testASearchTakesWordsAndQuotedPhrases() {
        XCTAssertEqual(HistorySearch.terms("  webhook  retry "), ["webhook", "retry"])
        XCTAssertEqual(HistorySearch.terms("“rate limits” page"), ["rate limits", "page"])
        XCTAssertEqual(HistorySearch.terms("\"rate lim"), ["rate lim"])
        XCTAssertEqual(HistorySearch.terms("\"\" 5\""), ["5\""])
        XCTAssertTrue(HistorySearch.matches("shop RETRY", ["Retry it", "shop"]))
        XCTAssertFalse(HistorySearch.matches("\"it retry\"", ["Retry it", "shop"]))
    }

    // MARK: prompts sent more than once

    func testAPromptSentTwiceIsOneRowAndAllOfItGoesAndComesBack() async throws {
        let model = await demo(HistoryQuery(project: "blog", search: "feed rss"))
        let item = try XCTUnwrap(model.historyItems.first)
        XCTAssertEqual(model.historyItems.count, 1)
        XCTAssertEqual(item.sends, 2)
        model.historyDelete(item.id)
        await waitUntil { model.historyDeletes.toast != nil }
        XCTAssertEqual(model.historyDeletes.toast?.text, "Message deleted")
        model.reloadHistory()
        await waitUntil { !model.historyLoading }
        XCTAssertTrue(model.historyItems.isEmpty)
        model.historyDeletes.undo()
        XCTAssertEqual(model.historyItems.map(\.sends), [2])
        model.reloadHistory()
        await waitUntil { !model.historyLoading }
        XCTAssertEqual(model.historyItems.map(\.sends), [2])
    }

    func testAStarIsForEverySendListed() throws {
        XCTAssertEqual(HistoryQuery(project: "shop").scope, "project")
        XCTAssertEqual(HistoryQuery().scope, "all")
        for text in [Wire.historyToggleFavorite(id: "m1", scope: "all"), Wire.historyDelete(id: "m1", scope: "all"),
                     Wire.historySetFolder(id: "m1", folder: nil, scope: "all")] {
            XCTAssertEqual(try frame(text)["scope"] as? String, "all", text)
        }
        XCTAssertEqual(HistoryItem(["id": "m1"]).sends, 1, "from a Mac that lists each send")
    }

    // MARK: folders

    func testARenamedFolderKeepsItsPrompts() async throws {
        let model = await demo(HistoryQuery())
        model.loadHistoryFolders()
        await waitUntil { !model.historyFolders.isEmpty }
        XCTAssertTrue(model.canRenameHistoryFolder)
        let folder = try XCTUnwrap(model.historyFolders.first)
        model.historyRenameFolder(folder.id, to: "  ")
        XCTAssertEqual(model.historyFolders.first?.name, folder.name)
        model.historyRenameFolder(folder.id, to: " Cart ")
        XCTAssertEqual(model.historyFolders.first?.name, "Cart")
        model.loadHistoryFirst(HistoryQuery(folder: folder.id))
        await waitUntil { !model.historyLoading }
        XCTAssertEqual(model.historyItems.count, folder.count)
        XCTAssertEqual(try frame(Wire.historyRenameFolder(id: "f", name: "Cart")) as NSDictionary,
                       ["t": "historyRenameFolder", "id": "f", "name": "Cart"])
    }

    func testAMatchFurtherDownBringsTheWordsAroundIt() {
        let long = String(repeating: "Look through the files here. ", count: 8) + "Then fix the\n\nbadge in the header"
        XCTAssertEqual(HistoryExcerpt(long, search: "badge").pieces.map(\.text),
                       ["… ", "files here. Then fix the ", "badge", " in the header"])
        let list = "One\nTwo\nThree\nFour badge"
        XCTAssertEqual(HistoryExcerpt(list, search: "badge").pieces.map(\.text), ["One Two Three Four ", "badge"])
        XCTAssertEqual(HistoryExcerpt("One\nTwo badge", search: "badge").pieces.map(\.text), ["One\nTwo ", "badge"])
    }

    // MARK: drafts

    func testAPromptOpenedFromADraftStaysThatDraft() {
        let store = composer()
        store.open("Fix the cart", draft: "d1")
        store.text = "Fix the cart badge"
        XCTAssertEqual(store.activeTab.draft, "d1")
        store.reword("Repair the badge on the basket")
        XCTAssertEqual(store.activeTab.draft, "d1", "rewritten, it is still that draft")
        store.takeBack("Another", draft: "d2")
        XCTAssertEqual(store.tabs.map(\.draft), ["d1", "d2"])
        store.afterSend()
        XCTAssertEqual(store.activeTab.draft, "d1")
        store.afterSend()
        XCTAssertNil(store.activeTab.draft)
    }

    func testAClearedOrWrittenOverPromptIsNoDraftAnyMore() {
        let store = composer()
        for other in [" ", "F", "Run the tests again and push"] {
            store.open("Fix the cart badge", draft: "d1")
            store.text = other
            XCTAssertNil(store.activeTab.draft, other)
        }
        store.open("Fix the cart badge", draft: "d1")
        store.applyRemoteDraft(text: "Something typed on the Mac", rev: 1, origin: "mac", isSeed: false, todo: nil)
        XCTAssertNil(store.activeTab.draft)
    }

    func testAnEditIsNotAnotherPrompt() {
        XCTAssertFalse(writtenOver("Fix the cart badge", "Fix the cart"))
        XCTAssertFalse(writtenOver("Fix the cart badge", "Fix the basket badge"))
        XCTAssertFalse(writtenOver("Fix the cart badge", "Please fix the cart badge"))
        XCTAssertFalse(writtenOver("commit", "commi"))
        XCTAssertFalse(writtenOver("ab", "a"))
        XCTAssertFalse(writtenOver("", "Fix"))
        XCTAssertTrue(writtenOver("Fix the cart badge", "Find out why the build is red"))
        XCTAssertTrue(writtenOver("Fix the cart badge", "F"))
    }

    func testTheDraftGoesOutWithThePrompt() throws {
        XCTAssertEqual(try frame(Wire.historyAdd(project: "shop", id: "t", label: "Claude", text: "Go", draft: "d1"))["draft"] as? String, "d1")
        XCTAssertNil(try frame(Wire.historyAdd(project: "shop", id: "t", label: "Claude", text: "Go"))["draft"])
        XCTAssertEqual(try frame(Wire.historySaveDraft(message: "Go", project: nil, id: nil, label: nil, images: nil, draft: "d1"))["draft"] as? String, "d1")
        XCTAssertEqual(try frame(Wire.queuePrompt(project: "shop", terminalId: "t", text: "Go", draft: "d1"))["draft"] as? String, "d1")
        let kept = KeptPrompt(mac: UUID(), project: "shop", terminal: "t", tab: "k", label: "Claude", agent: "claude",
                              text: "Go", draft: "d1")
        XCTAssertEqual(try frame(Wire.queuePrompt(kept, reqId: "r"))["draft"] as? String, "d1")
        XCTAssertEqual(WaitingPrompt(kept).draft, "d1")

        let queued = #"{"t":"queued","rev":1,"ok":true,"items":[{"id":"a","tabKey":"k1","text":"Go","draft":"d1"}]}"#
        guard case let .queued(_, items, _, _) = Wire.Inbound.parse(queued) else { return XCTFail("not read as the queue") }
        XCTAssertEqual(items.first?.draft, "d1")
    }

    func testASentDraftLeavesTheDemoMacsDrafts() async throws {
        let model = await demo(HistoryQuery(project: "storefront", draftsOnly: true))
        let draft = try XCTUnwrap(model.historyItems.first { $0.isDraft })
        model.historySaveDraft(message: "Look into the flaky checkout", project: "storefront", id: nil, label: nil, draft: draft.id)
        model.reloadHistory()
        await waitUntil { model.historyItems.first?.text == "Look into the flaky checkout" }
        XCTAssertEqual(model.historyItems.filter(\.isDraft).map(\.id), [draft.id], "saved again, it is the same draft")

        composer(model, project: "storefront").noteSent("Look into the flaky checkout", label: "Claude", draft: draft.id)
        model.reloadHistory()
        await waitUntil { !model.historyLoading && !model.historyItems.contains(where: \.isDraft) }
        XCTAssertEqual(model.historyItems.first?.id, draft.id)
        XCTAssertEqual(model.historyItems.first?.kind, "sent")
    }
}
