import Foundation

/// Demo Mode's conversations (`conversationWatch` and its requests): each agent tab's
/// prompts, answers and steps, added as its scripted agent puts them on screen and
/// pushed while the phone watches.
extension DemoServer {
    /// The agents whose conversations the Mac reads.
    static let conversational: Set<String> = ["claude", "codex", "opencode"]

    func registerConversationHandlers() {
        register("conversationWatch") { [weak self] o in
            guard let self, let id = o["id"] as? String else { return }
            if let agent = o["agent"] as? String, !agent.isEmpty {
                self.world.agentConversationWatches.insert("\(id)/\(agent)")
                self.push(self.agentConversationFrame(id, agent))
                return
            }
            self.world.conversationWatches.insert(id)
            self.push(self.conversationFrame(id, reset: true, items: self.world.conversations[id] ?? []))
        }
        register("conversationUnwatch") { [weak self] o in
            guard let self, let id = o["id"] as? String else { return }
            if let agent = o["agent"] as? String, !agent.isEmpty {
                self.world.agentConversationWatches.remove("\(id)/\(agent)")
                return
            }
            self.world.conversationWatches.remove(id)
        }
        register("conversationPage") { [weak self] o in
            let reply: [String: Any] = ["t": "conversationPage", "id": o["id"] as? String ?? "", "ok": true,
                                        "items": [[String: Any]](), "more": false, "reqId": o["reqId"] ?? ""]
            self?.pushAfter(0.25, reply)
        }
        registerPinHandlers()
        registerAnswerVideoHandlers()
        registerConversationImageHandler()
        register("rewindAgent") { [weak self] o in
            guard let self else { return }
            var reply: [String: Any] = ["t": "rewindAgent", "reqId": o["reqId"] ?? ""]
            if let error = self.demoRewind(o) {
                reply["ok"] = false
                reply["error"] = error
            } else {
                reply["ok"] = true
                if let checkpoint = o["checkpoint"] as? String {
                    reply["undo"] = self.demoTakeBack(checkpoint, since: true)
                }
            }
            self.pushAfter(1.2, reply)
        }
        register("conversationDetail") { [weak self] o in
            guard let self else { return }
            let id = o["id"] as? String ?? ""
            let item = o["item"] as? String ?? ""
            var reply: [String: Any] = ["t": "conversationDetail", "id": id, "item": item, "reqId": o["reqId"] ?? ""]
            if self.world.conversations[id]?.contains(where: { $0["id"] as? String == item }) == true {
                reply["ok"] = true
                let name = item.split(separator: "/").last.map(String.init) ?? ""
                reply["parts"] = Self.stepParts[name] ?? Self.approvalParts[name]
                    ?? Self.atWorkParts(name, whole: o["whole"] as? Bool ?? false)
            } else {
                reply["ok"] = false
                reply["error"] = "This isn't in the conversation any more."
            }
            self.pushAfter(0.25, reply)
        }
    }

