package cx.lpm.mobile.core.demo

// Demo Mode's videos of answers (`answerVideo`, `answerVideoRemake`, `answerVideoRemove`),
// kept per tab. The demo makes none: one goes through its steps in seconds and ends as the
// sample both apps ship (mobile/shared/demo).

private const val FOLDER = "/Users/demo/Movies/explaincast/why-checkout-checks-your-coupon-twice"
internal const val ANSWER_VIDEO_PATH = "$FOLDER/why-checkout-checks-your-coupon-twice.mp4"
internal const val ANSWER_VIDEO_STILL_PATH = "$FOLDER/frames/04-again.jpg"
internal const val STEPS = 4
internal const val STEP_SECONDS = 3.0

/** The first step with something to see. */
internal const val SCENES = 2

internal fun DemoServer.registerAnswerVideoHandlers() {
    register("answerVideo") { o ->
        val id = o.string("id").orEmpty()
        val item = o.string("item").orEmpty()
        world.answerVideosMade += 1
        val video = "demo-video-${world.answerVideosMade}"
        val had = world.answerVideos[id].orEmpty()
        had.firstOrNull { it["item"] == item && it["stage"] == "ready" }
            ?.let { world.answerVideosBefore[video] = it }
        world.answerVideos[id] = had.filter { it["item"] != item } +
            mapOf(
                "id" to video,
                "item" to item,
                "depth" to (o.string("depth") ?: "idea"),
                "quality" to (o.string("quality") ?: "normal"),
                "stage" to "making",
                "step" to 0,
                "startedAt" to nowMillis()
            )
        answerVideos("answerVideo", o)
        advanceAnswerVideo(id, video)
    }
    register("answerVideoRemake") { o ->
        val id = o.string("id").orEmpty()
        world.answerVideosMade += 1
        val video = "demo-video-${world.answerVideosMade}"
        val again = mapOf(
            "id" to video,
            "quality" to (o.string("quality") ?: "normal"),
            "stage" to "making",
            "step" to STEPS - 1,
            "startedAt" to nowMillis(),
            "now" to doing(STEPS - 1),
            "still" to ANSWER_VIDEO_STILL_PATH
        )
        world.answerVideos[id] = world.answerVideos[id].orEmpty().map {
            if (it["id"] != o.string("video")) return@map it
            world.answerVideosBefore[video] = it
            it + again
        }
        answerVideos("answerVideoRemake", o)
        advanceAnswerVideo(id, video)
    }
    register("answerVideoRemove") { o ->
        val id = o.string("id").orEmpty()
        world.answerVideos[id] = world.answerVideos[id].orEmpty().flatMap {
            when {
                it["id"] != o.string("video") -> listOf(it)
                it["stage"] == "making" -> listOfNotNull(world.answerVideosBefore[it["id"]])
                else -> emptyList()
            }
        }
        answerVideos("answerVideoRemove", o)
    }
}

private fun DemoServer.answerVideos(t: String, o: Dict) {
    val id = o.string("id").orEmpty()
    push(
        mapOf(
            "t" to t,
            "id" to id,
            "ok" to true,
            "videos" to world.answerVideos[id].orEmpty(),
            "reqId" to (o["reqId"] ?: "")
        )
    )
}

/** The next step of a video, until it's ready or was taken away. */
private fun DemoServer.advanceAnswerVideo(id: String, video: String) {
    after(STEP_SECONDS) {
        val videos = world.answerVideos[id].orEmpty()
        val now = videos.firstOrNull { it["id"] == video } ?: return@after
        val step = (now["step"] as Int) + 1
        val next = if (step < STEPS) {
            val seen = if (step >= SCENES) {
                mapOf("still" to ANSWER_VIDEO_STILL_PATH)
            } else {
                emptyMap()
            }
            now + mapOf("step" to step, "now" to doing(step)) + seen
        } else {
            now - "now" - "still" + SAMPLE
        }
        world.answerVideos[id] = videos.map { if (it["id"] == video) next else it }
        if (step < STEPS) advanceAnswerVideo(id, video)
        if (id in world.conversationWatches) {
            push(
                conversationFrame(id, reset = false, items = emptyList()) +
                    ("videos" to world.answerVideos[id].orEmpty())
            )
        }
    }
}

/** What a video at [step] says it's doing; its script has nothing to measure. */
internal fun DemoServer.doing(step: Int): Dict? = when (step) {
    1 -> mapOf("label" to "Recording the voice", "percent" to 40)

    2 -> mapOf("label" to "Trying the steps", "percent" to 55)

    3 -> mapOf(
        "label" to "Rendering the video",
        "percent" to 62,
        "endsAt" to nowMillis() + (STEP_SECONDS * 1000).toLong()
    )

    else -> null
}

private fun line(at: Number, text: String): Dict = mapOf("at" to at, "text" to text)

private fun chapter(at: Number, title: String): Dict = mapOf("at" to at, "title" to title)

internal val SAMPLE: Dict = mapOf(
    "stage" to "ready",
    "title" to "Why checkout checks your coupon twice",
    "media" to mapOf(
        "path" to ANSWER_VIDEO_PATH,
        "kind" to "video",
        "made" to true,
        "duration" to 48.2,
        "poster" to ANSWER_VIDEO_STILL_PATH,
        "chapters" to listOf(
            chapter(0, "When it's typed"),
            chapter(9, "Taken off"),
            chapter(22, "Checked again"),
            chapter(40, "Why twice")
        )
    ),
    "lines" to listOf(
        line(
            0.3,
            "You type a coupon code at checkout, and the shop checks it right away. It knows" +
                " the code, today is inside its dates, and you've spent enough."
        ),
        line(
            8.8,
            "So twenty percent comes off your subtotal, before tax and shipping go on. Now " +
                "your total is \$56.84."
        ),
        line(
            16.6,
            "But you haven't ordered yet. Leave that page open for two days, and the code " +
                "runs out while you're away."
        ),
        line(
            22.3,
            "So when you place the order, the shop doesn't trust its first answer. It runs " +
                "the same checks again. The code is still real, but this time its dates have " +
                "passed."
        ),
        line(
            33,
            "The coupon comes off the order, the total goes back up, and checkout tells you " +
                "why. This code has run out."
        ),
        line(
            40.3,
            "That's why there are two checks. The first one shows you a price. The second " +
                "makes sure it's still right when you order."
        )
    )
)

/** The sample's own files, as `fileChunk` answers them; null for any other path. */
internal fun answerVideoFile(path: String): ByteArray? = when (path) {
    ANSWER_VIDEO_PATH -> sampleFile("answer-video.mp4")
    ANSWER_VIDEO_STILL_PATH -> sampleFile("answer-video.jpg")
    else -> null
}

private fun sampleFile(name: String): ByteArray =
    DemoServer::class.java.getResourceAsStream("/$name")?.use { it.readBytes() } ?: ByteArray(0)
