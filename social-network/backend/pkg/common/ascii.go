package common

import (
	"fmt"
	"unicode"
	// "regexp"
)

func Ascii(str string) error {
    for _, char := range str {
        if char > 127 {
            return fmt.Errorf("error: String contains non-ASCII characters")
        }
    }
    return nil
}

func isAlphabetic(s string) bool {
    for _, r := range s {
        if !unicode.IsLetter(r) {
            return false
        }
    }
    return true
}

//commit