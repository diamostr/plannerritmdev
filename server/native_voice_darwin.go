//go:build darwin && cgo

package main

/*
#cgo CFLAGS: -fblocks
#cgo LDFLAGS: -framework Foundation -framework AVFoundation -framework CoreAudio -framework AudioToolbox
#include <stdlib.h>

int ritmMicStatus(void);
void ritmMicAsk(void);
int ritmMicStart(const char *path);
void ritmMicStop(void);
*/
import "C"

import (
	"context"
	"errors"
	"time"
	"unsafe"
)

type macVoiceRecorder struct{}

func platformVoiceRecorder() nativeRecorder {
	// A command-line development binary has no microphone purpose string.
	// Do not ask TCC from it; the signed application bundle owns permission.
	if bundlePath() == "" {
		return nil
	}
	return macVoiceRecorder{}
}

func (macVoiceRecorder) authorize(ctx context.Context) error {
	if ctx.Err() != nil {
		return voiceCancelled
	}
	status := C.ritmMicStatus()
	if status == 0 {
		C.ritmMicAsk()
	}
	ticker := time.NewTicker(150 * time.Millisecond)
	defer ticker.Stop()
	for {
		switch C.ritmMicStatus() {
		case 3:
			return nil
		case 1, 2:
			return voicePermission
		}
		select {
		case <-ctx.Done():
			return voiceCancelled
		case <-ticker.C:
		}
	}
}

func (macVoiceRecorder) start(path string) error {
	p := C.CString(path)
	defer C.free(unsafe.Pointer(p))
	if C.ritmMicStart(p) != 1 {
		return errors.New("AVAudioRecorder could not start")
	}
	return nil
}

func (macVoiceRecorder) stop() { C.ritmMicStop() }
