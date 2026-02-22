# Welcome to ASCII Art Web

This project generates ASCII art from text and provides a web interface for users to create and share their art. It includes various fonts and styles for customization.

# ASCII Art Web Stylize

A small Go web app that converts submitted text into ASCII art using selectable font files.

## Features
- Web UI to enter multiline text and choose a banner/font.
- Uses plain text font files in `ascii-art/fonts/` to render ASCII art.
- Custom error pages for 400, 404 and 500 responses.

## Requirements
- Go (1.16+ recommended)

## Run locally
From the project root:

```powershell
cd c:\Users\walaa\Downloads\ascii-art-web-stylize
go run .
```

Then open `http://localhost:8080/ascii-art` (or `/`).

To build a binary:

```powershell
go build -o ascii-art.exe
.\ascii-art.exe
```

## How to use
- Enter the text you want converted into the `in` textarea on the homepage.
- Choose a `banner` (font) from the available fonts and submit.
- The server will return rendered ASCII art or an error page if input is invalid.

Notes:
- Inputs longer than 500 characters will return a 400 response.
- Ensure the selected font file exists under `ascii-art/fonts/{banner}.txt`.

## Project structure (important files)
- `main.go` — server startup, route registration, static CSS serving.
- `controllers/handler.go` — HTTP handler for GET/POST, template rendering and form handling.
- `ascii-art/funcs/print.go` — assembles ASCII output by reading font files and using mapping helpers.
- `ascii-art/funcs/math.go` and `ascii-art/funcs/standard.go` — character-to-ascii mapping helpers used by `Print`.
- `ascii-art/fonts/` — font definition files (e.g., `standard.txt`, `shadow.txt`).
- `home.html` — main template for input and output.
- `css/styles.css` — styles served under `/css/`.
- `pages/400.html`, `pages/404.html`, `pages/500.html` — error pages.

## Troubleshooting
- If the page shows a 500 error, check server logs for file/template errors.
- If output is empty verify the chosen font file exists and that `in` contains supported characters.

