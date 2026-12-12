//go:build windows

package editing

import (
	"context"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"unicode/utf8"

	"golang.org/x/image/font"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/math/fixed"
	"golang.org/x/sys/windows"
	"infinite-canvas/backend/internal/mediatools"
)

func writeShotLabel(ctx context.Context, path, text string, shortSide int) error {
	size := max(12, shortSide/26)
	face, closeFace, err := subtitleFont(ctx, []Subtitle{{Text: text}}, size)
	if err != nil {
		return err
	}
	defer closeFace()
	m := face.Metrics()
	w, h := font.MeasureString(face, text).Ceil()+size, m.Height.Ceil()+size/2
	if w+12 > shortSide || h+12 > shortSide {
		return errors.New("角标过长，请缩短文字或选择更大画面")
	}
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	draw.Draw(img, img.Bounds(), image.NewUniform(color.RGBA{A: 168}), image.Point{}, draw.Src)
	d := font.Drawer{Dst: img, Face: face, Src: image.White, Dot: fixed.P(size/2, size/4+m.Ascent.Ceil())}
	d.DrawString(text)
	file, err := os.Create(path)
	if err != nil {
		return errors.New("无法创建角标")
	}
	err = png.Encode(file, img)
	if file.Close() != nil || err != nil {
		return errors.New("无法写入角标")
	}
	return nil
}

// Windows media packages without libass consume one local stream of transparent
// caption images. The stream changes only at cue boundaries, not at every frame.
func prepareSubtitleOverlay(ctx context.Context, binary, dir string, plan Plan) (bool, error) {
	cmd := exec.CommandContext(ctx, binary, "-hide_banner", "-filters")
	mediatools.HideConsole(cmd)
	filters, err := cmd.Output()
	if ctx.Err() != nil {
		return false, ctx.Err()
	}
	if err != nil {
		return false, errors.New("无法检查 FFmpeg 字幕支持")
	}
	for line := range strings.SplitSeq(string(filters), "\n") {
		fields := strings.Fields(line)
		if len(fields) >= 2 && fields[1] == "subtitles" {
			return false, nil
		}
	}
	width, height := plan.Output.Width, plan.Output.Height
	if width <= 0 || width > MaxWidth || height <= 0 || height > MaxHeight || len(plan.Subtitles) == 0 {
		return false, errors.New("无法生成字幕图层，请检查字幕内容和输出尺寸")
	}
	size := max(16, min(height/24, width/14))
	// Bound the amount of text examined before opening fonts or allocating rows.
	for _, sub := range plan.Subtitles {
		if len(sub.Text) > 16*(width/size+1)*(height/size+1) {
			return false, errors.New("字幕过长，请拆分后导出")
		}
	}
	face, closeFace, err := subtitleFont(ctx, plan.Subtitles, size)
	if err != nil {
		return false, err
	}
	defer closeFace()

	lines := make([][]string, len(plan.Subtitles))
	events := map[int64][]int{0: nil, plan.DurationMs: nil}
	for i, sub := range plan.Subtitles {
		if err := ctx.Err(); err != nil {
			return false, err
		}
		if sub.StartMs < 0 || sub.DurationMs <= 0 || sub.StartMs > plan.DurationMs-sub.DurationMs {
			return false, errors.New("字幕时间超出成片范围")
		}
		lines[i] = subtitleLines(face, sub.Text, width*9/10)
		events[sub.StartMs] = append(events[sub.StartMs], i)
		end := sub.StartMs + sub.DurationMs
		events[end] = append(events[end], i)
	}
	times := make([]int64, 0, len(events))
	for ms := range events {
		times = append(times, ms)
	}
	slices.Sort(times)
	lineHeight := max(face.Metrics().Height.Ceil(), size*135/100)
	rows, maxRows := 0, 0
	for _, ms := range times {
		for _, i := range events[ms] {
			if plan.Subtitles[i].StartMs == ms {
				rows += len(lines[i])
			} else {
				rows -= len(lines[i])
			}
		}
		maxRows = max(maxRows, rows)
	}
	if maxRows == 0 || maxRows*lineHeight > height*8/10 {
		return false, errors.New("字幕过长或重叠过多，请拆分后导出")
	}

	margin := height * 7 / 100
	bandHeight := (maxRows*lineHeight + margin + size/4 + 1) &^ 1
	frame := image.NewRGBA(image.Rect(0, 0, width, bandHeight))
	active := []int{}
	var manifest strings.Builder
	manifest.WriteString("ffconcat version 1.0\n")
	blankWritten := false
	for n, ms := range times[:len(times)-1] {
		if err := ctx.Err(); err != nil {
			return false, err
		}
		for _, i := range events[ms] {
			if plan.Subtitles[i].StartMs == ms {
				active = append(active, i)
			} else if pos := slices.Index(active, i); pos >= 0 {
				active = slices.Delete(active, pos, pos+1)
			}
		}
		name := "caption-empty.png"
		if len(active) > 0 {
			name = fmt.Sprintf("caption-%06d.png", n)
		}
		if len(active) > 0 || !blankWritten {
			clear(frame.Pix)
			y := bandHeight - margin - face.Metrics().Descent.Ceil()
			for _, index := range slices.Backward(active) {
				for _, line := range slices.Backward(lines[index]) {
					x := (width - font.MeasureString(face, line).Ceil()) / 2
					drawer := font.Drawer{Dst: frame, Face: face, Src: image.Black}
					radius := max(1, size/20)
					for dx := -radius; dx <= radius; dx += radius {
						for dy := -radius; dy <= radius; dy += radius {
							drawer.Dot = fixed.P(x+dx, y+dy)
							drawer.DrawString(line)
						}
					}
					drawer.Src = image.White
					drawer.Dot = fixed.P(x, y)
					drawer.DrawString(line)
					y -= lineHeight
				}
			}
			file, err := os.OpenFile(filepath.Join(dir, name), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0600)
			if err != nil {
				return false, errors.New("无法创建字幕图层")
			}
			writeErr := png.Encode(file, frame)
			closeErr := file.Close()
			if writeErr != nil || closeErr != nil {
				return false, errors.New("无法保存字幕图层，请检查磁盘空间")
			}
			if len(active) == 0 {
				blankWritten = true
			}
		}
		// A millisecond time base prevents concat from quantizing cue times to 25 fps.
		fmt.Fprintf(&manifest, "file '%s'\noption framerate 1000\nduration %dms\n", name, times[n+1]-ms)
	}
	if err := os.WriteFile(filepath.Join(dir, subtitleFrames), []byte(manifest.String()), 0600); err != nil {
		return false, errors.New("无法写入字幕时间表")
	}
	return true, nil
}

