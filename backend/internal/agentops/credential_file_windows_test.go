package agentops

import (
	"os"
	"path/filepath"
	"testing"
	"unsafe"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/sys/windows"
)

func TestWindowsLocalCredentialAccess(t *testing.T) {
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	require.NoError(t, err)
	dir := filepath.Join(t.TempDir(), "本地 工作区")
	require.NoError(t, os.Mkdir(dir, 0700))
	EnsureAgentCredentials(dir)
	registry := NewClientRegistry(dir)
	client, token, err := registry.RegisterKind("test", "other", ClientReadOnly)
	require.NoError(t, err)
	checkAccess := func(path string) {
		t.Helper()
		info, err := windows.GetNamedSecurityInfo(path, windows.SE_FILE_OBJECT,
			windows.OWNER_SECURITY_INFORMATION|windows.DACL_SECURITY_INFORMATION)
		require.NoError(t, err)
		owner, _, err := info.Owner()
		require.NoError(t, err)
		require.True(t, user.User.Sid.Equals(owner))
		control, _, err := info.Control()
		require.NoError(t, err)
		require.NotZero(t, control&windows.SE_DACL_PROTECTED)
		acl, _, err := info.DACL()
		require.NoError(t, err)
		require.NotNil(t, acl)
		require.EqualValues(t, 1, acl.AceCount)
		var ace *windows.ACCESS_ALLOWED_ACE
		require.NoError(t, windows.GetAce(acl, 0, &ace))
		require.EqualValues(t, windows.ACCESS_ALLOWED_ACE_TYPE, ace.Header.AceType)
		assert.True(t, user.User.Sid.Equals((*windows.SID)(unsafe.Pointer(&ace.SidStart))))
		assert.NotZero(t, ace.Mask&windows.FILE_READ_DATA)
		assert.NotZero(t, ace.Mask&windows.FILE_WRITE_DATA)
	}
	checkAccess(OwnerTokenPath(dir))
	checkAccess(HostTokenPath(dir))
	checkAccess(registry.path)
	require.NoError(t, registry.Revoke(client.ID))
	checkAccess(registry.path)
	_, ok := registry.Lookup(client.ID, token)
	assert.False(t, ok)
	files, err := filepath.Glob(filepath.Join(dir, ".agent-clients-*"))
	require.NoError(t, err)
	assert.Empty(t, files)
}
