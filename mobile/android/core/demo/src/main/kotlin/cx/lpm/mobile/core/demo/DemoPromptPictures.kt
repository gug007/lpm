package cx.lpm.mobile.core.demo

import java.util.Base64

/** The pictures sent with the first prompt of the agent at work (`conversationImage`). */
internal fun DemoServer.registerConversationImageHandler() {
    register("conversationImage") { o ->
        val picture = trafficPicture(o.int("index") ?: 0)
            .takeIf { o.string("item") == "$AGENT_AT_WORK/traffic" }
        val reply: Dict = if (picture == null) {
            mapOf("ok" to false, "error" to "The image is no longer on this Mac.")
        } else {
            mapOf(
                "ok" to true,
                "mime" to picture.first,
                "data" to Base64.getEncoder().encodeToString(picture.second)
            )
        }
        val head = mapOf(
            "t" to "conversationImage",
            "id" to o.string("id").orEmpty(),
            "reqId" to (o["reqId"] ?: "")
        )
        pushAfter(0.25, head + reply)
    }
}

private fun trafficPicture(index: Int): Pair<String, ByteArray>? = when (index) {
    0 -> "image/png" to summaryCardPng()
    1 -> "image/png" to DemoPictures.cartIconNow
    2 -> answerVideoFile(ANSWER_VIDEO_STILL_PATH)?.let { "image/jpeg" to it }
    else -> null
}
