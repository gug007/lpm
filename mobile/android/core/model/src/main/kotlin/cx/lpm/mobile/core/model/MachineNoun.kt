package cx.lpm.mobile.core.model

/**
 * What copy calls a paired machine, from the `platform` it reports: "Mac", "PC" on
 * Windows, "Linux host" on Linux. One that hasn't said (an older lpm, Demo Mode) is a
 * Mac. Before pairing nothing is known, so copy says "computer".
 */
object MachineNoun {
    const val UNKNOWN = "computer"
    const val PC = "PC"

    fun of(platform: String?): String = when (platform) {
        "windows" -> PC
        "linux" -> "Linux host"
        else -> "Mac"
    }
}
