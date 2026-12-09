param([string]$Root = (Split-Path $PSScriptRoot -Parent))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

public static class QianxunBrandExport {
    // Export the supplied JPEG without redrawing its symbol or Chinese glyphs.
    public static Bitmap Extract(Bitmap source, Rectangle bounds, bool dark, bool wordmark) {
        var result = new Bitmap(bounds.Width, bounds.Height, PixelFormat.Format32bppArgb);
        for (int y = 0; y < bounds.Height; y++) {
            for (int x = 0; x < bounds.Width; x++) {
                var c = source.GetPixel(bounds.X + x, bounds.Y + y);
                int floor = Math.Min(c.R, Math.Min(c.G, c.B));
                int alpha = 255 - floor;
                // The JPEG's nominally white paper has low-level compression noise.
                if (alpha < 28) continue;
                int r = (c.R - floor) * 255 / alpha;
                int g = (c.G - floor) * 255 / alpha;
                int b = (c.B - floor) * 255 / alpha;
                if (dark && wordmark) { r = 237; g = 246; b = 246; }
                else if (dark) { r = 20 + r / 4; g = 110 + g / 2; b = 185 + b / 4; }
                result.SetPixel(x, y, Color.FromArgb(alpha, r, g, b));
            }
        }
        return result;
    }

    public static Bitmap Square(Bitmap source, int size) {
        var result = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(result)) {
            g.Clear(Color.Transparent);
            g.CompositingMode = CompositingMode.SourceCopy;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            float scale = size * 0.9f / Math.Max(source.Width, source.Height);
            float w = source.Width * scale, h = source.Height * scale;
            g.DrawImage(source, (size - w) / 2, (size - h) / 2, w, h);
        }
        return result;
    }

    public static void Icon(Bitmap source, string path) {
        int[] sizes = {16, 20, 24, 32, 40, 48, 64, 128, 256};
        byte[][] images = new byte[sizes.Length][];
        for (int i = 0; i < sizes.Length; i++) {
            int n = sizes[i];
            using (var image = Square(source, n))
            using (var stream = new MemoryStream()) {
                if (n >= 64) image.Save(stream, ImageFormat.Png);
                else {
                    using (var w = new BinaryWriter(stream, System.Text.Encoding.UTF8, true)) {
                        int maskStride = ((n + 31) / 32) * 4;
                        w.Write(40); w.Write(n); w.Write(n * 2);
                        w.Write((ushort)1); w.Write((ushort)32); w.Write(0);
                        w.Write(n * n * 4 + maskStride * n);
                        w.Write(0); w.Write(0); w.Write(0); w.Write(0);
                        for (int y = n - 1; y >= 0; y--)
                            for (int x = 0; x < n; x++) {
                                var c = image.GetPixel(x, y);
                                w.Write(c.B); w.Write(c.G); w.Write(c.R); w.Write(c.A);
                            }
                        for (int y = n - 1; y >= 0; y--) {
                            byte[] mask = new byte[maskStride];
                            for (int x = 0; x < n; x++)
                                if (image.GetPixel(x, y).A == 0) mask[x / 8] |= (byte)(128 >> (x % 8));
                            w.Write(mask);
                        }
                    }
                }
                images[i] = stream.ToArray();
            }
        }
        using (var writer = new BinaryWriter(File.Create(path))) {
            writer.Write((ushort)0); writer.Write((ushort)1); writer.Write((ushort)sizes.Length);
            int offset = 6 + 16 * sizes.Length;
            for (int i = 0; i < sizes.Length; i++) {
                writer.Write((byte)(sizes[i] == 256 ? 0 : sizes[i]));
                writer.Write((byte)(sizes[i] == 256 ? 0 : sizes[i]));
                writer.Write((byte)0); writer.Write((byte)0);
                writer.Write((ushort)1); writer.Write((ushort)32);
                writer.Write(images[i].Length); writer.Write(offset); offset += images[i].Length;
            }
            foreach (byte[] image in images) writer.Write(image);
        }
    }
}
'@ -ReferencedAssemblies System.Drawing

$bundle = Join-Path $Root 'assets/brand/qianxun-juhe'
$public = Join-Path $Root 'web/public/brand'
New-Item -ItemType Directory -Path $bundle, $public -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $Root 'assets/qianxun-logo.jpg') -Destination (Join-Path $bundle 'official-original.jpg')
$source = [Drawing.Bitmap]::FromFile((Join-Path $bundle 'official-original.jpg'))
try {
    foreach ($mode in @('light', 'dark')) {
        $dark = $mode -eq 'dark'
        $mark = [QianxunBrandExport]::Extract($source, [Drawing.Rectangle]::new(206, 306, 872, 432), $dark, $false)
        $wordmark = [QianxunBrandExport]::Extract($source, [Drawing.Rectangle]::new(202, 810, 880, 210), $dark, $true)
        try {
            $mark.Save((Join-Path $bundle "qianxun-mark-$mode.png"), [Drawing.Imaging.ImageFormat]::Png)
            $wordmark.Save((Join-Path $bundle "qianxun-wordmark-$mode.png"), [Drawing.Imaging.ImageFormat]::Png)
            if (!$dark) {
                [QianxunBrandExport]::Icon($mark, (Join-Path $bundle 'qianxun-juhe.ico'))
                foreach ($size in @(16, 32, 48, 64, 128, 180, 192, 256, 512, 1024)) {
                    $icon = [QianxunBrandExport]::Square($mark, $size)
                    try { $icon.Save((Join-Path $bundle "qianxun-icon-$size.png"), [Drawing.Imaging.ImageFormat]::Png) }
                    finally { $icon.Dispose() }
                }
            }
        } finally { $mark.Dispose(); $wordmark.Dispose() }
    }
} finally { $source.Dispose() }
Copy-Item -Path (Join-Path $bundle '*.png') -Destination $public -Force
Copy-Item -LiteralPath (Join-Path $bundle 'qianxun-juhe.ico') -Destination (Join-Path $Root 'web/public/qianxun-favicon.ico') -Force
Copy-Item -LiteralPath (Join-Path $bundle 'qianxun-juhe.ico') -Destination (Join-Path $Root 'backend/cmd/desktop/build/windows/icon.ico') -Force
New-Item -ItemType Directory -Path (Join-Path $Root 'backend/cmd/desktop/resources') -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $bundle 'qianxun-juhe.ico') -Destination (Join-Path $Root 'backend/cmd/desktop/resources/qianxun-juhe.ico') -Force
Copy-Item -LiteralPath (Join-Path $bundle 'qianxun-icon-1024.png') -Destination (Join-Path $Root 'assets/qianxun-app-icon.png') -Force
Copy-Item -LiteralPath (Join-Path $bundle 'qianxun-icon-1024.png') -Destination (Join-Path $Root 'backend/cmd/desktop/build/appicon.png') -Force
Get-FileHash -Algorithm SHA256 -Path (Join-Path $bundle '*.png'), (Join-Path $bundle '*.ico') | ForEach-Object { "$($_.Hash.ToLower())  $([IO.Path]::GetFileName($_.Path))" } | Set-Content -Encoding utf8 (Join-Path $bundle 'SHA256SUMS.txt')
Write-Output "Exported reusable PNG and nine-size ICO assets to $bundle"
