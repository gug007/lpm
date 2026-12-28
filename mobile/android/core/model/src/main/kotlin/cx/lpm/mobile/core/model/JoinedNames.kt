package cx.lpm.mobile.core.model

/** English's list of names, as `Intl.ListFormat("en")` joins them: "A, B, and C". */
fun joinedNames(names: List<String>): String = when (names.size) {
    0, 1 -> names.joinToString("")
    2 -> "${names[0]} and ${names[1]}"
    else -> names.dropLast(1).joinToString(", ") + ", and " + names.last()
}
