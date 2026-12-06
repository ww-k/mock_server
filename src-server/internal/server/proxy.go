package server

import (
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"path"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

func proxyRequest(c *gin.Context, state *store) bool {
	request := c.Request
	parts := strings.Split(strings.TrimPrefix(request.URL.Path, "/"), "/")
	if len(parts) < 2 {
		return false
	}

	var service Service
	if err := state.db.Where("LOWER(code) = LOWER(?)", parts[0]).First(&service).Error; err != nil {
		return false
	}
	remainder := "/" + strings.Join(parts[1:], "/")

	var routes []Route
	if err := state.db.Where("service_id = ? AND enabled = ? AND method = ?", service.ID, true, strings.ToUpper(request.Method)).Find(&routes).Error; err != nil {
		c.JSON(502, gin.H{"error": "failed to load mock routes"})
		return true
	}
	for _, route := range routes {
		parsed, err := url.Parse(route.Path)
		if err != nil || parsed.Path != remainder || (parsed.RawQuery != "" && parsed.RawQuery != request.URL.RawQuery) || route.ActiveCaseID == "" {
			continue
		}
		var mock Case
		if err := state.db.Where("id = ? AND route_id = ?", route.ActiveCaseID, route.ID).First(&mock).Error; err != nil {
			continue
		}
		hydrateCase(&mock)
		for key, value := range mock.ResponseHeaders {
			c.Header(key, value)
		}
		c.Status(mock.ResponseStatus)
		_, _ = io.WriteString(c.Writer, mock.ResponseBody)
		return true
	}

	forwardProxy(c, service.BaseURL, remainder)
	return true
}

func forwardProxy(c *gin.Context, baseURL, remainder string) {
	target, err := url.Parse(baseURL)
	if err != nil {
		c.JSON(502, gin.H{"error": "invalid upstream URL"})
		return
	}

	query := c.Request.URL.RawQuery
	proxy := httputil.NewSingleHostReverseProxy(target)
	proxy.Transport = &http.Transport{
		Proxy:                 http.ProxyFromEnvironment,
		DialContext:           (&net.Dialer{Timeout: 10 * time.Second}).DialContext,
		ResponseHeaderTimeout: 30 * time.Second,
	}
	proxy.Director = func(request *http.Request) {
		request.URL.Scheme = target.Scheme
		request.URL.Host = target.Host
		request.URL.Path = path.Join("/", target.Path, remainder)
		request.URL.RawQuery = query
		request.Host = target.Host
	}
	proxy.ErrorHandler = func(writer http.ResponseWriter, _ *http.Request, requestErr error) {
		http.Error(writer, fmt.Sprintf("upstream request failed: %v", requestErr), http.StatusBadGateway)
	}
	proxy.ServeHTTP(c.Writer, c.Request)
}
