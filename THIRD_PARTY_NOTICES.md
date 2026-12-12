# Third-party notices

This file records dependencies and bundled third-party assets inherited from
the specified historical BeefTV snapshot and used by Qianxun Juhe. Release
packages include collected frontend, Agent and Go dependency notices under
`agent-host/licenses/`, including version and notice SHA256 inventories.

The project's MIT license applies to project-authored material. Each component
below remains subject to its own license; GPL media components are not relicensed
as MIT. The historical base is `2327ee2d80282b10dd8bef0f26b48990d46f5c3b`.

## Frontend runtime dependencies

Versions are locked by `web/bun.lock`.

| License | Direct packages |
| --- | --- |
| Apache-2.0 | `@mediapipe/tasks-vision`, `@streamdown/code`, `class-variance-authority`, `localforage`, `react-aria-components`, `streamdown` |
| BSD-2-Clause | `mammoth` |
| ISC | `idb`, `lucide-react` |
| OFL-1.1 | `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono` |
| MIT | `@ant-design/icons`, `@ant-design/x`, `@codemirror/lang-json`, `@excalidraw/excalidraw`, `@ffmpeg/ffmpeg`, `@ffmpeg/util`, `@lobehub/icons`, `@react-three/drei`, `@react-three/fiber`, `@tanstack/react-query`, `@tanstack/react-virtual`, `@tiptap/core`, `@tiptap/extension-character-count`, `@tiptap/extension-color`, `@tiptap/extension-highlight`, `@tiptap/extension-placeholder`, `@tiptap/extension-text-align`, `@tiptap/extension-text-style`, `@tiptap/extensions`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/starter-kit`, `@uiw/react-codemirror`, `@vidstack/react`, `antd`, `axios`, `clsx`, `copy-to-clipboard`, `dayjs`, `fflate`, `file-saver`, `json-canonicalize`, `leafer-ui`, `motion`, `nanoid`, `react`, `react-dom`, `react-markdown`, `react-router`, `recharts`, `remark-gfm`, `shadcn`, `tailwind-merge`, `tailwindcss`, `three`, `three-stdlib`, `tw-animate-css`, `zustand` |

Development-only packages are not shipped in the application. Their declared
licenses are MIT or Apache-2.0 and can be inspected after `bun install`.

### FFmpeg.wasm

The browser core is independently rebuilt using the `ffmpegwasm/ffmpeg.wasm`
v12.15 recipe and its core 0.12.10 API, with every source input pinned in
`release/media-sources.lock.json`. The npm prebuilt `@ffmpeg/core` binary is
no longer used. GPL-2.0-or-later and the individual linked-library licenses
continue to apply; the MIT wrapper packages do not override them.

The Windows native FFmpeg/ffprobe 8.0.1 tools are independently rebuilt with
captured x264/x265 and zlib sources under GPL-3.0-or-later. macOS preview ffprobe is
built from that same FFmpeg commit without external libraries, under
LGPL-2.1-or-later. Compiler runtime notices are retained with native tools.

The complete captured source, external libraries, SDL2 port, Emscripten source,
fixed SDK digest and exact build recipes for component v0.2.1-3 are available
from [the software node](https://video-b.qianxunjuhe.com/software/qianxun-juhe/components/media-v0.2.1-3/QianxunMedia-v0.2.1-3-source.tar.gz)
and [GitHub](https://github.com/smkicat/qianxun-juhe/releases/download/media-v0.2.1-3/QianxunMedia-v0.2.1-3-source.tar.gz).
Source archive SHA256:
`6cd799d29930c6e33894e75982ae4f2b35977ddfaa8d497f70bb11be652b104c`.
`release/media-runtime.json` maps runtime archives and individual binary/core
files to their hashes; each component ZIP also carries `SOURCE.json`, the
source lock and collected media library license texts. Corresponding source
is provided directly; a repository homepage alone is not the source bundle.

For npm packages that omit root license files, `release/license-overrides.json`
maps exact package versions and published license declarations to retained
upstream notice texts, source references and hashes under `licenses/npm/`.
License reference commits are not represented as package source commits.

### Optional Windows depth runtime

The optional depth runtime is built independently from the desktop installer.
Its worker and build recipes are published in the matching component source
archive. Video Depth Anything is pinned to
`4f5ae23172ba60fd7bc11ef671cca678842c7072` (Apache-2.0); the Small checkpoint
is Apache-2.0 with SHA256
`13379300b739e659f076a59d52e9801bd8d38c541a7e71f73bbca4dcfb013609`.
Other model sizes are not included or covered by this statement.

CPython, PyTorch, torchvision, NumPy, OpenCV and the remaining Python packages
retain their individual license and third-party notice files in the runtime.
CUDA libraries retain the notices shipped by the PyTorch CUDA distribution.
The Windows runtime uses the exact project FFmpeg/ffprobe binaries described
above, including their media source manifest and license files. The
`imageio-ffmpeg` package is built from its source-only distribution so it does
not introduce a second, untracked FFmpeg executable.

Component downloads use a Qianxun-signed manifest and per-file SHA256 checks.
The public key is shared with the Qianxun desktop updater; the signing private
key remains outside the repository and is not required by GitHub build jobs.

## Agent host

The pinned `@earendil-works/pi-*` SDK packages use MIT terms (Copyright 2025
Mario Zechner); their upstream root license is retained. Node 24.15.0 is
distributed with its official complete `LICENSE`, including embedded components.
The packaged production dependency graph is inventoried separately from the
frontend graph. Additional third-party terms remain in the installed packages.

## Go runtime dependencies

Versions are locked by `backend/go.sum`.

| License | Direct modules |
| --- | --- |
| Apache-2.0 | `github.com/volcengine/volc-sdk-golang`, `github.com/energye/systray` (v1.0.3, Windows tray; see `licenses/energye-systray-LICENSE.txt`) |
| BSD-3-Clause | `golang.org/x/image`, `golang.org/x/net`, `golang.org/x/sync`, `golang.org/x/sys` |
| MIT | `github.com/gin-gonic/gin`, `github.com/google/uuid`, `github.com/wailsapp/wails/v2`, `gorm.io/driver/sqlite`, `gorm.io/gorm` |

Native Windows caption rendering uses `golang.org/x/image` (backend v0.44.0,
MyGo desktop v0.46.0) with fonts installed on the user's system.
Windows system fonts are not redistributed.

The Windows MyGo installer includes `cli/qianxuntv.exe`, built separately
from `backend/cmd/beeftv`. Its dependency notices and inventory are under
`agent-host/licenses/cli-go/`, including the official Go MCP SDK.

The SQLite driver includes the SQLite library, which is in the public domain,
and cgo bindings distributed under their package license.

## Bundled runtime files

| Repository paths | Origin and terms |
| --- | --- |
| `web/public/mediapipe/wasm/*`, `web/public/canvas/models/blaze-face-full-range-sparse.tflite` | MediaPipe Tasks Vision distribution, Apache-2.0 |
| `web/public/three/basis/*` | Basis Universal transcoder distributed with three.js; Apache-2.0 |
| `web/public/canvas/models/facecap.glb` | three.js example face-cap model; distributed with the MIT-licensed three.js examples |
| `web/public/canvas/models/director-repro-triangle.gltf` | BeefTV hand-authored offline test fixture; MIT |
| `web/public/icons/*.svg` | Compatibility/service identifiers based on `@lobehub/icons` where applicable; package code is MIT, names and marks remain property of their owners |

## Images and demonstration media

The files under `web/public/welcome/spring`, `welcome/charge`, and
`welcome/wing-it` are modified previews from Blender Studio open movies and
are used under CC BY 4.0. Exact creators, source pages, modifications, and
license links are preserved in `web/public/welcome/credits.html`.

BeefTV logos, workspace screenshots, folder covers, lighting thumbnails, and
short-drama style thumbnails in `web/public` are project-maintained interface
assets distributed with BeefTV under the repository MIT license. They are not
representations of output quality from any model provider.

`docs/public/images/canvas-version-history.png` is a BeefTV documentation
screenshot distributed under the repository MIT license.

## Protocol packages and trademarks

Directories under `plugin-packages/` are BeefTV protocol descriptions and
adapters. Generated `.beeftv-plugin` archives are build artifacts and are not
committed to the public source snapshot. Provider names identify compatible
APIs only. No affiliation or endorsement is implied.
