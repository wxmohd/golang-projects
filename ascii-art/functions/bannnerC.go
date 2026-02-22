package asc

import (
	"fmt"
	"strings"
)

func bannerCheck(bannerContent string) string {
	if strings.Contains(bannerContent, "standard") {
		return "standard"
	} else if strings.Contains(bannerContent, "shadow") {
		return "shadow"
	} else if strings.Contains(bannerContent, "thinkertoy") {
		return "thinkertoy"
	} else {
		fmt.Println("Usage go: go run . [STRING] [BANNER] Ex: go run . something standard")
		return ""
	}
}
