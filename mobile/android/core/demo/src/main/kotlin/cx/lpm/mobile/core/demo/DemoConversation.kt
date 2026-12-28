package cx.lpm.mobile.core.demo

// Demo Mode's conversations (`conversationWatch` and its requests): each agent tab's
// prompts, answers and steps, added as its scripted agent puts them on screen and
// pushed while the phone watches.

/** The agents whose conversations the Mac reads. */
internal val CONVERSATIONAL = setOf("claude", "codex", "opencode")

internal fun DemoServer.registerConversationHandlers() {
    register("conversationWatch") { o ->
        val id = o.string("id") ?: return@register
        o.string("agent")?.takeIf { it.isNotEmpty() }?.let { agent ->
            world.agentConversationWatches += "$id/$agent"
            push(agentConversationFrame(id, agent))
            return@register
        }
        world.conversationWatches += id
        push(conversationFrame(id, reset = true, items = world.conversations[id].orEmpty()))
    }
    register("conversationUnwatch") { o ->
        val id = o.string("id") ?: return@register
        o.string("agent")?.takeIf { it.isNotEmpty() }?.let { agent ->
            world.agentConversationWatches -= "$id/$agent"
            return@register
        }
        world.conversationWatches -= id
    }
    register("conversationPage") { o ->
        pushAfter(
            0.25,
            mapOf(
                "t" to "conversationPage",
                "id" to o.string("id").orEmpty(),
                "ok" to true,
                "items" to emptyList<Dict>(),
                "more" to false,
                "reqId" to (o["reqId"] ?: "")
            )
        )
    }
    registerPinHandlers()
    registerAnswerVideoHandlers()
    registerConversationImageHandler()
    register("rewindAgent") { o ->
        val reply = mutableMapOf<String, Any?>("t" to "rewindAgent", "reqId" to (o["reqId"] ?: ""))
        val error = demoRewind(o)
        reply["ok"] = error == null
        if (error != null) {
            reply["error"] = error
        } else {
            o.string("checkpoint")?.let { demoTakeBack(it, since = true) }
                ?.let { reply["undo"] = it }
        }
        pushAfter(1.2, reply)
    }
    register("conversationDetail") { o ->
        val id = o.string("id").orEmpty()
        val item = o.string("item").orEmpty()
        val reply = mutableMapOf<String, Any?>(
            "t" to "conversationDetail",
            "id" to id,
            "item" to item,
            "reqId" to (o["reqId"] ?: "")
        )
        if (world.conversations[id].orEmpty().any { it["id"] == item }) {
            reply["ok"] = true
            val name = item.substringAfterLast("/")
            reply["parts"] = stepParts[name] ?: approvalParts[name]
                ?: atWorkParts(name, whole = o.bool("whole") == true)
        } else {
            reply["ok"] = false
            reply["error"] = "This isn't in the conversation any more."
        }
        pushAfter(0.25, reply)
    }
}

internal fun DemoServer.demoConversationPrompt(id: String, text: String) {
    val prompt = text.replace("\r", "\n").trim()
    if (prompt.isEmpty()) return
    demoConversationAdd(id, mapOf("kind" to "prompt", "text" to prompt))
    demoFilm(id, prompt)
}

/**
 * Goes back to before the prompt Claude's list would show, passing `skip` later ones
 * that read the same, once a turn under way is stopped when `stop` asks; null when it
 * did, else why not.
 */
private fun DemoServer.demoRewind(o: Dict): String? {
    val id = o.string("terminalId").orEmpty()
    if (demoBusy(id)) {
        if (o["stop"] != true) return "Wait for the agent to finish, then rewind."
        demoStopTurn(id)
    }
    val prompt = o.string("prompt").orEmpty().trim()
    var skip = (o["skip"] as? Number)?.toInt() ?: 0
    val items = world.conversations[id].orEmpty()
    for (at in items.indices.reversed()) {
        if (items[at]["kind"] != "prompt" ||
            (items[at]["text"] as? String)?.trim() != prompt
        ) {
            continue
        }
        if (skip > 0) {
            skip--
            continue
        }
        world.conversations[id] = items.take(at).toMutableList()
        if (id in world.conversationWatches) {
            push(conversationFrame(id, reset = true, items = world.conversations[id].orEmpty()))
        }
        return null
    }
    return "That prompt isn't in Claude's rewind list."
}

