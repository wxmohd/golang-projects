package functions

import (
	"encoding/json"
	"io/ioutil"
	"log"
	"net/http"
	"sync"
)

func GatherDataUp(link string) []ArtistData {
	data1 := GetData(link)
	var wg sync.WaitGroup
	var mu sync.Mutex

	Artists := []ArtistData{}
	var numArtists int

	json.Unmarshal(data1, &Artists)
	numArtists = len(Artists)

	wg.Add(numArtists)

	for i := range Artists {
		go func(i int) {
			defer wg.Done()

			r := relation{}
			l := location{}
			d := dates{}

			relData := GetData(Artists[i].Relation)
			locData := GetData(Artists[i].LocationsLink)
			dateData := GetData(Artists[i].ConcertsDatesLink)

			json.Unmarshal(relData, &r)
			json.Unmarshal(locData, &l)
			json.Unmarshal(dateData, &d)

			mu.Lock()
			Artists[i].Concerts = r.Concerts
			Artists[i].Locations = l.Locations
			Artists[i].ConcertDates = d.Dates
			mu.Unlock()
		}(i)
	}

	wg.Wait()

	return Artists
}

func GetData(link string) []byte {
	data1, e1 := http.Get(link)
	if e1 != nil {
		log.Fatal(e1)
		return nil
	}
	data2, e2 := ioutil.ReadAll(data1.Body)
	if e2 != nil {
		log.Fatal(e2)
		return nil
	}
	return data2
}
