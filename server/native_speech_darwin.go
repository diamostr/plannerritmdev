//go:build darwin && cgo

package main

/*
#cgo CFLAGS: -fblocks
#cgo LDFLAGS: -framework Speech -framework Foundation
#include <stdlib.h>
int ritmSpeechSupported(void);
int ritmSpeechStatus(void);
void ritmSpeechAsk(void);
int ritmSpeechStart(const char *path);
int ritmSpeechPoll(char **result);
void ritmSpeechCancel(void);
*/
import "C"

import (
	"context"
	"time"
	"unsafe"
)

type macSpeechRecognizer struct{}

func platformSpeechRecognizer() localSpeechRecognizer {
	if bundlePath() == "" {
		return nil
	}
	return macSpeechRecognizer{}
}

func (macSpeechRecognizer) recognize(ctx context.Context, path string) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", err
	}
	// Check capability before requesting permission; never activate a
	// recognizer that would send the Russian recording over the network.
	if C.ritmSpeechSupported() != 1 {
		return "", speechUnavailable
	}
	if C.ritmSpeechStatus() == 0 {
		C.ritmSpeechAsk()
	}
	tick := time.NewTicker(150 * time.Millisecond)
	defer tick.Stop()
	for {
		if err := ctx.Err(); err != nil {
			return "", err
		}
		status := C.ritmSpeechStatus()
		if status == 3 {
			break
		}
		if status == 1 || status == 2 {
			return "", speechPermission
		}
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-tick.C:
		}
	}
	p := C.CString(path)
	defer C.free(unsafe.Pointer(p))
	if err := ctx.Err(); err != nil {
		return "", err
	}
	if C.ritmSpeechStart(p) != 1 {
		return "", speechUnavailable
	}
	defer C.ritmSpeechCancel()
	for {
		var out *C.char
		status := C.ritmSpeechPoll(&out)
		if status == 1 {
			if out == nil {
				return "", speechNoResult
			}
			text := C.GoString(out)
			C.free(unsafe.Pointer(out))
			return text, nil
		}
		if status < 0 {
			return "", speechNoResult
		}
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-tick.C:
		}
	}
}
