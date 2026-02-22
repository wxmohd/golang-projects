package asc

import (
	"fmt"
	"io/ioutil"
	"os"
	"strings"
)

func FileCall() {
	// Read the contents of the "standard.txt" file
	filePath := "banner/" + bannerCheck(os.Args[2]) + ".txt"
	bannerData, err := ioutil.ReadFile(filePath)
	if err != nil {
		fmt.Printf("Failed to read file: %s\n", err)
		os.Exit(1)
	}

	// Parse the input argument
	if len(os.Args) < 2 {
		fmt.Println("Please provide an input argument.")
		os.Exit(1)
	}
	input := os.Args[1]

	// Search for the banner in the file
	banner := findBanner(string(bannerData), input)
	if banner == "" {
		fmt.Printf("err")
		os.Exit(1)
	}

	// Print the banner
	fmt.Println(banner)
}

// findBanner searches for a banner in the given data using the input as a reference.
// It returns the banner if found; otherwise, it returns an empty string.
func findBanner(data, input string) string {
	// Split the data into separate banners
	banners := strings.Split(data, "\n\n")

	// Search for the input in the banners
	for _, banner := range banners {
		if strings.HasPrefix(banner, input) {
			return banner
		}
	}
	return ""
}