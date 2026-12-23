//go:build !darwin || !cgo

package main

func platformSpeechRecognizer() localSpeechRecognizer { return nil }