internal fun DemoServer.demoConversationText(id: String, text: String) =
    demoConversationAdd(id, mapOf("kind" to "text", "text" to text))

/** What the sample run's step [index] adds, if anything. A command it was running is over by then. */
internal fun DemoServer.demoConversationStep(id: String, index: Int) {
    val (name, item) = scriptSteps[index] ?: return
    finishRunning(id)
    thoughts[index]?.let { demoConversationAdd(id, it, "$name-thought") }
    demoConversationAdd(id, runningSteps[index] ?: item, name)
    sentAlong[index]?.let { agent -> demoConversationAdd(id, agent.running, agent.name) }
}

/**
 * What the sample run was running ends as its step says it did, under the same id, as
 * the Mac sends an entry that changed.
 */
private fun DemoServer.finishRunning(id: String) {
    val items = world.conversations[id] ?: return
    val finished = mutableListOf<Dict>()
    for (at in items.indices) {
        if (items[at]["state"] != "running") continue
        val name = items[at].string("id")?.substringAfterLast("/") ?: continue
        val done = scriptSteps.values.firstOrNull { it.first == name }?.second
            ?: sentAlong.values.firstOrNull { it.name == name }?.item
            ?: continue
        val item = done + ("id" to items[at]["id"]) + ("at" to items[at]["at"])
        items[at] = item
        finished += item
    }
    if (finished.isEmpty()) return
    for (call in finished.mapNotNull { it.string("id") }) {
        if ("$id/$call" in world.agentConversationWatches) push(agentConversationFrame(id, call))
    }
    if (id in world.conversationWatches) {
        push(conversationFrame(id, reset = false, items = finished))
    }
}

/**
 * The entry [name] of [id]'s conversation with [fields] in it, pushed as the Mac sends one
 * that changed. An edit that went through is in its turn's checkpoint.
 */
internal fun DemoServer.demoConversationChange(id: String, name: String, fields: Dict) {
    val items = world.conversations[id] ?: return
    val at = items.indexOfFirst { it["id"] == "$id/$name" }
    if (at < 0) return
    val item = items[at] + fields
    items[at] = item
    val prompt = if (item["state"] == "done") demoCheckpointTurn(id, item) else null
    if (id in world.conversationWatches) {
        push(conversationFrame(id, reset = false, items = listOfNotNull(prompt) + item))
    }
}

internal fun DemoServer.demoConversationAdd(id: String, fields: Dict, name: String? = null) {
    val items = world.conversations.getOrPut(id) { mutableListOf() }
    var item = fields + ("id" to "$id/${name ?: items.size}") + ("at" to nowMillis())
    if (item["kind"] == "prompt") demoTurn(id)?.let { item = item + ("turn" to it) }
    items += item
    val checkpointed = demoCheckpointTurn(id, item)
    // The turn's prompt again, with the tokens this step added or its checkpoint.
    val prompt = demoCountStep(id) ?: checkpointed
    if (id in world.conversationWatches) {
        push(conversationFrame(id, reset = false, items = listOfNotNull(prompt) + item))
    }
}

internal fun DemoServer.conversationFrame(id: String, reset: Boolean, items: List<Dict>): Dict {
    val frame = mutableMapOf<String, Any?>(
        "t" to "conversation",
        "id" to id,
        "project" to demoTerminal(id)?.project.orEmpty(),
        "ok" to true,
        "reset" to reset,
        "items" to items
    )
    if (reset) {
        frame["more"] = false
        frame["pins"] = world.conversationPins[id].orEmpty()
        frame["videos"] = world.answerVideos[id].orEmpty()
        world.agentVideos[id]?.let { frame["agentVideos"] = it }
    }
    demoUsage(id)?.let { frame["usage"] = it }
    demoMode(id)?.let { frame["mode"] = it }
    return frame
}

private fun tool(
    what: String,
    verb: String,
    subject: String,
    path: String = "",
    added: Int? = null,
    removed: Int? = null,
    note: String = ""
): Dict = buildMap {
    put("kind", "tool")
    put("what", what)
    put("verb", verb)
    put("subject", subject)
    put("code", true)
    put("state", "done")
    if (path.isNotEmpty()) put("path", path)
    added?.let { put("added", it) }
    removed?.let { put("removed", it) }
    if (note.isNotEmpty()) put("note", note)
}

private fun prompt(text: String): Dict = mapOf("kind" to "prompt", "text" to text)

