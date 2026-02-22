package functions

import (
	"fmt"
	"log"
	"net/http"
	"text/template"
)

func Response(res http.ResponseWriter, req *http.Request) {
	temp, er := template.ParseFiles("temp/response.html")
	if er != nil {
		log.Fatal(er)
		handleError(res, PageData{Err: 500, ErrStr: "Error 500 found"})
		return
	}
	name := req.FormValue("name")
	found := false
	for _, v := range allData {
		if v.Name == name {
			fmt.Println(v)
			temp.Execute(res, v)
			found = true
			break
		}
	}
	if !found {
		http.Error(res, "status not found", http.StatusNotFound)
	}
}
func handleError(w http.ResponseWriter, data PageData) {
	tmpl, err := template.ParseFiles("temp/error.html")
	if err != nil {
		// Render a generic error page if template parsing fails
		http.Error(w, "Internal Server Error", http.StatusInternalServerError)
		return
	}
	if data.Err == 400 {
		w.WriteHeader(http.StatusBadRequest)
	} else if data.Err == 404 {
		w.WriteHeader(http.StatusNotFound)
	} else if data.Err == 500 {
		w.WriteHeader(http.StatusInternalServerError)
	}
	err = tmpl.Execute(w, data)
}

func MainPage(res http.ResponseWriter, req *http.Request) {
    temp, er := template.ParseFiles("temp/index.html")
    if er != nil {
        handleError(res, PageData{Err: 500, ErrStr: "Error 500 found"})
        return
    }
    if req.URL.Path != "/" {
        handleError(res, PageData{Err: 404, ErrStr: "Error 404 found"})
        return
    }
    temp.Execute(res, allData)
}

