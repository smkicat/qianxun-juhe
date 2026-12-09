import runtime from '../../../release/media-runtime.json';

// Keep core JS and Wasm from the same verified, locally bundled component.
export function ffmpegRuntimeURLs() {
    const base = new URL(import.meta.env.BASE_URL, document.baseURI);
    const directory = new URL(`qianxun-media/${runtime.version}/`, base);
    return {
        coreURL: new URL('ffmpeg-core.js', directory).href,
        wasmURL: new URL('ffmpeg-core.wasm', directory).href,
    };
}
