package cx.lpm.mobile.core.demo

/** Demo Mode's merged copies: any whose pull request was merged from this phone. */
internal fun DemoServer.registerMergedCopiesHandlers() {
    register("mergedCopies") {
        val copies = world.projects
            .filter { it.parentName.isNotEmpty() && it.name in world.ciMerged }
            .map { p ->
                mapOf(
                    "project" to p.name,
                    "number" to 42,
                    "title" to world.ciCreated[p.name]?.title.orEmpty(),
                    "clean" to (world.git[p.name]?.files?.isEmpty() ?: true)
                )
            }
        push(mapOf("t" to "mergedCopies", "copies" to copies))
    }
}
