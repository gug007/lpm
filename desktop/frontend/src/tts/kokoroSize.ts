import { isLinux, isWindows } from "../platform";

// What installing Kokoro downloads: Python's packages and its model
// (kokoro_install.rs). On Linux, its engine brings NVIDIA's libraries.
export const KOKORO_DOWNLOAD = isLinux ? "3 GB" : isWindows ? "570 MB" : "550 MB";
