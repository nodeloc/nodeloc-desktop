#pragma once

#include <windows.h>
#include <objbase.h>
#include <string>

// Prepare both directories on the installation volume so activation is done
// by renames. Keep the backup if Windows ever refuses to restore it.
class UpdateDirectory
{
public:
    UpdateDirectory() = default;
    UpdateDirectory(const UpdateDirectory&) = delete;
    UpdateDirectory& operator=(const UpdateDirectory&) = delete;

    ~UpdateDirectory()
    {
        if (m_workPath.empty())
            return;
        RemoveTree(m_stagingPath);
        if (!m_preserveBackup && m_activated)
            RemoveTree(m_backupPath);
        RemoveDirectoryW(m_workPath.c_str());
    }

    bool Create(const std::wstring& targetPath)
    {
        const size_t separator = targetPath.find_last_of(L"\\/");
        GUID id;
        WCHAR name[39];
        if (separator == std::wstring::npos || FAILED(CoCreateGuid(&id)) || !StringFromGUID2(id, name, ARRAYSIZE(name)))
            return false;

        const std::wstring workPath = targetPath.substr(0, separator + 1) + L".nodeloc-update-" + name;
        m_stagingPath = workPath + L"\\new";
        m_backupPath = workPath + L"\\old";
        m_targetPath = targetPath;
        if (!CreateDirectoryW(workPath.c_str(), nullptr))
            return false;
        m_workPath = workPath;
        return CreateDirectoryW(m_stagingPath.c_str(), nullptr) == TRUE;
    }

    const std::wstring& StagingPath() const { return m_stagingPath; }
    const std::wstring& BackupPath() const { return m_backupPath; }
    bool HasUnrestoredBackup() const { return m_preserveBackup; }

    bool Activate()
    {
        if (!MoveFileExW(m_targetPath.c_str(), m_backupPath.c_str(), MOVEFILE_WRITE_THROUGH))
            return false;

        if (!MoveFileExW(m_stagingPath.c_str(), m_targetPath.c_str(), MOVEFILE_WRITE_THROUGH))
        {
            const DWORD activationError = GetLastError();
            m_preserveBackup = !MoveFileExW(m_backupPath.c_str(), m_targetPath.c_str(), MOVEFILE_WRITE_THROUGH);
            SetLastError(activationError);
            return false;
        }

        m_activated = true;
        return true;
    }

private:
    static void RemoveTree(const std::wstring& directory)
    {
        const DWORD attributes = GetFileAttributesW(directory.c_str());
        if (attributes == INVALID_FILE_ATTRIBUTES)
            return;

        // Removing a junction should unlink it, without walking its target.
        if (!(attributes & FILE_ATTRIBUTE_REPARSE_POINT))
        {
            WIN32_FIND_DATAW entry;
            HANDLE search = FindFirstFileW((directory + L"\\*").c_str(), &entry);
            if (search != INVALID_HANDLE_VALUE)
            {
                do
                {
                    if (wcscmp(entry.cFileName, L".") == 0 || wcscmp(entry.cFileName, L"..") == 0)
                        continue;
                    const std::wstring path = directory + L"\\" + entry.cFileName;
                    if (entry.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)
                        RemoveTree(path);
                    else
                        DeleteFileW(path.c_str());
                } while (FindNextFileW(search, &entry));
                FindClose(search);
            }
        }
        RemoveDirectoryW(directory.c_str());
    }

    std::wstring m_workPath;
    std::wstring m_stagingPath;
    std::wstring m_backupPath;
    std::wstring m_targetPath;
    bool m_activated = false;
    bool m_preserveBackup = false;
};
