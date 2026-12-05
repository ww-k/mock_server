package server

import (
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"mock-server/internal/config"
)

func Run(cfg config.Config) error {
	gin.SetMode(gin.ReleaseMode)
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())
	router.GET("/api/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
	router.NoRoute(staticFallback(cfg.ClientDir))

	return router.Run(":" + strconv.Itoa(cfg.Port))
}

func staticFallback(clientDir string) gin.HandlerFunc {
	return func(c *gin.Context) {
		requestedPath := filepath.Clean(filepath.Join(clientDir, filepath.FromSlash(strings.TrimPrefix(c.Request.URL.Path, "/"))))
		if relative, err := filepath.Rel(clientDir, requestedPath); err == nil && relative != ".." && !filepath.IsAbs(relative) {
			if info, err := os.Stat(requestedPath); err == nil && !info.IsDir() {
				c.File(requestedPath)
				return
			}
		}

		if !strings.HasPrefix(c.Request.URL.Path, "/api/") && acceptsHTML(c.GetHeader("Accept")) {
			indexPath := filepath.Join(clientDir, "index.html")
			if _, err := os.Stat(indexPath); err == nil {
				c.File(indexPath)
				return
			}
		}

		c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
	}
}

func acceptsHTML(accept string) bool {
	for _, mediaType := range strings.Split(accept, ",") {
		mediaType = strings.TrimSpace(strings.SplitN(mediaType, ";", 2)[0])
		if mediaType == "text/html" || mediaType == "application/xhtml+xml" {
			return true
		}
	}
	return false
}
