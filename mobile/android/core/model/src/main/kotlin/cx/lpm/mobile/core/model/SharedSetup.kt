package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * The part of someone's own config that can go into the repo's .lpm.yml: its services,
 * actions and profiles, without the values of their variables. The Mac works it out.
 */
data class SharedSetup(val yaml: String, val leftOut: List<LeftOut> = emptyList()) {
    /** The variables of one service or action that stayed behind. */
    data class LeftOut(val owner: String, val names: List<String>)

    companion object {
        fun parse(o: JsonObject?): SharedSetup? {
            val yaml = o?.string("yaml")?.ifEmpty { null } ?: return null
            val leftOut = o.objects("leftOut").orEmpty().mapNotNull {
                val names = it.strings("names").orEmpty()
                it.string("owner")?.takeIf { names.isNotEmpty() }?.let { owner ->
                    LeftOut(owner, names)
                }
            }
            return SharedSetup(yaml, leftOut)
        }
    }
}

/**
 * What an empty shared file can start from; [setup] is null when the project has nothing
 * of its own to copy. The Mac says it only for a file that is missing or blank, and an
 * older one never does.
 */
data class SharedStart(val setup: SharedSetup?) {
    companion object {
        fun parse(reply: JsonObject): SharedStart? =
            if ("setup" in reply) SharedStart(SharedSetup.parse(reply.obj("setup"))) else null
    }
}
