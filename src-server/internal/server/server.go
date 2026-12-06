package server

import (
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"mock-server/internal/config"
)

func Run(cfg config.Config) error {
	gin.SetMode(gin.ReleaseMode)
	state, err := newStore(cfg.DBDriver, cfg.DBDSN)
	if err != nil {
		return err
	}

	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())
	registerHealthRoutes(router)
	registerManagementRoutes(router.Group("/api"), state)
	registerFallbackRoutes(router, state, cfg.ClientDir)
	return router.Run(":" + strconv.Itoa(cfg.Port))
}

func registerHealthRoutes(router *gin.Engine) {
	router.GET("/api/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok"})
	})
}

func registerFallbackRoutes(router *gin.Engine, state *store, clientDir string) {
	fallback := staticFallback(clientDir)
	router.NoRoute(func(c *gin.Context) {
		if c.Request.URL.Path == "/api" || strings.HasPrefix(c.Request.URL.Path, "/api/") {
			c.JSON(404, gin.H{"error": "not found"})
			return
		}
		if proxyRequest(c, state) {
			return
		}
		fallback(c)
	})
}
