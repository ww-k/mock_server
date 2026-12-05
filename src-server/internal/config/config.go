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

	return Config{
		Port:      port,
		ClientDir: clientDirectory(),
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
