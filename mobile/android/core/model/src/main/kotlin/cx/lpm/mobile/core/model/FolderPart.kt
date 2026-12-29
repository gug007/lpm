package cx.lpm.mobile.core.model

/** What comes before the last name in a path, with its slash: "" for a bare name. */
val String.folderPart: String get() = dropLast(substringAfterLast('/').length)
