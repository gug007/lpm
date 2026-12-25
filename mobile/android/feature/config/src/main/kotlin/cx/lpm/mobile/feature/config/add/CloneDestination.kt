package cx.lpm.mobile.feature.config.add

/**
 * Where a clone goes: its name as a folder inside the picked one. [taken] is the folder
 * already there, as the Mac spells it; null while the name is free.
 */
data class CloneDestination(val path: String, val taken: String?) {
    companion object {
        /** [siblings] are the folders inside [parent]. Null until both are filled in. */
        fun of(parent: String, siblings: List<String>, name: String): CloneDestination? {
            if (parent.isEmpty() || name.isEmpty()) return null
            val base = if (parent.endsWith("/")) parent else "$parent/"
            // A Mac's disk takes Shop and shop for the same folder.
            val taken = siblings.firstOrNull { it.equals(name, ignoreCase = true) }
            return CloneDestination(base + name, taken?.let { base + it })
        }
    }
}
