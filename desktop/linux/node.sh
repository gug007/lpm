# The Node that runs lpm's page, at $PREFIX/node/bin/node where the app looks
# for it. Sourced by install.sh, which defines as_service_account.
#
# The machine's own Node is used when it is new enough, through a link, so its
# upgrades reach lpm. Otherwise the Node this release was built and tested with
# is fetched from nodejs.org and checked against node.sha256, which release.yml
# writes from nodejs.org's checksums at build time; it is kept across updates
# until a release names another.

# The page runs on happy-dom, and this is happy-dom's floor.
NODE_MAJOR=20

# The machine's Node, if the service account can run it and it is new enough.
system_node() {
    for name in node nodejs; do
        candidate=$(command -v "$name") || continue
        major=$(as_service_account "$candidate" -p 'process.versions.node.split(".")[0]' 2>/dev/null) || continue
        case "$major" in
            '' | *[!0-9]*) continue ;;
        esac
        [ "$major" -lt "$NODE_MAJOR" ] || { echo "$candidate"; return 0; }
    done
    return 1
}

# The release node.sha256 names, such as node-v22.24.0-linux-x64.
pinned_node() {
    [ -r "$SRC/node.sha256" ] || return 1
    sed -n 's/^[0-9a-f]\{64\}  \(node-v[0-9.]*-linux-x64\)\.tar\.gz$/\1/p' "$SRC/node.sha256" | head -n 1 | grep .
}

fetch_url() {
    if command -v curl >/dev/null 2>&1; then
        curl -fsSL --retry 2 -o "$2" "$1"
    elif command -v wget >/dev/null 2>&1; then
        wget -qO "$2" "$1"
    else
        echo "This machine has neither curl nor wget." >&2
        return 1
    fi
}

swap_node() {
    rm -rf "$PREFIX/node"
    mv "$PREFIX/node.new" "$PREFIX/node"
}

install_pinned_node() {
    name=$(pinned_node) || {
        echo "This machine has no Node $NODE_MAJOR or newer, and there is no node.sha256 next to install.sh to say which to fetch." >&2
        return 1
    }
    version=${name#node-}
    version=${version%-linux-x64}
    if [ -f "$PREFIX/node/bin/node" ] && [ ! -L "$PREFIX/node/bin/node" ] &&
        [ "$(cat "$PREFIX/node/release" 2>/dev/null)" = "$name" ]; then
        echo "==> Node $version is already installed"
        return 0
    fi
    if command -v xz >/dev/null 2>&1; then file=$name.tar.xz; else file=$name.tar.gz; fi
    stage=$PREFIX/node.new
    rm -rf "$stage"
    mkdir -p "$stage"
    echo "==> Fetching Node $version from nodejs.org: this machine has no Node $NODE_MAJOR or newer"
    if ! fetch_url "https://nodejs.org/dist/$version/$file" "$stage/$file"; then
        rm -rf "$stage"
        echo "Could not download Node $version from nodejs.org." >&2
        echo "Install Node $NODE_MAJOR or newer on this machine (https://nodejs.org/en/download), then run install.sh again." >&2
        return 1
    fi
    if ! awk -v f="$file" '$2 == f' "$SRC/node.sha256" | (cd "$stage" && sha256sum -c - >/dev/null 2>&1); then
        rm -rf "$stage"
        echo "The Node downloaded from nodejs.org doesn't match the checksum this release was built with." >&2
        return 1
    fi
    tar -xf "$stage/$file" -C "$stage" --strip-components=1 "$name/bin/node" "$name/LICENSE"
    rm -f "$stage/$file"
    echo "$name" > "$stage/release"
    swap_node
}

install_node() {
    if found=$(system_node); then
        echo "==> Using this machine's Node $(as_service_account "$found" -v 2>/dev/null) at $found"
        rm -rf "$PREFIX/node.new"
        mkdir -p "$PREFIX/node.new/bin"
        ln -s "$found" "$PREFIX/node.new/bin/node"
        swap_node
        return 0
    fi
    install_pinned_node
}
