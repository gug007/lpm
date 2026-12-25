package cx.lpm.mobile.core.demo

/*
 * The other computer Demo Mode's Mac connects to (iOS `DemoMachines`): a Mac mini that went
 * to sleep. It keeps its place in the list with the projects last seen on it, and Wake is
 * tried without reaching it.
 */

internal const val MAC_MINI_SLUG = "demo-mini"

internal fun DemoServer.registerMachinesHandlers() {
    register("machines") {
        // Told once as it was before it slept, so the app has something it last saw.
        if (!world.macMiniSeen) {
            world.macMiniSeen = true
            push(machinesPayload(awake = true))
        }
        push(machinesPayload())
    }
    register("machineStep") { o ->
        if (o.string("slug") != MAC_MINI_SLUG || o.string("step") != "wake") return@register
        if (world.macMiniTrouble["step"] == null) return@register
        world.macMiniTrouble = mapOf("text" to "Waking it…", "tone" to "pending")
        push(machinesPayload())
        pushAfter(WAKE_TRIED_S) {
            world.macMiniTrouble =
                mapOf("text" to "Didn't wake", "tone" to "error", "step" to "wake")
            machinesPayload()
        }
    }
}

private fun DemoServer.machinesPayload(awake: Boolean = false): Dict {
    val mini = mapOf(
        "slug" to MAC_MINI_SLUG,
        "name" to "Mac mini",
        "platform" to "macos",
        "serverId" to "",
        "state" to if (awake) "update" else "offline"
    )
    val rest = if (awake) {
        "projects" to listOf("photo-sorter", "home-lab").map {
            mapOf("name" to it, "label" to it, "running" to false)
        }
    } else {
        "trouble" to world.macMiniTrouble
    }
    return mapOf("t" to "machines", "machines" to listOf(mini + rest))
}

private const val WAKE_TRIED_S = 6.0
