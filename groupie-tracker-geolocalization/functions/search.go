package functions

import (
	"fmt"
	"net/http"
	"strings"
	"text/template"
)

func Search(res http.ResponseWriter, req *http.Request) {
	// if req.Method != http.MethodGet {
	// 	handleError(res, PageData{Err: 404, ErrStr: "Error 404 found"})
	// 	return
	// }

	temp, er := template.ParseFiles("temp/index.html")
	if er != nil {
		handleError(res, PageData{Err: 500, ErrStr: "Error 500 found"})
		return
	}

	query := strings.ToLower(req.FormValue("search"))
	if query == "" {
		// If the search query is empty, render the main page without any search results
		result := []ArtistData{}
		for _, v := range allData {
			result = append(result, v)
		}
		temp.Execute(res, result)
		return
	}

	result := []ArtistData{}
	for _, v := range allData {
		if strings.HasPrefix(strings.ToLower(v.Name), query) ||
			ContainsExactMember(v.Members, query) ||
			ContainsExactLocation(v.Locations, query) ||
			strings.HasPrefix(strings.ToLower(v.FirstAlbum), query) ||
			strings.HasPrefix(strings.ToLower(fmt.Sprint(v.CreationDate)), query) {
			result = append(result, v)
		}
	}

	if len(result) == 0 {
		http.Error(res, "Error 404 found", http.StatusNotFound)
		return
	}

	temp.Execute(res, result)
}

func ContainsExactMember(members []string, query string) bool {
	for _, member := range members {
		if strings.EqualFold(member, query) {
			return true
		}
	}
	return false
}

func ContainsExactLocation(locations []string, query string) bool {
	for _, location := range locations {
		if strings.EqualFold(location, query) {
			return true
		}
	}
	return false
}