private fun said(text: String): Dict = mapOf("kind" to "text", "text" to text)

/**
 * Where the sample run's screenshot is on the demo Mac; `fileChunk` answers it with
 * the summary-card picture (mobile/shared/demo).
 */
internal const val SUMMARY_CARD_PATH = "/Users/demo/dev/storefront/screenshots/summary-card.png"

internal val SUMMARY_CARD_SHOT: Dict =
    mapOf("path" to SUMMARY_CARD_PATH, "kind" to "image", "width" to 1260, "height" to 900)

private const val PAGE = "app/checkout/page.tsx"
private const val FORM = "components/CheckoutForm.tsx"
private const val PAYMENTS = "lib/payments.ts"

/** The sample run's to-do list, in the order it works through it. */
internal val checkoutTodos = listOf(
    "Extract the payment logic into lib/payments.ts",
    "Split the form into shipping and payment steps",
    "Wire the step state into the checkout page",
    "Run the tests and document the flow"
)

/** The sample run's to-do list, each line in the state it has in [states]. */
private fun todos(vararg states: String): Dict = mapOf(
    "kind" to "tool",
    "what" to "other",
    "verb" to "Updated the to-do list",
    "subject" to "",
    "state" to "done",
    "todos" to checkoutTodos.zip(states).map { (text, state) ->
        mapOf("text" to text, "state" to state)
    }
)

private const val EXPLORE_REPORT = "The card is charged inline in " +
    "`components/CheckoutForm.tsx` (`handleSubmit`, line 38) through `POST /api/charge`, " +
    "and validation sits in the same handler. Nothing else calls `/api/charge`, and `lib/` " +
    "has no payments module yet."

/** Steps that come in still running, with what they've printed or done so far. */
private val runningSteps: Map<Int, Dict> = mapOf(
    2 to mapOf(
        "kind" to "tool",
        "what" to "other",
        "verb" to "Running agent",
        "past" to "Ran agent",
        "subject" to "Find where checkout charges the card",
        "code" to false,
        "state" to "running",
        "agent" to mapOf(
            "kind" to "Explore",
            "steps" to 4,
            "tokens" to 18_600,
            "now" to "Searching /api/charge"
        )
    ),
    11 to mapOf(
        "kind" to "tool",
        "what" to "run",
        "verb" to "Running",
        "past" to "Ran",
        "subject" to "npm test",
        "code" to true,
        "state" to "running",
        "tail" to listOf(
            "✓ lib/payments.test.ts (12 tests)",
            "✓ components/CheckoutForm.test.tsx (8 tests)",
            "❯ app/checkout/page.test.tsx 2/3"
        )
    )
)

/** What the agent thought before a step, shown just ahead of it. */
private val thoughts: Map<Int, Dict> = mapOf(
    5 to mapOf(
        "kind" to "tool",
        "what" to "think",
        "verb" to "Thought for 14s",
        "subject" to "",
        "state" to "done",
        "thinking" to
            "The card is charged inside `handleSubmit`, so splitting the form first would " +
            "mean moving that code twice. Pull it into `lib/payments.ts`, then split the steps around it."
    )
)

