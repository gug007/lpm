package cx.lpm.mobile.feature.files.preview

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.files.ProjectFilesState
import cx.lpm.mobile.core.data.files.ProjectFilesStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.terminals.composerPrompts
import cx.lpm.mobile.core.model.FileWriteResult
import cx.lpm.mobile.core.model.MachineNoun
import cx.lpm.mobile.core.model.mentionPath
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.web.MarkdownFileReader
import cx.lpm.mobile.feature.files.di.PreviewDispatcher
import cx.lpm.mobile.feature.files.fetch.FileFetch
import cx.lpm.mobile.feature.files.fetch.FileFetches
import cx.lpm.mobile.feature.files.fetch.FilePreviewKind
import cx.lpm.mobile.feature.files.fetch.lastPathComponent
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.io.File
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * The preview sheet (iOS `FilePreviewSheet`): copies the file over from the Mac with
 * progress, then shows it by kind; reads a text file's contents, remembers Markdown's
 * Preview / Source choice, and fetches the images a Markdown file names. It knows the
 * file by its path in the project, as the Mac names it, for the next steps: Mention,
 * Diff and Copy Path. An image steps to the others in its folder in place.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = FilePreviewViewModel.Factory::class)
class FilePreviewViewModel @AssistedInject constructor(
    @Assisted private val key: FilePreviewKey,
    sessions: MacSessions,
    device: ThisDevice,
    private val prefs: AppPreferences,
    @param:PreviewDispatcher private val io: CoroutineDispatcher
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(key: FilePreviewKey): FilePreviewViewModel
    }

    /** What copy calls this device ("phone"). */
    val deviceNoun: String = device.noun

    /** Where a document's pages and images decode. */
    val renderDispatcher: CoroutineDispatcher = io

    private val session = sessions[key.session]
    private val git = session?.store<GitStore>()
    private val extras = session?.store<GitExtrasStore>()
    private val prompts = key.promptTerminal?.let { session?.composerPrompts() }
    private val terminals: TerminalsStore? = session?.store()
    private val onPc = (session?.link?.views ?: flowOf(null))
        .map { it?.noun == MachineNoun.PC }
        .stateIn(viewModelScope, SharingStarted.Eagerly, false)
    private val fetches: FileFetches? = session?.store()
    private val files: ProjectFilesStore? = session?.store()
    private val projects: ProjectsStore? = session?.store()

    /** The file on show and the line its tapped path named, until a step to another image. */
    private class Opened(val fetch: FileFetch?, val line: Int)

    private val current = MutableStateFlow(Opened(fetches?.fetch(key.project, key.paths), key.line))
    private val fetch: FileFetch? get() = current.value.fetch
    private val text = MutableStateFlow<Loaded?>(null)
    private val images = mutableListOf<FileFetch>()

    private val fetchState = current.flatMapLatest { opened ->
        opened.fetch?.state ?: flowOf(
            FileFetch.State(
                path = key.paths.firstOrNull().orEmpty(),
                phase = FileFetch.Phase.Failed(FileFetch.GONE)
            )
        )
    }

    val uiState: StateFlow<FilePreviewUiState> = combine(
        fetchState,
        text,
        prefs.data.map { prefs.bool(PreferenceKeys.FILE_PREVIEW_MARKDOWN_SOURCE) ?: false },
        git?.state?.map { it.snapshots[key.project] }?.distinctUntilChanged() ?: flowOf(null),
        files?.state ?: flowOf(ProjectFilesState())
    ) { f, loaded, source, snapshot, folders ->
        val inProject = projectPath(f.path, f.projectPath)
        FilePreviewUiState(
            path = f.path,
            phase = f.phase,
            missing = f.missing,
            canFind = f.missing && browsable,
            received = f.received,
            total = f.total,
            text = loaded?.takeIf { it.file == (f.phase as? FileFetch.Phase.Ready)?.file }?.text,
            markdownSource = source,
            changedPath = changedPath(inProject, snapshot),
            projectPath = inProject ?: f.path,
            line = current.value.line,
            canMention = prompts != null,
            editable = editable(f, inProject),
            steps = imageFolder(f)?.let { folder ->
                folders.folder(key.project, folder).entries?.let { entries ->
                    ImageSteps.of(entries, folder, lastPathComponent(f.path))
                }
            }
        )
    }.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        FilePreviewUiState(key.paths.firstOrNull().orEmpty(), line = key.line)
    )

    /** Serves the images a Markdown file names, fetched from the same Mac. */
    val imageReader = MarkdownFileReader { project, candidates ->
        val image = fetches?.fetch(project, candidates) ?: return@MarkdownFileReader null
        images += image
        (image.awaitDone() as? FileFetch.Phase.Ready)?.file
    }

    init {
        fetch?.start()
        if (git?.state?.value?.snapshots?.containsKey(key.project) == false) git.load(key.project)
        viewModelScope.launch {
            // Listed again on each step, so images written since join the set.
            fetchState
                .mapNotNull { f -> imageFolder(f)?.let { it to f.path } }
                .distinctUntilChanged()
                .collect { (folder, _) -> files?.load(key.project, folder) }
        }
        viewModelScope.launch {
            fetchState.map { it.phase }.distinctUntilChanged().collect { phase ->
                if (phase is FileFetch.Phase.Ready && phase.kind.isText) {
                    text.value = Loaded(phase.file, withContext(io) { read(phase) })
                }
            }
        }
    }

    fun retry() {
        fetch?.retry()
    }

    /** Steps to the folder's previous (-1) or next (1) image. */
    fun step(delta: Int) {
        val steps = uiState.value.steps ?: return
        (if (delta < 0) steps.previous else steps.next)?.let(::open)
    }

    /** Another file in this one's place: a step's, or the one a missing file was found as. */
    fun open(path: String) {
        val next = fetches?.fetch(key.project, listOf(path)) ?: return
        fetch?.close()
        text.value = null
        current.value = Opened(next, line = 0)
        next.start()
    }

    private val browsable: Boolean
        get() = projects?.state?.value?.project(key.project)
            ?.let { files?.canBrowseFiles(it) } == true

    /** The folder an image's neighbours are listed from; null for any other file. */
    private fun imageFolder(f: FileFetch.State): String? {
        val store = files ?: return null
        if (!ImageSteps.isImage(lastPathComponent(f.path)) || !browsable) return null
        return ImageSteps.folder(
            projectPath = projectPath(f.path, f.projectPath),
            absolutePath = f.absolutePath ?: f.path,
            outside = store.canLocatePaths
        )
    }

    /** `@path[:line] ` at the end of the prompt of the terminal the file was opened from. */
    fun mention() {
        val terminal = key.promptTerminal ?: return
        val agent = terminals?.state?.value?.terminals?.get(key.project)
            ?.firstOrNull { it.id == terminal }?.cli.orEmpty()
        val path = mentionPath(uiState.value.projectPath, agent, windows = onPc.value)
        val line = current.value.line.let { if (it > 0) ":$it" else "" }
        prompts?.append(terminal, "@$path$line ")
    }

    /** Saves [content] over the file, only while it still hashes to [base] on the Mac. */
    fun save(content: String, base: String, done: (FileWriteResult) -> Unit) {
        val path = uiState.value.projectPath
        val store = extras ?: return done(FileWriteResult("", null, false, FileFetch.GONE))
        store.save(key.project, path, content, base) { result ->
            if (result.sha256 != null) git?.changed(key.project)
            done(result)
        }
    }

    private fun editable(f: FileFetch.State, inProject: String?): Boolean {
        val ready = f.phase as? FileFetch.Phase.Ready ?: return false
        return extras?.canWriteFiles == true && inProject != null && ready.kind.isText &&
            !ready.truncated && (f.total ?: 0) <= FileEdit.MAX_BYTES
    }

    fun setMarkdownSource(source: Boolean) {
        prefs.setBool(PreferenceKeys.FILE_PREVIEW_MARKDOWN_SOURCE, source)
    }

    override fun onCleared() {
        fetch?.close()
        images.forEach(FileFetch::close)
    }

    private fun read(ready: FileFetch.Phase.Ready): String =
        runCatching { FilePreviewKind.decode(ready.file.readBytes()) }.getOrDefault("")

    private class Loaded(val file: File, val text: String)
}
