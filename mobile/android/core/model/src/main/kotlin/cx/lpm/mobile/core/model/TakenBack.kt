package cx.lpm.mobile.core.model

/** What became of a message Claude hadn't read, asked back (PROTOCOL.md, Taking a message back). */
enum class TakenBack(val id: String) {
    /** It's out of Claude's queue. */
    Taken("taken"),

    /** Claude has it already. */
    Read("read"),

    /** It waits together with messages the phone doesn't know, so it can't be told apart. */
    Mixed("mixed"),

    /** Something else is on Claude's screen where its queue would come back. */
    Covered("covered");

    companion object {
        fun of(id: String?): TakenBack? = entries.firstOrNull { it.id == id }
    }
}
