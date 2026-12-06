package server

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
)

func staticFallback(clientDir string) gin.HandlerFunc {
	return func(c *gin.Context) {
		requested := filepath.Clean(filepath.Join(clientDir, filepath.FromSlash(strings.TrimPrefix(c.Request.URL.Path, "/"))))
		if relative, err := filepath.Rel(clientDir, requested); err == nil && relative != ".." && !filepath.IsAbs(relative) {
			if info, err := os.Stat(requested); err == nil && !info.IsDir() {
				c.File(requested)
				return
			}
		}
		if acceptsHTML(c.GetHeader("Accept")) {
			indexPath := filepath.Join(clientDir, "index.html")
			if _, err := os.Stat(indexPath); err == nil {
				c.File(indexPath)
				return
			}
		}
		c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
	}
}

func acceptsHTML(value string) bool {
	for _, mediaType := range strings.Split(value, ",") {
		if strings.TrimSpace(strings.SplitN(mediaType, ";", 2)[0]) == "text/html" {
			return true
		}
	}
	return false
}
