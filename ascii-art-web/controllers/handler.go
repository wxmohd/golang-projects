package controllers

import (
	"ascii-art-web/ascii-art/funcs"
	"fmt"
	"html/template"
	"net/http"
	"strings"
)

type asciiart struct {
	input  string
	font   string
	Output string
}

func Handler(w http.ResponseWriter, r *http.Request) {

	homepage, err := template.ParseFiles("home.html")

	if err != nil {
		// Display custom 500 error page
		w.WriteHeader(http.StatusInternalServerError)
		http.ServeFile(w, r, "pages/500.html")
		return
	}

	if r.URL.Path != "/ascii-art" && r.URL.Path != "/" {

		// Display custom 404 error page
		w.WriteHeader(http.StatusNotFound)
		http.ServeFile(w, r, "pages/404.html")
		return
	}

	switch r.Method {
	case "GET":
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
		}
		err = homepage.Execute(w, nil)

		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
		}

	case "POST":

		ascii := asciiart{}

		err := r.ParseForm()
		if err != nil {
			fmt.Println("Error parsing form")
			return
		}

		ascii.input = r.FormValue("in")
		ascii.font = r.FormValue("banner")
		inputArray := strings.Split(ascii.input, "\n")

		ascii.Output, err = funcs.Print(inputArray, ascii.font)

		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			http.ServeFile(w, r, "pages/500.html")

		} else if len(ascii.input) > 500 || ascii.Output == "" || ascii.Output == " " {
			w.WriteHeader(http.StatusBadRequest)
			http.ServeFile(w, r, "pages/400.html")
			
		} else {
			ascii.Output = "\n" + ascii.Output
			err = homepage.Execute(w, ascii)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
			}
		}
	}
}
