import XCTest
@testable import LpmMobile

/// Undo this turn: what the phone reads and sends, what the question says, where a turn
/// offers it, and the demo Mac taking a turn's files back and bringing them back.
final class UndoTurnTests: XCTestCase {
    private let now = Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 2, hour: 12))!

    private func item(_ fields: [String: Any]) -> ConversationItem {
        ConversationItem(fields)!
    }

    private func prompt(_ id: String, _ text: String? = nil, checkpoint: String? = nil) -> ConversationItem {
        var fields: [String: Any] = ["id": id, "kind": "prompt", "text": text ?? id]
        if let checkpoint { fields["checkpoint"] = checkpoint }
        return item(fields)
    }

    private func edit(_ id: String, _ path: String? = nil) -> ConversationItem {
        item(["id": id, "kind": "tool", "what": "edit", "verb": "Edited", "subject": "", "path": path ?? "\(id).ts",
              "added": 1, "state": "done"])
    }

    private func text(_ id: String) -> ConversationItem {
        item(["id": id, "kind": "text", "text": id, "at": now.timeIntervalSince1970 * 1000])
    }

    private func rows(_ items: [ConversationItem]) -> [ConversationRow] {
        ConversationRow.rows(items, live: false, now: now, splitAt: nil)
    }

    func testAPromptIsQuotedByItsFirstLineCutAtSixty() {
        XCTAssertEqual(UndoTurnText.firstLine("  Fix the login\nand the signup  "), "Fix the login")
        XCTAssertEqual(UndoTurnText.firstLine(String(repeating: "a", count: 58) + " bcdef"),
                       String(repeating: "a", count: 58) + "…")
        XCTAssertEqual(UndoTurnText.firstLine(String(repeating: "x", count: 80)).count, 60)
        XCTAssertEqual(UndoTurnText.firstLine(String(repeating: "x", count: 60)), String(repeating: "x", count: 60))
    }

    func testTheQuestionSaysWhatGoesAsTheDesktopDoes() {
        let alone = UndoPlan(files: 2, applies: true, later: 3, headMoved: true, others: true)
        XCTAssertEqual(UndoTurnText.title(alone), "Undo this turn?")
        XCTAssertEqual(UndoTurnText.confirm(alone), "Undo turn")
        XCTAssertEqual(UndoTurnText.text(alone, prompt: "Fix it"), [
            "2 files go back to how they were before “Fix it”. lpm keeps a copy, so you can bring it back.",
            "Another agent has worked in this folder since. Its changes stay.",
            "Commits made since stay on the branch.",
        ])
        let missing = { UndoTurnText.text(UndoPlan(files: 1, covered: false, uncovered: $0), prompt: nil)[1] }
        XCTAssertEqual(missing([".env"]), "lpm has no copy of .env, so it stays as it is.")
        XCTAssertEqual(missing([".env", "a.log"]), "lpm has no copy of .env and a.log, so they stay as they are.")
        XCTAssertEqual(missing([".env", "a.log", "b", "c"]),
                       "lpm has no copy of .env, a.log and 2 more, so they stay as they are.")
        let whole = UndoPlan(files: 2, applies: false, later: 1, others: true)
        XCTAssertEqual(UndoTurnText.title(whole), "Rewind files to before this turn?")
        XCTAssertEqual(UndoTurnText.confirm(whole), "Rewind files")
        XCTAssertEqual(UndoTurnText.text(whole, prompt: nil), [
            "Files this turn changed were changed again since, so it can't be undone alone. Every file goes back "
                + "to how it was before this turn. lpm keeps a copy, so you can bring it back.",
            "1 later turn changed files too. Its changes go as well.",
            "Another agent has worked in this folder since. Its changes go too.",
        ])
        XCTAssertEqual(UndoTurnText.text(UndoPlan(applies: false, later: 2), prompt: "x")[1],
                       "2 later turns changed files too. Their changes go as well.")
        XCTAssertEqual(UndoTurnText.busy(alone), "Undoing the turn…")
        XCTAssertEqual(UndoTurnText.busy(whole), "Rewinding files…")
        XCTAssertEqual(UndoTurnText.done(alone), "Turn undone")
        XCTAssertEqual(UndoTurnText.done(whole), "Files rewound")
        XCTAssertEqual(UndoTurnText.tellAgent("Fix it"), "I undid the changes from the turn starting “Fix it”.")
        XCTAssertEqual(UndoTurnText.turnLabel(TurnCheckpoint(id: "a", at: now, files: nil)), "Still working")
        XCTAssertEqual(UndoTurnText.turnLabel(TurnCheckpoint(id: "a", at: now, files: 1)), "1 file")
        XCTAssertEqual(UndoTurnText.turnLabel(TurnCheckpoint(id: "a", at: now, files: 4)), "4 files")
    }

    func testCountsTheFilesThatGoBack() {
        XCTAssertEqual(UndoTurnText.text(UndoPlan(files: 1), prompt: nil),
                       ["1 file goes back to how it was before this turn. lpm keeps a copy, so you can bring it back."])
    }

    func testAsksAboutOneFileByItsName() {
        let file = UndoTarget.File(path: "/work/src/a.ts", name: "a.ts", from: "src/a.ts")
        let plan = UndoPlan(files: 1, list: [UndoFile(path: "src/a.ts", added: 1)])
        XCTAssertEqual(UndoTurnText.title(plan, file: file), "Undo this file?")
        XCTAssertEqual(UndoTurnText.confirm(plan, file: file), "Undo file")
        XCTAssertEqual(UndoTurnText.text(plan, prompt: "Fix it", file: file), [
            "a.ts goes back to how it was before “Fix it”. The turn's other files stay as they are. "
                + "lpm keeps a copy, so you can bring it back.",
        ])
        let made = UndoPlan(files: 1, list: [UndoFile(path: "src/a.ts", created: true)])
        XCTAssertEqual(UndoTurnText.text(made, prompt: nil, file: file), [
            "a.ts wasn't there before this turn, so it's deleted. lpm keeps a copy, so you can bring it back.",
        ])
        let renamed = { UndoPlan(files: 1, list: [UndoFile(path: "src/a.ts", from: $0)]) }
        XCTAssertEqual(UndoTurnText.text(renamed("src/old.ts"), prompt: "Rename it", file: file), [
            "a.ts goes back to being old.ts, as it was before “Rename it”. The turn's other files stay as they are. "
                + "lpm keeps a copy, so you can bring it back.",
        ])
        XCTAssertTrue(UndoTurnText.text(renamed("lib/a.ts"), prompt: nil, file: file)[0]
            .hasPrefix("a.ts goes back to being lib/a.ts, as"))
        XCTAssertEqual(UndoTurnText.busy(plan, file: file), "Undoing a.ts…")
        XCTAssertEqual(UndoTurnText.done(plan, file: file), "a.ts undone")
        XCTAssertEqual(UndoTurnText.failed(file), "Couldn't undo a.ts")
        XCTAssertEqual(UndoTurnText.tellAgent("Fix it", file: file.from),
                       "I undid the changes to src/a.ts from the turn starting “Fix it”.")
    }

    /// The desktop's undoTurn/UndoTurnFiles.test.tsx.
    func testTellsFilesOfOneNameApartByTheirFolders() {
        XCTAssertEqual(UndoFile.names(["a/index.ts", "b/index.ts", "b/other.ts"].map { UndoFile(path: $0) }),
                       ["a/index.ts", "b/index.ts", "other.ts"])
    }

    func testAFileUndoneByItselfSaysSoOnTheTurnsList() {
        let prompt = item(["id": "p", "kind": "prompt", "text": "p", "checkpoint": "cp-p", "undoneFiles": ["b.ts"]])
        let changes = ConversationChanges([prompt, edit("a"), edit("b")][...])
        XCTAssertEqual(changes?.files.map(\.undone), [false, true])
        XCTAssertEqual(ConversationChanges([self.prompt("p"), edit("a"), edit("b")][...])?.files.map(\.undone),
                       [false, false])
    }

    func testAPromptCarriesLpmsCheckpointOnlyWhenItHasOne() {
        XCTAssertEqual(prompt("a", checkpoint: "cp-a").checkpoint, "cp-a")
        XCTAssertNil(prompt("a", checkpoint: "").checkpoint)
        XCTAssertNil(prompt("a").checkpoint)
        XCTAssertEqual(TurnUndo(prompt("p", "Fix it\nnow", checkpoint: "cp-p")),
                       TurnUndo(prompt("q", "Fix it", checkpoint: "cp-p")))
        XCTAssertEqual(TurnUndo(prompt("p", "Fix it\nnow", checkpoint: "cp-p"))?.prompt, "Fix it")
        XCTAssertNil(TurnUndo(prompt("p")))
        XCTAssertNil(TurnUndo(text("t")))
    }

    func testTheRequestsAndRepliesReadAsTheMacSendsThem() throws {
        func frame(_ text: String) throws -> [String: Any] {
            try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
        }
        let plan = try frame(Wire.undoTurnPlan(checkpoint: "cp-1", paths: ["a.ts"], reqId: "r"))
        XCTAssertEqual(plan["paths"] as? [String], ["a.ts"])
        XCTAssertNil(plan["since"])
        XCTAssertNil(try frame(Wire.undoTurnPlan(checkpoint: "cp-1", reqId: "r"))["paths"])
        XCTAssertEqual(try frame(Wire.undoTurnPlan(checkpoint: "cp-1", since: true, reqId: "r"))["since"] as? Bool, true)
        let undo = try frame(Wire.undoTurn(terminalId: "t-1", checkpoint: "cp-1", whole: true, reqId: "r"))
        XCTAssertEqual(undo["whole"] as? Bool, true)
        XCTAssertEqual(try frame(Wire.undoTurnRedo(terminalId: "t-1", undo: "u-1", reqId: "r"))["undo"] as? String,
                       "u-1")
        let both = try frame(Wire.rewindAgent(project: "api", terminalId: "t-1", item: "e", prompt: "x", skip: 0,
                                              code: true, checkpoint: "cp-1", paths: ["a.ts"], whole: true,
                                              reqId: "r"))
        XCTAssertEqual(both["checkpoint"] as? String, "cp-1")
        XCTAssertEqual(both["whole"] as? Bool, true)
        XCTAssertEqual(both["paths"] as? [String], ["a.ts"])
        let chat = try frame(Wire.rewindAgent(project: "api", terminalId: "t-1", item: "e", prompt: "x", skip: 0,
                                              code: false, checkpoint: "cp-1", paths: ["a.ts"], reqId: "r"))
        XCTAssertNil(chat["checkpoint"])

        guard case let .undoTurns(_, turns, _) = Wire.Inbound.parse(
            #"{"t":"undoTurns","ok":true,"reqId":"r","turns":[{"id":"cp-2","at":2000,"files":3},{"id":"cp-1","at":1000}]}"#
        ) else { return XCTFail("not read as turns") }
        XCTAssertEqual(turns?.map(\.id), ["cp-2", "cp-1"])
        XCTAssertEqual(turns?.map(\.files), [3, nil])
        guard case let .undoTurnPlan(_, read, _) = Wire.Inbound.parse(
            #"{"t":"undoTurnPlan","ok":true,"reqId":"r","plan":{"files":2,"applies":false,"covered":true}}"#
        ) else { return XCTFail("not read as a plan") }
        XCTAssertEqual(read, UndoPlan(files: 2, applies: false, covered: true))
        XCTAssertEqual(UndoPlan(["files": 3, "applies": true, "since": true, "uncovered": [".env"],
                                 "list": [["path": "b.ts", "from": "a.ts"]]]),
                       UndoPlan(files: 3, list: [UndoFile(path: "b.ts", from: "a.ts")], covered: false,
                                uncovered: [".env"], since: true))
        guard case let .undoTurnPlan(_, one, _) = Wire.Inbound.parse(
            #"{"t":"undoFilePlan","ok":true,"reqId":"r","plan":{"files":1,"applies":true,"covered":true,"list":[{"path":"a.ts","added":2,"removed":1,"created":true}]}}"#
        ) else { return XCTFail("not read as a file's plan") }
        XCTAssertEqual(one?.list, [UndoFile(path: "a.ts", added: 2, removed: 1, created: true)])
        let file = try frame(Wire.undoFile(terminalId: "t-1", checkpoint: "cp-1", path: "a.ts", reqId: "r"))
        XCTAssertEqual(file["t"] as? String, "undoFile")
        XCTAssertEqual(file["path"] as? String, "a.ts")
        guard case let .undoTurnPlan(_, none, error) = Wire.Inbound.parse(#"{"t":"undoTurnPlan","reqId":"r"}"#) else {
            return XCTFail("not read as a plan")
        }
        XCTAssertNil(none)
        XCTAssertEqual(error, "Couldn't tell what undoing would do.")
        guard case let .undoTurn(_, id, _) = Wire.Inbound.parse(#"{"t":"undoTurn","ok":true,"reqId":"r","undo":"u-1"}"#)
        else { return XCTFail("not read as an undo") }
        XCTAssertEqual(id, "u-1")
        guard case let .undoTurnRedo(_, failed) = Wire.Inbound.parse(#"{"t":"undoTurnRedo","reqId":"r"}"#) else {
            return XCTFail("not read as a bring-back")
        }
        XCTAssertEqual(failed, "The files couldn't be brought back.")
        guard case let .rewindAgent(_, rewound) = Wire.Inbound.parse(
            #"{"t":"rewindAgent","ok":true,"reqId":"r","undo":"u-2"}"#
        ) else { return XCTFail("not read as a rewind") }
        XCTAssertEqual(rewound, RewindReply(error: nil, undo: "u-2", filesError: nil))
        XCTAssertEqual(rewound.toast("t", resending: false)?.undo, "u-2")
    }

    func testFilesThatStayedAreToldApartFromARewindThatFailed() {
        let why = "Claude went back, but lpm couldn't put the files back. Wait for the agent to finish."
        for frame in [["ok": true, "filesError": why], ["ok": false, "error": why]] as [[String: Any]] {
            let text = try? JSONSerialization.data(withJSONObject: frame.merging(["t": "rewindAgent", "reqId": "r"]) { $1 })
            guard let text, case let .rewindAgent(_, reply) = Wire.Inbound.parse(String(decoding: text, as: UTF8.self))
            else { return XCTFail("not read as a rewind") }
            XCTAssertNil(reply.error)
            let toast = reply.toast("t", resending: false)
            XCTAssertEqual(toast?.text, "Claude went back, but lpm couldn't put the files back.")
            XCTAssertEqual(toast?.detail, "Wait for the agent to finish.")
            XCTAssertNil(toast?.undo)
        }
        let failed = RewindReply(error: "Claude didn't open its rewind list.", undo: nil, filesError: nil)
        XCTAssertEqual(failed.error, "Claude didn't open its rewind list.")
        XCTAssertNil(failed.toast("t", resending: false))
    }

    @MainActor
    func testARewindSaysWhoseChangesGoBack() throws {
        var plan = try XCTUnwrap(ConversationRewind.plan([prompt("p", checkpoint: "cp-p"), edit("a")], id: "p"))
        XCTAssertEqual(plan.count, 1)
        plan.files = .init(count: 3, whole: false, others: true)
        XCTAssertEqual(ConversationRewindPrompt.message(plan),
                       "3 files changed since then. lpm puts them back as they were before the prompt, what commands "
                           + "changed included, and Claude forgets everything after it. Another agent has worked in "
                           + "this folder since. Its changes stay.")
        plan.files = .init(count: 5, whole: true, others: true)
        XCTAssertEqual(ConversationRewindPrompt.message(plan),
                       "5 files changed since then. lpm puts every file back as it was before the prompt, changes made "
                           + "outside this chat included, and Claude forgets everything after it. Another agent has "
                           + "worked in this folder since. Its changes go too.")
        plan.files = .init(count: 0, whole: false, others: false)
        XCTAssertEqual(plan.count, 0)
        XCTAssertEqual(ConversationRewindPrompt.message(plan),
                       "Claude forgets everything after the prompt. The files are already back to how they were before it.")
    }

    func testARewindKnowsThePicturesItsPromptHolds() {
        let seen = item(["id": "p", "kind": "prompt", "text": "What's wrong here?", "images": 2])
        XCTAssertEqual(ConversationRewind.plan([seen, edit("a")], id: "p")?.images, 2)
    }

    @MainActor
    func testAToastGoesWithItsTabOffScreen() async throws {
        let store = UndoTurnStore(stays: { _ in .milliseconds(50) })
        let toast = TurnToast(terminal: "t", text: "Turn undone", undo: "u")
        store.show(toast)
        XCTAssertEqual(store.toast, toast)
        try await Task.sleep(for: .milliseconds(400))
        XCTAssertNil(store.toast)
        store.show(TurnToast(terminal: "t", text: "Undoing the turn…", busy: true))
        try await Task.sleep(for: .milliseconds(400))
        XCTAssertNotNil(store.toast, "it stays while it's going")
    }

    func testAFinishedTurnOffersItsUndoOnItsReplyOrUnderIt() {
        guard case let .reply(_, _, meta) = rows([prompt("p", checkpoint: "cp-p"), edit("a"), text("t")]).last else {
            return XCTFail("the reply")
        }
        XCTAssertEqual(meta?.undo?.checkpoint, "cp-p")
        XCTAssertEqual(meta?.undo?.paths, ["a.ts"])
        guard case let .turnEnd(end) = rows([prompt("p", checkpoint: "cp-p"), edit("a")]).last else {
            return XCTFail("the turn's end")
        }
        XCTAssertEqual(end.undo?.checkpoint, "cp-p")
        XCTAssertNil(end.changes)
        XCTAssertFalse(rows([prompt("p"), edit("a")]).contains { if case .turnEnd = $0 { true } else { false } })
    }

    func testARewindNamesTheFilesEditedSinceAndThePromptsCheckpoint() throws {
        let items = [prompt("p", checkpoint: "cp-p"), edit("a", "src/a.ts"), edit("b", "src/b.ts"),
                     edit("c", "src/a.ts"), text("t")]
        let plan = try XCTUnwrap(ConversationRewind.plan(items, id: "p"))
        XCTAssertEqual(plan.paths, ["src/a.ts", "src/b.ts"])
        XCTAssertEqual(plan.changed, 2)
        XCTAssertEqual(plan.checkpoint, "cp-p")
        XCTAssertNil(ConversationRewind.plan([prompt("p"), edit("a")], id: "p")?.checkpoint)
    }

    func testAToastThatOffersUndoStaysTenSeconds() {
        XCTAssertEqual(TurnToast(terminal: "t", text: "Turn undone", undo: "u").visibleFor, .seconds(10))
        XCTAssertEqual(TurnToast(terminal: "t", text: "Files are back").visibleFor, .seconds(6))
    }

    @MainActor
    func testTheDemoMacTakesATurnsFilesBackAndBringsThemBack() async throws {
        let server = DemoServer()
        var replies: [[String: Any]] = []
        server.deliver = { text in
            if let o = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] { replies.append(o) }
        }
        func reply(_ t: String) async -> [String: Any]? {
            let end = Date().addingTimeInterval(3)
            while Date() < end {
                if let o = replies.last(where: { $0["t"] as? String == t }) { return o }
                try? await Task.sleep(nanoseconds: 50_000_000)
            }
            return nil
        }
        let tab = "demo-storefront-claude"
        let before = server.world.git["storefront"]?.files.map(\.path) ?? []
        server.world.conversations[tab] = [["id": "\(tab)/p", "kind": "prompt", "text": "Split checkout", "at": 1000]]
        server.world.conversationWatches.insert(tab)
        let edit: [String: Any] = ["kind": "tool", "what": "edit", "path": "lib/payments.ts"]
        XCTAssertNil(server.demoCheckpointTurn(tab, edit.merging(["state": "running"]) { $1 }), "not made yet")
        let added = server.demoCheckpointTurn(tab, edit.merging(["state": "done"]) { $1 })
        XCTAssertEqual(added?["checkpoint"] as? String, "cp-\(tab)/p")
        XCTAssertNil(server.demoCheckpointTurn(tab, ["kind": "tool", "what": "edit", "path": "README.md", "state": "done"]))
        XCTAssertNil(server.demoCheckpointTurn(tab, ["kind": "tool", "what": "run", "path": "x", "state": "done"]))

        server.receive(Wire.undoTurns(terminalId: tab, reqId: "r1"))
        let lists = await reply("undoTurns")
        let listed = try XCTUnwrap(lists?["turns"] as? [[String: Any]])
        XCTAssertEqual(listed.map { $0["id"] as? String }, ["cp-\(tab)/p"])
        XCTAssertEqual(listed.first?["files"] as? Int, 2)

        server.receive(Wire.undoTurnPlan(checkpoint: "cp-\(tab)/p", reqId: "r2"))
        let planned = await reply("undoTurnPlan")
        let plan = try XCTUnwrap(planned?["plan"] as? [String: Any])
        XCTAssertEqual(plan["applies"] as? Bool, true)
        XCTAssertEqual(plan["covered"] as? Bool, true)

        server.receive(Wire.undoTurn(terminalId: tab, checkpoint: "cp-\(tab)/p", whole: false, reqId: "r3"))
        let undone = await reply("undoTurn")
        XCTAssertEqual(undone?["undo"] as? String, "demo-undo-1")
        XCTAssertEqual(server.world.git["storefront"]?.files.map(\.path),
                       before.filter { $0 != "lib/payments.ts" && $0 != "README.md" })
        XCTAssertNil(server.world.conversations[tab]?.first?["checkpoint"])
        XCTAssertEqual(server.world.conversations[tab]?.first?["undoneFiles"] as? [String],
                       ["lib/payments.ts", "README.md"])
        replies.removeAll()
        server.receive(Wire.undoTurnPlan(checkpoint: "cp-\(tab)/p", reqId: "r2b"))
        let refused = await reply("undoTurnPlan")
        XCTAssertEqual(refused?["error"] as? String, "This turn's files are already back to how they were before it.")

        server.receive(Wire.undoTurnRedo(terminalId: tab, undo: "demo-undo-1", reqId: "r4"))
        let back = await reply("undoTurnRedo")
        XCTAssertEqual(back?["ok"] as? Bool, true)
        XCTAssertEqual(Set(server.world.git["storefront"]?.files.map(\.path) ?? []), Set(before))
        XCTAssertEqual(server.world.conversations[tab]?.first?["checkpoint"] as? String, "cp-\(tab)/p")
        XCTAssertNil(server.world.conversations[tab]?.first?["undoneFiles"])

        replies.removeAll()
        server.receive(Wire.undoTurnRedo(terminalId: tab, undo: "demo-undo-1", reqId: "r5"))
        let again = await reply("undoTurnRedo")
        XCTAssertEqual(again?["error"] as? String, "lpm no longer keeps the files from before this turn.")
    }
}
