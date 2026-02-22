package asc

import (
	"bufio"
	"fmt"
	"os"
)

func GetLine(num int, filename string) string {

	f, e := os.Open("banners/" + filename)
	if e != nil {
		fmt.Println(e.Error())
		os.Exit(0)
	}
	defer f.Close()

	content := bufio.NewScanner(f)
	lineNum := 0
	line := ""
	for content.Scan() {
		if lineNum == num {
			line = content.Text()
		}
		lineNum++
	}
	return line

}
