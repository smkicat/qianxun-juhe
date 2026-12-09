//go:build !windows

package main

import "context"

func preparePlatformIdentity() {}

func startPlatformTray(context.Context, *DesktopApp) func() { return nil }

func platformTrayAvailable() bool { return false }
