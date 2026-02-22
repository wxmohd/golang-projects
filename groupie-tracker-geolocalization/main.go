package main

import (
    "fmt"
    "groupie/functions"
    "log"
    "net/http"
    "os"
)

func main() {
	//Gather Data from API
    allData := functions.GatherDataUp("https://groupietrackers.herokuapp.com/api/artists")
    if allData == nil {
        fmt.Println("Failed to gather Data from API")
        os.Exit(1)
    }
    functions.SetData(allData)
    
    http.HandleFunc("/", functions.MainPage)
	http.HandleFunc("/search", functions.Search)
    http.HandleFunc("/response", functions.Response)
    http.Handle("/images/", http.StripPrefix("/images/", http.FileServer(http.Dir("images"))))
    http.Handle("/structs.go", http.FileServer(http.Dir("functions")))
    http.Handle("/search.go", http.FileServer(http.Dir("functions")))
    http.Handle("/art.css", http.FileServer(http.Dir("temp")))
    http.Handle("/response.css", http.FileServer(http.Dir("temp")))
    fmt.Println()
    fmt.Println("Server is listening to port http://localhost:8080")
    if err := http.ListenAndServe(":8080", nil); err != nil {
        log.Fatal("error")
    }
}