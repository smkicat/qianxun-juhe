//go:build !windows

package agentops

import "os"

func newCredentialTemp(dir string) (*os.File, error) {
	file, err := os.CreateTemp(dir, ".agent-clients-*")
	if err != nil {
		return nil, err
	}
	if err := file.Chmod(0600); err != nil {
		file.Close()
		os.Remove(file.Name())
		return nil, err
	}
	return file, nil
}
