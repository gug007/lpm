package cx.lpm.mobile.feature.files.preview

import cx.lpm.mobile.core.model.ProjectFileEntry
import cx.lpm.mobile.core.model.projectPath as childPath
import cx.lpm.mobile.feature.files.fetch.pathExtension

/**
 * The other images in a previewed image's folder on the Mac, in the order Files lists
 * them, like the desktop viewer's arrows (iOS `ImageSteps`). Paths are the folder's:
 * relative to the project inside it, absolute outside it.
 */
data class ImageSteps(
    /** 1-based, as the title shows it. */
    val position: Int,
    val total: Int,
    val previous: String?,
    val next: String?
) {
    val label: String get() = "$position / $total"

    companion object {
        /** The image types the desktop viewer opens. */
        private val EXTENSIONS = setOf(
            "png", "jpg", "jpeg", "gif", "webp", "bmp", "tif", "tiff", "heic", "heif", "svg"
        )

        fun isImage(name: String): Boolean = pathExtension(name).lowercase() in EXTENSIONS

        /**
         * The folder to list for a file: its folder in the project, else its folder on
         * the Mac when the Mac lists folders outside projects; null for neither.
         */
        fun folder(projectPath: String?, absolutePath: String?, outside: Boolean): String? = when {
            projectPath != null -> parentPath(projectPath)
            outside && absolutePath?.startsWith("/") == true -> parentPath(absolutePath)
            else -> null
        }

        fun of(entries: List<ProjectFileEntry>, folder: String, name: String): ImageSteps? {
            val names = entries.filter { !it.dir && isImage(it.name) }.map { it.name }
            val at = names.indexOf(name)
            if (names.size < 2 || at < 0) return null
            fun path(i: Int): String? = names.getOrNull(i)?.let { childPath(folder, it) }
            return ImageSteps(at + 1, names.size, path(at - 1), path(at + 1))
        }
    }
}
