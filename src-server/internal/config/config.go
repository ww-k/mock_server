package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
)

type Config struct {
	Port      int
	ClientDir string
	DBDriver  string
	DBDSN     string
}

func Load() (Config, error) {
	port := 9080
	if value := os.Getenv("MOCK_SERVER_PORT"); value != "" {
		parsed, err := strconv.Atoi(value)
		if err != nil || parsed < 1 || parsed > 65535 {
			return Config{}, fmt.Errorf("MOCK_SERVER_PORT must be an integer between 1 and 65535: %q", value)
		}
		port = parsed
	}

	driver := os.Getenv("MOCK_SERVER_DB_DRIVER")
	if driver == "" {
		driver = "mysql"
	}
	dsn := os.Getenv("MOCK_SERVER_DB_DSN")
	if dsn == "" && driver == "mysql" {
		dsn = "root:" + os.Getenv("MOCK_SERVER_DB_PASSWORD") + "@tcp(127.0.0.1:3306)/mock_server?charset=utf8mb4&parseTime=True&loc=Local"
	}
	if driver != "mysql" && driver != "postgres" && driver != "postgresql" {
		return Config{}, fmt.Errorf("MOCK_SERVER_DB_DRIVER must be mysql or postgres: %q", driver)
	}
	return Config{
		Port:      port,
		ClientDir: clientDirectory(),
		DBDriver:  driver,
		DBDSN:     dsn,
	}, nil
}

func clientDirectory() string {
	if configured := os.Getenv("MOCK_SERVER_CLIENT_DIR"); configured != "" {
		return configured
	}

	workingDirectory, _ := os.Getwd()
	projectClient := filepath.Join(workingDirectory, "dist", "client")
	if isDirectory(projectClient) {
		return projectClient
	}

	if executable, err := os.Executable(); err == nil {
		binaryClient := filepath.Join(filepath.Dir(executable), "..", "client")
		if isDirectory(binaryClient) {
			return binaryClient
		}
	}
	return projectClient
}

func isDirectory(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}