private val scriptSteps: Map<Int, Pair<String, Dict>> = mapOf(
    0 to (
        "ask" to prompt(
            "Implement the checkout redesign: split the form into shipping and payment steps, " +
                "and move the payment logic into lib/payments.ts"
        )
        ),
    1 to ("look" to said("I'll look at the current checkout implementation first.")),
    2 to (
        "explore" to mapOf(
            "kind" to "tool",
            "what" to "other",
            "verb" to "Ran agent",
            "subject" to "Find where checkout charges the card",
            "code" to false,
            "state" to "done",
            "agent" to mapOf(
                "kind" to "Explore",
                "took" to 41,
                "steps" to 9,
                "tokens" to 31_400,
                "report" to EXPLORE_REPORT
            )
        )
        ),
    3 to ("read-page" to tool("read", "Read", "page.tsx", path = PAGE)),
    4 to ("read-form" to tool("read", "Read", "CheckoutForm.tsx", path = FORM)),
    5 to (
        "plan" to said(
            "The form validates and charges the card inline. I'll extract that into a new " +
                "`lib/payments.ts` module, then split the form into a shipping step and a " +
                "payment step."
        )
        ),
    6 to ("todos" to todos("active", "pending", "pending", "pending")),
    7 to (
        "payments" to
            tool("edit", "Created", "payments.ts", path = PAYMENTS, added = 86)
        ),
    8 to (
        "form" to
            tool("edit", "Edited", "CheckoutForm.tsx", path = FORM, added = 42, removed = 18)
        ),
    9 to ("todos-2" to todos("done", "done", "active", "pending")),
    10 to ("page" to tool("edit", "Edited", "page.tsx", path = PAGE, added = 9, removed = 3)),
    11 to ("test" to tool("run", "Ran", "npm test", note = "23 passed")),
    12 to (
        "readme" to
            tool("edit", "Edited", "README.md", path = "README.md", added = 6, removed = 0)
        ),
    13 to ("todos-3" to todos("done", "done", "done", "done")),
    14 to (
        "done" to said(
            "Done — checkout is now a two-step flow:\n\n" +
                "- **lib/payments.ts** — payment intent creation and card validation\n" +
                "- **components/CheckoutForm.tsx** — shipping and payment steps\n" +
                "- **app/checkout/page.tsx** — wires up the step state\n" +
                "- **README.md** — documents the new flow\n\n" +
                "All 23 tests pass. The order summary at the mobile breakpoint: " +
                "`screenshots/summary-card.png`\n\n" +
                "Want me to update the cart badge to match the new flow?"
        ) + mapOf("media" to listOf(SUMMARY_CARD_SHOT))
        )
)

internal fun part(label: String, style: String, text: String): Dict = buildMap {
    put("style", style)
    put("text", text)
    if (label.isNotEmpty()) put("label", label)
}

private val stepParts: Map<String, List<Dict>> = mapOf(
    "explore" to listOf(
        part(
            "Task",
            "markdown",
            "Find where the checkout form charges the card and validates it, and whether " +
                "anything else calls the charge endpoint."
        ),
        part("Output", "markdown", EXPLORE_REPORT)
    ),
    "explore-tests" to listOf(
        part(
            "Task",
            "markdown",
            "Find the tests that cover the checkout form and page, and whether the charge " +
                "request is mocked."
        ),
        part("Output", "markdown", TESTS_REPORT)
    ),
    "read-page" to listOf(part("File", "code", PAGE)),
    "read-form" to listOf(part("File", "code", FORM)),
    "payments" to listOf(
        part("File", "code", PAYMENTS),
        part(
            "Contents",
            "code",
            "import { stripe } from \"./stripe\";\n\n" +
                "export async function createPaymentIntent(cart: Cart) {\n" +
                "  return stripe.paymentIntents.create({\n" +
                "    amount: cart.total,\n" +
                "    currency: \"usd\",\n" +
                "  });\n}"
        )
    ),
    "form" to listOf(
        part("File", "code", FORM),
        part(
            "",
            "diff",
            "@@ -36,7 +36,8 @@ export function CheckoutForm({ cart }: Props) {\n" +
                "   async function handleSubmit(event: FormEvent) {\n" +
                "     event.preventDefault();\n" +
                "     setError(null);\n" +
                "-    const charge = await fetch(\"/api/charge\", { method: \"POST\" });\n" +
                "+    const charge = await createPaymentIntent(cart);\n" +
                "+    if (!charge.client_secret) return setError(charge);\n" +
                "     setStep(\"done\");\n" +
                "   }\n" +
                "   return <form onSubmit={handleSubmit}>{fields}</form>;"
        )
    ),
    "page" to listOf(
        part("File", "code", PAGE),
        part(
            "",
            "diff",
            "@@ -12,2 +12,3 @@\n" +
                "-  return <CheckoutForm />;\n" +
                "+  const [step, setStep] = useState<Step>(\"shipping\");\n" +
                "+  return <CheckoutForm step={step} onStep={setStep} />;"
        )
    ),
    "test" to listOf(
        part("Command", "code", "npm test"),
        part(
            "Output",
            "code",
            " ✓ lib/payments.test.ts (9 tests)\n" +
                " ✓ components/CheckoutForm.test.tsx (8 tests)\n" +
                " ✓ app/checkout/page.test.tsx (6 tests)\n\n" +
                " Test Files  3 passed (3)\n" +
                "      Tests  23 passed (23)"
        )
    ),
    "readme" to listOf(
        part("File", "code", "README.md"),
        part(
            "",
            "diff",
            "@@ -20,0 +21,2 @@\n+## Checkout\n+Two steps: shipping, then payment."
        )
    )
)
