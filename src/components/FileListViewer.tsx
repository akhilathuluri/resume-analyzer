import { useState, useEffect } from 'react'
import { Folder, FileText, Trash2, Eye, Calendar } from 'lucide-react'
import { storageService, type ResumeFile } from '../services/storageService'
import { useAuth } from '../contexts/AuthContext'

interface FileListViewerProps {
  className?: string
  onFileDeleted?: () => void
}

export function FileListViewer({ className = '', onFileDeleted }: FileListViewerProps) {
  const { user } = useAuth()
  const [files, setFiles] = useState<ResumeFile[]>([])
  const [loading, setLoading] = useState(false)
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'date'>('date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [filterType, setFilterType] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    if (user) {
      loadFiles()
    }
  }, [user])

  const loadFiles = async () => {
    if (!user) return
    
    setLoading(true)
    try {
      // Get ALL files without limit to show accurate total
      const allFiles = await storageService.getAllFiles(user)
      setFiles(allFiles)
      console.log(`[FileListViewer] Loaded ${allFiles.length} files`)
    } catch (error) {
      console.error('Error loading files:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleSort = (field: 'name' | 'size' | 'date') => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('desc')
    }
  }

  const handleDelete = async (fileId: string) => {
    if (!user || !confirm('Are you sure you want to delete this file? This action cannot be undone.')) {
      return
    }

    try {
      const success = await storageService.deleteFile(user, fileId)
      if (success) {
        setFiles(files.filter(f => f.id !== fileId))
        onFileDeleted?.()
      } else {
        alert('Failed to delete file. Please try again.')
      }
    } catch (error) {
      console.error('Error deleting file:', error)
      alert('Error deleting file. Please try again.')
    }
  }

  const getFileIcon = (filename: string) => {
    const extension = filename.split('.').pop()?.toLowerCase()
    switch (extension) {
      case 'pdf':
        return '📄'
      case 'doc':
      case 'docx':
        return '📝'
      case 'txt':
        return '📃'
      default:
        return '📋'
    }
  }

  const filteredAndSortedFiles = files
    .filter(file => {
      if (filterType !== 'all') {
        const extension = file.filename.split('.').pop()?.toLowerCase()
        if (extension !== filterType) return false
      }
      if (searchTerm) {
        return file.filename.toLowerCase().includes(searchTerm.toLowerCase())
      }
      return true
    })
    .sort((a, b) => {
      let comparison = 0
      switch (sortBy) {
        case 'name':
          comparison = a.filename.localeCompare(b.filename)
          break
        case 'size':
          comparison = a.file_size - b.file_size
          break
        case 'date':
          comparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          break
      }
      return sortOrder === 'asc' ? comparison : -comparison
    })

  const uniqueExtensions = [...new Set(files.map(f => f.filename.split('.').pop()?.toLowerCase()).filter(Boolean))]

  return (
    <div className={`bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden ${className}`}>
      <div className="p-6 border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-gradient-to-br from-green-500 to-emerald-600 rounded-lg flex items-center justify-center">
              <FileText className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">File Manager</h2>
              <p className="text-sm text-slate-600">{files.length} files total</p>
            </div>
          </div>
          
          {/* Controls */}
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Search */}
            <input
              type="text"
              placeholder="Search files..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            
            {/* Filter */}
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Types</option>
              {uniqueExtensions.map(ext => (
                <option key={ext} value={ext}>{ext?.toUpperCase()}</option>
              ))}
            </select>

            {/* Sort */}
            <div className="flex space-x-1">
              <button
                onClick={() => handleSort('name')}
                className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                  sortBy === 'name' 
                    ? 'bg-blue-100 text-blue-700 border border-blue-200' 
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Name {sortBy === 'name' && (sortOrder === 'asc' ? '↑' : '↓')}
              </button>
              <button
                onClick={() => handleSort('size')}
                className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                  sortBy === 'size' 
                    ? 'bg-blue-100 text-blue-700 border border-blue-200' 
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Size {sortBy === 'size' && (sortOrder === 'asc' ? '↑' : '↓')}
              </button>
              <button
                onClick={() => handleSort('date')}
                className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                  sortBy === 'date' 
                    ? 'bg-blue-100 text-blue-700 border border-blue-200' 
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Date {sortBy === 'date' && (sortOrder === 'asc' ? '↑' : '↓')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-h-96 overflow-y-auto">
        {loading ? (
          <div className="p-8 text-center">
            <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-slate-600">Loading files...</p>
          </div>
        ) : filteredAndSortedFiles.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            {files.length === 0 ? 'No files uploaded yet' : 'No files match your search criteria'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredAndSortedFiles.map((file) => (
              <div key={file.id} className="p-4 hover:bg-slate-50 transition-colors">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3 flex-1 min-w-0">
                    <span className="text-2xl">{getFileIcon(file.filename)}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2">
                        <h3 className="text-sm font-medium text-slate-900 truncate">
                          {file.filename}
                        </h3>
                        {file.folder_id && (
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-blue-100 text-blue-700">
                            <Folder className="h-3 w-3 mr-1" />
                            Folder
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-4 mt-1">
                        <span className="text-xs text-slate-500">
                          {storageService.formatFileSize(file.file_size)}
                        </span>
                        <span className="text-xs text-slate-500 flex items-center">
                          <Calendar className="h-3 w-3 mr-1" />
                          {new Date(file.created_at).toLocaleDateString()}
                        </span>
                        {file.content_length && (
                          <span className="text-xs text-slate-500">
                            {file.content_length.toLocaleString()} chars
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2 ml-4">
                    <button
                      onClick={() => window.open(file.file_path, '_blank')}
                      className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      title="View file"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(file.id)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Delete file"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {filteredAndSortedFiles.length > 0 && (
        <div className="p-4 border-t border-slate-200 bg-slate-50">
          <div className="flex justify-between items-center text-sm text-slate-600">
            <span>
              Showing {filteredAndSortedFiles.length} of {files.length} files
            </span>
            <span>
              Total: {storageService.formatFileSize(
                filteredAndSortedFiles.reduce((sum, file) => sum + file.file_size, 0)
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
