package cx.lpm.mobile.core.demo

/** A tab the demo Mac shares, held as the Mac's share registry holds one (iOS `DemoTabShare`). */
internal class DemoTabShare(
    val id: String,
    val terminalId: String,
    val project: String,
    var label: String,
    var canType: Boolean = false,
    val guests: MutableList<Person> = mutableListOf(),
    val waiting: MutableList<Person> = mutableListOf()
) {
    class Person(
        val id: String,
        val name: String,
        val code: String = "",
        val via: String = "browser",
        var canType: Boolean = false,
        var asked: Boolean = false
    )

    val json: Dict
        get() = mapOf(
            "id" to id,
            "terminalId" to terminalId,
            "project" to project,
            "label" to label,
            "canType" to canType,
            "link" to LINK,
            "qrLink" to LINK,
            "browser" to true,
            "guests" to guests.map {
                mapOf(
                    "id" to it.id,
                    "name" to it.name,
                    "joinedAt" to 0,
                    "connected" to true,
                    "canType" to it.canType,
                    "via" to it.via,
                    "asked" to it.asked,
                    "typedAt" to 0
                )
            },
            "waiting" to waiting.map {
                mapOf("id" to it.id, "name" to it.name, "code" to it.code, "via" to it.via)
            }
        )

    companion object {
        /** A link shaped like the Mac's, which opens nothing. */
        const val LINK = "https://lpm.cx/join#eyJ2IjoxLCJzIjoiZGVtbyIsInUiOiJodHRwczovL2RlbW8ifQ"
    }
}

/**
 * Sharing a tab in Demo Mode (`tabShares`, `shareTab`, `shareEdit`), by the Mac's rules:
 * a moment after the link is made, Sam opens it in a browser and waits to be let in (iOS
 * `DemoTabShare.swift`).
 */
internal fun DemoServer.registerTabShareHandlers() {
    register("tabShares") { push(tabSharesFrame("tabShares")) }
    register("shareTab") { o -> demoShareTab(o) }
    register("shareEdit") { o -> demoShareEdit(o) }
}

private fun DemoServer.tabSharesFrame(t: String): Dict = buildMap {
    put("t", t)
    put("shares", world.tabShares.map { it.json })
    if (t != "tabShares") put("ok", true)
}

private fun DemoServer.demoShareTab(o: Dict) {
    val id = o.string("id").orEmpty()
    if (world.terminals.values.none { list -> list.any { it.id == id } }) {
        pushAfter(
            0.2,
            mapOf(
                "t" to "shareTab",
                "id" to id,
                "ok" to false,
                "error" to "This tab isn't running."
            )
        )
        return
    }
    val existing = world.tabShares.firstOrNull { it.terminalId == id }
    if (existing != null) {
        existing.label = o.string("label") ?: existing.label
    } else {
        world.tabShareSeq += 1
        val share = DemoTabShare(
            id = "demo-share-${world.tabShareSeq}",
            terminalId = id,
            project = o.string("project").orEmpty(),
            label = o.string("label").orEmpty()
        )
        world.tabShares.add(share)
        pushAfter(2.0) { knock(share.id) }
    }
    pushAfter(0.3, tabSharesFrame("shareTab") + ("id" to id))
}

/** Sam asks to join, while the share still stands. */
private fun DemoServer.knock(share: String): Dict? {
    val s = world.tabShares.firstOrNull { it.id == share } ?: return null
    world.tabShareSeq += 1
    s.waiting.add(
        DemoTabShare.Person(
            id = "demo-waiting-${world.tabShareSeq}",
            name = "Sam",
            code = "🦊 🌵 🎈 🚲"
        )
    )
    return tabSharesFrame("tabShares")
}

private fun DemoServer.demoShareEdit(o: Dict) {
    val guest = o.string("guest").orEmpty()
    val flag = o.bool("canType")
    val i = world.tabShares.indexOfFirst { it.id == o.string("share") }
    if (i >= 0) {
        val s = world.tabShares[i]
        val g = s.guests.firstOrNull { it.id == guest }
        when (o.string("op").orEmpty()) {
            "stop" -> world.tabShares.removeAt(i)

            "canType" -> s.canType = flag ?: false

            "respond" -> {
                val w = s.waiting.indexOfFirst { it.id == o.string("request") }
                if (w >= 0) {
                    val person = s.waiting.removeAt(w)
                    if (o.bool("allow") == true) {
                        person.canType = flag ?: s.canType
                        s.guests.add(person)
                    }
                }
            }

            "guestCanType" -> g?.let {
                it.canType = flag ?: false
                it.asked = false
            }

            "declineAsk" -> g?.asked = false

            "removeGuest" -> s.guests.removeAll { it.id == guest }

            "takeKeyboards" -> s.guests.forEach {
                it.canType = false
                it.asked = false
            }

            else -> {
                pushAfter(
                    0.2,
                    mapOf(
                        "t" to "shareEdit",
                        "ok" to false,
                        "error" to "Update lpm on this computer to do that."
                    )
                )
                return
            }
        }
    }
    pushAfter(0.3, tabSharesFrame("shareEdit"))
}
