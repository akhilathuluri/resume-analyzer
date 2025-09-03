import { useState, useEffect } from 'react'
import { BarChart3, PieChart, TrendingUp, FileText } from 'lucide-react'
import { storageService, type StorageBreakdown } from '../services/storageService'
import { useAuth } from '../contexts/AuthContext'

interface StorageOverviewProps {
  className?: string
  onDataUpdate?: () => void
}

export function StorageOverview({ className = '', onDataUpdate }: StorageOverviewProps) {
  const { user } = useAuth()
  const [breakdown, setBreakdown] = useState<StorageBreakdown | null>(null)
  const [loading, setLoading] = useState(false)
  const [activeView, setActiveView] = useState<'folders' | 'types' | 'timeline' | 'files'>('folders')

  useEffect(() => {
    if (user) {
      loadBreakdown()
    }
  }, [user])

  const loadBreakdown = async () => {
    if (!user) return
    
    setLoading(true)
    try {
      const data = await storageService.getStorageBreakdown(user)
      setBreakdown(data)
      onDataUpdate?.()
    } catch (error) {
      console.error('Error loading storage breakdown:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className={`bg-white rounded-2xl shadow-lg border border-slate-200 p-8 ${className}`}>
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600">Analyzing storage usage...</p>
        </div>
      </div>
    )
  }

  if (!breakdown) {
    return (
      <div className={`bg-white rounded-2xl shadow-lg border border-slate-200 p-8 ${className}`}>
        <div className="text-center text-slate-500">
          <p>Unable to load storage analytics</p>
          <button
            onClick={loadBreakdown}
            className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  const views = [
    { id: 'folders', label: 'By Folder', icon: BarChart3, color: 'blue' },
    { id: 'types', label: 'File Types', icon: PieChart, color: 'green' },
    { id: 'files', label: 'Large Files', icon: TrendingUp, color: 'orange' },
    { id: 'timeline', label: 'Recent', icon: FileText, color: 'purple' },
  ] as const

  const getMaxValue = (data: any[], key: string) => {
    return Math.max(...data.map(item => item[key] || 0))
  }

  const getPercentage = (value: number, max: number) => {
    return max > 0 ? (value / max) * 100 : 0
  }

  return (
    <div className={`bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden ${className}`}>
      <div className="p-6 border-b border-slate-200">
        <h2 className="text-xl font-semibold text-slate-900 mb-4">Storage Breakdown</h2>
        
        {/* View Selection */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {views.map((view) => {
            const Icon = view.icon
            return (
              <button
                key={view.id}
                onClick={() => setActiveView(view.id)}
                className={`flex items-center space-x-2 p-3 rounded-lg text-sm font-medium transition-all ${
                  activeView === view.id
                    ? `bg-${view.color}-100 text-${view.color}-700 border border-${view.color}-200`
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{view.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="p-6">
        {/* Folders View */}
        {activeView === 'folders' && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Storage by Folder</h3>
            {breakdown.by_folder.length > 0 ? (
              <div className="space-y-3">
                {breakdown.by_folder.map((folder, index) => {
                  const maxSize = getMaxValue(breakdown.by_folder, 'total_size')
                  const percentage = getPercentage(folder.total_size, maxSize)
                  
                  return (
                    <div key={folder.id} className="p-4 bg-slate-50 rounded-lg">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-3">
                          <div className={`w-3 h-3 rounded-full bg-blue-${400 + (index * 100) % 400}`}></div>
                          <span className="font-medium text-slate-900">{folder.name}</span>
                          <span className="text-sm text-slate-500">({folder.file_count} files)</span>
                        </div>
                        <span className="font-semibold text-slate-900">
                          {storageService.formatFileSize(folder.total_size)}
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-2">
                        <div
                          className="bg-blue-500 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${percentage}%` }}
                        ></div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-slate-500 text-center py-8">No folder data available</p>
            )}
          </div>
        )}

        {/* File Types View */}
        {activeView === 'types' && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Files by Type</h3>
            {breakdown.by_file_type.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {breakdown.by_file_type.map((type, index) => {
                  const colors = ['blue', 'green', 'orange', 'purple', 'red', 'yellow']
                  const color = colors[index % colors.length]
                  
                  return (
                    <div key={type.extension} className={`p-4 bg-${color}-50 border border-${color}-200 rounded-lg`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className={`w-10 h-10 bg-${color}-100 rounded-lg flex items-center justify-center`}>
                            <span className={`text-sm font-bold text-${color}-700 uppercase`}>
                              {type.extension}
                            </span>
                          </div>
                          <div>
                            <p className="font-medium text-slate-900">.{type.extension} files</p>
                            <p className="text-sm text-slate-600">{type.count} files</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-slate-900">
                            {storageService.formatFileSize(type.total_size)}
                          </p>
                          <p className="text-sm text-slate-600">
                            {storageService.formatFileSize(type.total_size / type.count)}/file
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-slate-500 text-center py-8">No file type data available</p>
            )}
          </div>
        )}

        {/* Large Files View */}
        {activeView === 'files' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Largest Files */}
              <div>
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Largest Files</h3>
                <div className="space-y-3">
                  {breakdown.largest_files.slice(0, 8).map((file, index) => (
                    <div key={file.id} className="flex items-center justify-between p-3 bg-orange-50 border border-orange-200 rounded-lg">
                      <div className="flex items-center space-x-3 flex-1 min-w-0">
                        <div className="flex-shrink-0 w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center">
                          <span className="text-xs font-bold text-white">#{index + 1}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-slate-900 truncate">{file.filename}</p>
                          <p className="text-sm text-slate-600">
                            {new Date(file.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right ml-4">
                        <p className="font-semibold text-orange-700">
                          {storageService.formatFileSize(file.file_size)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* File Size Distribution */}
              <div>
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Size Distribution</h3>
                <div className="space-y-3">
                  {(() => {
                    const sizeBuckets = {
                      'Large (>10MB)': breakdown.largest_files.filter(f => f.file_size > 10 * 1024 * 1024).length,
                      'Medium (1-10MB)': breakdown.largest_files.filter(f => f.file_size > 1024 * 1024 && f.file_size <= 10 * 1024 * 1024).length,
                      'Small (<1MB)': breakdown.largest_files.filter(f => f.file_size <= 1024 * 1024).length,
                    }
                    
                    return Object.entries(sizeBuckets).map(([label, count], index) => {
                      const colors = ['red', 'yellow', 'green']
                      const color = colors[index]
                      
                      return (
                        <div key={label} className={`p-3 bg-${color}-50 border border-${color}-200 rounded-lg`}>
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-slate-900">{label}</span>
                            <span className={`font-semibold text-${color}-700`}>{count} files</span>
                          </div>
                        </div>
                      )
                    })
                  })()}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Timeline View */}
        {activeView === 'timeline' && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Recent Activity</h3>
            {breakdown.recent_files.length > 0 ? (
              <div className="space-y-3">
                {breakdown.recent_files.slice(0, 10).map((file) => {
                  const daysAgo = Math.floor((new Date().getTime() - new Date(file.created_at).getTime()) / (1000 * 60 * 60 * 24))
                  
                  return (
                    <div key={file.id} className="flex items-center justify-between p-3 bg-purple-50 border border-purple-200 rounded-lg">
                      <div className="flex items-center space-x-3 flex-1 min-w-0">
                        <div className="flex-shrink-0 w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center">
                          <FileText className="h-4 w-4 text-purple-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-slate-900 truncate">{file.filename}</p>
                          <p className="text-sm text-slate-600">
                            {daysAgo === 0 ? 'Today' : daysAgo === 1 ? 'Yesterday' : `${daysAgo} days ago`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right ml-4">
                        <p className="font-semibold text-purple-700">
                          {storageService.formatFileSize(file.file_size)}
                        </p>
                        <p className="text-sm text-slate-600">
                          {new Date(file.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-slate-500 text-center py-8">No recent files</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
