package cx.lpm.mobile.core.demo

// Demo Mode's pinned messages (`conversationPin`, `conversationUnpin`), kept per tab.

internal fun DemoServer.registerPinHandlers() {
    register("conversationPin") { o ->
        val id = o.string("id").orEmpty()
        val item = o.string("item").orEmpty()
        val lines = o.string("text").orEmpty().split("\n").map(::plainLine)
            .filter { it.isNotEmpty() }
        val pin = mutableMapOf<String, Any?>(
            "id" to item,
            "label" to (lines.firstOrNull() ?: "Message")
        )
        (o["at"] as? Number)?.let { pin["at"] = it.toLong() }
        lines.drop(1).joinToString(" ").takeIf { it.isNotEmpty() }
            ?.let { pin["preview"] = it.take(PREVIEW) }
        val order = world.conversations[id].orEmpty().map { it["id"] }
        val others = world.conversationPins[id].orEmpty().filter { it["id"] != item }
        world.conversationPins[id] = (others + pin).sortedBy { kept ->
            order.indexOf(kept["id"]).let { if (it < 0) order.size else it }
        }
        answerPins("conversationPin", o)
    }
    register("conversationUnpin") { o ->
        val id = o.string("id").orEmpty()
        world.conversationPins[id] =
            world.conversationPins[id].orEmpty().filter { it["id"] != o.string("item") }
        answerPins("conversationUnpin", o)
    }
}

private const val PREVIEW = 160

private fun DemoServer.answerPins(t: String, o: Dict) {
    val id = o.string("id").orEmpty()
    push(
        mapOf(
            "t" to t,
            "id" to id,
            "ok" to true,
            "pins" to world.conversationPins[id].orEmpty(),
            "reqId" to (o["reqId"] ?: "")
        )
    )
}

/** A line of a message without its Markdown. */
private fun plainLine(line: String): String =
    line.replace("**", "").replace("`", "").trim().removePrefix("- ")