// Use installed fonts only. A missing glyph must not turn into a successful
// render of replacement boxes. No font data is distributed in the installer.
func subtitleFont(ctx context.Context, subs []Subtitle, size int) (font.Face, func(), error) {
	system, err := windows.GetWindowsDirectory()
	if err != nil {
		return nil, nil, errors.New("无法读取系统字体目录")
	}
	glyphs := map[rune]bool{}
	for _, sub := range subs {
		if err := ctx.Err(); err != nil {
			return nil, nil, err
		}
		for _, r := range sub.Text {
			if r != '\r' && r != '\n' && r != '\t' {
				glyphs[r] = true
			}
		}
	}
	for _, name := range []string{"msyh.ttc", "simsun.ttc", "simhei.ttf", "meiryo.ttc", "malgun.ttf", "segoeui.ttf", "arial.ttf"} {
		if err := ctx.Err(); err != nil {
			return nil, nil, err
		}
		f, err := os.Open(filepath.Join(system, "Fonts", name))
		if err != nil {
			continue
		}
		collection, err := opentype.ParseCollectionReaderAt(f)
		if err != nil {
			f.Close()
			continue
		}
		parsed, err := collection.Font(0)
		if err != nil {
			f.Close()
			continue
		}
		face, err := opentype.NewFace(parsed, &opentype.FaceOptions{Size: float64(size), DPI: 72, Hinting: font.HintingFull})
		if err != nil {
			f.Close()
			continue
		}
		supported := true
		for r := range glyphs {
			if _, ok := face.GlyphAdvance(r); !ok {
				supported = false
				break
			}
		}
		closeFace := func() { face.Close(); f.Close() }
		if supported {
			return face, closeFace, nil
		}
		closeFace()
	}
	return nil, nil, errors.New("缺少能显示全部字幕的系统字体，请安装对应语言字体或调整字幕")
}

func subtitleLines(face font.Face, text string, maxWidth int) []string {
	var lines []string
	text = strings.NewReplacer("\r\n", "\n", "\r", "\n", "\t", " ").Replace(text)
	for paragraph := range strings.SplitSeq(text, "\n") {
		start := 0
		var width fixed.Int26_6
		for pos, r := range paragraph {
			advance, _ := face.GlyphAdvance(r)
			if pos > start && (width+advance).Ceil() > maxWidth {
				// Keep a final CJK character with its neighbour when both fit.
				if pos+utf8.RuneLen(r) == len(paragraph) {
					prev, n := utf8.DecodeLastRuneInString(paragraph[start:pos])
					if pos-n > start && prev >= 0x3000 && r >= 0x3000 && font.MeasureString(face, paragraph[pos-n:]).Ceil() <= maxWidth {
						pos -= n
						lines = append(lines, paragraph[start:pos])
						start = pos
						break
					}
				}
				lines = append(lines, paragraph[start:pos])
				start = pos
				width = 0
			}
			width += advance
		}
		lines = append(lines, paragraph[start:])
	}
	return lines
}
