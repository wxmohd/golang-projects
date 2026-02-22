# Welcome to ASCII Art

This project focuses on creating ASCII art representations of text and images. It provides various tools and functions to manipulate and generate art in different styles.

# ascii-art-justify

Small Go program to print ASCII art banners with alignment (left, right, center, justify).

## Build

Requires Go >= 1.20.

From the project root:

```powershell
cd c:\Users\walaa\OneDrive\Documents\ascii-art-justify
go build
```

Or run directly:

```powershell
go run . --align=left "hello world" standard
```

## Usage

Usage when running from source:

```
go run . [OPTION] [STRING] [BANNER]
Example: go run . --align=right "something" standard
```

- `OPTION`: `--align=left|right|center|centre|justify`
- `STRING`: the text to render (use a literal newline `\n` to separate lines)
- `BANNER`: one of `standard`, `thinkertoy`, `shadow`

Examples:

```powershell
# Left align
go run . --align=left "hello world" standard

# Right align
go run . --align=right "hello world" standard

# Center align
go run . --align=center "hello world" standard

# Justify (distributes spaces across the line)
go run . --align=justify "this is a test" standard
```

## Notes & Windows compatibility

- The program tries to detect the terminal width using `stty size` on Unix-like systems.
- On Windows, `stty` is not available, so the program falls back to a default width of `80` columns.
- You can override the width by setting the `COLUMNS` environment variable before running, for example:

```powershell
$env:COLUMNS = "120"
go run . --align=right "hello" standard
```

## Files of interest

- `main.go` — command-line parsing and alignment logic
- `functions/` — helper functions (banner reading, terminal width, etc.)
- `banners/` — banner font files: `standard.txt`, `thinkertoy.txt`, `shadow.txt`
