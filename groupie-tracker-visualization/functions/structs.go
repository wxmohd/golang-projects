package functions

type PageData struct {
	Result string
	Err    int
	ErrStr string
}
type ArtistData struct {
	ID                int               `json:"id"`
	Image             string              `json:"image"`
	Name              string              `json:"name"`
	Members           []string            `json:"members"`
	CreationDate      int                 `json:"creationDate"`
	FirstAlbum        string              `json:"firstAlbum"`
	Relation          string              `json:"relations"`
	Concerts          map[string][]string `json:"datesLocations"`
	ConcertsDatesLink string              `json:"concertDates"`
	LocationsLink     string              `json:"locations"`
	Locations         []string
	ConcertDates      []string
}

type relation struct {
	ID       int                 `json:"id"`
	Concerts map[string][]string `json:"datesLocations"`
}
type location struct {
	ID        int      `json:"id"`
	Locations []string `json:"locations"`
}
type dates struct {
	ID    int      `json:"id"`
	Dates []string `json:"dates"`
}

var allData []ArtistData

func SetData(data []ArtistData) {
	allData = data
}
