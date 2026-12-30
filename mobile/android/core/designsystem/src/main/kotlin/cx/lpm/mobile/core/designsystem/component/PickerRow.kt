package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import cx.lpm.mobile.core.designsystem.R

/** One group of a [PickerRow]'s options, under its [title] when it has one. */
@Immutable
data class PickerSection<T>(val title: String?, val options: List<T>)

/**
 * A menu-style `Picker` row: the title, then the selected option in gray with the
 * up-down chevrons. Tapping it opens a [ContextMenu] over the value with a check
 * beside the current option; [optionIcon] maps an option to its drawable.
 */
@Composable
fun <T> PickerRow(
    title: String,
    options: List<T>,
    selected: T,
    onSelect: (T) -> Unit,
    optionLabel: (T) -> String,
    modifier: Modifier = Modifier,
    optionIcon: ((T) -> Int)? = null
) {
    PickerRow(
        title = title,
        sections = listOf(PickerSection(null, options)),
        selected = selected,
        onSelect = onSelect,
        optionLabel = optionLabel,
        modifier = modifier,
        optionIcon = optionIcon
    )
}

/**
 * A [PickerRow] whose menu groups its options in [sections] (`Section("…")` in a `Picker`).
 * [optionDetail] is the gray line under an option, and [valueLabel] what the row shows
 * for the selected one where that isn't its name in the menu.
 */
@JvmName("SectionedPickerRow")
@Composable
fun <T> PickerRow(
    title: String,
    sections: List<PickerSection<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    optionLabel: (T) -> String,
    modifier: Modifier = Modifier,
    optionIcon: ((T) -> Int)? = null,
    optionDetail: ((T) -> String?)? = null,
    valueLabel: String = optionLabel(selected)
) {
    MenuPickerRow(
        title = title,
        value = valueLabel,
        modifier = modifier,
        valueIcon = optionIcon?.let { painterResource(it(selected)) }
    ) {
        sections.forEachIndexed { index, section ->
            if (index > 0) ContextMenuDivider()
            section.title?.let { ContextMenuSectionHeader(it) }
            section.options.forEach { option ->
                ContextMenuItem(
                    title = optionLabel(option),
                    onClick = { onSelect(option) },
                    icon = if (option == selected) painterResource(R.drawable.ic_check) else null,
                    subtitle = optionDetail?.invoke(option),
                    trailingIcon = optionIcon?.let { painterResource(it(option)) }
                )
            }
        }
    }
}
