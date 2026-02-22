package asc

import (
	"os"
	"os/exec"
	"runtime"
	"strconv"
	"strings"
)

func GetTermWidth() int {
	// First try COLUMNS environment variable (useful on CI/Windows)
	if cols := os.Getenv("COLUMNS"); cols != "" {
		if w, err := strconv.Atoi(cols); err == nil && w > 0 {
			return w
		}
	}

	// On Windows, default to 80 if no COLUMNS env var
	if runtime.GOOS == "windows" {
		return 80
	}

	// Try `stty size` on Unix-like systems
	command := exec.Command("stty", "size")
	command.Stdin = os.Stdin
	out, err := command.Output()
	if err != nil {
		return 80
	}
	sizeStr := strings.TrimSpace(string(out))
	sizeParts := strings.Split(sizeStr, " ")
	if len(sizeParts) < 2 {
		return 80
	}
	if width, err := strconv.Atoi(sizeParts[1]); err == nil {
		return width
	}
	return 80
}
