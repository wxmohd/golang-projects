package asc

func SplitWhiteSpacesAWESOME(str string) []string {
	nbw := 0
	var prel rune
	prel = ' '
	word := ""
	for _, v := range str {
		if (v != ' ' && v != '\t' && v != '\n') && (prel == ' ' || prel == '\t' || prel == '\n') {
			nbw++
		}
		prel = v
	}
	ar := make([]string, nbw)
	a := 0
	for _, v := range str {
		if v != ' ' && v != '\t' && v != '\n' {
			word = word + string(v)
		}
		if (v == ' ' || v == '\t' || v == '\n') && word != "" {
			ar[a] = word
			a++
			word = ""
		}
	}
	// Check if there's a word at the end of the string
	if word != "" {
		ar[a] = word
		a++
	}
	
	if a < len(ar) {
		ar[a] = word
	}
	
	return ar
}