    func demoConversationPrompt(_ id: String, _ text: String) {
        let text = text.replacingOccurrences(of: "\r", with: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        demoConversationAdd(id, ["kind": "prompt", "text": text])
        demoFilm(id, text)
    }

    /// Goes back to before the prompt Claude's list would show, passing `skip`
    /// later ones that read the same, once a turn under way is stopped when `stop`
    /// asks; nil when it did, else why not.
    private func demoRewind(_ o: [String: Any]) -> String? {
        let id = o["terminalId"] as? String ?? ""
        if demoBusy(id) {
            guard o["stop"] as? Bool == true else { return "Wait for the agent to finish, then rewind." }
            demoStopTurn(id)
        }
        let prompt = (o["prompt"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        var skip = o["skip"] as? Int ?? 0
        let items = world.conversations[id] ?? []
        for at in items.indices.reversed() where items[at]["kind"] as? String == "prompt" {
            guard (items[at]["text"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) == prompt else { continue }
            if skip > 0 {
                skip -= 1
                continue
            }
            world.conversations[id] = Array(items[..<at])
            if world.conversationWatches.contains(id) {
                push(conversationFrame(id, reset: true, items: world.conversations[id] ?? []))
            }
            return nil
        }
        return "That prompt isn't in Claude's rewind list."
    }

    func demoConversationText(_ id: String, _ text: String) {
        demoConversationAdd(id, ["kind": "text", "text": text])
    }

    /// What the sample run's step `index` adds, if anything. A command it was
    /// running is over by then.
    func demoConversationStep(_ id: String, _ index: Int) {
        guard let step = Self.scriptSteps[index] else { return }
        finishRunning(id)
        if let thought = Self.thoughts[index] { demoConversationAdd(id, thought, name: "\(step.name)-thought") }
        demoConversationAdd(id, Self.runningSteps[index] ?? step.item, name: step.name)
        if let agent = Self.sentAlong[index] { demoConversationAdd(id, agent.running, name: agent.name) }
    }

    /// What the sample run was running ends as its step says it did, under the
    /// same id, as the Mac sends an entry that changed.
    private func finishRunning(_ id: String) {
        guard var items = world.conversations[id] else { return }
        var finished: [[String: Any]] = []
        for at in items.indices where items[at]["state"] as? String == "running" {
            guard let name = (items[at]["id"] as? String)?.split(separator: "/").last,
                  var item = Self.scriptSteps.values.first(where: { $0.name == name })?.item
                      ?? Self.sentAlong.values.first(where: { $0.name == name })?.item else { continue }
            item["id"] = items[at]["id"]
            item["at"] = items[at]["at"]
            items[at] = item
            finished.append(item)
        }
        guard !finished.isEmpty else { return }
        world.conversations[id] = items
        for call in finished.compactMap({ $0["id"] as? String })
        where world.agentConversationWatches.contains("\(id)/\(call)") {
            push(agentConversationFrame(id, call))
        }
        guard world.conversationWatches.contains(id) else { return }
        push(conversationFrame(id, reset: false, items: finished))
    }

    /// The entry `name` of `id`'s conversation with `fields` in it, pushed as the Mac
    /// sends one that changed. An edit that went through is in its turn's checkpoint.
    func demoConversationChange(_ id: String, _ name: String, _ fields: [String: Any]) {
        guard let at = world.conversations[id]?.firstIndex(where: { $0["id"] as? String == "\(id)/\(name)" }),
              var item = world.conversations[id]?[at] else { return }
        item.merge(fields) { _, new in new }
        world.conversations[id]?[at] = item
        let prompt = item["state"] as? String == "done" ? demoCheckpointTurn(id, item) : nil
        guard world.conversationWatches.contains(id) else { return }
        push(conversationFrame(id, reset: false, items: (prompt.map { [$0] } ?? []) + [item]))
    }

    func demoConversationAdd(_ id: String, _ fields: [String: Any], name: String? = nil) {
        var item = fields
        item["id"] = "\(id)/\(name ?? String((world.conversations[id] ?? []).count))"
        item["at"] = Int(Date().timeIntervalSince1970 * 1000)
        if item["kind"] as? String == "prompt", let turn = demoTurn(id) { item["turn"] = turn }
        world.conversations[id, default: []].append(item)
        let checkpointed = demoCheckpointTurn(id, item)
        // The turn's prompt again, with the tokens this step added or its checkpoint.
        let prompt = demoCountStep(id) ?? checkpointed
        guard world.conversationWatches.contains(id) else { return }
        push(conversationFrame(id, reset: false, items: (prompt.map { [$0] } ?? []) + [item]))
    }

    /// A subagent's own conversation: what Claude asked it, and what it's on or what
    /// it came back with, as its call in the tab's says.
    private func agentConversationFrame(_ id: String, _ call: String) -> [String: Any] {
        var frame: [String: Any] = ["t": "conversation", "id": id, "agent": call, "ok": true, "reset": true,
                                    "more": false]
        // Before its transcript is there the Mac sends nothing yet, and keeps looking.
        guard let item = world.conversations[id]?.last(where: { $0["id"] as? String == call }),
              let run = item["agent"] as? [String: Any] else {
            frame["items"] = [[String: Any]]()
            return frame
        }
        let at = item["at"] as? Int ?? Int(Date().timeIntervalSince1970 * 1000)
        var items: [[String: Any]] = [["id": "\(call)/asked", "at": at, "kind": "prompt",
                                       "text": item["subject"] as? String ?? "", "origin": ["via": "claude"]]]
        if let report = run["report"] as? String, !report.isEmpty {
            items.append(["id": "\(call)/report", "at": at, "kind": "text", "text": report])
        } else if let now = run["now"] as? String, !now.isEmpty {
            items.append(["id": "\(call)/now", "at": at, "kind": "tool", "what": "search", "verb": "Searching",
                          "subject": now, "code": true, "state": "running"])
        }
        frame["items"] = items
        return frame
    }

    func conversationFrame(_ id: String, reset: Bool, items: [[String: Any]]) -> [String: Any] {
        var frame: [String: Any] = ["t": "conversation", "id": id, "project": demoTerminal(id)?.project ?? "", "ok": true,
                                    "reset": reset, "items": items]
        if reset {
            frame["more"] = false
            frame["pins"] = world.conversationPins[id] ?? []
            frame["videos"] = world.answerVideos[id] ?? []
            frame["agentVideos"] = world.agentVideos[id]
        }
        if let usage = demoUsage(id) { frame["usage"] = usage }
        if let mode = demoMode(id) { frame["mode"] = mode }
        return frame
    }

    // MARK: The sample run

    private static func tool(_ what: String, _ verb: String, _ subject: String, path: String = "",
                             added: Int? = nil, removed: Int? = nil, note: String = "") -> [String: Any] {
        var item: [String: Any] = ["kind": "tool", "what": what, "verb": verb, "subject": subject,
                                   "code": true, "state": "done"]
        if !path.isEmpty { item["path"] = path }
        if let added { item["added"] = added }
        if let removed { item["removed"] = removed }
        if !note.isEmpty { item["note"] = note }
        return item
    }

    /// The sample run's to-do list, as its terminal and its conversation both show it.
    static let checkoutTodos = ["Extract the payment logic into lib/payments.ts", "Split the form into shipping and payment steps",
                                "Wire the step state into the checkout page", "Run the tests and document the flow"]

    /// The sample run's to-do list, each line in the state it has in `states`.
    private static func todos(_ states: [String]) -> [String: Any] {
        ["kind": "tool", "what": "other", "verb": "Updated the to-do list", "subject": "", "state": "done",
         "todos": zip(checkoutTodos, states).map { ["text": $0, "state": $1] }]
    }

    private static let exploreReport = "The card is charged inline in `components/CheckoutForm.tsx` (`handleSubmit`, line 38) through `POST /api/charge`, and validation sits in the same handler. Nothing else calls `/api/charge`, and `lib/` has no payments module yet."

    private static let scriptSteps: [Int: (name: String, item: [String: Any])] = [
        0: ("ask", ["kind": "prompt", "text": "Implement the checkout redesign: split the form into shipping and payment steps, and move the payment logic into lib/payments.ts"]),
        1: ("look", ["kind": "text", "text": "I'll look at the current checkout implementation first."]),
        2: ("explore", ["kind": "tool", "what": "other", "verb": "Ran agent", "subject": "Find where checkout charges the card",
                        "code": false, "state": "done",
                        "agent": ["kind": "Explore", "took": 41, "steps": 9, "tokens": 31_400, "report": exploreReport]]),
        3: ("read-page", tool("read", "Read", "page.tsx", path: "app/checkout/page.tsx")),
        4: ("read-form", tool("read", "Read", "CheckoutForm.tsx", path: "components/CheckoutForm.tsx")),
        5: ("plan", ["kind": "text", "text": "The form validates and charges the card inline. I'll extract that into a new `lib/payments.ts` module, then split the form into a shipping step and a payment step."]),
        6: ("todos", todos(["active", "pending", "pending", "pending"])),
        7: ("payments", tool("edit", "Created", "payments.ts", path: "lib/payments.ts", added: 86)),
        8: ("form", tool("edit", "Edited", "CheckoutForm.tsx", path: "components/CheckoutForm.tsx", added: 42, removed: 18)),
        9: ("todos-2", todos(["done", "done", "active", "pending"])),
        10: ("page", tool("edit", "Edited", "page.tsx", path: "app/checkout/page.tsx", added: 9, removed: 3)),
        11: ("test", tool("run", "Ran", "npm test", note: "23 passed")),
        12: ("readme", tool("edit", "Edited", "README.md", path: "README.md", added: 6, removed: 0)),
        13: ("todos-3", todos(["done", "done", "done", "done"])),
        14: ("done", ["kind": "text", "text": "Done — checkout is now a two-step flow:\n\n- **lib/payments.ts** — payment intent creation and card validation\n- **components/CheckoutForm.tsx** — shipping and payment steps\n- **app/checkout/page.tsx** — wires up the step state\n- **README.md** — documents the new flow\n\nAll 23 tests pass. The order summary at the mobile breakpoint: `screenshots/summary-card.png`\n\nWant me to update the cart badge to match the new flow?",
                      "media": [summaryCardShot]]),
    ]

    /// Where the sample run's screenshot is on the demo Mac; `fileChunk` answers it
    /// with the summary-card picture (mobile/shared/demo).
    static let summaryCardPath = "/Users/demo/dev/storefront/screenshots/summary-card.png"

    static let summaryCardShot: [String: Any] = ["path": summaryCardPath, "kind": "image",
                                                         "width": 1260, "height": 900]

    private static let testsReport = "Checkout is covered by `components/CheckoutForm.test.tsx` (8 tests) and `app/checkout/page.test.tsx` (3 tests). Neither mocks `/api/charge`, so the charge path has no test of its own."

    /// Subagents sent off with a step's, as they come in and as they end.
    private static let sentAlong: [Int: (name: String, running: [String: Any], item: [String: Any])] = [
        2: ("explore-tests",
            ["kind": "tool", "what": "other", "verb": "Running agent", "past": "Ran agent",
             "subject": "Find the tests that cover checkout", "code": false, "state": "running",
             "agent": ["kind": "Explore", "steps": 2, "tokens": 14_200, "now": "Searching checkout.test"]],
            ["kind": "tool", "what": "other", "verb": "Ran agent", "subject": "Find the tests that cover checkout",
             "code": false, "state": "done",
             "agent": ["kind": "Explore", "took": 28, "steps": 6, "tokens": 22_800, "report": testsReport]]),
    ]

    /// Steps that come in still running, with what they've printed or done so far.
    private static let runningSteps: [Int: [String: Any]] = [
        2: ["kind": "tool", "what": "other", "verb": "Running agent", "past": "Ran agent",
            "subject": "Find where checkout charges the card", "code": false, "state": "running",
            "agent": ["kind": "Explore", "steps": 4, "tokens": 18_600, "now": "Searching /api/charge"]],
        11: ["kind": "tool", "what": "run", "verb": "Running", "past": "Ran", "subject": "npm test", "code": true, "state": "running",
             "tail": ["✓ lib/payments.test.ts (12 tests)", "✓ components/CheckoutForm.test.tsx (8 tests)",
                      "❯ app/checkout/page.test.tsx 2/3"]],
    ]

    /// What the agent thought before a step, shown just ahead of it.
    private static let thoughts: [Int: [String: Any]] = [
        5: ["kind": "tool", "what": "think", "verb": "Thought for 14s", "subject": "", "state": "done",
            "thinking": "The card is charged inside `handleSubmit`, so splitting the form first would mean moving that code twice. Pull it into `lib/payments.ts`, then split the steps around it."],
    ]

    private static func part(_ label: String, _ style: String, _ text: String) -> [String: Any] {
        var part: [String: Any] = ["style": style, "text": text]
        if !label.isEmpty { part["label"] = label }
        return part
    }

    private static let stepParts: [String: [[String: Any]]] = [
        "explore": [part("Task", "markdown", "Find where the checkout form charges the card and validates it, and whether anything else calls the charge endpoint."),
                    part("Output", "markdown", exploreReport)],
        "explore-tests": [part("Task", "markdown", "Find the tests that cover the checkout form and page, and whether the charge request is mocked."),
                          part("Output", "markdown", testsReport)],
        "read-page": [part("File", "code", "app/checkout/page.tsx")],
        "read-form": [part("File", "code", "components/CheckoutForm.tsx")],
        "payments": [part("File", "code", "lib/payments.ts"),
                     part("Contents", "code", "import { stripe } from \"./stripe\";\n\nexport async function createPaymentIntent(cart: Cart) {\n  return stripe.paymentIntents.create({\n    amount: cart.total,\n    currency: \"usd\",\n  });\n}")],
        "form": [part("File", "code", "components/CheckoutForm.tsx"),
                 part("", "diff", "@@ -36,7 +36,8 @@ export function CheckoutForm({ cart }: Props) {\n   async function handleSubmit(event: FormEvent) {\n     event.preventDefault();\n     setError(null);\n-    const charge = await fetch(\"/api/charge\", { method: \"POST\" });\n+    const charge = await createPaymentIntent(cart);\n+    if (!charge.client_secret) return setError(charge);\n     setStep(\"done\");\n   }\n   return <form onSubmit={handleSubmit}>{fields}</form>;")],
        "page": [part("File", "code", "app/checkout/page.tsx"),
                 part("", "diff", "@@ -12,2 +12,3 @@\n-  return <CheckoutForm />;\n+  const [step, setStep] = useState<Step>(\"shipping\");\n+  return <CheckoutForm step={step} onStep={setStep} />;")],
        "test": [part("Command", "code", "npm test"),
                 part("Output", "code", " ✓ lib/payments.test.ts (9 tests)\n ✓ components/CheckoutForm.test.tsx (8 tests)\n ✓ app/checkout/page.test.tsx (6 tests)\n\n Test Files  3 passed (3)\n      Tests  23 passed (23)")],
        "readme": [part("File", "code", "README.md"),
                   part("", "diff", "@@ -20,0 +21,2 @@\n+## Checkout\n+Two steps: shipping, then payment.")],
    ]
}
