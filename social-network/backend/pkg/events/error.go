package events

import (
	"encoding/json"
	"net/http"
	// "forum/backend/pkg/common"
	"social-network/backend/pkg/common"

)

func HandleError(w http.ResponseWriter, data *common.Error) {
	w.Header().Set("Content-Type", "application/json")

	response := map[string]interface{}{
		"success": false,
		"error": data.ErrStr,
		"code": data.Err,
	}

	if data.Err == 400 {
		w.WriteHeader(http.StatusBadRequest)
	} else if data.Err == 404 {
		w.WriteHeader(http.StatusNotFound)
	} else if data.Err == 500 {
		w.WriteHeader(http.StatusInternalServerError)
	}

	json.NewEncoder(w).Encode(response)
}
