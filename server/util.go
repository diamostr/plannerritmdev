package main

import (
	"fmt"
	"hash/fnv"
)

func fnvHash(s string) string {
	h := fnv.New32a()
	h.Write([]byte(s))
	return fmt.Sprintf("%08x", h.Sum32())
}
