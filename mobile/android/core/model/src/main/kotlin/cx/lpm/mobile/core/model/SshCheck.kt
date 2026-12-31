package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** Why a server or its folder can't be reached (PROTOCOL.md, `checkSshProject`). */
data class SshFault(
    /** The field to fix, null when none of them explains it. */
    val field: Field?,
    val words: String
) {
    enum class Field(val wire: String) {
        Host("host"),
        User("user"),
        Port("port"),
        Key("key"),
        Dir("dir")
    }
}

/** What stands between the Mac and a server, for the person to answer. */
sealed interface SshQuestion {
    /** One the Mac has never connected to. */
    data class Trust(val keyType: String?, val fingerprint: String?) : SshQuestion

    /** One that isn't the one the Mac knows, and the command that forgets the old one. */
    data class Changed(val command: String?) : SshQuestion
}

/** What the Mac found when it tried an SSH project's login and folder. */
sealed interface SshCheckAnswer {
    data object Good : SshCheckAnswer

    data class Fault(val fault: SshFault) : SshCheckAnswer

    data class Question(val question: SshQuestion) : SshCheckAnswer

    companion object {
        fun parse(o: JsonObject): SshCheckAnswer {
            val needs = o.obj("needs")?.takeIf { it.string("kind") == "trustHost" }
            val identity = o.obj("identity")
            val fault = o.obj("fault")
            val error = o.string("error")
            return when {
                needs != null -> Question(
                    SshQuestion.Trust(needs.string("keyType"), needs.string("fingerprint"))
                )

                identity != null -> Question(SshQuestion.Changed(identity.string("command")))

                fault != null -> Fault(
                    SshFault(
                        SshFault.Field.entries.firstOrNull { it.wire == fault.string("field") },
                        fault.string("words") ?: "Connection failed"
                    )
                )

                error != null -> Fault(SshFault(null, error))

                else -> Good
            }
        }
    }
}
