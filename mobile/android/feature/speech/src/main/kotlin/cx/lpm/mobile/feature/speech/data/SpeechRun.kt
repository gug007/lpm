package cx.lpm.mobile.feature.speech.data

/**
 * Readings played one after another (Catch up, iOS `SpeechRun`). While one is under way
 * the audio and the media controls stay with it between readings, and it takes what's
 * pressed on the lock screen and headphones.
 */
interface SpeechRun {
    /** The voice read to the end. */
    fun onSpeechEnded()

    /** The audio couldn't be made. False leaves [error] to the reader to show. */
    fun onSpeechFailed(error: SpeechError): Boolean

    /** Another message, or a voice sample in Settings, is about to be read instead. */
    fun onSpeechTaken()

    /** A call or unplugged headphones stopped the sound. */
    fun onSpeechInterrupted()

    fun remote(command: SpeechRemote)
}

/** What the lock screen, the notification and headphones can ask for. */
enum class SpeechRemote { Play, Pause, Toggle, Stop, Next, Previous }
