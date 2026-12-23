//go:build !darwin || !cgo

package main

func platformVoiceRecorder() nativeRecorder { return nil }
