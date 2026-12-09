//go:build !windows

package main

import "context"

func preparePlatformIdentity() {}

func startPlatformTray(context.Context) func() { return nil }
