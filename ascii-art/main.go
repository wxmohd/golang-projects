package main

import (
	asc "asc/functions"
	"fmt"
	"os"
	"strings"
)

var termWidth int

func init() {
	termWidth = asc.GetTermWidth()
}

func main() {
	if len(os.Args) != 4 {
		fmt.Println("Usage: go run .  [OPTION] [STRING] [BANNER] \nExample: go run . --align=right  something  standard")
		os.Exit(0)
	}

	banner := os.Args[3]
	allowedBanners := []string{"standard", "thinkertoy", "shadow"}
	found := false
	for _, allowedBanner := range allowedBanners {
		if banner == allowedBanner {
			found = true
			break
		}
	}
	if !found {
		fmt.Println("Usage: go run . [OPTION] [STRING] [BANNER]\nBanner must be one of the following: standard, thinkertoy, shadow")
		os.Exit(0)
	}

	font := banner + ".txt"
	align := "left"
	text := ""

	// 1. Gathering info (input and flags)
	for _, v := range os.Args[1:] {

		if len(v) >= 8 && v[0:8] == "--align=" {
			align = v[8:]
		} else if banner == v {
			font = v + ".txt"
		} else {
			text += v
		}
	}
	if align == "left" || align == "right" || align == "center" || align == "centre" {
		RightLeft(text, font, align)
	} else if align == "justify" {

		lines := strings.Split(text, "\n")
		if Justify != nil {
			for _, v := range lines {
				Justify(v, font)
			}
		}
		
	}
}

func RightLeft(text, font, align string) {
	res := ""
	args := strings.Split(text, "\n")
	for _, word := range args {
		for i := 0; i < 8; i++ {
			for _, letter := range word {
				res += asc.GetLine(1+int(letter-' ')*9+i, font)
			}
			if align == "left" {
				fmt.Println(res)
			}
			if align == "right" {
				fmt.Print(asc.PrintSpaces(termWidth - len(res)))
				fmt.Print(res)
			}
			if align == "center" || align == "centre" {
				fmt.Print(asc.PrintSpaces((termWidth - len(res)) / 2))
				fmt.Print(res)
				fmt.Print(asc.PrintSpaces((termWidth - len(res)) / 2))
				fmt.Println()
			}
			res = ""
		}
	}
}

func Justify(words string, font string) {
	sws := asc.SplitWhiteSpacesAWESOME(words)
	ar := make([][]string, len(sws))
	j := 0
	container := ""
	for i := 0; i < 8; i++ {
		j = 0
		for _, letter := range words {
			if letter != ' ' {
				container += asc.GetLine(1+int(letter-' ')*9+i, font)
			} else if letter == ' ' && container != "" {
				ar[j] = append(ar[j], container)
				container = ""
				j++
			}
		}
		if j < len(ar) {
			ar[j] = append(ar[j], container)
		}
				container = ""
	}
	textLen := 0
	for _, arOfStr := range ar {
		if len(arOfStr) > 0 {
		textLen += len(arOfStr[0])
	}
}

	if len(sws) == 1 {
		RightLeft(words, font, "left")
		return
	}
	numSpaces := (termWidth - textLen) / (len(sws) - 1)
	for i := 0; i < 8; i++ {
		for k, v := range ar {
			fmt.Print(v[i])
			if k != len(ar)-1 {
				fmt.Print(asc.PrintSpaces(numSpaces))
			}
		}
		fmt.Println()
	}
}

