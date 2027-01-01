package cx.lpm.mobile.core.model

/** With no profile of this name declared, it starts every service. */
const val EVERY_SERVICE = "default"

/**
 * The profile Start runs: the one in use, else the last one used. Empty leaves the
 * choice to the Mac.
 */
val Project.startProfile: String get() = activeProfile.ifEmpty { lastProfile }

/** The declared profile Start runs; null when it starts every service. */
val Project.runProfile: String?
    get() = startProfile.ifEmpty {
        EVERY_SERVICE
    }.takeIf { name -> profiles.any { it.name == name } }

/**
 * The name Start carries while the project is stopped: the last profile used, while
 * it's a declared one.
 */
val Project.startLabelProfile: String?
    get() = lastProfile.takeIf { last -> !running && profiles.any { it.name == last } }

/**
 * Whether every service is a choice beside the profiles: with a `default` of its own,
 * that is what a project starts instead.
 */
val Project.offersEveryService: Boolean
    get() = profiles.isNotEmpty() && profiles.none { it.name == EVERY_SERVICE }
