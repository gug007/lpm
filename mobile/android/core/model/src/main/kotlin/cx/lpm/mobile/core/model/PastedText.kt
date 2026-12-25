package cx.lpm.mobile.core.model

/**
 * What a change to a field put in, when it's more than one letter at once: pasted, where
 * typing adds one at a time. Null for typing and deleting.
 */
fun pastedText(old: String, new: String): String? {
    val start = new.commonPrefixWith(old).length
    val rest = new.drop(start)
    val inserted = rest.removeSuffix(rest.commonSuffixWith(old.drop(start)))
    return inserted.takeIf { it.length > 1 }
}
